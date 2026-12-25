-- Additions for dataset import (apply after data/schema.sql; owner review first).
ALTER TABLE drives ADD COLUMN IF NOT EXISTS external_id text;
CREATE UNIQUE INDEX IF NOT EXISTS drives_external_id_uidx ON drives(external_id) WHERE external_id IS NOT NULL;
ALTER TABLE images ADD COLUMN IF NOT EXISTS filename text;
ALTER TABLE images ADD COLUMN IF NOT EXISTS r2_bucket text;
CREATE UNIQUE INDEX IF NOT EXISTS images_file_hash_uidx ON images(file_hash);
ALTER TABLE labels ADD COLUMN IF NOT EXISTS labeler text; -- null = unknown
ALTER TABLE labels ADD COLUMN IF NOT EXISTS dedupe_key text;
CREATE UNIQUE INDEX IF NOT EXISTS labels_dedupe_uidx ON labels(dedupe_key) WHERE dedupe_key IS NOT NULL;
ALTER TABLE labels DROP CONSTRAINT IF EXISTS labels_origin_check;
ALTER TABLE labels ADD CONSTRAINT labels_origin_check CHECK (origin IN ('human','model','api_draft','unknown'));
ALTER TABLE images ALTER COLUMN license DROP NOT NULL; -- unknown stays empty
ALTER TABLE images ALTER COLUMN source DROP NOT NULL;
