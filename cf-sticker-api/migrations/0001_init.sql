CREATE TABLE IF NOT EXISTS stickers (
  id TEXT PRIMARY KEY,
  sha256 TEXT NOT NULL UNIQUE,
  object_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  scores_json TEXT NOT NULL,
  has_emotion INTEGER NOT NULL CHECK (has_emotion IN (0, 1)),
  stance TEXT NOT NULL CHECK (stance IN ('sincere', 'ironic', 'uncertain')),
  ambiguous INTEGER NOT NULL CHECK (ambiguous IN (0, 1)),
  notes TEXT,
  evidence_json TEXT NOT NULL,
  tg_file_id TEXT,
  tg_file_unique_id TEXT,
  tg_sticker_set_name TEXT,
  tg_emoji TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_stickers_tg_file_unique_id ON stickers(tg_file_unique_id);
CREATE INDEX IF NOT EXISTS idx_stickers_sticker_set ON stickers(tg_sticker_set_name);
CREATE INDEX IF NOT EXISTS idx_stickers_created_at ON stickers(created_at DESC);
