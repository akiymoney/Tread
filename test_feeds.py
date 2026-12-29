"""The free public feeds: what reaches a driver, what does not, how often each source is asked, and that one of them failing never touches another. Shapes are real ones."""
import json, os, re, time
os.environ.pop("NPS_API_KEY", None)
import chatter as C, feeds as F
from feeds import airports as A, parks as P, sun as S, weather as W

for n, f in F.FEEDS.items():                                    # every file in the folder, also the next one
    assert hasattr(f, "load") and f.EVERY >= 89 or any(hasattr(f, k) for k in ("sky", "along", "ALWAYS")), n
    assert n[0] != "_"
    assert f.__doc__, n + " says where it comes from"

REAL = {"type": "Feature", "geometry": {"type": "Polygon", "coordinates": [[[-77.06, 38.62], [-77.04, 38.6], [-77.05, 38.58], [-77.09, 38.56], [-77.1, 38.59], [-77.08, 38.59], [-77.06, 38.62]]]},
        "properties": {"id": "urn:oid:2.49.0.1.840.0.6b243a6140c09a4ab53da50daf244ee471ca1f56.001.1", "expires": "2026-12-29T06:00:00-05:00", "ends": "2026-12-29T06:00:00-05:00", "messageType": "Alert", "event": "Flood Warning",
                       "parameters": {"VTEC": ["/O.NEW.KLWX.FA.W.0043.261229T0502Z-261229T1100Z/"]}}}
def warn(g=None, **p):
    w = json.loads(json.dumps(REAL)); w["properties"].update(p); w["geometry"] = g or w["geometry"]; return w
i, = W.read(REAL)
assert i["area"][0] == [38.62, -77.06] and i["risk"] and i["once"] == 0 and i["until"] == 1798542000 and i["key"] == "KLWX.FA.W.0043"
j, = W.read(warn(id="other", parameters={"VTEC": ["/O.EXT.KLWX.FA.W.0043.000000T0000Z-261229T1500Z/"]})); assert j["key"] == i["key"] and j["id"] != i["id"], "the same flood, told on"
assert W.read(warn(parameters={"VTEC": ["/O.CON.KPHI.FL.W.0026.000000T0000Z-000000T0000Z/"]}, ends=None))[0]["once"] == 21, "a river stands high for weeks"
assert W.read(warn(event="Winter Weather Advisory")) == [] and W.read(warn(messageType="Cancel")) == [] and W.read({}) == [] and W.read({**REAL, "geometry": None}) == []
assert len(W.read(warn(g={"type": "MultiPolygon", "coordinates": [REAL["geometry"]["coordinates"]] * 2}))) == 2
big = [[[-95 + k / 1000, 29 + k % 7 / 10] for k in range(900)]]; assert len(W.read(warn(g={"type": "Polygon", "coordinates": big}))[0]["area"]) <= W.POINTS
for k, (_, short, say) in W.KINDS.items():
    assert set(say) == set(F.LANGS) and all(t.count("{d}") == 1 for t in say.values()) and len(short) < 34, k
    assert k.split()[0] in W.URL

XML = b"""<AIRPORT_STATUS_INFORMATION><Update_Time>Tue Dec 29 05:56:06 2026 GMT</Update_Time><Delay_type><Name>Ground Stop Programs</Name><Ground_Stop_List><Program><ARPT>ATL</ARPT><Reason>thunderstorms</Reason><End_Time>12:30 pm EST</End_Time></Program></Ground_Stop_List></Delay_type>
<Delay_type><Name>Ground Delay Programs</Name><Ground_Delay_List><Ground_Delay><ARPT>SFO</ARPT><Reason>wind</Reason><Avg>1 hour and 30 minutes</Avg><Max>4 hours and 16 minutes</Max></Ground_Delay></Ground_Delay_List></Delay_type>
<Delay_type><Name>General Arrival/Departure Delay Info</Name><Arrival_Departure_Delay_List><Delay><ARPT>BOS</ARPT><Reason>WX:Wind</Reason><Arrival_Departure Type="Departure"><Min>16 minutes</Min><Max>30 minutes</Max><Trend>Increasing</Trend></Arrival_Departure></Delay>
<Delay><ARPT>ATL</ARPT><Reason>WX:Thunderstorms</Reason><Arrival_Departure Type="Departure"><Min>46 minutes</Min><Max>1 hour</Max><Trend>Increasing</Trend></Arrival_Departure></Delay></Arrival_Departure_Delay_List></Delay_type>
<Delay_type><Name>Airport Closures</Name><Airport_Closure_List><Airport><ARPT>LAX</ARPT><Reason>!LAX 05/277 LAX AD AP CLSD TO NON SKED TRANSIENT GA ACFT EXC 24HR PPR</Reason><Start>May 27 at 18:26 UTC.</Start><Reopen>May 28 at 16:00 UTC.</Reopen></Airport></Airport_Closure_List></Delay_type></AIRPORT_STATUS_INFORMATION>"""
a = {i["id"].split("-")[1]: i for i in A.read(XML)}
assert set(a) == {"ATL", "SFO", "BOS"}, "LAX is closed to private planes only: not a word"
assert a["SFO"]["say"]["en"] == "Flights into San Francisco are running about 1 hour 30 minutes late on average, because of wind." and a["SFO"]["short"] == "San Francisco: flights +1 h 30"
assert a["BOS"]["say"]["en"] == "Departures at Boston Logan are running up to 30 minutes late, because of wind." and a["BOS"]["say"]["de"] == "Abflüge in Boston Logan sind bis zu 30 Minuten verspätet wegen Wind."
assert a["ATL"]["say"]["en"] == "Flights to Atlanta are being held on the ground right now, because of thunderstorms.", "the stop, not the delay"
assert all(not re.search(r"[{}%]", t) for i in a.values() for t in i["say"].values()) and "IAH" in A.AIRPORTS and "HOU" in A.AIRPORTS
assert A.minutes("1 hour and 30 minutes") == 90 and A.minutes("2 hours") == 120 and A.minutes(None) == 0 and A.item("XXX", "into", 90, "") is None and A.item("SFO", "into", 9, "") is None
for bad in (b"<html>", b'<!DOCTYPE a [<!ENTITY x "y">]><a/>'):
    try: A.read(bad); raise SystemExit("no")
    except (ValueError, SyntaxError): pass

now = 1798516800.0      # 2026-12-29 04:00 UTC
from feeds import _met as M, rain as R
from datetime import datetime, timezone
def sky(*c, mm=(), warm=9, what="cloudy", t0=now - 3600):
    return {"properties": {"timeseries": [{"time": datetime.fromtimestamp(t0 + k * 3600, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "data": {"instant": {"details": {"cloud_area_fraction": v, "air_temperature": warm}},
        "next_1_hours": {"summary": {"symbol_code": what}, "details": {"precipitation_amount": mm[k] if k < len(mm) else 0}}}} for k, v in enumerate(c)]}}
asked = []
clock = type("T", (), {"time": staticmethod(lambda: now)}); S.time = M.time = R.time = clock
def met(j): M.get_json = lambda url, **k: asked.append(url) or j
met(sky(0, 85.2, 41.4, 3)); assert S.sky("29.6,-95.4") is S.ITEM, "now or the next hour"
met(sky(0, 85.2, 61.4, 3)); assert S.sky("29.5,-95.4") is None, "and nothing else"
asked.clear(); met(sky(*[12] * 6))
assert S.sky("29.7,-95.4") is S.ITEM and S.sky("29.7,-95.4") is S.ITEM and len(asked) == 1 and "lat=29.75&lon=-95.35" in asked[0], "the middle of the square, once"
met(sky(*[90] * 6)); assert S.sky("29.8,-95.4") is None
def down(*a, **k): raise OSError("down")
M.get_json = down; assert S.sky("29.9,-95.4") is None and R.along([("29.9,-95.4", 0), ("30.9,-95.4", 60)]) == [], "nobody knows: he keeps quiet"

# rain on the way: dry here, wet there, at the time we are there
W2 = {"29.7": sky(*[50] * 6), "30.7": sky(*[50] * 6, mm=(0, 0, 2, 2), what="rain"), "31.7": sky(*[50] * 6, mm=[6] * 6, what="heavyrain"), "32.7": sky(*[50] * 6, mm=[1] * 6, warm=-1, what="lightrain"), "33.7": sky(*[50] * 6, mm=[1] * 6, warm=-1, what="snow"), "34.7": sky(*[50] * 6, what="fog")}
def by(url, **k):
    lat = float(url.split("lat=")[1].split("&")[0]); return W2["%.1f" % (lat - .05)]
M._kept.clear(); M.get_json = by
go = lambda *s: [(i["id"], i["stop"], i["n"]) for i in R.along([(a + ",-95.4", m) for a, m in s])]
assert go(("29.7", 0), ("30.7", 34)) == [], "not yet when we pass"
assert go(("29.7", 0), ("29.7", 34), ("30.7", 89)) == [("wx-rain", 2, 90)]
assert go(("31.7", 0), ("30.7", 89)) == [], "it only gets better"
assert go(("30.7", 0), ("31.7", 21)) == [("wx-heavy", 1, 20)] and go(("29.7", 0), ("32.7", 13)) == [("wx-ice", 1, 15)] and go(("29.7", 0), ("33.7", 13)) == [("wx-snow", 1, 15)] and go(("29.7", 0), ("34.7", 13)) == [("wx-fog", 1, 15)]
assert go(("29.7", 0)) == [] and R.along([]) == []
for k, r in R.ITEMS.items(): assert set(r["say"]) == set(F.LANGS) and all(t.count("{n}") == 1 for t in r["say"].values()) and F.find("wx-" + k) is r, k
W.load = A.load = lambda: []
assert [i["id"] for i in F.ahead(["29.7,-95.4"], None, [["29.7,-95.4", 0], ["30.7,-95.4", 89]]) if i["id"][:3] in ("wx-", "min")] == ["wx-rain", "mine"]
for junk in ("x", [1], [["../x", 0]], [["29.7,-95.4", "0"]], [["29.7,-95.4", -5]], {}): assert not [i for i in F.ahead(["29.7,-95.4"], None, junk) if i["id"][:3] == "wx-"]
M._asked[:] = [now] * M.HOUR; assert M.hours("55.0,-95.4") is None, "never more than this in an hour"
F._kept.clear()

assert not P.on() and F.items("parks") == [], "no key: off"
pl = P.places([{"parkCode": "olym", "fullName": "Olympic National Park", "name": "Olympic", "latitude": "47.80", "longitude": "-123.66"}, {"parkCode": "x", "latitude": ""}])
rows = [{"parkCode": "olym", "title": "Hurricane Ridge Road - Closed Monday 12/28", "category": "Park Closure"}, {"parkCode": "olym", "title": "Salt Pond Visitor Center CLOSED", "category": "Park Closure"}, {"parkCode": "elsewhere", "title": "Road closed for snow", "category": "Danger"}, {"parkCode": "olym", "title": "NPS 300 Road Conditions", "category": "Caution"}]
k, = P.read(rows, pl); assert k["say"] == {"en": "Olympic National Park posted a notice: Hurricane Ridge Road - Closed Monday 12/28."} and k["names"] == ["olympic"]
assert P.read(rows[1:], pl) == [], "a closed visitor center changes no drive"

# the folder as a whole. What he says about our own places is always there and tested above
ahead = F.ahead
F.ahead = lambda *a: [i for i in ahead(*a) if i["id"] not in ("mine", "known", "slow")]
calls = []
def load(n, r): return lambda: calls.append(n) or r()
W.load, A.load = load("w", lambda: [{**i, "until": time.time() + 999}, {"id": "broken"}, {**i, "id": "z", "area": [[999, 0]]}]), load("a", lambda: 1 / 0)
F._kept.clear()
t = ["38.5,-77.1", "38.6,-77.1"]
got = F.ahead(t); assert [x["id"] for x in got] == [i["id"]], "one feed is down, one item is broken: the good one arrives"
F.ahead(t); assert calls.count("w") == 1 and calls.count("a") == 1, "kept, and a silent one is left alone"
assert F.ahead(["29.7,-95.4"]) == [] and F.ahead(["38.5,-77.1; x", 7]) == [] and F.ahead([]) == []
W.load = lambda: 1 / 0; u, had, heard = F._kept["weather"]
F._kept["weather"] = (0, had, heard); assert len(F.ahead(t)) == 1, "no answer: what we knew stays"
F._kept["weather"] = (0, had, time.time() - W.OLD - 1); assert F.ahead(t) == [], "but not forever"
F._kept["weather"] = (time.time() + 99, [{**i, "until": time.time() - 1}], time.time()); assert F.ahead(t) == [], "over is over"
F._kept["airports"] = (time.time() + 99, list(a.values()), time.time())
assert [x["id"] for x in F.ahead(["37.6,-122.4"])] == [a["SFO"]["id"]] and F.ahead(["36.0,-122.4"]) == []
for bad in ("x", None, {"a": 1}):
    try: F.ahead(bad); raise SystemExit("no")
    except ValueError: pass
w = F.works(); assert w["parks"]["on"] is False and w["airports"]["items"] == 3 and "sun" not in w

# his own voice says only what the server itself gave out
C._post = lambda *a: b"mp3"; os.environ["ELEVENLABS_API_KEY"] = "x"
F._kept["weather"] = (time.time() + 99, [i], time.time())
r = C.line({"kind": "feed", "id": i["id"], "m": 6437, "imp": True}); assert r["text"] == "Flood warning, 4 miles ahead. If water covers the road, turn around." and r["sound"], r
assert C.line({"kind": "feed", "id": i["id"], "m": 0})["text"] == "Flood warning. If water covers the road, turn around."
assert C.line({"kind": "feed", "id": "sun", "m": 3000, "n": 6, "imp": False})["text"] == "Low sun in your eyes, 3 kilometers ahead, for about 6 minutes."
for bad in ({"id": "say this please", "m": 0}, {"id": i["id"], "m": -1}, {"id": i["id"], "m": "x"}, {"id": "sun", "m": 0, "n": 1e9}, {}):
    try: C.line({"kind": "feed", **bad}); raise SystemExit("no")
    except ValueError: pass

src = open("main.py", encoding="utf-8").read()
assert '_read("feeds.js")' in src and '@app.post("/api/feeds")' in src and '@app.get("/api/feeds")' in src
print("feeds (server): ok")
