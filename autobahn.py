"""Live traffic on German motorways, from the public feed of Autobahn GmbH (verkehr.autobahn.de). No key, no account.

The phone sends only the names of the motorways on its route (A3, A67), never a place. It gets back what is reported on them
and finds out for itself what lies ahead (traffic.js). Each motorway is asked for once in a while, however many phones want it.
"""
import json
import re
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

BASE = "https://verkehr.autobahn.de/o/autobahn/%s/services/warning"
ROAD = re.compile(r"A[1-9]\d{0,2}")
MOST = 8                      # motorways one phone may ask about at once
KEEP = 144                    # seconds an answer is good for
AGAIN = 55                    # after no answer, leave them alone this long
OLD = 610                     # and what we knew still counts this long when they do not answer
WAIT = 5
BIGGEST = 3_000_000
JAM = 3                       # minutes: less is not worth a word
NEW = 6 * 3600                # a danger older than this is a sign at the side of the road, not news
POINTS = 34                   # enough of the shape to know where it is and which way it runs
SAYS = (("wrongway", "falschfahrer"), ("crash", "unfall"), ("people", "personen auf|person auf|fußgänger|kinder auf|tiere auf|tier auf"),
        ("object", "gegenst|reifenteile|hindernis|ladung auf"), ("breakdown", "defekt|liegengeblieben|liegen geblieben|panne"))

_lock = threading.Lock()
_kept = {}                    # road -> (good until, list, when they told us)
_busy = {}                    # road -> lock, so ten phones asking at once are one question
_pool = ThreadPoolExecutor(max_workers=8)


def _get(road):
    r = urllib.request.Request(BASE % road, headers={"User-Agent": "Treadrive/1 (+https://www.treadrive.com)", "Accept": "application/json"})
    with urllib.request.urlopen(r, timeout=WAIT) as a:
        return json.loads(a.read(BIGGEST))


def _thin(line):
    step = max(1, (len(line) - 1) / (POINTS - 1))
    got = [line[round(i * step)] for i in range(min(len(line), POINTS)) if round(i * step) < len(line)]
    if got[-1] != line[-1]:
        got.append(line[-1])
    return [[round(float(p[1]), 5), round(float(p[0]), 5)] for p in got]


def read(w, road, now=None):
    """One report as the phone needs it, or None when it is nothing for a driver to hear."""
    now = time.time() if now is None else now
    try:
        line = w["geometry"]["coordinates"]
        if w["geometry"]["type"] != "LineString" or len(line) < 2 or w.get("future"):
            return None
        out = {"road": road, "id": str(w.get("identifier", "")).split("--")[0][:55], "line": _thin(line)}
        late = int(float(w.get("delayTimeValue") or 0))
        if late >= JAM:
            return {**out, "what": "jam", "min": min(late, 240)}
        text = " ".join(str(x) for x in w.get("description") or []).lower()
        if str(w.get("isBlocked")).lower() == "true":
            return {**out, "what": "closed", "min": 0}
        if now - datetime.fromisoformat(str(w["startTimestamp"]).replace("Z", "+00:00")).timestamp() > NEW:
            return None
        for what, words in SAYS:
            if re.search(words, text):
                return {**out, "what": what, "min": 0}
    except (KeyError, TypeError, ValueError, IndexError, AttributeError):
        pass
    return None


def _one(road):
    with _lock:
        one = _busy.setdefault(road, threading.Lock())
    with one:
        until, had, told = _kept.get(road, (0, [], 0))
        if time.time() < until:
            return had
        try:
            got = [r for r in (read(w, road) for w in _get(road).get("warning") or []) if r]
            _kept[road] = (time.time() + KEEP, got, time.time())
            return got
        except Exception as e:                       # no answer is no news: never say that the road is clear
            print("autobahn: no answer for %s (%s)" % (road, type(e).__name__))
            had = had if time.time() - told < OLD else []
            _kept[road] = (time.time() + AGAIN, had, told)
            return had


def heard(road):
    return time.time() - _kept.get(road, (0, [], 0))[2] < OLD


def ahead(roads):
    if not isinstance(roads, list):
        raise ValueError("roads")
    want = list(dict.fromkeys(r for r in roads if isinstance(r, str) and ROAD.fullmatch(r)))[:MOST]
    return [w for got in _pool.map(_one, want) for w in got]
