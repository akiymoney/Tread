"""Trae's own sentences that never change ("Want to go?"), in his real voice. ElevenLabs is asked once for each, the first time somebody needs it.
After that it comes from this server's memory, or from the database Tread already has (DATABASE_URL), in one small table of its own that is made on first use. So a sentence is paid for once.
Only the sentences in voice/lines.txt. Nothing anybody said or asked is ever kept here."""
import hashlib
import os
import threading
from pathlib import Path

import chatter as C

TEXTS = [t for t in (Path(__file__).resolve().parent / "voice" / "lines.txt").read_text(encoding="utf-8").splitlines() if t.strip()]
_kept, _locks, _lock = {}, {}, threading.Lock()


def key(text):
    """Another voice or model: another key, so the old sound is never played."""
    return hashlib.sha256("|".join((text, os.environ.get("ELEVENLABS_VOICE_ID", "").strip() or C.VOICE, C._model())).encode()).hexdigest()[:21]


def book():
    """For the page: sentence -> where its sound is."""
    return {t: key(t) for t in TEXTS}


def _db(what, *more):
    """Best effort: without a database, or while it does not answer, the memory of this server has to do."""
    if not os.environ.get("DATABASE_URL"):
        return None
    try:
        import psycopg
        with psycopg.connect(os.environ["DATABASE_URL"], connect_timeout=3) as c:
            c.execute("CREATE TABLE IF NOT EXISTS trae_lines (id text PRIMARY KEY, sound bytea NOT NULL)")
            return c.execute(what, more).fetchone() if what.startswith("SELECT") else c.execute(what, more) and None
    except Exception as e:
        print("[trae] lines: %s" % type(e).__name__)      # never the address
        return None


def sound(k):
    """The sound of one of his sentences. None: there is no such sentence. Quiet: not now."""
    text = next((t for t in TEXTS if key(t) == k), None)
    if text is None:
        return None
    if k in _kept:
        return _kept[k]
    with _lock:
        mine = _locks.setdefault(k, threading.Lock())
    with mine:                                            # a hundred phones at once: one question
        if k not in _kept:
            had = _db("SELECT sound FROM trae_lines WHERE id=%s", k)
            if had:
                _kept[k] = bytes(had[0])
            else:
                _kept[k] = C.speak(text, 2)                 # paid for once and kept: also on a day when the credits are gone
                _db("INSERT INTO trae_lines (id, sound) VALUES (%s, %s) ON CONFLICT (id) DO NOTHING", k, _kept[k])
        return _kept[k]
