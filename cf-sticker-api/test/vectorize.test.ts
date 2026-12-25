import assert from "node:assert/strict";
import test from "node:test";
import {
  DIMS,
  type Scores,
  deleteStickerVectors,
  euclideanDistance,
  nearestViaVectorize,
  scoresToVector,
  VECTORIZE_DIMENSIONS,
  syncD1ToVectorize,
  upsertStickerVectors,
} from "../src/vectorize.ts";

const LEVELS = new Set([0, 25, 50, 75, 100]);
function parseScores(value: unknown): Scores | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (Object.keys(record).length !== DIMS.length || DIMS.some((d) => !LEVELS.has(record[d] as number))) return null;
  return Object.fromEntries(DIMS.map((d) => [d, record[d]])) as Scores;
}

type FakeRow = {
  id: string;
  scores_json: string;
  disabled: number;
  created_at: string;
  sha256?: string;
  object_key?: string;
  content_type?: string;
  size_bytes?: number;
  has_emotion?: number;
  stance?: string;
  ambiguous?: number;
  notes?: string | null;
  evidence_json?: string;
};

function createFakeD1(rows: FakeRow[]) {
  return {
    prepare(sql: string) {
      return {
        bind(...args: unknown[]) {
          return {
            async all<T>() {
              if (sql.includes("WHERE disabled = 0 AND id IN")) {
                const idSet = new Set(args.map(String));
                return { results: rows.filter((r) => r.disabled === 0 && idSet.has(r.id)) as unknown as T[] };
              }
              if (sql.includes("SELECT id, scores_json FROM stickers WHERE disabled = 0")) {
                const [limit, offset] = args as [number, number];
                const active = rows
                  .filter((r) => r.disabled === 0)
                  .sort((a, b) => a.id.localeCompare(b.id))
                  .slice(offset, offset + limit);
                return { results: active as unknown as T[] };
              }
              if (sql.includes("SELECT id FROM stickers WHERE disabled = 1")) {
                const [limit, offset] = args as [number, number];
                const disabled = rows
                  .filter((r) => r.disabled === 1)
                  .sort((a, b) => a.id.localeCompare(b.id))
                  .slice(offset, offset + limit)
                  .map((r) => ({ id: r.id }));
                return { results: disabled as unknown as T[] };
              }
              throw new Error(`Unexpected SQL in test: ${sql}`);
            },
          };
        },
      };
    },
  } as unknown as D1Database;
}

function createFakeVectorize() {
  const store = new Map<string, number[]>();
  let mutationCounter = 0;
  const queryCalls: Array<{ vector: number[]; options?: VectorizeQueryOptions }> = [];
  const upsertCalls: VectorizeVector[][] = [];
  const deleteCalls: string[][] = [];

  const index = {
    async describe() {
      return {
        vectorCount: store.size,
        dimensions: VECTORIZE_DIMENSIONS,
        processedUpToDatetime: new Date().toISOString(),
        processedUpToMutation: mutationCounter,
      };
    },
    async upsert(vectors: VectorizeVector[]) {
      upsertCalls.push(vectors);
      for (const v of vectors) {
        store.set(v.id, Array.from(v.values));
      }
      return { mutationId: `mut-${++mutationCounter}` };
    },
    async deleteByIds(ids: string[]) {
      deleteCalls.push(ids);
      for (const id of ids) store.delete(id);
      return { mutationId: `mut-${++mutationCounter}` };
    },
    async query(vector: number[], options?: VectorizeQueryOptions) {
      queryCalls.push({ vector, options });
      const topK = options?.topK ?? 5;
      const matches = [...store.entries()]
        .map(([id, values]) => {
          let sum = 0;
          for (let i = 0; i < vector.length; i++) {
            const d = values[i] - vector[i];
            sum += d * d;
          }
          return { id, score: Math.sqrt(sum), ...(options?.returnValues ? { values } : {}) };
        })
        .sort((a, b) => a.score - b.score)
        .slice(0, topK);
      return { matches, count: matches.length };
    },
  } as unknown as Vectorize;

  return { index, store, queryCalls, upsertCalls, deleteCalls };
}

test("scoresToVector orders dimensions deterministically and euclideanDistance is exact", () => {
  const a: Scores = { joy: 75, sadness: 0, anger: 25, fear: 0, disgust: 0, surprise: 50 };
  const b: Scores = { joy: 50, sadness: 0, anger: 25, fear: 0, disgust: 0, surprise: 50 };
  assert.deepEqual(scoresToVector(a), [75, 0, 25, 0, 0, 50, ...Array(VECTORIZE_DIMENSIONS - 6).fill(0)]);
  assert.equal(euclideanDistance(a, b), 25);
  assert.equal(euclideanDistance(a, a), 0);
});

test("nearestViaVectorize returns exact distance-sorted, created_at tie-broken results and skips disabled/excluded", async () => {
  const rows: FakeRow[] = [
    { id: "id-1", scores_json: JSON.stringify({ joy: 75, sadness: 0, anger: 0, fear: 0, disgust: 0, surprise: 50 }), disabled: 0, created_at: "2026-12-01T00:00:00Z" },
    { id: "id-2", scores_json: JSON.stringify({ joy: 75, sadness: 0, anger: 0, fear: 0, disgust: 0, surprise: 50 }), disabled: 0, created_at: "2026-12-05T00:00:00Z" },
    { id: "id-3", scores_json: JSON.stringify({ joy: 75, sadness: 0, anger: 0, fear: 0, disgust: 0, surprise: 50 }), disabled: 1, created_at: "2026-12-09T00:00:00Z" },
    { id: "id-4", scores_json: JSON.stringify({ joy: 50, sadness: 0, anger: 0, fear: 0, disgust: 0, surprise: 50 }), disabled: 0, created_at: "2026-12-02T00:00:00Z" },
    { id: "id-5", scores_json: JSON.stringify({ joy: 0, sadness: 100, anger: 0, fear: 0, disgust: 0, surprise: 0 }), disabled: 0, created_at: "2026-12-03T00:00:00Z" },
  ];
  const db = createFakeD1(rows);
  const { index, queryCalls } = createFakeVectorize();
  // Intentionally include stale disabled id-3 in Vectorize to test D1 disabled=0 filtering.
  await index.upsert(rows.map((r) => ({ id: r.id, values: scoresToVector(JSON.parse(r.scores_json)) })));

  const query: Scores = { joy: 75, sadness: 0, anger: 0, fear: 0, disgust: 0, surprise: 50 };
  const results = await nearestViaVectorize(query, 2, ["id-1"], { DB: db, VECTORS: index }, parseScores);

  assert.ok(results);
  assert.equal(results.length, 2);
  assert.equal(results[0].row.id, "id-2");
  assert.equal(results[0].distance, 0);
  assert.equal(results[1].row.id, "id-4");
  assert.equal(results[1].distance, 25);
  assert.equal(queryCalls[0].options?.returnValues, true);
});

test("nearestViaVectorize switches to topK<=100 without returnValues when exclude_ids is large", async () => {
  const rows: FakeRow[] = Array.from({ length: 65 }, (_, i) => ({
    id: `id-${i}`,
    scores_json: JSON.stringify({ joy: 50, sadness: 0, anger: 0, fear: 0, disgust: 0, surprise: 0 }),
    disabled: 0,
    created_at: `2026-12-01T00:00:${String(i).padStart(2, "0")}Z`,
  }));
  const db = createFakeD1(rows);
  const { index, queryCalls } = createFakeVectorize();
  await index.upsert(rows.map((r) => ({ id: r.id, values: scoresToVector(JSON.parse(r.scores_json)) })));

  const exclude = rows.slice(0, 50).map((r) => r.id);
  const results = await nearestViaVectorize(
    { joy: 50, sadness: 0, anger: 0, fear: 0, disgust: 0, surprise: 0 },
    5,
    exclude,
    { DB: db, VECTORS: index },
    parseScores,
  );

  assert.ok(results);
  assert.equal(results.length, 5);
  assert.equal(queryCalls[0].options?.returnValues, false);
  assert.equal(queryCalls[0].options?.topK, 65);
  for (const r of results) {
    assert.ok(!exclude.includes(String(r.row.id)));
  }
});

test("nearestViaVectorize returns null on empty index or query error to trigger D1 fallback", async () => {
  const db = createFakeD1([]);
  const { index } = createFakeVectorize();
  const query: Scores = { joy: 0, sadness: 0, anger: 0, fear: 0, disgust: 0, surprise: 0 };

  // Empty Vectorize index -> fallback
  const emptyRes = await nearestViaVectorize(query, 5, [], { DB: db, VECTORS: index }, parseScores);
  assert.equal(emptyRes, null);

  // Failing Vectorize binding -> fallback without throwing
  const failingIndex = {
    async query() {
      throw new Error("local mode unsupported");
    },
  } as unknown as Vectorize;
  const errRes = await nearestViaVectorize(query, 5, [], { DB: db, VECTORS: failingIndex }, parseScores);
  assert.equal(errRes, null);
});

test("syncD1ToVectorize syncs active rows, skips invalid scores, and purges disabled IDs", async () => {
  const rows: FakeRow[] = [
    { id: "a-1", scores_json: JSON.stringify({ joy: 100, sadness: 0, anger: 0, fear: 0, disgust: 0, surprise: 0 }), disabled: 0, created_at: "2026-12-01T00:00:00Z" },
    { id: "a-2", scores_json: JSON.stringify({ joy: 0, sadness: 0, anger: 0, fear: 0, disgust: 0, surprise: 0 }), disabled: 0, created_at: "2026-12-02T00:00:00Z" },
    { id: "a-bad", scores_json: "not-json", disabled: 0, created_at: "2026-12-03T00:00:00Z" },
    { id: "d-1", scores_json: JSON.stringify({ joy: 25, sadness: 0, anger: 0, fear: 0, disgust: 0, surprise: 0 }), disabled: 1, created_at: "2026-12-04T00:00:00Z" },
  ];
  const db = createFakeD1(rows);
  const { index, store } = createFakeVectorize();
  // Pre-seed disabled vector to ensure sync purges it
  await index.upsert([{ id: "d-1", values: scoresToVector({ joy: 25, sadness: 0, anger: 0, fear: 0, disgust: 0, surprise: 0 }) }]);

  const res = await syncD1ToVectorize({ DB: db, VECTORS: index }, parseScores, { limit: 2 });
  assert.equal(res.synced, 2);
  assert.equal(res.skipped, 1);
  assert.equal(res.purged_disabled, 1);
  assert.equal(res.done, true);
  assert.equal(res.next_offset, null);
  assert.deepEqual([...store.keys()].sort(), ["a-1", "a-2"]);
  assert.deepEqual(store.get("a-2"), Array(VECTORIZE_DIMENSIONS).fill(0));
});

test("upsertStickerVectors and deleteStickerVectors handle empty/unbound and batch safely", async () => {
  const db = createFakeD1([]);
  const { index, store, upsertCalls, deleteCalls } = createFakeVectorize();

  assert.deepEqual(await upsertStickerVectors({ DB: db }, [{ id: "x", scores: { joy: 0, sadness: 0, anger: 0, fear: 0, disgust: 0, surprise: 0 } }]), []);
  assert.deepEqual(await deleteStickerVectors({ DB: db }, ["x"]), []);

  await upsertStickerVectors({ DB: db, VECTORS: index }, [
    { id: "s1", scores: { joy: 25, sadness: 50, anger: 0, fear: 0, disgust: 0, surprise: 75 } },
  ]);
  assert.equal(upsertCalls.length, 1);
  assert.deepEqual(store.get("s1"), [25, 50, 0, 0, 0, 75, ...Array(VECTORIZE_DIMENSIONS - 6).fill(0)]);

  await deleteStickerVectors({ DB: db, VECTORS: index }, ["s1"]);
  assert.equal(deleteCalls.length, 1);
  assert.equal(store.has("s1"), false);

  const manyIds = Array.from({ length: 150 }, (_, i) => `bulk-${i}`);
  deleteCalls.length = 0;
  await deleteStickerVectors({ DB: db, VECTORS: index }, manyIds);
  assert.deepEqual(deleteCalls.map((batch) => batch.length), [100, 50]);
});
