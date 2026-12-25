-- Tread data foundation schema for Neon (Postgres).
-- DO NOT RUN against live database without owner review.
-- API keys / connection strings: environment variables only
-- (DATABASE_URL, R2_*), never in repo.

CREATE TABLE IF NOT EXISTS drives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at timestamptz NOT NULL,
  ended_at timestamptz,
  source text NOT NULL,              -- tread_recording | upload | public_dataset
  device text,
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
  label_type text NOT NULL CHECK (label_type IN ('box','line')),
  department text NOT NULL,          -- markings | signals | signs | road_users
  source text NOT NULL               -- MUTCD 11th Rev.1 | Tread (not MUTCD)
);

CREATE TABLE IF NOT EXISTS images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  drive_id uuid REFERENCES drives(id),
  r2_path text NOT NULL UNIQUE,      -- object key in R2, never video in Postgres
  file_hash text NOT NULL,           -- sha256 hex
  width int, height int,
  captured_at timestamptz,
  source text NOT NULL,
  license text NOT NULL,             -- own | public-domain | dataset license name
  review_status text NOT NULL DEFAULT 'unreviewed'
    CHECK (review_status IN ('unreviewed','in_review','reviewed','rejected')),
  split text CHECK (split IN ('train','val','test')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS images_split_idx ON images(split);
CREATE INDEX IF NOT EXISTS images_hash_idx ON images(file_hash);

CREATE TABLE IF NOT EXISTS labels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  image_id uuid NOT NULL REFERENCES images(id) ON DELETE CASCADE,
  class_id text NOT NULL REFERENCES classes(id),
  geometry jsonb NOT NULL,           -- box {x,y,w,h} or line {points:[[x,y],...]}, normalized 0-1
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb, -- e.g. color, solid/dashed, value (speed)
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
