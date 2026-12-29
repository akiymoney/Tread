"""What drivers tell each other in their own words: a crash, a pothole, high water. A driver's claim, never something a camera saw, and it is always said that way.

A phone sends one only after its driver said it and said yes. Kept: what, where, which way, since when, until when, how many drivers. Never who. Phones ask for whole squares of map (about 11 km).
Who said it is turned into a code that changes with every start of the server and is only used so that one driver counts once. Everything is in memory and runs out by itself.
Only potholes, which stay for weeks, are also kept in the database Tread already has (DATABASE_URL), in one table of their own made on first use, without any code of a driver."""
import math
import os
import re
import secrets
import threading
import time

import drivers as D
import recording_rules

MIN = 60
LIFE = {"police": 34 * MIN, "crash": 55 * MIN, "object": 55 * MIN, "stalled": 34 * MIN, "animal": 21 * MIN, "water": 144 * MIN, "light": 144 * MIN, "closed": 233 * MIN, "works": 987 * MIN, "pothole": 34 * 86400}
HOME = {"US", "PR", "VI", "GU", "AS", "MP"}         # police: only inside these borders. Elsewhere such a warning can be against the law
LAST = {"pothole"}                                   # these outlive a restart
SAME, TURN = 233, 55                                 # meters and degrees: two reports of one thing
PHONE_HOUR, ADDRESS_HOUR, MOST = 21, 233, 3000
ID = re.compile(r"[0-9a-f]{12}")
_lock, _db_lock = threading.RLock(), threading.Lock()
_all = {}                                            # id -> report
_loaded = [False, 0.0]


class Abroad(ValueError):
    """Not something that may be passed on in that country."""


def _turn(a, b):
    if a is None or b is None:
        return 0
    d = abs(a - b) % 360
    return min(d, 360 - d)


def read(p):
    """(kind, lat, lon, way) or ValueError. Nothing else in the message is looked at."""
    try:
        kind, lat, lon, way = p["kind"], round(float(p["lat"]), 4), round(float(p["lon"]), 4), p.get("way")
        way = None if way is None else round(float(way)) % 360
    except (AttributeError, KeyError, TypeError, ValueError, OverflowError):
        raise ValueError("report")
    if not isinstance(kind, str) or kind not in LIFE or not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError("report")
    return kind, lat, lon, way


def _db(f):
    """Best effort, and never while a phone waits."""
    if not os.environ.get("DATABASE_URL"):
        return False
    try:
        import psycopg
        with _db_lock, psycopg.connect(os.environ["DATABASE_URL"], connect_timeout=3) as c:
            c.execute("CREATE TABLE IF NOT EXISTS road_reports (id text PRIMARY KEY, kind text NOT NULL, lat double precision NOT NULL, lon double precision NOT NULL, way integer, made double precision NOT NULL, till double precision NOT NULL, n integer NOT NULL)")
            f(c)
        return True
    except Exception as e:
        print("[reports] database: %s" % type(e).__name__)      # never its address
        return False


def _save(r, gone=False):
    if r["kind"] not in LAST:
        return
    row = (r["id"], r["kind"], r["lat"], r["lon"], r["way"], r["made"], r["till"], len(r["yes"]))
    threading.Thread(target=_db, daemon=True, args=(
        (lambda c: c.execute("DELETE FROM road_reports WHERE id=%s", (r["id"],))) if gone else
        (lambda c: c.execute("INSERT INTO road_reports (id,kind,lat,lon,way,made,till,n) VALUES (%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (id) DO UPDATE SET till=EXCLUDED.till, n=EXCLUDED.n", row)),)).start()


def _load(now):
    """What an earlier start of the server knew. Asked once; while the database is away, again after 10 minutes."""
    with _lock:
        if _loaded[0] or now < _loaded[1]:
            return
        _loaded[1] = now + 610

    def get(c):
        c.execute("DELETE FROM road_reports WHERE till < %s", (now,))
        rows = c.execute("SELECT id,kind,lat,lon,way,made,till,n FROM road_reports ORDER BY made DESC LIMIT %s", (MOST,)).fetchall()
        with _lock:
            for i, kind, lat, lon, way, made, till, n in rows:
                if kind in LIFE:
                    _all.setdefault(i, {"id": i, "kind": kind, "lat": lat, "lon": lon, "way": way, "made": made, "till": till, "yes": {"#%d" % k for k in range(max(1, min(9, n)))}, "no": set()})
    _loaded[0] = _db(get) or not os.environ.get("DATABASE_URL")


def _clean(now):
    for i in [i for i, r in _all.items() if r["till"] <= now]:
        del _all[i]
    while len(_all) > MOST:
        del _all[min(_all, key=lambda i: _all[i]["till"])]


def tell(p, phone="", address="", now=None):
    """-> the report's id. Close to one of the same kind, on the same side of the road: one more driver says so."""
    now = time.time() if now is None else now
    kind, lat, lon, way = read(p)
    if kind == "police" and recording_rules.look(lat, lon)["country"] not in HOME:
        raise Abroad("police")
    _load(now)
    with _lock:
        D._allow("r:a:" + address, ADDRESS_HOUR, now)
        who = D._code(phone, address)
        D._allow("r:" + who, PHONE_HOUR, now)
        _clean(now)
        near = [r for r in _all.values() if r["kind"] == kind and D._m((lat, lon), (r["lat"], r["lon"])) <= SAME and _turn(way, r["way"]) <= TURN]
        r = min(near, key=lambda r: D._m((lat, lon), (r["lat"], r["lon"])), default=None)
        if r is None:
            r = {"id": secrets.token_hex(6), "kind": kind, "lat": lat, "lon": lon, "way": way, "made": now, "yes": set(), "no": set()}
            _all[r["id"]] = r
        r["yes"].add(who); r["no"].discard(who); r["till"] = now + LIFE[kind]
        _save(r)
        return r["id"]


def still(p, phone="", address="", now=None):
    """Somebody just drove past it. Yes: it counts from now again. No: gone, but what several drivers said takes more than one no, and so does a pothole."""
    now = time.time() if now is None else now
    undo = isinstance(p, dict) and p.get("undo") is True      # he was misheard: his own word back, nobody else's
    if not isinstance(p, dict) or not isinstance(p.get("id"), str) or not ID.fullmatch(p["id"]) or type(p.get("here")) is not bool:
        raise ValueError("still")
    with _lock:
        D._allow("r:a:" + address, ADDRESS_HOUR, now)
        who = D._code(phone, address)
        D._allow("r:s:" + who, 3 * PHONE_HOUR, now)
        _clean(now)
        r = _all.get(p["id"])
        if not r:
            return
        if undo:
            r["yes"].discard(who)
            if not r["yes"]:
                del _all[r["id"]]
            return _save(r, not r["yes"])
        if p["here"]:
            r["yes"].add(who); r["no"].clear(); r["till"] = now + LIFE[r["kind"]]
            return _save(r)
        mine = r["yes"] == {who}
        r["yes"].discard(who); r["no"].add(who)
        if mine or len(r["no"]) >= max(2 if r["kind"] in LAST else 1, math.ceil(len(r["yes"]) / 2)):
            del _all[r["id"]]
            _save(r, True)


def around(tiles, phone="", address="", now=None):
    if not isinstance(tiles, list):
        raise ValueError("tiles")
    want = {t for t in tiles[:D.TILES] if isinstance(t, str) and D.TILE.fullmatch(t)}
    now = time.time() if now is None else now
    _load(now)
    me = D._code(phone, address)
    with _lock:
        _clean(now)
        near = [r for r in _all.values() if D._tile((r["lat"], r["lon"])) in want]
    near.sort(key=lambda r: -r["till"])
    return [{"id": r["id"], "kind": r["kind"], "lat": r["lat"], "lon": r["lon"], "way": r["way"], "n": min(9, len(r["yes"])), "ago": max(0, round((now - (r["till"] - LIFE[r["kind"]])) / 60)), "mine": me in r["yes"]} for r in near[:144]]
