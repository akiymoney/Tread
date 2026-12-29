"""The World Heritage sites, for stickers on the map (stickers.js). UNESCO's own open list (data.unesco.org, CC BY-SA 4.0, no key), asked once a day for everybody.
A site in several places stands on one real place of it: the average of them can lie in the middle of the sea. The phone gets the whole list, so nobody learns where a driver looks."""
import json
import re
import threading
import time
import urllib.parse

import feeds

URL = "https://data.unesco.org/api/explore/v2.1/catalog/datasets/whc001/exports/json?" + urllib.parse.urlencode({"select": "name_en,category_id,coordinates,date_end"})
DAY, AGAIN, LEAST = 86400, 987, 610                    # seconds a list counts, and until the next try after none; fewer sites than this is not the list
LOOKS = (                                              # the first that fits
    ("monument", r"auschwitz|genocide|memorial|slave|detention|hiroshima|robben|funerary|convict|prison|concentration|victims"),
    ("bridge", r"\bbridge|aqueduct|viaduct"), ("pyramid", r"pyramid|maya|mayan|pre-hispanic|teotihuacan|tikal|memphis and its"),
    ("mission", r"\bmissions?\b"),
    ("church", r"cathedral|church|basilica|abbey|monast|minster|convent|cloister|chapel|pilgrimage|sanctuary of|vatican|christian"),
    ("castle", r"castle|fortress|\bforts?\b|fortifi|citadel|kremlin|walled|\bwalls?\b|limes|roman empire|alc[aá]zar|kasbah|casbah|crac des|belfr"),
    ("dome", r"mosque|mausoleum|minar|\btombs?\b|medina|taj mahal|palace|residence|opera|imperial"),
    ("columns", r"temple|museum|archaeolog|ancient|roman\b|greek|ruins|acropolis|agora|delphi|olympia|carthage|parliament|villa"),
    ("works", r"factory|industrial|ironworks|\bmines?\b|mining|\bmills?\b|coal|railway|canal\b|water management|bauhaus|observatory"),
    ("beach", r"island|reef|coast|\bsea\b|\bbay\b|lagoon|marine|atoll|\bwadden"),
    ("forest", r"forest|jungle|wildlife|biosphere|everglades|wetland|delta|reserves?\b"),
    ("peaks", r"national park|mountain|mount\b|volcan|canyon|\balps\b|glacier|fjord|caves?\b|cavern|karst|dolomites|pyr[eé]n"),
    ("town", r"\btowns?\b|\bcity\b|cities|historic cent|centre of|quarter|village|old and new|hanseatic|venice|district"),
    ("town", r"pueblo|housing|architect|ensemble|houses?\b"),
    ("forest", r"\bparks?\b|gardens?\b"),
    ("peaks", r"valley|\bhills?\b|gorge|desert|fossil"),
    ("tower", r"tower|lighthouse"))
_lock, _kept = threading.Lock(), [0, []]


def look_of(name, kind):
    return next((k for k, w in LOOKS if re.search(w, name, re.I)), "peaks" if kind == 2 else "relic")


def spot(points):
    """The part that is closest to all the others. Many parts: a sample does."""
    P = [(float(y), float(x)) for x, y, *_ in points if -90 <= float(y) <= 90 and -180 <= float(x) <= 180]
    some = P[::max(1, len(P) // 34)]
    return min(some, key=lambda a: sum(abs(a[0] - b[0]) + abs(a[1] - b[1]) for b in some)) if some else None


def short(name):
    name = " ".join(re.sub(r"<[^>]+>", "", name).split())
    if len(name) > 55:
        head = re.split(r": | \(| – ", name)[0]
        name = head if len(head) >= 8 else name
    return name if len(name) <= 87 else name[:87].rsplit(" ", 1)[0]


def read(rows):
    out = []
    for r in rows:
        try:
            g = (r["coordinates"].get("geometry") or r["coordinates"])["coordinates"]
            at = spot([g] if isinstance(g[0], (int, float)) else g)
            if at and r["name_en"] and not r.get("date_end"):          # an end: it was taken off the list
                n = short(r["name_en"])
                out.append([look_of(n, r.get("category_id")), n, round(at[0], 4), round(at[1], 4)])
        except (KeyError, TypeError, ValueError, AttributeError, IndexError):
            continue
    return out


def sites():
    """[[look, name, lat, lon], ...], or [] when UNESCO never answered."""
    with _lock:
        if time.time() >= _kept[0]:
            try:
                got = read(json.loads(feeds.get(URL, wait=21, biggest=21_000_000)))
                if len(got) < LEAST:
                    raise ValueError("too few")
                _kept[:] = [time.time() + DAY, got]
            except Exception as e:
                print("heritage: no answer (%s)" % type(e).__name__)
                _kept[0] = time.time() + AGAIN
        return _kept[1]
