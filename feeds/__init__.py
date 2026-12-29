"""What Trae could know: free public feeds, one small file each.

ADD A FEED: put a file in this folder. That is all, it is found by itself. It needs
    EVERY = 180                      seconds an answer is good for
    def load(): return [item, ...]   asks the source and gives back what a driver should hear. Nothing worth a word: []
and may have
    OLD = 900                        seconds the last answer still counts when the source is silent
    def sky(square): return item     instead of load(), for something the phone works out itself and only wants a yes for (sun.py)
    def along(stops): return [item]  instead of load(), for what depends on where the car is when. stops = [(square, minutes from now), ...] (rain.py)
    ALWAYS = item or [item, ...]                    instead of load(), for what only the phone knows (mine.py)
    def on(): return bool            False = off, for example while its key is missing
An item is a dict:
    id      its own name
    key     what it is about, the same when only the numbers change: said once in a trip
    say     {"en": "Flood warning{d}.", "de": ...}   {d} becomes ", 4 miles ahead". A language that is missing is shown, not said
    short   a few words for the trip card
    area    [[lat, lon], ...]        a shape on the map: said when the route goes through it
 or at      [lat, lon], with near (meters) and names (words): said when the trip ends there and the place is called that (capitals only: capitals count)
    risk    True: a danger. Said again just before it. Everything else has to share a small budget (index.html, newsNext).   low  True: only when there is nothing better to say
    until   when it ends (seconds), or None. Over before we get there: not said
    once    hours until this phone hears it again, 0 = every trip.   soon  meters: said only this close, else as soon as it is known
REMOVE A FEED: delete the file. One feed that fails or stays silent never stops another.

The phone sends whole squares of map (about 11 km), never a route and never a position. The sources are asked by this server, never by a phone. Nothing is stored or logged about a driver.
"""
import importlib
import json
import pkgutil
import re
import threading
import time
import urllib.request

AGENT = "Treadrive/1 (+https://www.treadrive.com; info@treadrive.com)"
AGAIN = 89                    # after no answer, leave a source alone this long
TILES = 35
TILE = re.compile(r"-?\d{1,3}\.\d,-?\d{1,3}\.\d")
MOST = 21                     # items one phone gets at once
LANGS = ("en", "de", "fr", "es", "zh")

_kept = {}                    # name -> [good until, items, when they answered]


def get(url, headers=None, wait=8, biggest=13_000_000):
    """The one way out. Bytes, or an error the caller does not need to catch."""
    r = urllib.request.Request(url, headers={"User-Agent": AGENT, **(headers or {})})
    with urllib.request.urlopen(r, timeout=wait) as a:
        body = a.read(biggest + 1)
    if len(body) > biggest:
        raise ValueError("too big")
    return body


def get_json(url, **k):
    return json.loads(get(url, **k))


def _good(i):
    """A feed may be wrong. The phone never sees an item that is not whole."""
    try:
        shape = i.get("area") or [i["at"]]
        return bool(i["id"] and i["key"] and i["short"] and all(-90 <= a <= 90 and -180 <= b <= 180 for a, b in shape) and all(isinstance(t, str) for t in i["say"].values()) and (i.get("area") or i["names"] and i["near"] > 0))
    except (KeyError, TypeError, ValueError, AttributeError):
        return False


# after get(), because the feeds use it
FEEDS = {m.name: importlib.import_module(__name__ + "." + m.name) for m in pkgutil.iter_modules(__path__) if m.name[0] != "_"}
_locks = {n: threading.Lock() for n in FEEDS}


def items(name):
    f = FEEDS[name]
    if not hasattr(f, "load") or not getattr(f, "on", lambda: True)():
        return []
    with _locks[name]:
        until, had, heard = _kept.get(name, (0, [], 0))
        now = time.time()
        if now < until:
            return had
        try:
            had = [i for i in f.load() if _good(i)]
            _kept[name] = (now + f.EVERY, had, now)
        except Exception as e:                       # silence is no news: it never means that all is well
            print("feeds: no answer for %s (%s)" % (name, type(e).__name__))
            had = had if now - heard < getattr(f, "OLD", 900) else []
            _kept[name] = (now + AGAIN, had, heard)
        return had


def _squares(tiles):
    if not isinstance(tiles, list):
        raise ValueError("tiles")
    return [tuple(map(float, t.split(","))) for t in dict.fromkeys(t for t in tiles[:TILES] if isinstance(t, str) and TILE.fullmatch(t))]


def _touches(i, squares):
    if i.get("area"):
        a, b = [p[0] for p in i["area"]], [p[1] for p in i["area"]]
        lo, hi, le, ri = min(a), max(a), min(b), max(b)
        return any(lo <= y + .1 and hi >= y and le <= x + .1 and ri >= x for y, x in squares)
    y, x = i["at"]
    r = i["near"] / 111195
    return any(s[0] - r <= y <= s[0] + .1 + r and s[1] - r * 1.6 <= x <= s[1] + .1 + r * 1.6 for s in squares)


def _always(f):
    a = getattr(f, "ALWAYS", [])
    return a if isinstance(a, list) else [a]


def ahead(tiles, sky=None, stops=None):
    """Everything known in these squares. sky = the one square where the phone sees the sun coming: is there a sun to see?"""
    squares, now = _squares(tiles), time.time()
    out = [i for n in FEEDS for i in items(n) if (not i.get("until") or i["until"] > now) and _touches(i, squares)] if squares else []
    out.sort(key=lambda i: not i.get("risk"))
    out = out[:MOST]
    if isinstance(sky, str) and TILE.fullmatch(sky):
        out += [i for i in (f.sky(sky) for f in FEEDS.values() if hasattr(f, "sky")) if i]
    if isinstance(stops, list):
        S = [(s[0], s[1]) for s in stops[:8] if isinstance(s, list) and len(s) == 2 and isinstance(s[0], str) and TILE.fullmatch(s[0]) and isinstance(s[1], int) and 0 <= s[1] <= 600]
        out += [i for f in FEEDS.values() if hasattr(f, "along") for i in f.along(S)] if S else []
    out += [i for f in FEEDS.values() for i in _always(f)] if squares else []
    return out


def find(name):
    """An item this server gave out itself, by its id. The voice only ever says these."""
    return next((i for k in list(_kept.values()) for i in k[1] if i["id"] == name), None) or next((i for f in FEEDS.values() for i in [getattr(f, "ITEM", None), *_always(f), *getattr(f, "ITEMS", {}).values()] if i and i["id"] == name), None)


def works():
    """For a look after a deploy: which feeds are on, how much they know, how long ago they answered."""
    now = time.time()
    return {n: {"on": bool(getattr(f, "on", lambda: True)()), "items": len(items(n)), "heard": round(now - _kept[n][2]) if n in _kept and _kept[n][2] else None} for n, f in FEEDS.items() if hasattr(f, "load")}
