-- Additions for dataset import (apply after data/schema.sql; owner review first).
ALTER TABLE drives ADD COLUMN IF NOT EXISTS external_id text;
CREATE UNIQUE INDEX IF NOT EXISTS drives_external_id_uidx ON drives(external_id) WHERE external_id IS NOT NULL;
ALTER TABLE images ADD COLUMN IF NOT EXISTS filename text;
ALTER TABLE images ADD COLUMN IF NOT EXISTS r2_bucket text;
-- Images arrive inside a zip in R2, not as loose objects: r2_path and
-- r2_zip_key record the zip's real R2 key (e.g. datasets/tread_first5_v2.zip)
-- and zip_member_path the image's path inside that zip. Many images share
-- one zip key, so r2_path alone is no longer unique.
ALTER TABLE images ADD COLUMN IF NOT EXISTS r2_zip_key text;
ALTER TABLE images ADD COLUMN IF NOT EXISTS zip_member_path text;
ALTER TABLE images DROP CONSTRAINT IF EXISTS images_r2_path_key;
CREATE UNIQUE INDEX IF NOT EXISTS images_zip_member_uidx
  ON images(r2_zip_key, zip_member_path) WHERE zip_member_path IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS images_file_hash_uidx ON images(file_hash);
ALTER TABLE labels ADD COLUMN IF NOT EXISTS labeler text; -- null = unknown
-- dedupe_key is the label's stable slot (image hash + line index in its
-- label file), not its content: re-importing a corrected label updates
-- class/geometry/status in place instead of adding a second copy.
ALTER TABLE labels ADD COLUMN IF NOT EXISTS dedupe_key text;
CREATE UNIQUE INDEX IF NOT EXISTS labels_dedupe_uidx ON labels(dedupe_key) WHERE dedupe_key IS NOT NULL;
ALTER TABLE labels DROP CONSTRAINT IF EXISTS labels_origin_check;
ALTER TABLE labels ADD CONSTRAINT labels_origin_check CHECK (origin IN ('human','model','api_draft','unknown'));
ALTER TABLE images ALTER COLUMN license DROP NOT NULL; -- unknown stays empty
ALTER TABLE images ALTER COLUMN source DROP NOT NULL;
