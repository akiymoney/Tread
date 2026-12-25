-- Tread data foundation schema for Neon (Postgres).
-- DO NOT RUN against live database without owner review.
-- API keys / connection strings: environment variables only
-- (DATABASE_URL, R2_*), never in repo.
--
-- Split rule: train/val/test is assigned per DRIVE, never per image,
-- so frames from one drive cannot leak across splits. Images with no
-- drive (stock/synthetic) may be train/val only, never test. Synthetic
-- images are never test, even with a drive. A drive must have its split
-- assigned before its images join a dataset version. Screenshots from
-- video: each source video counts as one drive.

CREATE TABLE IF NOT EXISTS drives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at timestamptz NOT NULL,
  ended_at timestamptz,
  source text NOT NULL,              -- tread_recording | upload | public_dataset
  device text,
  split text CHECK (split IN ('train','val','test')),  -- per-drive split
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS classes (
  id text PRIMARY KEY,               -- matches data/classes.json id
  name text NOT NULL,
  mutcd_code_or_section text,
  color text,
  shape text,
  meaning text,
  label_type text NOT NULL CHECK (label_type IN ('box','line','area')),
  department text NOT NULL CHECK (department IN   -- BaYou departments, see data/bayou.json
    ('cx','px','lx','rx','sx','llx','work_zones','surface_weather')),
  sign_group text,                   -- Sx only: rule_signs | speed_limit | guide_signs
  source text NOT NULL               -- MUTCD 11th Rev.1 | Tread (not MUTCD)
);

CREATE TABLE IF NOT EXISTS images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  drive_id uuid REFERENCES drives(id),   -- null = stock/synthetic/no-drive
  r2_path text NOT NULL UNIQUE,      -- object key in R2, never video in Postgres
  file_hash text NOT NULL,           -- sha256 hex
  width int, height int,
  captured_at timestamptz,
  source text NOT NULL,
  license text NOT NULL,             -- own | public-domain | dataset license name
  review_status text NOT NULL DEFAULT 'unreviewed'
    CHECK (review_status IN ('unreviewed','in_review','reviewed','rejected')),
  weather text,                      -- clear | rain | fog | snow | unknown (surface_weather tag)
  time_of_day text CHECK (time_of_day IN ('day','dusk','night','unknown')),
  is_synthetic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS images_hash_idx ON images(file_hash);
CREATE INDEX IF NOT EXISTS images_drive_idx ON images(drive_id);

CREATE TABLE IF NOT EXISTS labels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  image_id uuid NOT NULL REFERENCES images(id) ON DELETE CASCADE,
  class_id text NOT NULL REFERENCES classes(id),
  geometry jsonb NOT NULL,           -- box {x,y,w,h} or line or area {points:[[x,y],...]}, normalized 0-1
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
  origin text NOT NULL CHECK (origin IN ('human','model','api_draft')),
  reviewed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS labels_image_idx ON labels(image_id);
CREATE INDEX IF NOT EXISTS labels_class_idx ON labels(class_id);

CREATE TABLE IF NOT EXISTS dataset_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text,
  image_count int,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Exact membership of a dataset version, with the split each image
-- carries in that version. Split must agree with the image's drive
-- split; no-drive images can never be test (enforced by trigger).
CREATE TABLE IF NOT EXISTS dataset_version_images (
  dataset_version_id uuid NOT NULL REFERENCES dataset_versions(id) ON DELETE CASCADE,
  image_id uuid NOT NULL REFERENCES images(id) ON DELETE CASCADE,
  split text NOT NULL CHECK (split IN ('train','val','test')),
  PRIMARY KEY (dataset_version_id, image_id)
);
CREATE INDEX IF NOT EXISTS dvi_image_idx ON dataset_version_images(image_id);
CREATE INDEX IF NOT EXISTS dvi_split_idx ON dataset_version_images(dataset_version_id, split);

CREATE OR REPLACE FUNCTION check_dataset_split() RETURNS trigger AS $$
DECLARE
  img_drive uuid;
  img_synthetic boolean;
  drive_split text;
BEGIN
  SELECT drive_id, is_synthetic INTO img_drive, img_synthetic
    FROM images WHERE id = NEW.image_id;
  IF img_synthetic AND NEW.split = 'test' THEN
    RAISE EXCEPTION 'image % is synthetic and cannot be in test', NEW.image_id;
  END IF;
  IF img_drive IS NULL THEN
    IF NEW.split = 'test' THEN
      RAISE EXCEPTION 'image % has no drive (stock/synthetic) and cannot be in test', NEW.image_id;
    END IF;
  ELSE
    SELECT split INTO drive_split FROM drives WHERE id = img_drive;
    IF drive_split IS NULL THEN
      RAISE EXCEPTION 'drive % has no split assigned yet; assign a per-drive split before adding its images to a dataset version', img_drive;
    END IF;
    IF drive_split <> NEW.split THEN
      RAISE EXCEPTION 'split % disagrees with drive split % (split is per drive)', NEW.split, drive_split;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS dataset_version_images_split_check ON dataset_version_images;
CREATE TRIGGER dataset_version_images_split_check
  BEFORE INSERT OR UPDATE ON dataset_version_images
  FOR EACH ROW EXECUTE FUNCTION check_dataset_split();

CREATE TABLE IF NOT EXISTS models (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  architecture text,
  weights_r2_path text,
  weights_hash text,
  dataset_version_id uuid REFERENCES dataset_versions(id),
  license text,                      -- flag commercial restrictions here
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id uuid NOT NULL REFERENCES models(id),
  dataset_version_id uuid REFERENCES dataset_versions(id),
  split text NOT NULL DEFAULT 'test',
  class_id text REFERENCES classes(id),  -- null = overall
  metric text NOT NULL,              -- precision | recall | map50 | ...
  value double precision NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
