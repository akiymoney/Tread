"""National parks of the United States: closed roads and dangers, posted by the parks themselves. Free, with a key of our own: NPS_API_KEY in Render. Without it this feed is off.
Said only when the trip ends at that park. The parks write in English, so he only says it in English."""
import os
import re
import time

from . import get_json

EVERY, OLD = 1800, 6 * 3600
BASE = "https://developer.nps.gov/api/v1/"
_parks = [0, {}]


def on():
    return bool(os.environ.get("NPS_API_KEY", "").strip())


def _ask(what):
    return get_json(BASE + what, headers={"X-Api-Key": os.environ["NPS_API_KEY"].strip()}, wait=21)["data"]


def places(rows):
    out = {}
    for p in rows:
        try:
            out[p["parkCode"]] = (p["fullName"], p["name"], float(p["latitude"]), float(p["longitude"]))
        except (KeyError, TypeError, ValueError):
            continue
    return out


def read(rows, parks):
    best = {}
    for a in rows:
        title = " ".join(re.sub(r"[^\w\s'’.,:/()&-]", " ", str(a.get("title", ""))).split()).rstrip(".")
        road = bool(re.search(r"\broads?\b|highway|\bdrive\b|bridge|entrance", title, re.I))
        if a.get("parkCode") not in parks or not 8 <= len(title) <= 89 or not (a.get("category") == "Danger" or a.get("category") == "Park Closure" and (road or re.search(r"\bpark\b.*\bclosed\b", title, re.I))):
            continue
        if road or a["parkCode"] not in best:
            best[a["parkCode"]] = title
    out = []
    for code, title in best.items():
        full, name, lat, lon = parks[code]
        out.append({"id": "park-%s-%x" % (code, sum(map(ord, title))), "key": "park-" + code, "say": {"en": "%s posted a notice: %s." % (full, title)}, "short": title[:44], "at": [lat, lon], "near": 89000, "names": [name.lower()], "risk": False, "until": None, "once": 0})
    return out


def load():
    if time.time() - _parks[0] > 86400:
        _parks[:] = [time.time(), places(_ask("parks?limit=600"))]
    return read(_ask("alerts?limit=1000"), _parks[1])
