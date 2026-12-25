ALTER TABLE stickers ADD COLUMN disabled INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_stickers_disabled ON stickers(disabled);
