"""Live traffic and closed roads from TomTom, in the many countries it covers. Off without its key: TOMTOM_KEY in Render's settings. The owner can also switch it off on /admin, without a deploy.

The phone names the squares of map ahead of it (zoom 12, about 8 km wide), never its route or a place, and finds out for itself what lies on its own road (traffic.js).
Asked are the incident tiles, because 200,000 of them a month are free and only 2,500 of the written lists. A tile is kept for a moment, so ten phones in one town are one question. In memory only.
The key is used here and nowhere else: never in the page, an answer or a log.
"""
import math
import os
import re
import struct
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = "https://api.tomtom.com/traffic/map/4/tile/incidents/"
CELL = re.compile(r"12/(\d{1,4})/(\d{1,4})")
MOST = 21                     # squares one phone may ask about at once
DAY = 5500                    # tiles a day: 200,000 a month with some air
KEEP, AGAIN, REST = 144, 55, 3600      # seconds an answer is good; after no answer; after TomTom said no to the key
ROOM = 610                    # tiles in memory
WAIT, BIGGEST, POINTS = 5, 1_500_000, 34
JAM = 3                       # minutes: less is not worth a word
WHAT = {1: "crash", 6: "jam", 7: "lane", 8: "closed", 9: "works", 11: "water", 14: "breakdown"}      # fog, rain, ice and wind come from the weather feeds
RANK = (8, 1, 11, 14, 9, 7, 6)         # several at one spot: the one that matters most
FRESH = 610                   # seconds the switch is remembered. Longer than a moment, so the database may sleep

_lock = threading.Lock()
_pool = ThreadPoolExecutor(max_workers=8)
_kept, _busy = {}, {}         # cell -> (good until, pieces) ; cell -> lock
_day, _rest = [None, 0], [0.0]
_switch = {"on": None, "till": 0.0}


def key():
    return os.environ.get("TOMTOM_KEY", "").strip()


# ---- the switch
def _db():
    import sponsors
    return sponsors._open()


def switched():
    """What the owner chose. Nobody ever touched it: on. The database has never answered: off, because off was maybe chosen for a reason."""
    now = time.time()
    if now < _switch["till"]:
        return _switch["on"]
    if not os.environ.get("DATABASE_URL", ""):
        _switch.update(on=True, till=now + FRESH)
        return True
    try:
        with _db() as c:
            there = c.execute("SELECT to_regclass('public.switches') AS t").fetchone()["t"]
            row = c.execute("SELECT is_on FROM switches WHERE name='tomtom'").fetchone() if there else None
        _switch.update(on=row["is_on"] if row else True, till=now + FRESH)
    except Exception as e:
        print("[tomtom] switch: %s" % type(e).__name__)
        _switch.update(on=bool(_switch["on"]), till=now + AGAIN)
    return _switch["on"]


def switch(to):
    if not isinstance(to, bool):
        raise ValueError("on or off")
    with _db() as c:
        c.execute("CREATE TABLE IF NOT EXISTS switches (name text PRIMARY KEY, is_on boolean NOT NULL)")
        c.execute("INSERT INTO switches (name,is_on) VALUES ('tomtom',%s) ON CONFLICT (name) DO UPDATE SET is_on=EXCLUDED.is_on", (to,))
    _switch.update(on=to, till=time.time() + FRESH)
    if not to:
        with _lock:
            _kept.clear()
    return state()


def on():
    return bool(key()) and bool(switched())


def state():
    return {"key": bool(key()), "on": bool(switched()), "today": _day[1] if _day[0] == time.strftime("%Y-%m-%d", time.gmtime()) else 0, "day": DAY, "refused": time.time() < _rest[0]}


# ---- a vector tile, read by hand: a handful of fields, no library
def _num(b, i):
    n = s = 0
    while True:
        x = b[i]
        n |= (x & 127) << s
        i, s = i + 1, s + 7
        if x < 128:
            return n, i
        if s > 63:
            raise ValueError("number")


def _fields(b):
    i = 0
    while i < len(b):
        k, i = _num(b, i)
        t = k & 7
        if t == 0:
            v, i = _num(b, i)
        elif t == 2:
            n, i = _num(b, i)
            if i + n > len(b):
                raise ValueError("cut off")
            v, i = b[i:i + n], i + n
        elif t in (1, 5):
            n = 8 if t == 1 else 4
            v, i = b[i:i + n], i + n
        else:
            raise ValueError("field")
        yield k >> 3, v


def _value(b):
    for f, v in _fields(b):
        if f == 1:
            return v.decode("utf-8", "replace")
        if f in (2, 3):
            return struct.unpack("<f" if f == 2 else "<d", v)[0]
        if f == 6:
            return (v >> 1) ^ -(v & 1)
        if f == 4:
            return v - (1 << 64) if v >> 63 else v
        return bool(v) if f == 7 else v
    return None


def _nums(b):
    i, out = 0, []
    while i < len(b):
        n, i = _num(b, i)
        out.append(n)
    return out


def _lines(g):
    """The drawing commands of a line: move, then draw."""
    i, x, y, out = 0, 0, 0, []
    while i < len(g):
        c, n = g[i] & 7, g[i] >> 3
        i += 1
        if c == 7:
            continue
        for _ in range(n):
            x, y, i = x + ((g[i] >> 1) ^ -(g[i] & 1)), y + ((g[i + 1] >> 1) ^ -(g[i + 1] & 1)), i + 2
            if c == 1:
                out.append([(x, y)])
            else:
                out[-1].append((x, y))
    return [p for p in out if len(p) > 1]


def _inside(line, e):
    """Only what lies in the tile itself: its edges overlap the neighbors, and nothing may count twice."""
    out, now = [], []
    for (ax, ay), (bx, by) in zip(line, line[1:]):
        t0, t1, dx, dy = 0.0, 1.0, bx - ax, by - ay
        for p, q in ((-dx, ax), (dx, e - ax), (-dy, ay), (dy, e - ay)):
            if p == 0:
                if q < 0:
                    t0, t1 = 1.0, 0.0
            elif p < 0:
                t0 = max(t0, q / p)
            else:
                t1 = min(t1, q / p)
        if t0 >= t1:
            if now:
                out.append(now)
            now = []
            continue
        a, b = (ax + t0 * dx, ay + t0 * dy), (ax + t1 * dx, ay + t1 * dy)
        if now and now[-1] != a:
            out.append(now)
            now = []
        now = (now or [a]) + [b]
    if now:
        out.append(now)
    return out


def _meters(p):
    k = math.cos(math.radians(p[0][0]))
    return sum(111195 * math.hypot(b[0] - a[0], (b[1] - a[1]) * k) for a, b in zip(p, p[1:]))


def read(tile, cx, cy):
    """The lines in one tile: [{id, what, late (seconds), line [[lat, lon]], m}]"""
    out, n = [], 4096
    for f, layer in _fields(tile):
        if f != 3:
            continue
        name, keys, values, feats, extent = "", [], [], [], 4096
        for g, v in _fields(layer):
            if g == 1:
                name = v.decode("utf-8", "replace")
            elif g == 2:
                feats.append(v)
            elif g == 3:
                keys.append(v.decode("utf-8", "replace"))
            elif g == 4:
                values.append(_value(v))
            elif g == 5:
                extent = v
        if "flow" not in name.lower():
            continue
        for ft in feats:
            tags, geo, kind = {}, [], 0
            for g, v in _fields(ft):
                if g == 2:
                    t = _nums(v)
                    tags = {keys[a]: values[b] for a, b in zip(t[::2], t[1::2])}
                elif g == 3:
                    kind = v
                elif g == 4:
                    geo = _nums(v)
            if kind != 2:
                continue
            icons = [v for k, v in tags.items() if k.startswith("icon_category") and isinstance(v, int)]
            icon = next((r for r in RANK if r in icons), None)
            late = tags.get("delay") if isinstance(tags.get("delay"), (int, float)) else 0
            if icon is None and late <= 0:
                continue
            for part in _lines(geo):
                for p in _inside(part, extent):
                    line = [[math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (cy + y / extent) / n)))), (cx + x / extent) / n * 360 - 180] for x, y in p]
                    m = _meters(line)
                    if m >= 5:
                        out.append({"id": str(tags.get("id") or ""), "what": WHAT.get(icon, "jam"), "late": max(0, late), "line": line, "m": m})
    return out


# ---- asking
def _get(cell):
    url = BASE + cell + ".pbf?key=" + key() + "&t=-1&tags=%5Bid,icon_category,delay,magnitude%5D"      # the address holds the key: never in an error or a log
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Treadrive/1"}), timeout=WAIT) as r:
            return r.read(BIGGEST)
    except urllib.error.HTTPError as e:
        status = e.code
    except Exception:
        status = 0
    if status in (401, 403, 429):
        _rest[0] = time.time() + (REST if status != 429 else AGAIN * 5)
    print("[tomtom] no answer (%s)" % (status or "no connection"))
    raise OSError("tomtom")


def _spend():
    today = time.strftime("%Y-%m-%d", time.gmtime())
    with _lock:
        if _day[0] != today:
            _day[:] = [today, 0]
        if _day[1] >= DAY:
            return False
        _day[1] += 1
        return True


def _one(cell):
    """The pieces in one square, or None when nobody knows. None is never "all clear"."""
    with _lock:
        one = _busy.setdefault(cell, threading.Lock())
    with one:
        now = time.time()
        until, had = _kept.get(cell, (0, None))
        if now < until:
            return had
        got = None
        if now >= _rest[0] and _spend():
            try:
                got = read(_get(cell), *[int(x) for x in CELL.fullmatch(cell).groups()])
            except OSError:
                pass
            except Exception as e:
                print("[tomtom] a tile could not be read (%s)" % type(e).__name__)
        with _lock:
            _kept[cell] = (now + (KEEP if got is not None else AGAIN), got)
            if len(_kept) > ROOM:
                for k in sorted(_kept, key=lambda k: _kept[k][0])[:ROOM // 5]:
                    _kept.pop(k, None)
                    _busy.pop(k, None)
        return got


def _thin(line):
    step = max(1, (len(line) - 1) / (POINTS - 1))
    at = sorted({min(len(line) - 1, round(i * step)) for i in range(min(len(line), POINTS))} | {len(line) - 1})
    return [[round(line[i][0], 5), round(line[i][1], 5)] for i in at]


def ahead(cells):
    """What is reported in these squares. An incident in several pieces shares its delay among them by length, so the phone can simply add up what is on its road. None: nobody knows."""
    if not isinstance(cells, list):
        raise ValueError("cells")
    want = [c for c in dict.fromkeys(c for c in cells if isinstance(c, str)) if (m := CELL.fullmatch(c)) and max(int(m[1]), int(m[2])) < 4096][:MOST]
    if not on() or not want:
        return None
    got = [x for x in _pool.map(_one, want) if x is not None]
    if not got:
        return None
    pieces, whole = [p for x in got for p in x], {}
    for p in pieces:
        whole[p["id"]] = whole.get(p["id"], 0) + p["m"]
    out = []
    for p in pieces:
        late = p["late"] / 60
        what = "jam" if p["what"] in ("works", "lane") and late >= JAM else p["what"]
        if what == "jam" and late < JAM:
            continue
        out.append({"what": what, "min": 0 if what == "closed" else round(min(late, 240) * (p["m"] / whole[p["id"]] if p["id"] else 1), 2), "line": _thin(p["line"]), "t": 1, **({"works": 1} if p["what"] in ("works", "lane") else {})})
    return out
