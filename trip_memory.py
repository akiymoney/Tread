"""Stage 2 — Trae trip memory: journeys, not transcripts.

Memory belongs to the journey, not the voice. Current perception always wins:
rows here are historical context, explicitly PAST, and are never merged into
the current snapshot or situation. A remembered vehicle is never present.

Optional and best-effort like Stage 1: without DATABASE_URL every function is
a no-op; database errors are logged, never raised into perception/narration.
No raw frames, no route geometry.
"""
import os
import uuid
from datetime import datetime, timedelta, timezone

SCHEMA = """
CREATE TABLE IF NOT EXISTS trip_sessions (
    id UUID PRIMARY KEY,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ended_at TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'active',
    conditions_summary JSONB NOT NULL DEFAULT '{}'::jsonb
);
ALTER TABLE trip_sessions ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now();
CREATE TABLE IF NOT EXISTS trip_memory (
    id BIGSERIAL PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES trip_sessions(id),
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    confidence DOUBLE PRECISION,
    resolved BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS trip_memory_session_idx ON trip_memory(session_id, created_at DESC);
CREATE TABLE IF NOT EXISTS trip_summaries (
    session_id UUID PRIMARY KEY REFERENCES trip_sessions(id),
    summary TEXT NOT NULL DEFAULT '',
    important_events JSONB NOT NULL DEFAULT '[]'::jsonb,
    unresolved JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
"""

EXPIRY = {"observation": timedelta(hours=1), "event": timedelta(days=7),
          "uncertainty": timedelta(hours=1), "summary": timedelta(days=30)}
DEDUPE_WINDOW = timedelta(minutes=5)
MAX_CONTEXT_EVENTS = 5
IDLE_LIMIT = timedelta(minutes=15)  # activity-based trip end


def _connect():
    url = os.environ.get("DATABASE_URL", "")
    if not url:
        return None
    import psycopg
    return psycopg.connect(url, connect_timeout=5)


def _valid_uuid(value):
    try:
        return str(uuid.UUID(str(value)))
    except (ValueError, AttributeError, TypeError):
        return None


def start_journey(journey_id):
    """Idempotent: duplicate start of the same UUID is a no-op."""
    jid = _valid_uuid(journey_id)
    if not jid:
        return False
    try:
        conn = _connect()
        if conn is None:
            return False
        with conn, conn.cursor() as cur:
            cur.execute(SCHEMA)
            cur.execute("INSERT INTO trip_sessions (id) VALUES (%s) ON CONFLICT (id) DO NOTHING", (jid,))
            cur.execute("SELECT status FROM trip_sessions WHERE id=%s", (jid,))
            row = cur.fetchone()
            if not row or row[0] != "active":
                return False  # ended journey: never reopen it
        return True
    except Exception as e:
        print(f"trip_memory: start_journey failed (ignored): {e}")
        return False


def end_journey(journey_id):
    """Idempotent: ending an ended/unknown journey is a no-op. Explicit close only —
    a late request never silently opens a new journey."""
    jid = _valid_uuid(journey_id)
    if not jid:
        return False
    try:
        conn = _connect()
        if conn is None:
            return False
        with conn, conn.cursor() as cur:
            cur.execute(SCHEMA)
            cur.execute("UPDATE trip_sessions SET status='ended', ended_at=COALESCE(ended_at, now()) "
                        "WHERE id=%s", (jid,))
        return True
    except Exception as e:
        print(f"trip_memory: end_journey failed (ignored): {e}")
        return False


def record(journey_id, category, description, confidence=None):
    """One row per meaningful change; identical descriptions inside the dedupe
    window are grouped, not repeated. Never raises."""
    jid = _valid_uuid(journey_id)
    if not jid or category not in EXPIRY or not str(description).strip():
        return False
    try:
        conn = _connect()
        if conn is None:
            return False
        now = datetime.now(timezone.utc)
        with conn, conn.cursor() as cur:
            cur.execute(SCHEMA)
            cur.execute("SELECT status,last_seen_at FROM trip_sessions WHERE id=%s", (jid,))
            row = cur.fetchone()
            if not row or row[0] != "active" or (row[1] and now - row[1] > IDLE_LIMIT):
                return False  # only heartbeat creates trips; expired rejects events
            cur.execute("SELECT 1 FROM trip_memory WHERE session_id=%s AND category=%s AND description=%s "
                        "AND created_at > %s LIMIT 1",
                        (jid, category, str(description)[:500], now - DEDUPE_WINDOW))
            if cur.fetchone():
                return True  # grouped with the recent identical memory
            cur.execute("INSERT INTO trip_memory (session_id, category, description, confidence, expires_at) "
                        "VALUES (%s,%s,%s,%s,%s)",
                        (jid, category, str(description)[:500], confidence, now + EXPIRY[category]))
        return True
    except Exception as e:
        print(f"trip_memory: record failed (ignored): {e}")
        return False


def journey_context(journey_id):
    """Bounded PAST context: latest summary + up to MAX_CONTEXT_EVENTS recent
    unexpired, unresolved events. Expired observations are excluded; every
    item is labeled historical. Returns None without DB / on error."""
    jid = _valid_uuid(journey_id)
    if not jid:
        return None
    try:
        conn = _connect()
        if conn is None:
            return None
        with conn, conn.cursor() as cur:
            cur.execute(SCHEMA)
            cur.execute("SELECT status,last_seen_at FROM trip_sessions WHERE id=%s", (jid,))
            srow = cur.fetchone()
            if not srow or srow[0] != "active" or (srow[1] and datetime.now(timezone.utc) - srow[1] > IDLE_LIMIT):
                return None  # expired trip: no context
            cur.execute("SELECT summary FROM trip_summaries WHERE session_id=%s", (jid,))
            row = cur.fetchone()
            cur.execute("SELECT category, description, created_at FROM trip_memory "
                        "WHERE session_id=%s AND expires_at > now() AND resolved = FALSE "
                        "ORDER BY created_at DESC LIMIT %s", (jid, MAX_CONTEXT_EVENTS))
            events = [{"when": "PAST", "category": c, "description": d, "at": str(t)}
                      for c, d, t in cur.fetchall()]
        if not row and not events:
            return None
        return {"note": "Historical journey context only. Current perception wins; "
                        "nothing here is necessarily present now.",
                "summary": row[0] if row else "", "recent_events": list(reversed(events))}
    except Exception as e:
        print(f"trip_memory: journey_context failed (ignored): {e}")
        return None


def summarize_journey(journey_id):
    """Deterministic rollup at journey end: counts by category, important
    events, unresolved uncertainty. No model call. Also sweeps expired rows.
    Best-effort; returns summary text or None."""
    jid = _valid_uuid(journey_id)
    if not jid:
        return None
    try:
        conn = _connect()
        if conn is None:
            return None
        from psycopg.types.json import Jsonb
        with conn, conn.cursor() as cur:
            cur.execute(SCHEMA)
            cur.execute("DELETE FROM trip_memory WHERE expires_at <= now()")
            cur.execute("SELECT category, description, resolved FROM trip_memory "
                        "WHERE session_id=%s ORDER BY created_at", (jid,))
            rows = cur.fetchall()
            if not rows:
                return None
            from collections import Counter
            counts = Counter(c for c, _, _ in rows)
            events = [d for c, d, _ in rows if c == "event"][-10:]
            unresolved = [d for c, d, r in rows if c == "uncertainty" and not r][-10:]
            summary = (f"Journey memory: {counts.get('event', 0)} events, "
                       f"{counts.get('observation', 0)} observations, "
                       f"{counts.get('uncertainty', 0)} uncertain moments recorded.")
            cur.execute("INSERT INTO trip_summaries (session_id, summary, important_events, unresolved) "
                        "VALUES (%s,%s,%s,%s) ON CONFLICT (session_id) DO UPDATE SET "
                        "summary=EXCLUDED.summary, important_events=EXCLUDED.important_events, "
                        "unresolved=EXCLUDED.unresolved, updated_at=now()",
                        (jid, summary, Jsonb(events), Jsonb(unresolved)))
        return summary
    except Exception as e:
        print(f"trip_memory: summarize_journey failed (ignored): {e}")
        return None


def heartbeat(journey_id, now=None):
    """Activity-based trip: returns current journey_id. Idle > IDLE_LIMIT
    ends+summarizes old trip and starts a new one. Ended never reopen."""
    jid = _valid_uuid(journey_id)
    if not jid:
        return None
    now = now or datetime.now(timezone.utc)
    try:
        conn = _connect()
        if conn is None:
            return jid
        with conn, conn.cursor() as cur:
            cur.execute(SCHEMA)
            cur.execute("INSERT INTO trip_sessions (id,last_seen_at) VALUES (%s,%s) ON CONFLICT (id) DO NOTHING", (jid, now))
            cur.execute("SELECT status,last_seen_at FROM trip_sessions WHERE id=%s", (jid,))
            row = cur.fetchone()
            if row and row[0] == "active" and row[1] and now - row[1] <= IDLE_LIMIT:
                cur.execute("UPDATE trip_sessions SET last_seen_at=%s WHERE id=%s", (now, jid))
                return jid
            # expired or ended: close old, start new
            cur.execute("UPDATE trip_sessions SET status='ended', ended_at=COALESCE(ended_at,%s) WHERE id=%s", (now, jid))
        summarize_journey(jid)
        new_id = str(uuid.uuid4())
        conn2 = _connect()
        with conn2, conn2.cursor() as cur:
            cur.execute("INSERT INTO trip_sessions (id,last_seen_at) VALUES (%s,%s)", (new_id, now))
        return new_id
    except Exception as e:
        print(f"trip_memory: heartbeat failed (ignored): {e}")
        return jid
