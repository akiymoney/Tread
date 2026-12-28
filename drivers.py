"""Treadrive phones tell each other where the road is slow.

A phone sends a stretch of about a kilometer it has just driven much slower than it should have, or one that is flowing again. It asks for whole squares of
map (about 11 km), never for a route. Everything lives in this server's memory only, for 21 minutes, and is never written down or logged. Who sent it is
turned into a code that changes with every start of the server, is only used to count drivers, and never leaves here.
"""
import hashlib
import math
import os
import re
import threading
import time
from collections import OrderedDict, deque

KEEP = 21 * 60                # seconds a report counts
PHONE_HOUR = 55               # stretches one phone may tell about in an hour
ADDRESS_HOUR = 610
MOST = 8000                   # stretches in memory
TILES = 34                    # squares one question may ask for
TILE = re.compile(r"-?\d{1,3}\.\d,-?\d{1,3}\.\d")
SAME = 144                    # meters: two reports that begin this close and run the same way are about the same stretch

_lock = threading.Lock()
_salt = os.urandom(16)
_said = deque(maxlen=MOST)    # (when, who, line, minutes late)
_hits = OrderedDict()


class Slow(Exception):
    pass


def _code(phone, address):
    return hashlib.sha256(_salt + (phone or address or "?").encode()).hexdigest()[:13]


def _allow(key, most, now):
    t = _hits.setdefault(key, deque())
    _hits.move_to_end(key)
    while t and now - t[0] > 3600:
        t.popleft()
    if len(t) >= most:
        raise Slow()
    t.append(now)
    while len(_hits) > 5000:
        _hits.popitem(last=False)


def _m(a, b):
    k = math.radians(1) * 6371000
    return math.hypot((b[0] - a[0]) * k, (b[1] - a[1]) * k * math.cos(math.radians(a[0])))


def _way(line):
    a, b = line[0], line[-1]
    return math.degrees(math.atan2((b[1] - a[1]) * math.cos(math.radians(a[0])), b[0] - a[0])) % 360


def read(p):
    """(line, minutes late) or ValueError. Nothing else in the message is looked at."""
    try:
        line = [[round(float(a), 4), round(float(b), 4)] for a, b in p["line"]]
        late = float(p["late"])
    except (KeyError, TypeError, ValueError):
        raise ValueError("report")
    if not 2 <= len(line) <= 13 or not 0 <= late <= 34 or any(not (-90 <= a <= 90 and -180 <= b <= 180) for a, b in line):
        raise ValueError("report")
    if not 377 <= sum(_m(a, b) for a, b in zip(line, line[1:])) <= 2584:
        raise ValueError("report")
    return line, late


def tell(p, phone="", address="", now=None):
    now = time.time() if now is None else now
    line, late = read(p)
    with _lock:
        _allow("a:" + address, ADDRESS_HOUR, now)
        who = _code(phone, address)
        _allow(who, PHONE_HOUR, now)
        _said.append((now, who, line, late))


def _tile(p):
    return "%.1f,%.1f" % (math.floor(p[0] * 10 + 1e-9) / 10, math.floor(p[1] * 10 + 1e-9) / 10)


def ahead(tiles, phone="", address="", now=None):
    """What drivers told us in these squares: stretches that are slow right now. One driver saying that it flows again ends it."""
    if not isinstance(tiles, list):
        raise ValueError("tiles")
    want = {t for t in tiles[:TILES] if isinstance(t, str) and TILE.fullmatch(t)}
    now = time.time() if now is None else now
    me = {_code(phone, address)}
    with _lock:
        while _said and now - _said[0][0] > KEEP:
            _said.popleft()
        near = [r for r in _said if _tile(r[2][0]) in want or _tile(r[2][-1]) in want]
    out = []
    for when, who, line, late in reversed(near):              # newest first
        for o in out:
            turn = abs(_way(line) - o["way"]) % 360
            if _m(line[0], o["line"][0]) <= SAME and min(turn, 360 - turn) <= 34:
                if not o["shut"]:
                    if late <= 0:
                        o["shut"] = True                          # it was flowing before that: older reports are another story
                    elif who not in o["who"]:
                        o["who"].add(who); o["late"].append(late)
                break
        else:
            out.append({"line": line, "way": _way(line), "who": {who}, "late": [late], "shut": late <= 0})
    return [{"what": "drivers" if len(o["who"]) > 1 else "one", "line": o["line"], "min": round(sorted(o["late"])[len(o["late"]) // 2], 1), "n": min(9, len(o["who"]))}
            for o in out if o["late"][0] > 0 and o["who"] != me][:233]      # nobody is told about his own jam
