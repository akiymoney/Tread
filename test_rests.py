"""Rest stops: real ones, on the right side of the road, and an old list rather than none. The lines are from the real list."""
import json

import feeds
import rests as R

row = lambda n, w, a=30.0, o=-95.0: {"attributes": {"nhs_rest_stop": n, "highway_route": w, "latitude": a, "longitude": o}}
for n, w, want in (("NHS Rest Stop or Truck Facility 13", "I-10E", "Rest stop, I-10 East"), ("NHS Rest Stop or Truck Facility 80", "US59S", "Rest stop, US-59 South"), ("NHS Rest Area\nJackson County I-10 WB", "I-10 WB", "Rest stop, I-10 West"),
                   ("Funks Grove SB", "I-55SB", "Rest stop, I-55 South"), ("Aliso Creek Southbound", "I-5S", "Rest stop, I-5 South"), ("Prairie View NB", "I-57", "Rest stop, I-57 North"), ("Shandon", "Hwy 46", "Rest stop, Highway 46"),
                   ("Buchanan Springs", "US 020", "Rest stop, US-20"), ("The Maples", "OR 022", "Rest stop, OR-22"), ("Grand Prairie Rest Area", "I-49", "Rest stop, I-49"), ("Welcome Center", "US-231S", "Welcome center, US-231 South"),
                   ("Georgia Visitor Information Center - Ringgold", "I-75S", "Welcome center, I-75 South"), ("CT Service Plaza- Fairfield SB", "I-95S", "Service plaza, I-95 South"), ("Emporia Service Area", "I-35 NB & SB", "Service plaza, I-35"),
                   ("Wolcott Rest Area Southbound (I-65S, MM195)", "I-65N", "Rest stop, I-65"), ("TW Hinsdale Oasis", "(I-94/I-294/I-80)EB", "Service plaza, I-94 East"), ("Parking/Rest Area", "I-90E", "Rest stop, I-90 East"),
                   ("Fruitland SB (RA)", "I-55S", "Rest stop, I-55 South"), ("Tamarack", "I77", "Rest stop, I-77"), ("Catawba County Rest Area WBL", "I-40W", "Rest stop, I-40 West")):
    got = R.read([row(n, w)])
    assert got and got[0][0] == want, (n, w, got)
for n in ("Weigh Station", "WS I-70 WB Marshall", "Bow Hill (POE) Weigh Station", "LaPlace Weigh Scale", "Mineola EB (TPF)", "Golconda Truck Turnout EB", "Route 24 Truck Pull-Off", "West Memphis Truck Parking (B)", "Dotsero Truck Parking", "UNKNOWN", "",
          "NHS Parking Area, No Facilities", "NHS Parking Area\nJones County I-59 NB", "Westminster South Parking Area", "Emigrant Pass WB Parking", "Bennington Chain-Up/Down Site", "Larkspur Chain Station", "Safety & Weight Enforcement Facility #54", "Colchester North Weight Station"):
    assert not R.read([row(n, "I-10E")]), n
assert not R.read([row("Charles Reynolds", "NA"), row("Snapper Creek Service Plaza", "HEFT"), {"attributes": None}, {}, row("X", "I-10E", None), row("X", "I-10E", 0, 0)]), "no road, no place: no sticker"
two = R.read([row("A", "I-10E", 29.69327, -96.60998), row("B", "I-10W", 29.69426, -96.61044), row("A trucks", "I-10E", 29.6935, -96.6101)])
assert [x[4] for x in two] == ["E", "W"], "one for each side, and not twice"

n = []
def get(url, **k):
    n.append(url); at = 1000 * (len(n) - 1)
    return json.dumps({"features": [row("Stop", "I-10E", 25 + i / 100, -90) for i in range(at, min(at + 1000, 1500))], "exceededTransferLimit": at == 0}).encode()
feeds.get = get
assert len(R.stops()) == 1500 and len(n) == 2 and "resultOffset=1000" in n[1]
assert len(R.stops()) == 1500 and len(n) == 2, "asked once a day"
R._kept[0] = 0
feeds.get = lambda *a, **k: 1 / 0
assert len(R.stops()) == 1500, "yesterday's list rather than none"
R._kept[:] = [0, []]
assert R.stops() == []
print("rests: ok")
