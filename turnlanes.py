"""Which lane? The arrows painted before exits and turns, as people marked them in OpenStreetMap ("turn:lanes"), in every country where somebody did.
The lane book: once a month GitHub's computers read the open map and keep only these arrows (lanebook.py, .github/workflows/lanes.yml), in squares of half a degree, on a shelf of our own on Cloudflare (worker/lanes.js). This server fetches a square when a trip needs it and keeps it in memory.
The phone sends the next turns of its trip. They are looked up here and forgotten: nobody outside learns who drives where.
Nothing marked, or not sure that it is our road: silence. Never a guess."""
import gzip
import json
import math
import threading
import time
import urllib.request
from collections import OrderedDict

BOOK = "https://treadrive-lanes.aakiymolabs.workers.dev/"
MOST = 13                      # turns one phone may ask about at once
GOOD, REST = 21600, 89         # seconds: how long the list of squares is good; and quiet after no answer
ROOM = 13                      # squares in memory
WAIT, BIGGEST = 5, 8_000_000
BACK, AHEAD, ASIDE, TURNED = 34, 8, 8, 34       # meters before, behind and beside the turn where the marked road must end; degrees it may differ
KNOWN = {"left", "slight_left", "sharp_left", "through", "right", "slight_right", "sharp_right", "reverse", "merge_to_left", "merge_to_right"}

_lock = threading.Lock()
_kept = OrderedDict()                           # square -> its pieces
_list = {"cells": None, "built": "", "till": 0.0}
_rest = [0.0]


def square(lat, lon):
    return "%.1f_%.1f" % (math.floor(lat * 2 + 1e-9) / 2, math.floor(lon * 2 + 1e-9) / 2)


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


def pieces(t, g):
    """One road of the map, its tags and its points [(lat, lon), ...] -> one piece for each direction that has arrows."""
    out = []
    if len(g) < 2:
        return out
    one = t.get("oneway") in ("yes", "1", "true") or t.get("highway") in ("motorway", "motorway_link") or t.get("junction") == "roundabout"
    for text, way, P in ((t.get("turn:lanes") if one and t.get("oneway") != "-1" else None, "", g), (t.get("turn:lanes:forward"), ":forward", g), (t.get("turn:lanes:backward"), ":backward", g[::-1])):
        L = lanes(text, t, way) if text else None
        if not L:
            continue
        i = len(P) - 2
        while i > 0 and _meters(P[i], P[-1]) < 13:                            # the direction of the last 13 meters, not of a tiny last piece
            i -= 1
        out.append([round(P[-1][0], 5), round(P[-1][1], 5), round(_bearing(P[i], P[-1])), L])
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


# ---- the book
def _get(name):
    r = urllib.request.Request(BOOK + name, headers={"User-Agent": "Treadrive/1 (+https://www.treadrive.com)"})
    with urllib.request.urlopen(r, timeout=WAIT) as a:
        b = a.read(BIGGEST + 1)
    if len(b) > BIGGEST:
        raise ValueError("too big")
    return json.loads(gzip.decompress(b) if name.endswith(".gz") else b)


def _pieces(sq):
    """The pieces of a square, [] when nobody marked anything there, or None: the book does not answer."""
    now = time.time()
    with _lock:
        if sq in _kept:
            _kept.move_to_end(sq)
            return _kept[sq]
        if now < _rest[0]:
            return None
        try:
            if now >= _list["till"]:
                j = _get("index.json")
                if j["built"] != _list["built"]:
                    _kept.clear()
                _list.update(cells=j["cells"], built=j["built"], till=now + (GOOD if j["cells"] else 610))
            got = [p for part in _list["cells"].get(sq, ()) for p in _get("%s/%s.json.gz" % (part, sq))]
        except Exception as e:
            _rest[0] = time.time() + REST
            print("[lanes] no answer: %s" % (getattr(e, "code", "") or type(e).__name__))
            return None
        _kept[sq] = got
        while len(_kept) > ROOM:
            _kept.popitem(last=False)
        return got


def ahead(turns):
    """turns: [[lat, lon, the way we come], ...] -> for each the lanes, 0 when nothing is marked there, null when the book does not answer."""
    if not isinstance(turns, list) or len(turns) > MOST:
        raise ValueError("turns")
    for t in turns:
        if not (isinstance(t, list) and len(t) == 3 and all(type(v) in (int, float) and math.isfinite(v) for v in t) and abs(t[0]) <= 85 and abs(t[1]) <= 180):
            raise ValueError("turns")
    out = []
    for lat, lon, toward in turns:
        p = _pieces(square(lat, lon))
        out.append(None if p is None else match(p, lat, lon, toward) or 0)
    return out


def works():
    """Houston, for a check after a deploy: how many roads there have arrows. null: no answer."""
    p = _pieces("29.5_-95.5")
    return {"houston": None if p is None else len(p), "squares": len(_list["cells"] or ()), "built": _list["built"]}
