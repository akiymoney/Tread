"""Which lane? The arrows painted before exits and turns, as people marked them in OpenStreetMap ("turn:lanes"), in every country where somebody did.
The phone sends the next turns of its trip. Asked outside is only a square of map (0.1 degree, about 11 km), from Private.coffee's public Overpass server, which also allows commercial use, without a key. So nobody there learns who drives where.
A square is asked once and kept for 55 days, in this server's memory and in one small table of its own, made on first use. Nothing about a phone, a trip or a turn is ever kept.
One question at a time, and after a "busy" or an error a long rest: that server closes its door to those who come straight back.
Nothing marked, or not sure that it is our road: silence. Never a guess."""
import gzip
import json
import math
import os
import threading
import time
import urllib.parse
import urllib.request
from collections import OrderedDict

URL = "https://overpass.private.coffee/api/interpreter"
AGENT = "Treadrive/1 (+https://www.treadrive.com; info@treadrive.com)"
MOST = 13                      # turns one phone may ask about at once
KEEP = 55 * 86400
DAY = 233                      # questions a day
REST, LONGEST = 610, 6 * 3600  # seconds of rest after no answer; twice as long each time
GAP = 3.4                      # seconds between two questions
ROOM, LINE = 34, 55            # squares in memory; squares that may wait
BIGGEST = 8_000_000
BACK, AHEAD, ASIDE, TURNED = 34, 8, 8, 34       # meters before, behind and beside the turn where the marked road must end; degrees it may differ
KNOWN = {"left", "slight_left", "sharp_left", "through", "right", "slight_right", "sharp_right", "reverse", "merge_to_left", "merge_to_right"}

_lock = threading.Lock()
_kept, _line = OrderedDict(), []                # square -> (until, pieces); squares that still have to be asked
_state = {"busy": False, "rest": 0.0, "fails": 0, "day": None, "n": 0}


def square(lat, lon):
    return "%.1f,%.1f" % (math.floor(lat * 10 + 1e-9) / 10, math.floor(lon * 10 + 1e-9) / 10)


# ---- what the map says -> what we keep: [lat, lon of the end, bearing there, lanes]
def _bearing(a, b):
    return math.degrees(math.atan2((b[1] - a[1]) * math.cos(math.radians(a[0])), b[0] - a[0])) % 360


def _meters(a, b):
    k = 111195
    return math.hypot((b[0] - a[0]) * k, (b[1] - a[1]) * k * math.cos(math.radians(a[0])))


def lanes(text, tags, way=""):
    """"||through;slight_right" -> ["", "", "through;slight_right"], without the lanes that are not for everybody. None: nothing to learn from it."""
    L = [";".join(w for w in (x.strip() for x in one.split(";")) if w in KNOWN) for one in str(text).split("|")]
    if not 2 <= len(L) <= 13:
        return None
    for name, closed in (("hov", ("designated",)), ("bus", ("designated",)), ("psv", ("designated",)), ("bicycle", ("designated",)), ("access", ("no", "private")), ("vehicle", ("no",)), ("motor_vehicle", ("no",))):
        v = tags.get(name + ":lanes" + way)
        v = str(v).split("|") if v else []
        if len(v) == len(L):
            L = [None if x.strip() in closed else one for one, x in zip(L, v)]
    L = [one for one in L if one is not None]
    return L if len(L) >= 2 and any(L) else None


def read(j):
    if not isinstance(j.get("elements"), list) or j.get("remark"):           # a remark: it gave up half way
        raise ValueError("no answer")
    out = []
    for w in j["elements"]:
        t, g = w.get("tags") or {}, [(p["lat"], p["lon"]) for p in w.get("geometry") or [] if p]
        if len(g) < 2:
            continue
        one = t.get("oneway") in ("yes", "1", "true") or t.get("highway") in ("motorway", "motorway_link") or t.get("junction") == "roundabout"
        for text, way, P in ((t.get("turn:lanes") if one and t.get("oneway") != "-1" else None, "", g), (t.get("turn:lanes:forward"), ":forward", g), (t.get("turn:lanes:backward"), ":backward", g[::-1])):
            L = lanes(text, t, way) if text else None
            if not L:
                continue
            i = len(P) - 2
            while i > 0 and _meters(P[i], P[-1]) < 13:                        # the direction of the last 13 meters, not of a tiny last piece
                i -= 1
            out.append([round(P[-1][0], 6), round(P[-1][1], 6), round(_bearing(P[i], P[-1])), L])
    return out


def match(pieces, lat, lon, toward):
    """The lanes of the road that ends at this turn and comes from where we come from, or None."""
    best, r = None, math.radians(toward)
    for p in pieces:
        if abs(p[0] - lat) > .0006 or abs((p[2] - toward + 540) % 360 - 180) > TURNED:
            continue
        y, x = (lat - p[0]) * 111195, (lon - p[1]) * 111195 * math.cos(math.radians(lat))
        on, off = y * math.cos(r) + x * math.sin(r), abs(x * math.cos(r) - y * math.sin(r))
        if -AHEAD <= on <= BACK and off <= ASIDE and (best is None or abs(on) + off < best[0]):
            best = (abs(on) + off, p[3])
    return best[1] if best else None


# ---- asking and keeping
def _db(what, *more):
    if not os.environ.get("DATABASE_URL"):
        return None
    try:
        import psycopg
        with psycopg.connect(os.environ["DATABASE_URL"], connect_timeout=3) as c:
            c.execute("CREATE TABLE IF NOT EXISTS turn_lanes (sq text PRIMARY KEY, until double precision NOT NULL, pieces bytea NOT NULL)")
            return c.execute(what, more).fetchone() if what.startswith("SELECT") else c.execute(what, more) and None
    except Exception as e:
        print("[lanes] book: %s" % type(e).__name__)
        return None


def _ask(sq):
    s, w = map(float, sq.split(","))
    box = "(%.1f,%.1f,%.1f,%.1f)" % (s, w, s + .1, w + .1)
    q = "[out:json][timeout:21];(" + "".join('way[highway]["turn:lanes%s"]%s;' % (x, box) for x in ("", ":forward", ":backward")) + ");out tags geom qt;"
    r = urllib.request.Request(URL, data=urllib.parse.urlencode({"data": q}).encode(), headers={"User-Agent": AGENT, "Accept-Encoding": "gzip"})
    with urllib.request.urlopen(r, timeout=34) as a:
        b = a.read(BIGGEST + 1)
        if a.headers.get("Content-Encoding") == "gzip":
            b = gzip.decompress(b)
    if len(b) > BIGGEST:
        raise ValueError("too big")
    return read(json.loads(b))


def _put(sq, until, pieces):
    with _lock:
        _kept[sq] = (until, pieces)
        _kept.move_to_end(sq)
        while len(_kept) > ROOM:
            _kept.popitem(last=False)


def _one(sq):
    """Fills one square. False: that is enough for now."""
    now, old = time.time(), None
    had = _db("SELECT until, pieces FROM turn_lanes WHERE sq=%s", sq)
    if had:
        try:
            old = json.loads(gzip.decompress(bytes(had[1])))
            if had[0] > now:
                _put(sq, had[0], old)
                return True
        except (OSError, ValueError, EOFError):
            old = None
    day = time.strftime("%Y-%m-%d", time.gmtime())
    if _state["day"] != day:
        _state.update(day=day, n=0)
    if now < _state["rest"] or _state["n"] >= DAY:
        if old is not None:                                   # old arrows are better than none: roads are rarely painted anew
            _put(sq, now + REST, old)
        return old is not None
    _state["n"] += 1
    try:
        pieces = _ask(sq)
    except Exception as e:
        _state["fails"] += 1
        _state["rest"] = time.time() + min(LONGEST, REST * 2 ** (_state["fails"] - 1))
        print("[lanes] no answer: %s" % (getattr(e, "code", "") or type(e).__name__))
        if old is not None:
            _put(sq, now + REST, old)
        return False
    _state["fails"] = 0
    _put(sq, now + KEEP, pieces)
    _db("INSERT INTO turn_lanes (sq, until, pieces) VALUES (%s,%s,%s) ON CONFLICT (sq) DO UPDATE SET until=EXCLUDED.until, pieces=EXCLUDED.pieces", sq, now + KEEP, gzip.compress(json.dumps(pieces, separators=(",", ":")).encode()))
    time.sleep(GAP)
    return True


def _work():
    while True:
        with _lock:
            if not _line:
                _state["busy"] = False
                return
            sq = _line.pop(0)
        try:
            _one(sq)
        except Exception as e:
            print("[lanes] %s" % type(e).__name__)


def _pieces(sq, now):
    """What is known about a square, or None: then it is on its way."""
    with _lock:
        had = _kept.get(sq)
        if had:
            _kept.move_to_end(sq)
            if had[0] > now:
                return had[1]
        if sq not in _line and len(_line) < LINE:
            _line.append(sq)
        if not _state["busy"] and _line:
            _state["busy"] = True
            threading.Thread(target=_work, daemon=True).start()
        return had[1] if had else None


def ahead(turns):
    """turns: [[lat, lon, the way we come], ...] -> for each the lanes, 0 when nothing is marked there, null when we do not know yet."""
    if not isinstance(turns, list) or len(turns) > MOST:
        raise ValueError("turns")
    T = []
    for t in turns:
        if not (isinstance(t, list) and len(t) == 3 and all(type(v) in (int, float) and math.isfinite(v) for v in t) and abs(t[0]) <= 85 and abs(t[1]) <= 180):
            raise ValueError("turns")
        T.append(t)
    now, out, seen = time.time(), [], {}
    for lat, lon, toward in T:
        sq = square(lat, lon)
        if sq not in seen:
            seen[sq] = _pieces(sq, now)
        out.append(None if seen[sq] is None else match(seen[sq], lat, lon, toward) or 0)
    return out


def works():
    """Downtown Houston, for a check after a deploy: how many roads there have arrows. null: not asked yet, or no answer."""
    p = _pieces("29.7,-95.4", time.time())
    return {"houston": None if p is None else len(p), "today": _state["n"], "day": DAY, "resting": time.time() < _state["rest"]}
