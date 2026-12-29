"""Weather that changes on the way: rain, heavy rain, thunder, snow, ice or fog where the car will be, at the time it will be there (_met.py, the whole world).
Said only when it gets worse than it is at the start: nobody needs to be told about the rain on his own windshield."""
import time
from concurrent.futures import ThreadPoolExecutor

from . import _met

STOPS = 8
KINDS = {                       # from harmless to bad
    "rain": ("Rain", False, {"en": "Rain expected in about {n}.", "de": "In etwa {n} ist mit Regen zu rechnen.", "fr": "Pluie attendue dans environ {n}.", "es": "Se espera lluvia en unos {n}.", "zh": "大约{n}后可能下雨。"}),
    "fog": ("Fog", False, {"en": "Fog expected in about {n}.", "de": "In etwa {n} ist mit Nebel zu rechnen.", "fr": "Brouillard attendu dans environ {n}.", "es": "Se espera niebla en unos {n}.", "zh": "大约{n}后可能有雾。"}),
    "heavy": ("Heavy rain", False, {"en": "Heavy rain expected in about {n}.", "de": "In etwa {n} ist mit starkem Regen zu rechnen.", "fr": "Forte pluie attendue dans environ {n}.", "es": "Se espera lluvia fuerte en unos {n}.", "zh": "大约{n}后可能有大雨。"}),
    "thunder": ("Thunderstorm", False, {"en": "A thunderstorm is expected in about {n}.", "de": "In etwa {n} ist mit Gewitter zu rechnen.", "fr": "Orage attendu dans environ {n}.", "es": "Se espera tormenta en unos {n}.", "zh": "大约{n}后可能有雷雨。"}),
    "snow": ("Snow", False, {"en": "Snow expected in about {n}.", "de": "In etwa {n} ist mit Schnee zu rechnen.", "fr": "Neige attendue dans environ {n}.", "es": "Se espera nieve en unos {n}.", "zh": "大约{n}后可能下雪。"}),
    "ice": ("Ice possible", False, {"en": "It may get icy in about {n}.", "de": "In etwa {n} kann es glatt werden.", "fr": "Risque de verglas dans environ {n}.", "es": "Puede haber hielo en unos {n}.", "zh": "大约{n}后路面可能结冰。"}),
}
RANK = {k: n + 1 for n, k in enumerate(KINDS)}
ITEMS = {k: {"id": "wx-" + k, "key": "wx-" + k, "short": s, "risk": r, "once": 0, "say": say} for k, (s, r, say) in KINDS.items()}
_pool = ThreadPoolExecutor(5)


def kind(h):
    """One hour -> what a driver would notice, or ''."""
    _, _, warm, mm, what = h
    if mm >= .3 and ("sleet" in what or "rain" in what and warm <= .5):
        return "ice"
    if "snow" in what and mm >= .2:
        return "snow"
    if "thunder" in what and mm >= .5:
        return "thunder"
    if mm >= 4:
        return "heavy"
    if mm >= .5:
        return "rain"
    return "fog" if what == "fog" else ""


def along(stops):
    """stops = [(square, minutes from now), ...] in the order of the drive. The first one where it gets worse than here."""
    now = time.time()
    hours = list(_pool.map(lambda s: _met.at(s[0], now + s[1] * 60), stops[:STOPS]))
    if not hours or hours[0] is None:
        return []
    here = RANK.get(kind(hours[0]), 0)
    for n, h in enumerate(hours):
        k = kind(h) if h and n else ""
        if RANK.get(k, 0) > here:
            return [{**ITEMS[k], "stop": n, "n": max(5, round(stops[n][1] / 5) * 5)}]
    return []
