"""What drivers report: counted, never named, said as a driver's word, and gone by itself."""
import json, os, types, sys
os.environ.update(DATABASE_URL="", ELEVENLABS_API_KEY="x", TRAE_DAY_CREDITS="999")
import chatter as C, drivers as D, reports as R
T, TILE = 1_000_000.0, ["29.7,-95.4"]
A = {"kind": "crash", "lat": 29.76, "lon": -95.36, "way": 90}
def tell(who="p1", at=T, **k): return R.tell({**A, "name": "Bob", "text": "secret", **k}, who, "ip", at)
def see(at=T, who="me", tiles=TILE): return R.around(tiles, who, "ip", at)
def fresh(): R._all.clear(); D._hits.clear()

i = tell(); r = see(T + 60)
assert r == [{"id": i, "kind": "crash", "lat": 29.76, "lon": -95.36, "way": 90, "n": 1, "ago": 1, "mine": False}], r
assert see(T, "p1")[0]["mine"] and not any(x in repr(R._all) + json.dumps(r) for x in ("Bob", "secret", "p1")), "never who"
assert tell("p1") == i and see()[0]["n"] == 1 and tell("p2", lat=29.7605) == i and see()[0]["n"] == 2, "one driver counts once, two are two"
assert tell("p3", way=270) != i and tell("p3", kind="object") != i and tell("p3", lat=29.77) != i and len(see()) == 4, "the other side, another thing, another place"
assert see(tiles=["48.1,11.5"]) == [] and see(T + R.LIFE["crash"] + 1) == [], "gone by itself"
fresh(); i = tell(); R.still({"id": i, "here": True}, "p2", "ip", T + 3000); assert see(T + 6000)[0]["n"] == 2, "still there: from now on"
R.still({"id": i, "here": False}, "p3", "ip", T + 6000); assert see(T + 6000) == [], "one or two said it, one says it is gone"
fresh(); i = [tell("q%d" % k) for k in range(5)][0]; R.still({"id": i, "here": False}, "z1", "ip", T); assert see(), "five against one"
R.still({"id": i, "here": False}, "z1", "ip", T); assert see(), "the same no twice is one"; R.still({"id": i, "here": False}, "z2", "ip", T); R.still({"id": i, "here": False}, "z3", "ip", T); assert not see()
fresh(); i = tell(kind="pothole"); R.still({"id": i, "here": False}, "z1", "ip", T); assert see(T + 30 * 86400); R.still({"id": i, "here": False}, "z2", "ip", T); assert not see()
fresh(); i = tell(kind="pothole"); R.still({"id": i, "here": False}, "p1", "ip", T); assert not see(), "his own he may take back"
fresh(); i = tell(); R.still({"id": i, "here": False, "undo": True}, "p1", "ip", T); assert not see(), "misheard: taken back"
i = tell(); tell("p2"); R.still({"id": i, "here": False, "undo": True}, "p2", "ip", T); assert see()[0]["n"] == 1, "his own word only"; R.still({"id": i, "here": False, "undo": True}, "p9", "ip", T); assert see(), "not somebody else's"
R.still({"id": "0" * 12, "here": True}, "p", "ip", T)
for bad in ({}, None, {**A, "kind": "ufo"}, {**A, "kind": ["crash"]}, {**A, "lat": "x"}, {**A, "lat": 91}, {**A, "way": "x"}, {**A, "lon": float("nan")}):
    try: R.tell(bad, "p", "ip", T); raise SystemExit("let in %r" % (bad,))
    except ValueError: pass
for bad in ({}, None, {"id": i}, {"id": "../x", "here": True}, {"id": i, "here": 1}):
    try: R.still(bad, "p", "ip", T); raise SystemExit("let in %r" % (bad,))
    except ValueError: pass
fresh()
for k in range(R.PHONE_HOUR): tell("busy", lat=29.7 + k / 200)
try: tell("busy"); raise SystemExit("no limit")
except D.Slow: pass

ROWS = {}
class Db:                                              # a pothole outlives a restart, a crash does not
    def __enter__(s): return s
    def __exit__(s, *a): pass
    def execute(s, q, a=()):
        s.got = list(ROWS.values()) if q.startswith("SELECT") else []
        if q.startswith("INSERT"): ROWS[a[0]] = a
        if q.startswith("DELETE FROM road_reports WHERE id"): ROWS.pop(a[0], None)
        return s
    def fetchall(s): return s.got
sys.modules["psycopg"] = types.SimpleNamespace(connect=lambda *a, **k: Db()); os.environ["DATABASE_URL"] = "x"
class Now:
    def __init__(s, target, daemon, args): s.f = lambda: target(*args)
    def start(s): s.f()
R.threading = types.SimpleNamespace(Thread=Now); fresh(); R._loaded[:] = [False, 0.0]
tell(); p = tell("p7", kind="pothole", lat=29.75); tell("p8", kind="pothole", lat=29.75)
assert list(ROWS) == [p] and "p7" not in repr(ROWS) and len(ROWS[p]) == 8 and ROWS[p][-1] == 2, ROWS
R._all.clear(); R._loaded[:] = [False, 0.0]; r = see(T + 99); assert [x["kind"] for x in r] == ["pothole"] and r[0]["n"] == 2

R.threading = Now = types.SimpleNamespace(Thread=Now); fresh()
P = lambda la, lo: tell(kind="police", lat=la, lon=lo)
for la, lo in ((29.76, -95.36), (31.77, -106.46), (42.35, -83.06), (61.2, -149.9), (21.31, -157.85), (18.40, -66.05)): P(la, lo)      # Houston, El Paso, Detroit, Anchorage, Honolulu, San Juan
for la, lo in ((52.52, 13.40), (48.86, 2.35), (43.70, -79.40), (25.67, -100.31), (31.68, -106.42), (42.28, -83.00)):                  # Berlin, Paris, Toronto, Monterrey, Juárez, Windsor
    try: P(la, lo); raise SystemExit("police passed on at %s, %s" % (la, lo))
    except R.Abroad: pass
assert tell(lat=52.52, lon=13.40), "a crash may be told everywhere"
C._post = lambda *a: b"mp3"; say = lambda **k: C.line({"kind": "report", "what": "crash", "n": 1, "m": 805, "imp": True, **k}, "p", "a")["text"]
assert say() == "A driver reported a crash, 0.5 miles ahead." and say(n=2, what="water", m=20) == "Drivers reported high water."
try: say(what="ufo"); raise SystemExit("no")
except ValueError: pass
import ask
assert set(ask.HAZARDS) == set(R.LIFE) == set(C.REPORTS) and ask.fit({"do": "report", "hazard": "crash"})["kind"] == "crash" and ask.fit({"do": "report", "hazard": "ufo"}) is None
print("reports: ok")
