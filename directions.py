"""Directions, address lookup and places nearby for the app, through Geoapify.

The key is GEOAPIFY_KEY in Render's settings. It is used here and nowhere else: never in the page, an answer or a log.
Without it the app keeps using the public servers it uses today.

The answer has the shape the app already reads (the OSRM one), so another service can take Geoapify's place here
without touching the app. Where people start and where they go is never stored and never printed.
"""
import json
import math
import os
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = "https://api.geoapify.com/"
DAY_CREDITS = 2700            # the free plan gives 3,000 a day
TYPING = .55                  # suggestions while typing may use this much of the day. The rest is kept for routes
SIGNS = .55                   # speed limits cost a credit more for each route asked: only while this much of the day is not used up
PHONE_HOUR = 34               # routes one phone may ask for in an hour
ADDRESS_HOUR = 377            # and everyone behind one internet address (phone companies put many people behind one)
AROUND = 5                    # spots one route may be led around
SHORT_TRIP = 89_000           # meters as the crow flies: up to here the shortest way is looked for too
BREATH = 0.55                 # seconds
WAYS = {"car": "drive", "bike": "bicycle", "foot": "walk"}
FULL = "Directions are full for today. The map and live view still work."
SLOW = "That is a lot of new routes in one hour. Try again in a few minutes."


class Refused(Exception):
    """status and code go to the app; text is what the driver may read."""
    def __init__(self, status, code, text):
        super().__init__(code)
        self.status, self.code, self.text = status, code, text


def key():
    return os.environ.get("GEOAPIFY_KEY", "").strip()


_lock = threading.Lock()
_pool = ThreadPoolExecutor(8)
_day = [None, 0]              # which day, credits used
_hits = {}                    # who -> times of their routes in the last hour. In memory only, no places


def spend(n, share=1):
    """Count n credits, or refuse when the day is used up. The day starts at midnight UTC."""
    today = time.strftime("%Y-%m-%d", time.gmtime())
    with _lock:
        if _day[0] != today:
            _day[:] = [today, 0]
        if _day[1] + n > DAY_CREDITS * share:
            raise Refused(429, "full", FULL)
        _day[1] += n


def allow(who, limit, now=None):
    now = time.time() if now is None else now
    with _lock:
        if len(_hits) > 5000:
            for k in [k for k, v in _hits.items() if not v or now - v[-1] > 3600]:
                del _hits[k]
        t = [x for x in _hits.get(who, []) if now - x < 3600]
        if len(t) >= limit:
            _hits[who] = t
            raise Refused(429, "slow", SLOW)
        t.append(now)
        _hits[who] = t


def _get(path, args, again=True):
    """One question to Geoapify. The address holds the key, so it must never end up in an error or a log."""
    q = urllib.parse.urlencode({**args, "apiKey": key()}, safe=",|:")
    try:
        with urllib.request.urlopen(BASE + path + "?" + q, timeout=13) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        status = e.code
    except Exception:
        status = 0
    if status == 429 and again:                    # the free plan takes 5 questions a second: wait a moment and ask once more
        time.sleep(BREATH)
        return _get(path, args, again=False)
    if status == 429:
        raise Refused(429, "full", FULL)
    if status == 400 and path == "v1/routing":        # how it says that no road joins the two places
        raise Refused(404, "noroute", "No route found between those places.")
    if status in (401, 403):
        print("directions: Geoapify refused the key")
    raise Refused(502, "down", "Routing is unavailable right now. Try again in a moment.")


def point(v):
    try:
        lat, lon = float(v[0]), float(v[1])
    except (TypeError, ValueError, IndexError, KeyError):
        raise Refused(400, "bad", "That place could not be read.")
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise Refused(400, "bad", "That place could not be read.")
    return lat, lon


def meters(a, b):
    dy, dx = math.radians(b[0] - a[0]), math.radians(b[1] - a[1])
    h = math.sin(dy / 2) ** 2 + math.cos(math.radians(a[0])) * math.cos(math.radians(b[0])) * math.sin(dx / 2) ** 2
    return 2 * 6371000 * math.asin(min(1, math.sqrt(h)))


# Geoapify's word -> (type, modifier) as the app's sentence maker knows them
TURNS = {
    "StartAt": ("depart", None), "StartAtRight": ("depart", None), "StartAtLeft": ("depart", None),
    "DestinationReached": ("arrive", None), "DestinationReachedRight": ("arrive", "right"),
    "DestinationReachedLeft": ("arrive", "left"),
    "Straight": ("continue", "straight"),
    "SlightRight": ("turn", "slight right"), "Right": ("turn", "right"), "SharpRight": ("turn", "sharp right"),
    "SlightLeft": ("turn", "slight left"), "Left": ("turn", "left"), "SharpLeft": ("turn", "sharp left"),
    "TurnAroundRight": ("turn", "uturn"), "TurnAroundLeft": ("turn", "uturn"),
    "ExitRight": ("off ramp", "right"), "ExitLeft": ("off ramp", "left"),
    "StayRight": ("fork", "right"), "StayLeft": ("fork", "left"),
    "Merge": ("merge", None), "MergeRight": ("merge", "slight right"), "MergeLeft": ("merge", "slight left"),
    "Roundabout": ("roundabout", None),
    "FerryEnter": ("ferry", None), "FerryExit": ("ferry end", None),
}


def _first(v):
    if isinstance(v, (list, tuple)):
        v = v[0] if v else ""
    return str(v or "")


def _bearing(pts, i):
    for j in range(i + 1, len(pts)):
        if pts[j] != pts[i]:
            (x1, y1), (x2, y2) = pts[i][:2], pts[j][:2]
            return round(math.degrees(math.atan2((x2 - x1) * math.cos(math.radians(y1)), y2 - y1)) % 360)
    return None


def motorways(steps, pts):
    """German motorways on the way, by name, for the live traffic (autobahn.py). Other countries number theirs the same, so only for a route that touches Germany."""
    if not any(47.2 < p[1] < 55.1 and 5.8 < p[0] < 15.1 for p in pts):
        return []
    got = []
    for s in steps:
        names = (s.get("instruction") or {}).get("streets") or []
        for n in names if isinstance(names, (list, tuple)) else [names]:
            got += ["A" + x for x in re.findall(r"\bA ?([1-9]\d{0,2})\b", str(n))]
    return list(dict.fromkeys(got))


def tolls(steps, last):
    """Where the toll roads on the way begin, and for how many meters: [[point of the line, meters]]. Pieces that follow each other are one."""
    out, on = [], False
    for s in steps:
        pay = s.get("toll") is True
        if pay and on:
            out[-1][1] += s.get("distance") or 0
        elif pay:
            out.append([max(0, min(int(s["from_index"]), last)), s.get("distance") or 0])
        on = pay
    return [[i, round(m)] for i, m in out if m]


MPH = {"us", "gb", "gg", "je", "im", "pr", "vi", "gu", "as", "mp", "lr", "ag", "bs", "bz", "dm", "gd", "kn", "ky", "lc", "ms", "tc", "vc", "vg", "ai", "fk", "sh", "ws"}


def limits(steps, last, lands):
    """The posted speed limit along the way: {"unit", "us", "at": [[point of the line, limit]]}, 0 where we don't know it.
    Geoapify always names a limit, also one it only assumes. Where the limit is on the map, it drives exactly that fast; where it assumes one, it mostly drives slower. Only the first kind counts."""
    lands = {str(x).lower() for x in (lands if isinstance(lands, (list, tuple)) else [lands]) if x}
    if not lands or (lands & MPH and lands - MPH):         # a trip across such a border: two kinds of numbers, so none
        return None
    mph, out = bool(lands & MPH), []
    for s in steps:
        v, w = s.get("speed_limit"), s.get("speed")
        if not s.get("distance"):
            continue
        sure = all(type(x) in (int, float) for x in (v, w)) and 8 <= v <= 150 and abs(v - w) <= 1 and not str(s.get("road_class")).startswith("service")
        v = (5 * round(v / 8.04672) if mph else round(v)) if sure else 0
        if not out or out[-1][1] != v:
            out.append([max(0, min(int(s["from_index"]), last)), v])
    return {"unit": "mph" if mph else "km/h", "us": "us" in lands, "at": out} if any(v for _, v in out) else None


def rough(steps):
    """Three kilometers or more slower than a bicycle, and no ferry: that is sand, a track, or no road at all."""
    return any((s.get("distance") or 0) >= 3000 and (s.get("time") or 0) * 3.6 > s["distance"] and not str((s.get("instruction") or {}).get("type")).startswith("Ferry") for s in steps)


def to_app(j):
    """Geoapify's answer in the shape the app already reads."""
    f = j["features"][0]
    p, g = f["properties"], f["geometry"]
    lines = g["coordinates"] if g["type"] == "MultiLineString" else [g["coordinates"]]
    pts, steps = lines[0], []
    for s in p["legs"][0]["steps"]:
        ins = s.get("instruction") or {}
        turn = TURNS.get(ins.get("type"))
        if not turn:                                # "None" and words we do not know: nothing to tell the driver
            continue
        i = max(0, min(int(s["from_index"]), len(pts) - 1))
        if turn[0] == "arrive":
            i = len(pts) - 1
        m = {"type": turn[0], "location": pts[i][:2]}
        if turn[1]:
            m["modifier"] = turn[1]
        if turn[0] == "depart":
            m["bearing_after"] = _bearing(pts, i)
        if turn[0] == "roundabout" and ins.get("roundabout_exit"):
            m["exit"] = ins["roundabout_exit"]
        out = {"name": "" if turn[0] == "arrive" else _first(ins.get("streets")), "maneuver": m,
               "distance": s.get("distance"), "duration": s.get("time")}
        if turn[0] == "off ramp":
            out["exit_no"], out["toward"] = _first(ins.get("exitNumber")), _first(ins.get("exitTowards"))
        steps.append(out)
    if not steps or len(pts) < 2:
        raise ValueError("empty route")
    if steps[-1]["maneuver"]["type"] != "arrive":
        steps.append({"name": "", "maneuver": {"type": "arrive", "location": pts[-1][:2]}, "distance": 0, "duration": 0})
    out = {"duration": p["time"], "distance": p["distance"],
           "geometry": {"type": "LineString", "coordinates": [c[:2] for c in pts]}, "legs": [{"steps": steps}]}
    roads = motorways(p["legs"][0]["steps"], pts)
    toll = tolls(p["legs"][0]["steps"], len(pts) - 1)
    signs = limits(p["legs"][0]["steps"], len(pts) - 1, p["legs"][0].get("country_code") or p.get("country_code"))
    return {**out, **({"limits": signs} if signs else {}), **({"roads": roads} if roads else {}), **({"tolls": toll} if toll else {}), **({"rough": True} if rough(p["legs"][0]["steps"]) else {})}


def _read(j, a):
    try:
        r = to_app(j)
        first = r["geometry"]["coordinates"][0]
        if meters(a, (first[1], first[0])) > 21_000:       # not our start: never send a driver somewhere else
            raise ValueError("wrong start")
        r["distance"] + r["duration"]
        return r
    except (KeyError, IndexError, TypeError, ValueError):
        raise Refused(502, "down", "Routing is unavailable right now. Try again in a moment.")


def better(usual, short):
    """The shorter one, unless it takes over a minute longer: fewer miles through every stop sign is no favor."""
    return short if short["distance"] < usual["distance"] and short["duration"] <= usual["duration"] + 60 else usual


def route(a, b, phone="", address="", way="car", via=None, free=False, around=None):
    a, b = point(a), point(b)
    if not isinstance(way, str) or way not in WAYS:
        raise Refused(400, "bad", "I know the way by car, by bike and on foot.")
    if not key():
        raise Refused(503, "nokey", "Directions are not set up on this server.")
    allow("a:" + address, ADDRESS_HOUR)
    allow("p:" + (phone or address), PHONE_HOUR)
    spend(1)
    args = {"waypoints": f"{a[0]:.6f},{a[1]:.6f}|{b[0]:.6f},{b[1]:.6f}", "mode": WAYS[way],
            "details": "instruction_details", "units": "metric", "lang": "en", "format": "geojson"}
    if via is not None and way == "car":                    # the driver's own way (memory.js): through this point, without a stop
        v = point(via)
        args["waypoints"] = f"{a[0]:.6f},{a[1]:.6f}|{v[0]:.6f},{v[1]:.6f}|{b[0]:.6f},{b[1]:.6f}"
        args["intermediate_waypoint_mode"] = "pass_through"
        spend(1)
    rules = []
    if free and way == "car":                               # no toll roads: one credit more. The shortest way is not asked for then
        rules.append("tolls")
        spend(1)
    if isinstance(around, list) and around and way == "car":      # around a jam or a closed road (jams.js): all these spots together one credit more
        rules += ["location:%.6f,%.6f" % point(p) for p in around[:AROUND]]
        spend(1)
    if rules:
        args["avoid"] = "|".join(rules)
    cost, short = 2 if "intermediate_waypoint_mode" in args else 1, None
    two = way == "car" and not args.get("avoid") and meters(a, b) < SHORT_TRIP
    if way == "car":
        try:
            spend(cost * (1 + two), SIGNS)
            args["details"] += ",route_details"
        except Refused:
            pass                                           # the rest of the day is for routes: then the sign shows the driver's own speed
    if two:          # two kinds of route at the same time: the usual best one, and the shortest there is
        try:
            spend(cost)
            short = _pool.submit(_get, "v1/routing", {**args, "type": "short"})
        except Refused:
            pass                                           # the day is nearly used up: one is enough
    r = no = None
    try:
        r = _read(_get("v1/routing", args), a)
    except Refused as e:
        no = e
    if short:                                              # always waited for: either answer alone is a route
        try:
            other = _read(short.result(), a)
            r = better(r, other) if r else other
        except Refused:
            pass
    if not r:
        raise no
    far = int(r["distance"] // 500_000)                    # long routes cost one more credit for each full 500 km
    if far:
        try:
            spend(far)
        except Refused:
            pass                                           # already spent: the driver still gets this route
    if way != "car":
        r.pop("roads", None)
        r.pop("tolls", None)
        r.pop("rough", None)
        r.pop("limits", None)
    return r


def find(q, near=None, phone="", address=""):
    """The place for a typed address, or None. Fields are named like the ones the app already turns into a label."""
    q = str(q or "").strip()[:233]
    if len(q) < 3:
        raise Refused(400, "bad", "Type a bit more of the address.")
    if not key():
        raise Refused(503, "nokey", "Address lookup is not set up on this server.")
    allow("a:" + address, ADDRESS_HOUR)
    allow("f:" + (phone or address), 2 * PHONE_HOUR)
    args = {"text": q, "format": "json", "limit": 1, "lang": "en"}
    if near:
        lat, lon = point(near)
        args["bias"] = f"proximity:{lon:.3f},{lat:.3f}"
    spend(1)
    got = (_get("v1/geocode/search", args).get("results") or [None])[0]
    if not got or got.get("lat") is None or got.get("lon") is None:
        return None
    return {k: got.get(k) for k in ("lat", "lon", "name", "housenumber", "street", "city", "county", "state", "country")}


def suggest(q, near=None, phone="", address=""):
    """Places for a half-typed address. Only asked when the public search does not answer."""
    q = str(q or "").strip()[:89]
    if len(q) < 3:
        return []
    if not key():
        raise Refused(503, "nokey", "Address lookup is not set up on this server.")
    allow("a:" + address, ADDRESS_HOUR)
    allow("s:" + (phone or address), 144)
    args = {"text": q, "format": "json", "limit": 13, "lang": "en"}
    if near:
        lat, lon = point(near)
        args["bias"] = f"proximity:{lon:.2f},{lat:.2f}"
    spend(1, TYPING)
    return [{k: p.get(k) for k in ("lat", "lon", "name", "housenumber", "street", "city", "county", "state", "country")}
            for p in _get("v1/geocode/autocomplete", args).get("results") or [] if p.get("lat") is not None and p.get("lon") is not None]


NEAR = {                      # what the driver taps -> Geoapify's names for it
    "gas": "service.vehicle.fuel",
    "food": "catering.restaurant,catering.fast_food,catering.cafe",
    "parking": "parking.cars",
    # and what somebody can ask Trae for (trae.js)
    "coffee": "catering.cafe",
    "charging": "service.vehicle.charging_station",
    "restroom": "amenity.toilet",
    "atm": "service.financial.atm",
    "bank": "service.financial.bank",
    "supermarket": "commercial.supermarket",
    "pharmacy": "healthcare.pharmacy",
    "hospital": "healthcare.hospital",
    "hotel": "accommodation.hotel",
    "carwash": "service.vehicle.car_wash",
    "mechanic": "service.vehicle.repair.car",
    "park": "leisure.park",
    "mall": "commercial.shopping_mall",
    "police": "service.police",
    "post": "service.post.office",
    "airport": "airport",
    "camping": "camping.camp_site,camping.caravan_site",
}
NAMELESS = ("gas", "parking", "charging", "restroom", "atm", "post")      # these help without a name, the others do not
NEAR_M = 48_280               # how far around the car we look: 30 miles
WIDE_M = 233_000              # and this far when that finds too few
NEAR_FEW = 5                  # too few: not enough to fill the card
NEAR_N = 13                   # how many the driver gets (5 in sight, the rest by scrolling)
CLOSED = ("no_access", "access_limited.private", "access_limited.with_permit")


def nearby(kind, near, phone="", address=""):
    """The nearest gas, food or parking, closest first. 20 places cost one credit, so we ask for 20 and keep the 13 closest that are any use."""
    if not isinstance(kind, str) or kind not in NEAR:
        raise Refused(400, "bad", "I can’t look for that.")
    lat, lon = point(near)
    if not key():
        raise Refused(503, "nokey", "Places are not set up on this server.")
    allow("a:" + address, ADDRESS_HOUR)
    allow("n:" + (phone or address), 2 * PHONE_HOUR)
    here = lat, lon
    if kind == "airport":
        return _airports(here)
    spend(1)
    found, all_of_them = _places(kind, here, NEAR_M)
    if len(found) >= NEAR_FEW or not all_of_them:
        return found[:NEAR_N]
    try:                                                   # not enough close by: look farther, only to fill the card
        spend(1)
        return _places(kind, here, WIDE_M)[0][:NEAR_FEW]
    except Refused:
        if found:
            return found
        raise


def _places(kind, here, around):
    """What is within so many meters, closest first, and whether that is everything there is."""
    lat, lon = here
    got = _get("v2/places", {"categories": NEAR[kind], "filter": f"circle:{lon:.4f},{lat:.4f},{around}",
                             "bias": f"proximity:{lon:.4f},{lat:.4f}", "limit": 20, "lang": "en"}).get("features") or []
    out = []
    for f in got:
        p = f.get("properties") or {}
        if p.get("lat") is None or p.get("lon") is None or any(str(c).startswith(CLOSED) for c in p.get("categories") or []):
            continue
        if kind not in NAMELESS and not p.get("name"):
            continue                                       # a nameless restaurant is no help
        if kind == "airport" and not ((p.get("datasource") or {}).get("raw") or {}).get("iata"):
            continue                                       # a grass strip
        out.append({k: p.get(k) for k in ("lat", "lon", "name", "housenumber", "street", "city", "county", "state", "country")})
        if not p.get("name"):                              # many gas stations carry only their brand on the map
            raw = (p.get("datasource") or {}).get("raw") or {}
            brand = next((str(raw[k]).split(";")[0].strip()[:34] for k in ("brand", "operator") if isinstance(raw.get(k), str) and raw[k].strip()), None)
            out[-1]["name"] = brand if kind in NAMELESS else None
    out.sort(key=lambda p: meters(here, (p["lat"], p["lon"])))
    return out, len(got) < 20


SHOPS = "catering,commercial,service,healthcare,entertainment,leisure,tourism,rental,education,office,pet"


def _plain(s):
    return {w for w in re.sub(r"[^\w]+", " ", re.sub(r"['’]", "", str(s or "").lower())).split() if len(w) > 1}


def hours(name, at, phone="", address=""):
    """When this very place is open, as the map writes it ("Mo-Fr 08:00-18:00"), and its time zone. Nothing when the map does not know: then nobody guesses. Not kept, not logged."""
    want, (lat, lon) = _plain(str(name or "")[:89]), point(at)
    if not want:
        raise Refused(400, "bad", "That place could not be read.")
    if not key():
        raise Refused(503, "nokey", "Places are not set up on this server.")
    allow("a:" + address, ADDRESS_HOUR)
    allow("h:" + (phone or address), 2 * PHONE_HOUR)
    spend(1, .89)                                          # the last of the day is for routes
    best = None
    for f in _get("v2/places", {"categories": SHOPS, "filter": f"circle:{lon:.5f},{lat:.5f},144", "bias": f"proximity:{lon:.5f},{lat:.5f}", "limit": 20, "lang": "en"}).get("features") or []:
        p = f.get("properties") or {}
        raw = (p.get("datasource") or {}).get("raw") or {}
        says = p.get("opening_hours") or raw.get("opening_hours")
        if not isinstance(says, str) or p.get("lat") is None or p.get("lon") is None:
            continue
        fit = max((len(want & w) / max(len(want), len(w)) for w in (_plain(p.get("name")), _plain(raw.get("brand")), _plain(raw.get("operator"))) if w), default=0)
        far = meters((lat, lon), (p["lat"], p["lon"]))
        if fit >= .5 and (best is None or (-fit, far) < best[0]):
            best = (-fit, far), says[:377], (p.get("timezone") or {}).get("name")
    return {"hours": best[1], "zone": best[2] if isinstance(best[2], str) else None} if best else None


def _airports(here):
    """The airports people fly from. In the US the big ones we know (feeds/airports.py), led to a terminal and not to the middle of the runways; elsewhere every one with an airline code."""
    from feeds.airports import AIRPORTS
    big = sorted((meters(here, (a[1], a[2])), a) for c, a in AIRPORTS.items() if c != "TEB")
    out = []
    for _, (name, lat, lon) in [x for x in big if x[0] < 144_000][:3]:
        door = lat, lon
        try:
            spend(1)
            got = _get("v2/places", {"categories": "airport.terminal", "filter": f"circle:{lon:.4f},{lat:.4f},3000", "bias": f"proximity:{lon:.4f},{lat:.4f}", "limit": 5, "lang": "en"}).get("features") or []
            p = next((f["properties"] for f in got if (f.get("properties") or {}).get("lat") is not None and f["properties"].get("lon") is not None), None)
            door = (p["lat"], p["lon"]) if p else door
        except Refused:
            pass                                           # the airport itself is still right
        out.append({"lat": door[0], "lon": door[1], "name": name + " Airport", "housenumber": None, "street": None, "city": None, "county": None, "state": None, "country": None})
    if out:
        return sorted(out, key=lambda p: meters(here, (p["lat"], p["lon"])))
    spend(1)
    return _places("airport", here, 144_000)[0][:3]
