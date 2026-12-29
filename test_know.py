"""Trae's book: the feeds' own numbers, squares only, and no answer is never good news."""
import json
import time

import directions as D
import feeds
import know
from feeds import _met, weather

T0 = time.time() // 3600 * 3600
ASKED = []


def met(url, **k):
    ASKED.append(url)
    if "lat=10.05" in url:
        raise OSError("down")
    rows = []
    for h in list(range(0, 60)) + list(range(60, 216, 6)):
        wet = 3 <= h < 6
        d = {"instant": {"details": {"cloud_area_fraction": 90 if wet else 5, "air_temperature": 10 + h % 24 / 4, "wind_speed": 3}}}
        n = {"summary": {"symbol_code": "rain" if wet else "clearsky_night"}, "details": {"precipitation_amount": 2 if wet else 0}}
        d["next_1_hours" if h < 60 else "next_6_hours"] = n
        rows.append({"time": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(T0 + h * 3600)), "data": d})
    return {"properties": {"timeseries": rows}}


_met.get_json = met
r = know.look({"about": "weather", "stops": [["29.7,-95.4", 0]]})["rows"]
assert len(r) == 60 + 26 and r[0][1] == 10 and r[0][2:4] == ["", "clear"] and r[3][2] == "rain" and r[-1][6] == 6
assert all(len(x) == 7 for x in r) and json.dumps(r)
n = len(ASKED)
know.look({"about": "weather", "stops": [["29.7,-95.4", 0]]})
assert len(ASKED) == n, "asked once for everybody there"
assert know.look({"about": "weather", "stops": [["10.0,10.0", 0]]}) == {"rows": None}, "no answer is said as no answer"
t = know.look({"about": "trip", "stops": [["29.7,-95.4", 0], ["31.0,-96.0", 240], ["10.0,10.0", 300], ["32.7,-96.8", 700]]})["rows"]
assert t[0][2] == "" and t[1][2] == "rain" and t[2] is None and t[3][2] == "", t

weather.load = lambda: [{"id": "f1", "key": "f", "say": {"en": "Flash flood warning{d}."}, "short": "Flash flood warning", "area": [[29.7, -95.5], [29.8, -95.5], [29.8, -95.3]], "risk": True, "until": time.time() + 999, "once": 0},
                        {"id": "f2", "key": "g", "say": {"en": "Old{d}."}, "short": "Old", "area": [[29.7, -95.5], [29.8, -95.5], [29.8, -95.3]], "risk": True, "until": time.time() - 9, "once": 0}]
w = know.look({"about": "warnings", "tiles": ["29.7,-95.4"]})
assert w["ok"] and [i["short"] for i in w["items"]] == ["Flash flood warning"]
assert know.look({"about": "warnings", "tiles": ["40.0,-80.0"]})["items"] == []
assert know.look({"about": "warnings", "tiles": ["%d.0,-80.0" % (n % 80) for n in range(120)] + ["29.7,-95.4"]})["items"], "the whole road, not only its start"
feeds.FEEDS["airports"].load = lambda: (_ for _ in ()).throw(OSError("down"))
a = know.look({"about": "airports"})
assert a["ok"] is False and len(a["ports"]) > 40, "silence is not 'no delays'"
feeds._kept.clear()
from feeds import airports
feeds.FEEDS["airports"].load = lambda: [airports.item("HOU", "stop", 0, "thunderstorms")]
a = know.look({"about": "airports"})
assert a["ok"] and [p[4] for p in a["ports"] if p[0] == "HOU"][0].startswith("Flights to Houston Hobby") and [p[4] for p in a["ports"] if p[0] == "IAH"] == [""]

for bad in ({}, [], {"about": "stocks"}, {"about": "weather"}, {"about": "weather", "stops": [["29.76,-95.37", 0]]}, {"about": "trip", "stops": [["29.7,-95.4", "0"]]}, {"about": "trip", "stops": [["29.7,-95.4", 9999]]}, {"about": "weather", "stops": [["99.0,1.0", 0]]}, {"about": "warnings", "tiles": "x"}):
    try:
        know.look(bad)
        raise SystemExit("took %r" % (bad,))
    except ValueError:
        pass
try:
    for i in range(know.EACH + 1):
        know.look({"about": "airports"}, "one")
    raise SystemExit("no limit")
except D.Refused:
    pass
src = open("main.py", encoding="utf-8").read()
assert '@app.post("/api/know")' in src and '_read("know.js"), _read("ear.js"), _read("reports.js"), _read("trae.js")' in src
print("know: ok")
