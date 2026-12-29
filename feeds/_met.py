"""The forecast for one square of map, hour by hour, from the Norwegian weather service (MET Norway, CC BY 4.0, the whole world, no key).
Used by sun.py and rain.py, asked once for both. Files that begin with _ are helpers, not feeds."""
import threading
import time
from collections import OrderedDict
from datetime import datetime

from . import get_json

GOOD, SILENT, SQUARES, HOUR = 1800, 300, 987, 1597     # seconds an answer counts; after none; squares in memory; questions in an hour, all phones together
URL = "https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=%.2f&lon=%.2f"
_lock, _kept, _asked = threading.Lock(), OrderedDict(), []


def read(j):
    """[[start of the hour, clouds in percent, degrees C, mm in that hour, what it is], ...]"""
    out = []
    for s in j["properties"]["timeseries"][:13]:
        d = s["data"]
        if "next_1_hours" in d:
            i, n = d["instant"]["details"], d["next_1_hours"]
            out.append([datetime.fromisoformat(s["time"].replace("Z", "+00:00")).timestamp(), i["cloud_area_fraction"], i["air_temperature"], n["details"].get("precipitation_amount", 0), n["summary"]["symbol_code"]])
    return out


def hours(square):
    """The next hours over this square, or None. No answer is no news."""
    now = time.time()
    with _lock:
        until, had = _kept.get(square, (0, None))
        if now < until:
            return had
        while _asked and now - _asked[0] > 3600:
            _asked.pop(0)
        if len(_asked) >= HOUR:
            return None
        _asked.append(now)
    y, x = map(float, square.split(","))
    try:
        got, good = read(get_json(URL % (y + .05, x + .05), wait=5)) or None, GOOD
    except Exception as e:
        print("feeds: no forecast (%s)" % type(e).__name__)
        got, good = None, SILENT
    with _lock:
        _kept[square] = (now + good, got)
        while len(_kept) > SQUARES:
            _kept.popitem(last=False)
    return got


def at(square, when):
    """The hour that holds this moment, or None."""
    return next((h for h in hours(square) or [] if h[0] <= when < h[0] + 3600), None)
