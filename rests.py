"""The rest stops along the big highways of the United States, for stickers on the map (stickers.js) and for "any rest area around?" (trae.js).
The Department of Transportation's own public list (NTAD, Truck Stop Parking, from 2019, public domain, no key), asked once a day for everybody. The phone gets the whole list, so nobody learns where a driver looks.
Only places to stop and rest: no weigh stations, turnouts, parking for trucks alone or without a restroom, as far as the list says so. Their names there are mostly numbers, so a stop is called what it says on the road: "Rest stop, I-10 East"."""
import json
import re
import threading
import time
import urllib.parse

import feeds

URL = "https://services.arcgis.com/xOi1kZaI0eWDREZv/ArcGIS/rest/services/NTAD_Truck_Stop_Parking/FeatureServer/0/query?"
PAGE, PAGES, DAY, AGAIN, LEAST = 1000, 5, 86400, 987, 610
NOT = re.compile(r"\bwei(?:gh|ght)\b|\bWS\b|\bPOE\b|port of entry|\bscales?\b|turn ?out|pull[ -]?(?:out|off)|\btruck (?:parking|stop|only)|\bTPF\b|no facilities|(?<!/)\bparking(?: area)?\s*(?:$|\n)|\bNHS parking|(?:north|south|east|west) parking area|inspection|\bramp\b|unknown|closed|\bchain\b", re.I)
ROAD = re.compile(r"(?<![A-Za-z0-9])([A-Z]{1,3})[ -]*0*(\d{1,3})(?!\d)", re.I)
NAMES = {"IH": "I", "HWY": "Highway", "SH": "Highway", "SR": "Highway"}
SIDE = {"N": "North", "S": "South", "E": "East", "W": "West"}
_lock, _kept = threading.Lock(), [0, []]


def sides(text):
    """The directions a text names: "I-10 EB", "US59S", "Aliso Creek Southbound", "I-35 NB & SB"."""
    return {(x or y or z)[0].upper() for x, y, z in re.findall(r"([NSEW])BL?\b|\b(north|south|east|west)bound|(?<=\d)[ -]*([NSEW])(?![A-Za-z0-9])", text or "", re.I)}


def road(text, name=""):
    """("I-10", "E"), without the side when the list names both or contradicts itself, ("", "") without a road."""
    m = ROAD.search(text or "")
    if not m or m.group(1).upper() == "MM":
        return "", ""
    kind = NAMES.get(m.group(1).upper(), m.group(1).upper())
    s = sides(text) | sides(name)
    return kind + (" " if len(kind) > 3 else "-") + m.group(2), s.pop() if len(s) == 1 else ""


def read(rows):
    out = []
    for r in rows:
        try:
            a = r["attributes"]
            name, lat, lon = str(a.get("nhs_rest_stop") or "").strip(), round(float(a["latitude"]), 4), round(float(a["longitude"]), 4)
        except (KeyError, TypeError, ValueError, AttributeError):
            continue
        if NOT.search(name) or not name or not (17 < lat < 72 and -180 < lon < -65):
            continue
        way, side = road(a.get("highway_route"), name)
        if not way:
            continue
        kind = "Welcome center" if re.search(r"welcome|visitor|\binfo", name, re.I) else "Service plaza" if re.search(r"service (?:plaza|area)|travel (?:plaza|center)|turnpike plaza|oasis", name, re.I) else "Rest stop"
        if any(o[4] == side and abs(o[1] - lat) < .0013 and abs(o[2] - lon) < .0013 for o in out[-34:]):
            continue                                       # the same stop, once for cars and once for trucks
        out.append(["%s, %s%s" % (kind, way, " " + SIDE[side] if side else ""), lat, lon, way, side])
    return out


def stops():
    """[[name, lat, lon, road, side], ...], or [] when the list was never reached."""
    with _lock:
        if time.time() >= _kept[0]:
            try:
                rows = []
                for n in range(PAGES):
                    d = json.loads(feeds.get(URL + urllib.parse.urlencode({"where": "1=1", "outFields": "nhs_rest_stop,highway_route,latitude,longitude", "returnGeometry": "false", "orderByFields": "OBJECTID", "resultOffset": n * PAGE, "resultRecordCount": PAGE, "f": "json"}), wait=21, biggest=5_000_000))
                    rows += d["features"]
                    if len(d["features"]) < PAGE and not d.get("exceededTransferLimit"):
                        break
                got = read(rows)
                if len(got) < LEAST:
                    raise ValueError("too few")
                _kept[:] = [time.time() + DAY, got]
            except Exception as e:
                print("rest stops: no answer (%s)" % type(e).__name__)
                _kept[0] = time.time() + AGAIN
        return _kept[1]
