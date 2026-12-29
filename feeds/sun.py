"""The low sun in the driver's eyes. The phone works out sun and road by itself (feeds.js), so it is right in every country. From here comes only whether there is a sun to see (_met.py). No answer: he says nothing."""
import time

from . import _met

CLEAR = 42                                             # percent of clouds. More than this and he keeps quiet
ITEM = {"id": "sun", "key": "sun", "risk": False, "once": 0, "soon": 3400, "short": "Low sun", "say": {
    "en": "Low sun in your eyes{d}, for about {n}.", "de": "Tief stehende Sonne von vorn{d}, etwa {n} lang.", "fr": "Soleil bas droit devant{d}, pendant environ {n}.", "es": "Sol bajo de frente{d}, durante unos {n}.", "zh": "{d}正前方有低角度阳光，大约{n}。"}}


def sky(square):
    now = time.time()
    near = [h[1] for h in (_met.at(square, now), _met.at(square, now + 3600)) if h]       # the lower of now and next: a hole in the clouds is enough to be blinded
    return ITEM if near and min(near) <= CLEAR else None
