export const DIMS = ["joy", "sadness", "anger", "fear", "disgust", "surprise"] as const;
export type Dim = (typeof DIMS)[number];
export type Scores = Record<Dim, number>;

export const VECTORIZE_INDEX_NAME = "sticker-emotion-vectors";
// Cloudflare Vectorize requires 32–1536 dimensions. The 6 emotion scores are
// stored in the first 6 positions and zero-padded; Euclidean distance is unchanged.
export const VECTORIZE_DIMENSIONS = 32;
export const VECTORIZE_MAX_UPSERT_BATCH = 1000;
export const VECTORIZE_MAX_DELETE_BATCH = 100;
const D1_IN_CHUNK_SIZE = 90;
const VECTORIZE_HIGH_PRECISION_MAX_TOPK = 50;
const VECTORIZE_MAX_TOPK = 100;

export type VectorizeEnv = {
  DB: D1Database;
  VECTORS?: Vectorize;
};

export type VectorEntry = {
  id: string;
  scores: Scores;
};

export type HydratedNearestRow = {
  row: Record<string, unknown>;
  scores: Scores;
  distance: number;
};

export function scoresToVector(scores: Scores): number[] {
  const values = new Array<number>(VECTORIZE_DIMENSIONS).fill(0);
  for (let i = 0; i < DIMS.length; i++) values[i] = scores[DIMS[i]];
  return values;
}

export function euclideanDistance(a: Scores, b: Scores): number {
  let sum = 0;
  for (const d of DIMS) {
    const diff = a[d] - b[d];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

export async function upsertStickerVectors(env: VectorizeEnv, entries: VectorEntry[]): Promise<string[]> {
  if (!env.VECTORS || !entries.length) return [];
  const mutationIds: string[] = [];
  for (let i = 0; i < entries.length; i += VECTORIZE_MAX_UPSERT_BATCH) {
    const batch = entries.slice(i, i + VECTORIZE_MAX_UPSERT_BATCH).map((entry) => ({
      id: entry.id,
      values: scoresToVector(entry.scores),
    }));
    try {
      const mutation = await env.VECTORS.upsert(batch);
      if (mutation?.mutationId) mutationIds.push(mutation.mutationId);
    } catch (error) {
      console.error(JSON.stringify({
        event: "vectorize_upsert_failed",
        count: batch.length,
        first_id: batch[0]?.id,
        error: error instanceof Error ? error.message : String(error),
      }));
    }
  }
  return mutationIds;
}

export async function deleteStickerVectors(env: VectorizeEnv, ids: string[]): Promise<string[]> {
  if (!env.VECTORS || !ids.length) return [];
  const mutationIds: string[] = [];
  for (let i = 0; i < ids.length; i += VECTORIZE_MAX_DELETE_BATCH) {
    const batch = ids.slice(i, i + VECTORIZE_MAX_DELETE_BATCH);
    try {
      const mutation = await env.VECTORS.deleteByIds(batch);
      if (mutation?.mutationId) mutationIds.push(mutation.mutationId);
    } catch (error) {
      console.error(JSON.stringify({
        event: "vectorize_delete_failed",
        count: batch.length,
        first_id: batch[0],
        error: error instanceof Error ? error.message : String(error),
      }));
    }
  }
  return mutationIds;
}

async function fetchActiveRowsByIds(db: D1Database, ids: string[]): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  for (let i = 0; i < ids.length; i += D1_IN_CHUNK_SIZE) {
    const chunk = ids.slice(i, i + D1_IN_CHUNK_SIZE);
    const placeholders = chunk.map(() => "?").join(",");
    const sql = `SELECT id, sha256, object_key, content_type, size_bytes, scores_json, has_emotion, stance, ambiguous, notes, evidence_json, tg_file_id, tg_file_unique_id, tg_sticker_set_name, tg_emoji, created_at
      FROM stickers WHERE disabled = 0 AND id IN (${placeholders})`;
    const { results } = await db.prepare(sql).bind(...chunk).all<Record<string, unknown>>();
    rows.push(...results);
  }
  return rows;
}

export async function nearestViaVectorize(
  scores: Scores,
  n: number,
  exclude: string[],
  env: VectorizeEnv,
  parseScores: (value: unknown) => Scores | null,
): Promise<HydratedNearestRow[] | null> {
  if (!env.VECTORS) return null;
  const excludeSet = new Set(exclude);
  const needWithBuffer = n + excludeSet.size + 10;
  const useHighPrecision = needWithBuffer <= VECTORIZE_HIGH_PRECISION_MAX_TOPK;
  const topK = useHighPrecision
    ? Math.min(VECTORIZE_HIGH_PRECISION_MAX_TOPK, Math.max(20, needWithBuffer))
    : Math.min(VECTORIZE_MAX_TOPK, needWithBuffer);

  let queryResult: VectorizeMatches;
  try {
    queryResult = await env.VECTORS.query(scoresToVector(scores), {
      topK,
      returnValues: useHighPrecision,
      returnMetadata: "none",
    });
  } catch (error) {
    console.error(JSON.stringify({
      event: "vectorize_query_failed",
      error: error instanceof Error ? error.message : String(error),
    }));
    return null;
  }

  if (!queryResult.matches.length) {
    // Index may be empty or not yet backfilled; fall back to D1 so rollout has zero downtime.
    return null;
  }

  const candidateIds = queryResult.matches
    .map((m) => m.id)
    .filter((id) => !excludeSet.has(id));

  if (!candidateIds.length) {
    return null;
  }

  const rows = await fetchActiveRowsByIds(env.DB, candidateIds);
  const hydrated: HydratedNearestRow[] = [];
  for (const row of rows) {
    let parsed: Scores | null = null;
    try {
      parsed = parseScores(JSON.parse(String(row.scores_json || "{}")));
    } catch {
      parsed = null;
    }
    if (!parsed) continue;
    hydrated.push({
      row,
      scores: parsed,
      distance: euclideanDistance(scores, parsed),
    });
  }

  hydrated.sort((a, b) => {
    if (a.distance !== b.distance) return a.distance - b.distance;
    return String(b.row.created_at || "").localeCompare(String(a.row.created_at || ""));
  });

  if (hydrated.length < n) {
    // Could be a small DB (< n rows), a partially backfilled index, or heavy exclude_ids hitting topK.
    // Fall back to D1 to guarantee exact and complete results.
    return null;
  }

  return hydrated.slice(0, n);
}

export type SyncOptions = {
  limit?: number;
  offset?: number;
  all?: boolean;
  purgeDisabled?: boolean;
};

export type SyncResult = {
  synced: number;
  skipped: number;
  purged_disabled: number;
  offset: number;
  limit: number;
  next_offset: number | null;
  done: boolean;
  mutation_ids: string[];
};

export async function syncD1ToVectorize(
  env: VectorizeEnv,
  parseScores: (value: unknown) => Scores | null,
  options: SyncOptions = {},
): Promise<SyncResult> {
  if (!env.VECTORS) {
    throw new Error("vectorize_not_bound");
  }
  const batchSize = Math.max(1, Math.min(VECTORIZE_MAX_UPSERT_BATCH, Math.trunc(options.limit ?? 500)));
  const startOffset = Math.max(0, Math.trunc(options.offset ?? 0));
  const syncAll = options.all ?? (options.offset === undefined);
  const maxBatches = syncAll ? 20 : 1;

  let synced = 0;
  let skipped = 0;
  let cursor = startOffset;
  let done = false;
  const mutationIds: string[] = [];

  for (let batchIndex = 0; batchIndex < maxBatches; batchIndex++) {
    const { results } = await env.DB
      .prepare("SELECT id, scores_json FROM stickers WHERE disabled = 0 ORDER BY id ASC LIMIT ? OFFSET ?")
      .bind(batchSize, cursor)
      .all<Record<string, unknown>>();

    const vectors: VectorizeVector[] = [];
    for (const row of results) {
      let parsed: Scores | null = null;
      try {
        parsed = parseScores(JSON.parse(String(row.scores_json || "{}")));
      } catch {
        parsed = null;
      }
      if (!parsed) {
        skipped++;
        continue;
      }
      vectors.push({
        id: String(row.id),
        values: scoresToVector(parsed),
      });
    }

    if (vectors.length) {
      const mutation = await env.VECTORS.upsert(vectors);
      if (mutation?.mutationId) mutationIds.push(mutation.mutationId);
      synced += vectors.length;
    }

    cursor += results.length;
    if (results.length < batchSize) {
      done = true;
      break;
    }
  }

  let purgedDisabled = 0;
  const shouldPurge = options.purgeDisabled ?? (startOffset === 0);
  if (shouldPurge) {
    let disabledOffset = 0;
    for (let i = 0; i < 10; i++) {
      const { results } = await env.DB
        .prepare("SELECT id FROM stickers WHERE disabled = 1 ORDER BY id ASC LIMIT ? OFFSET ?")
        .bind(VECTORIZE_MAX_UPSERT_BATCH, disabledOffset)
        .all<{ id: string }>();
      if (!results.length) break;
      const ids = results.map((r) => String(r.id));
      mutationIds.push(...await deleteStickerVectors(env, ids));
      purgedDisabled += ids.length;
      disabledOffset += results.length;
      if (results.length < VECTORIZE_MAX_UPSERT_BATCH) break;
    }
  }

  return {
    synced,
    skipped,
    purged_disabled: purgedDisabled,
    offset: startOffset,
    limit: batchSize,
    next_offset: done ? null : cursor,
    done,
    mutation_ids: mutationIds,
  };
}
