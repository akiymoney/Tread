"""Trae's book: what the live feeds (feeds/) know, for a question typed to him. know.js on the phone turns it into a sentence.
Every number comes from the source itself, never from an AI. No answer from a source is said as that: "I can't reach it", never "all is well".
The phone sends squares of map (about 11 km), as for a trip. Nothing is stored or logged."""
import math
import time

import directions as D
import feeds
from feeds import _met, airports, rain

EACH, STOPS, FAR, ROAD = 144, 13, 700, 233            # questions an hour from one address; points along a trip; minutes ahead at most; squares of road (about 1,400 miles)


def _sky(s):
    return "clear" if s.startswith(("clearsky", "fair")) else "partly cloudy" if s.startswith("partly") else "cloudy"


def _heard(name):
    """Did this source really answer, not too long ago?"""
    had = feeds.items(name)
    t = feeds._kept.get(name, (0, [], 0))[2]
    return had, bool(t) and time.time() - t < getattr(feeds.FEEDS[name], "OLD", 900)


def _stops(p):
    out = []
    for s in (p.get("stops") or [])[:STOPS]:
        if not (isinstance(s, list) and len(s) == 2 and isinstance(s[0], str) and feeds.TILE.fullmatch(s[0]) and type(s[1]) is int and 0 <= s[1] <= FAR):
            raise ValueError("stops")
        y, x = map(float, s[0].split(","))
        if abs(y) > 90 or abs(x) > 180:
            raise ValueError("stops")
        out.append((s[0], s[1]))
    return out


def look(p, address=""):
    if not isinstance(p, dict) or p.get("about") not in ("weather", "trip", "warnings", "airports"):
        raise ValueError("about")
    about = p["about"]
    S = _stops(p) if about in ("weather", "trip") else []
    if about in ("weather", "trip") and not S:
        raise ValueError("stops")
    D.allow("k:" + address, EACH)
    if about == "weather":                            # one place, the next nine days: [start, degrees C, what, sky, wind m/s, mm, hours it stands for]
        rows = _met.long(S[0][0])
        return {"rows": rows and [[r[0], r[2], rain.kind([r[0], r[1], r[2], r[3] if r[6] == 1 else r[3] / 2, r[4]]), _sky(r[4]), r[5], r[3], r[6]] for r in rows]}
    if about == "trip":                               # where the car will be when
        now = time.time()
        got = list(rain._pool.map(lambda s: _met.at(s[0], now + s[1] * 60), S))
        return {"rows": [h and [h[0], h[2], rain.kind(h), _sky(h[4])] for h in got]}
    if about == "warnings":
        tiles = p.get("tiles")
        if not isinstance(tiles, list):
            raise ValueError("tiles")
        squares = [q for n in range(0, min(len(tiles), ROAD), feeds.TILES) for q in feeds._squares(tiles[n:n + feeds.TILES])]
        had, ok = _heard("weather")
        return {"ok": ok, "items": [{k: i[k] for k in ("id", "key", "say", "short", "area", "until", "risk")} for i in had if (not i["until"] or i["until"] > time.time()) and feeds._touches(i, squares)][:feeds.MOST]}
    had, ok = _heard("airports")
    late = {i["id"].split("-")[1]: i["say"]["en"] for i in had}
    return {"ok": ok, "ports": [[c, n, la, lo, late.get(c, "")] for c, (n, la, lo) in airports.AIRPORTS.items()]}
