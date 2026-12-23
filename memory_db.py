"""Stage 1 persistent engineering memory (Neon/Postgres), best-effort only.

Memory can inform perception, but it cannot certify perception. These rows are
experiment history: what clip was tested, which detector version ran, and what
it measured. They are never read back into perception or Trae as evidence.

Optional by design: without DATABASE_URL every function is a no-op and the app
behaves exactly as before. Database errors are logged, never raised into the
perception.
"""
import hashlib
import json
import os
from collections import Counter
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS road_tests (
    id BIGSERIAL PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    fingerprint TEXT NOT NULL UNIQUE,
    label TEXT,
    conditions JSONB NOT NULL DEFAULT '{}'::jsonb,
    duration_s DOUBLE PRECISION,
    total_frames INTEGER
);
CREATE TABLE IF NOT EXISTS detector_runs (
    id BIGSERIAL PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    road_test_id BIGINT NOT NULL REFERENCES road_tests(id),
    status TEXT NOT NULL,
    git_sha TEXT,
    model TEXT,
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    config_hash TEXT,
    processed_frames INTEGER,
    fallback_pct DOUBLE PRECISION,
    source_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
    error TEXT
);
"""


def fingerprint(path: Path) -> str:
    """Stable clip identity: full streaming SHA-256 (uploads cap at 150 MB)."""
    h = hashlib.sha256()
    with path.open("rb") as f:
        while chunk := f.read(1024 * 1024):
            h.update(chunk)
    return h.hexdigest()


def summarize(frames):
    counts = Counter(f.get("path", {}).get("source", "unknown") for f in frames)
    # historical method split from pre-reset runs; new frames report source "none"
    for f in frames:
        m = f.get("path", {}).get("method")
        if m:
            counts[f"method:{m}"] += 1
    total = len(frames)
    fallback_pct = round(100.0 * counts.get("fallback", 0) / total, 2) if total else None
    return dict(counts), fallback_pct


def record_run(video_path, *, status, model, config, frames=None, total_frames=None,
               duration_s=None, error=None, label=None, conditions=None):
    """Insert one road_test (by fingerprint) + one detector_run. Never raises."""
    url = os.environ.get("DATABASE_URL", "")
    if not url:
        return False
    try:
        import psycopg
        from psycopg.types.json import Jsonb
        counts, fallback_pct = summarize(frames or [])
        config_json = json.dumps(config, sort_keys=True)
        with psycopg.connect(url, connect_timeout=5) as conn:
            with conn.cursor() as cur:
                cur.execute(SCHEMA)
                cur.execute(
                    "INSERT INTO road_tests (fingerprint, label, conditions, duration_s, total_frames) "
                    "VALUES (%s,%s,%s,%s,%s) ON CONFLICT (fingerprint) DO UPDATE SET "
                    "total_frames=EXCLUDED.total_frames, "
                    "label=COALESCE(EXCLUDED.label, road_tests.label), "
                    "conditions=CASE WHEN EXCLUDED.conditions <> '{}'::jsonb "
                    "THEN EXCLUDED.conditions ELSE road_tests.conditions END RETURNING id",
                    (fingerprint(Path(video_path)), label, Jsonb(conditions or {}),
                     duration_s, total_frames))
                test_id = cur.fetchone()[0]
                cur.execute(
                    "INSERT INTO detector_runs (road_test_id,status,git_sha,model,config,config_hash,"
                    "processed_frames,fallback_pct,source_counts,error) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
                    (test_id, status, os.environ.get("RENDER_GIT_COMMIT"), model, Jsonb(config),
                     hashlib.sha256(config_json.encode()).hexdigest()[:16],
                     len(frames or []), fallback_pct, Jsonb(counts), error))
            conn.commit()
        return True
    except Exception as e:  # memory must never break perception
        print(f"memory_db: record_run failed (ignored): {e}")
        return False


BASELINE_SHA = "dc70824efc962a5f7549f529591f53e9b1aa9570"  # first proven Stage 1 baseline, 2026-12-20


def regression_report():
    """Per labeled clip: baseline run vs latest run, with deltas and regression flags.

    Read-only engineering view. Returns [] without DATABASE_URL or on DB error.
    """
    url = os.environ.get("DATABASE_URL", "")
    if not url:
        return []
    try:
        import psycopg
        with psycopg.connect(url, connect_timeout=5) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT rt.label, dr.git_sha, dr.status, dr.processed_frames, "
                    "dr.fallback_pct, dr.source_counts, dr.created_at "
                    "FROM detector_runs dr JOIN road_tests rt ON rt.id = dr.road_test_id "
                    "WHERE rt.label IS NOT NULL AND dr.status = 'done' ORDER BY dr.created_at")
                rows = cur.fetchall()
    except Exception as e:
        print(f"memory_db: regression_report failed (ignored): {e}")
        return []
    by_label = {}
    for label, sha, status, frames, fb, counts, created in rows:
        run = {"git_sha": sha, "frames": frames, "fallback_pct": fb,
               "source_counts": counts or {}, "created_at": str(created),
               "two_line_pct": round(100.0 * (counts or {}).get("lanes", 0) / frames, 2) if frames else None,
               "pattern_pair_pct": round(100.0 * (counts or {}).get("method:pattern-pair", 0) / frames, 2) if frames else None,
               "white_pair_pct": round(100.0 * (counts or {}).get("method:white-pair", 0) / frames, 2) if frames else None}
        entry = by_label.setdefault(label, {"label": label, "baseline": None, "latest": None, "runs": 0})
        entry["runs"] += 1
        if sha == BASELINE_SHA and entry["baseline"] is None:
            entry["baseline"] = run
        entry["latest"] = run
    report = []
    for entry in by_label.values():
        base, latest = entry["baseline"], entry["latest"]
        if base and latest and latest is not base:
            entry["fallback_delta"] = round(latest["fallback_pct"] - base["fallback_pct"], 2)
            entry["regression"] = entry["fallback_delta"] > 2.0  # >2pts worse than baseline
        else:
            entry["fallback_delta"] = 0.0
            entry["regression"] = False
        report.append(entry)
    return sorted(report, key=lambda e: e["label"])
