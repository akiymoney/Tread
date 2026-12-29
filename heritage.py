"""The World Heritage sites, for stickers on the map (stickers.js). UNESCO's own open list (data.unesco.org, CC BY-SA 4.0, no key), asked once a day for everybody.
A site in several places stands on its main one: the average of them can lie in the middle of the sea. The phone gets the whole list, so nobody learns where a driver looks."""
import json
import re
import threading
import time
import urllib.parse

import feeds

URL = "https://data.unesco.org/api/explore/v2.1/catalog/datasets/whc001/exports/json?" + urllib.parse.urlencode({"select": "name_en,category_id,coordinates,components_list,date_end"})
DAY, AGAIN, LEAST = 86400, 987, 610                    # seconds a list counts, and until the next try after none; fewer sites than this is not the list
LOOKS = (                                              # the first that fits
    # where people suffered or are buried stands a plain stone, never a parasol or a castle
    ("monument", r"auschwitz|genocide|memorial|slave|detention|hiroshima|robben|gor[eé]e|kunta kinteh|valongo|le morne|aapravasi|nuclear|d-day|human rights|funerary|cemeter|burial|graveyard|convict|prison|concentration|victims|site of memory"),
    ("pyramid", r"pyramid|\bmayan?\b|pre-hispanic|teotihuacan|tikal|memphis and its|nubian monuments"),
    ("mission", r"\bmissions?\b"),
    ("church", r"cathedral|church|basilica|abbey|monast|minster|convent|cloister|chapel|pilgrimage church|sanctuary of (bom|jes)|vatican|christian|birthplace of jesus|tserkvas|lavra|mont-saint-michel|holy trinity"),
    ("castle", r"castle|fortress|\bforts?\b|fortifi|citadel|kremlin|walled|\bwalls?\b|limes|roman empire|alc[aá]zar|kasbah|casbah|crac des|belfr|great wall|alhambra|defence|fuerte"),
    ("dome", r"mosque|masjed|mausoleum|minar|\btombs?\b|\bmedinas?\b|taj mahal|palaces?\b|residences?\b|opera|imperial|theat(er|re)s?\b"),
    ("bridge", r"\bbridges?\b|aqueduct|viaduct|ironbridge"),
    ("columns", r"temple|shrine|grotto|buddh|museum|archaeolog|archeolog|ancient|roman\b|greek|ruins|acropolis|agora\b|delphi|\bolympia|carthage|parliament|\bvillas?\b|petra\b|palmyra|persepolis|baalbek|ephesus|angkor|machu picchu|capitol|independence hall|university"),
    ("works", r"factory|fabriek|industr|ironworks|saltworks|\bmines?\b|mining|\bmills?\b|coal|railway|canal\b(?! ring)|water management|bauhaus|observator|steam"),
    ("beach", r"island|archipelago|archipi|reef|coast|costiera|\bsea\b|\bbay\b|lagoon|marine|atoll|\bwadden|cinque terre"),
    ("forest", r"forest|jungle|wildlife|biosphere|wetland|delta|reserves?\b"),
    ("peaks", r"national park|mountain|mount\b|volcan|canyon|\balps\b|glacier|fjord|caves?\b|cavern|karst|dolomites|pyr[eé]n"),
    ("town", r"\btowns?\b|\bcity\b|cities|historic cent|centre of|quarter|\bvillages?\b|canal ring|hanseatic|venice|district|pueblo|housing|architect|ensemble|\bhouses?\b|farmhouses|old havana|new lanark|saltaire|grand-place|bryggen"),
    ("forest", r"\bparks?\b|bergpark|gardens?\b"),
    ("peaks", r"valley|\bhills?\b|gorge|desert|fossil"),
    ("tower", r"tower|lighthouse"))
WILD = ("beach", "forest", "peaks")
_lock, _kept = threading.Lock(), [0, []]


def look_of(name, kind, lat=0):
    """kind: 1 culture, 2 nature, 3 both. Nature never gets a building."""
    k = next((k for k, w in LOOKS if (kind != 2 or k in WILD) and re.search(w, name, re.I)), "peaks" if kind == 2 else "relic")
    return "peaks" if k == "beach" and abs(lat) > 57 else k                   # no parasol in the ice


def spot(points):
    """The part that is closest to all the others. Many parts: a sample does."""
    P = [(float(y), float(x)) for x, y, *_ in points if -90 <= float(y) <= 90 and -180 <= float(x) <= 180]
    some = P[::max(1, len(P) // 34)]
    return min(some, key=lambda a: sum(abs(a[0] - b[0]) + abs(a[1] - b[1]) for b in some)) if some else None


def main_part(name, parts):
    """The part with the name of the whole site, else the one UNESCO counts first ("616bis-001"): Prague, not the park outside of it."""
    try:
        P = [(str(p.get("name", "")).lower() != name.lower(), str(p["ref"]).rsplit("-", 1)[-1], (float(p["latitude"]), float(p["longitude"]))) for p in json.loads(parts)]
        return next((p[2] for p in sorted(P) if (not p[0] or p[1] == "001") and abs(p[2][0]) <= 90 and abs(p[2][1]) <= 180), None)
    except (KeyError, TypeError, ValueError, AttributeError):
        return None


def short(name):
    """The whole name, as UNESCO writes it. Only a very long one ends earlier, at a place where the rest is an explanation."""
    name = " ".join(re.sub(r"<[^>]+>", "", name).split())
    for cut in (": ", " – ", " (", ", "):
        if len(name) > 87 and name.find(cut, 0, 88) >= 8:
            name = name[:name.find(cut)]
    return name if len(name) <= 87 else name[:87].rsplit(" ", 1)[0]


def read(rows):
    out = []
    for r in rows:
        try:
            g = (r["coordinates"].get("geometry") or r["coordinates"])["coordinates"]
            at = main_part(r["name_en"], r.get("components_list")) or spot([g] if isinstance(g[0], (int, float)) else g)
            if at and r["name_en"] and not r.get("date_end"):          # an end: it was taken off the list
                out.append([look_of(r["name_en"], r.get("category_id"), at[0]), short(r["name_en"]), round(at[0], 4), round(at[1], 4)])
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
