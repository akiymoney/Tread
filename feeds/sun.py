"""The low sun in the driver's eyes. The phone works out sun and road by itself (feeds.js), so it is right in every country. From here comes only whether there is a sun to see:
the clouds over one square of map, from the Norwegian weather service (MET Norway, CC BY 4.0, the whole world, no key). No answer: he says nothing."""
import threading
import time
from collections import OrderedDict
from datetime import datetime

from . import get_json

GOOD, SILENT, SQUARES, HOUR = 1800, 300, 377, 610      # seconds an answer counts; after none; squares in memory; questions in an hour, all phones together
URL = "https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=%.2f&lon=%.2f"
CLEAR = 42                                             # percent of clouds. More than this and he keeps quiet
ITEM = {"id": "sun", "key": "sun", "risk": False, "once": 0, "soon": 3400, "short": "Low sun", "say": {
    "en": "Low sun in your eyes{d}, for about {n}.", "de": "Tief stehende Sonne von vorn{d}, etwa {n} lang.", "fr": "Soleil bas droit devant{d}, pendant environ {n}.", "es": "Sol bajo de frente{d}, durante unos {n}.", "zh": "{d}正前方有低角度阳光，大约{n}。"}}
_lock, _kept, _asked = threading.Lock(), OrderedDict(), []


def read(j, now):
    """Clouds in percent at this hour: the lower of now and next, a hole in the clouds is enough to be blinded."""
    near = [s for s in j["properties"]["timeseries"][:6] if -3600 < datetime.fromisoformat(s["time"].replace("Z", "+00:00")).timestamp() - now <= 3600]
    return round(min(s["data"]["instant"]["details"]["cloud_area_fraction"] for s in near))


def clouds(tile):
    now = time.time()
    with _lock:
        until, had = _kept.get(tile, (0, None))
        if now < until:
            return had
        while _asked and now - _asked[0] > 3600:
            _asked.pop(0)
        if len(_asked) >= HOUR:
            return None
        _asked.append(now)
    y, x = map(float, tile.split(","))
    try:
        got, good = read(get_json(URL % (y + .05, x + .05), wait=5), now), GOOD
    except Exception as e:
        print("feeds: no answer for sun (%s)" % type(e).__name__)
        got, good = None, SILENT
    with _lock:
        _kept[tile] = (now + good, got)
        while len(_kept) > SQUARES:
            _kept.popitem(last=False)
    return got


def sky(tile):
    c = clouds(tile)
    return ITEM if c is not None and c <= CLEAR else None
