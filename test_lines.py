"""Trae's fixed sentences: each is paid for once, and nothing else can be asked for."""
import os, sys, types
os.environ.update(ELEVENLABS_API_KEY="K", DATABASE_URL="", TRAE_DAY_CREDITS="9999")
import chatter as C
import lines as L

SAID, TABLE = [], {}
C._post = lambda url, headers, body, wait: SAID.append(body["text"]) or b"MP3 " + body["text"].encode()
B = L.book()
assert len(B) == len(L.TEXTS) == len(set(B.values())) > 60 and all(len(t) <= C.ANSWER and "\u2019" not in t for t in B)
k = B["Want to go?"]
assert L.sound(k) == b"MP3 Want to go?" == L.sound(k) and SAID == ["Want to go?"], "once"
assert L.sound("nope") is None and len(SAID) == 1


class Db:                                                  # the database: it outlives a restart
    def __enter__(s): return s
    def __exit__(s, *a): pass
    def execute(s, q, a=()):
        if q.startswith("SELECT"): s.got = TABLE.get(a[0])
        if q.startswith("INSERT"): TABLE.setdefault(a[0], (a[1],))
        return s
    def fetchone(s): return s.got


sys.modules["psycopg"] = types.SimpleNamespace(connect=lambda *a, **k: Db()); os.environ["DATABASE_URL"] = "x"
k = B["Okay."]; L.sound(k); L._kept.clear(); n = len(SAID)
assert L.sound(k) == b"MP3 Okay." and len(SAID) == n, "a new deploy pays nothing"
os.environ["ELEVENLABS_VOICE_ID"] = "other"; assert L.key("Okay.") != k, "another voice, another recording"; del os.environ["ELEVENLABS_VOICE_ID"]


def broken(*a, **k): raise OSError("secret address")


sys.modules["psycopg"].connect = broken; L._kept.clear(); assert L.sound(k) == b"MP3 Okay.", "no database: he still talks"
C._post = broken; L._kept.clear()
try:
    L.sound(k); raise SystemExit("made up a sound")
except C.Quiet:
    pass
assert not L._kept
main = (L.Path(__file__).resolve().parent / "main.py").read_text(encoding="utf-8")
assert '@app.get("/api/voice/line/{key}")' in main and "window.TreadLines=" in main
print("lines: ok")
