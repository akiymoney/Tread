"""Where may a drive be recorded? One list, by country.

To change a country, change its line in RULES. No app update is needed: the phone asks before it records.
"full" = the whole drive may be recorded. Any country that is not in the list is "off".

The phone sends where it is, gets an answer, and nothing is stored or logged here.
Borders: Natural Earth 1:10m (public domain), thinned to about 1 km. That is why the border zone is 3 miles.
"""
import json
import math
from pathlib import Path

import numpy as np

RULES = {
    "US": "full",
    "PR": "full", "VI": "full", "GU": "full", "AS": "full", "MP": "full",   # US territories
    "DE": "off",      # a rolling clip may come later, once a German lawyer has said yes
}
ELSE = "off"                  # every country we have no rule for
BORDER_M = 3 * 1609.344       # this close to a stricter country, the stricter rule counts
SHORE_M = 5 * 1609.344        # on a pier, a bridge or a beach: the country this near is the country you are in
FAR_M = 500_000               # the largest "no need to ask again before you moved this far"
M_PER_DEG = 111_195.0

_seg = None


def _load():
    """Every border line as numbers: A and B (lon, lat), and which country it belongs to."""
    global _seg
    if _seg is None:
        raw = json.loads((Path(__file__).parent / "countries.json").read_text(encoding="utf-8"))
        codes, names, A, B, C = [], [], [], [], []
        for k, (code, (name, rings)) in enumerate(raw.items()):
            codes.append(code)
            names.append(name)
            for ring in rings:
                p = np.asarray(ring, np.float32).reshape(-1, 2) / 1000
                A.append(p[:-1])
                B.append(p[1:])
                C.append(np.full(len(p) - 1, k, np.int16))
        A, B, C = np.concatenate(A), np.concatenate(B), np.concatenate(C)
        strict = np.array([RULES.get(c, ELSE) != "full" for c in codes])
        _seg = codes, names, A, B, C, strict
    return _seg


def _inside(lat, lon, A, B, C, n):
    """Countries whose border lines are crossed an odd number of times going east from here."""
    ay, by = A[:, 1], B[:, 1]
    hit = np.nonzero((ay > lat) != (by > lat))[0]
    a, b = A[hit], B[hit]
    x = a[:, 0] + (lat - a[:, 1]) * (b[:, 0] - a[:, 0]) / (b[:, 1] - a[:, 1])
    return np.nonzero(np.bincount(C[hit][x > lon], minlength=n) % 2)[0]


def _nearest(lat, lon, A, B, C, n):
    """Meters from here to each country's border (flat-earth: right to well under 1% near a border)."""
    kx = M_PER_DEG * math.cos(math.radians(lat))

    ax = ((A[:, 0] - lon + 180) % 360 - 180) * kx
    ay = (A[:, 1] - lat) * M_PER_DEG
    bx, by = ax + (B[:, 0] - A[:, 0]) * kx, (B[:, 1] - lat) * M_PER_DEG   # from A, so no line wraps round the globe
    dx, dy = bx - ax, by - ay
    ll = dx * dx + dy * dy
    t = np.clip(-(ax * dx + ay * dy) / np.where(ll > 0, ll, 1), 0, 1)
    d = np.hypot(ax + t * dx, ay + t * dy)
    out = np.full(n, np.inf)
    np.minimum.at(out, C, d)
    return out


def _the(name):
    return "the " + name if name.startswith("United ") or name in ("Netherlands", "Philippines", "Bahamas") else name


def look(lat, lon, acc=0):
    """{country, name, recording: full|off, why, room_m}. room_m: how far the phone may move before it must ask again."""
    lat, lon, acc = float(lat), float(lon), float(acc or 0)
    if not (-90 <= lat <= 90 and -180 <= lon <= 180 and 0 <= acc < 1e7):   # also refuses nan
        raise ValueError("not a place")
    codes, names, A, B, C, strict = _load()
    n = len(codes)
    dist = _nearest(lat, lon, A, B, C, n)
    here = _inside(lat, lon, A, B, C, n)
    if len(here):
        k = int(here[0])
    elif dist.min() <= SHORE_M:
        k = int(dist.argmin())
    else:
        return {"country": None, "name": None, "recording": "off", "room_m": 0,
                "why": "Recording is off here. I can't tell which country this is."}
    rule = RULES.get(codes[k], ELSE)
    zone = max(BORDER_M, acc)
    out = {"country": codes[k], "name": names[k], "recording": rule, "why": "", "room_m": 0}
    if rule != "full":
        free = np.where(strict, np.inf, dist).min()     # the border itself is only known to about 1 km
        out["why"] = (f"Recording is off this close to the {names[k]} border." if free <= BORDER_M
                      else f"Recording is off in {_the(names[k])}.")
        return out
    d = np.where(strict, dist, np.inf)
    j = int(d.argmin())
    if d[j] <= zone:
        out["recording"] = "off"
        out["why"] = f"Recording is off this close to the {names[j]} border."
    else:
        out["room_m"] = int(min(d[j] - zone, FAR_M))
    return out
