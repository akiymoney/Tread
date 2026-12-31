"""The sponsor desk: what phones get, what the owner may save, and that a database that is away never empties the card."""
import base64
import json
import os
import re
from pathlib import Path

import cv2
import numpy as np

os.environ.pop("DATABASE_URL", None)
import sponsors as S

HERE = Path(__file__).resolve().parent


def b64(w, h, kind=".png"):
    img = np.zeros((h, w, 3), np.uint8)
    img[:, : w // 2] = (40, 90, 200)
    return "data:image/x;base64," + base64.b64encode(cv2.imencode(kind, img)[1].tobytes()).decode()


def no(status, f, *a):
    try:
        f(*a)
    except S.No as e:
        assert e.status == status, (e.status, e.text)
        return e.text
    raise AssertionError("allowed")


# without a database: the folder that comes with the app
first = S.public()
assert [(x["name"], x["spot"]) for x in first] == [("Miranda Oben", "trip"), ("Treadrive", "trip"), ("Miranda Oben", "map"), ("Treadrive", "map")] and all(1 <= len(x["pics"]) <= S.MOST for x in first)
for s in S.folder():
    for p in s["pics"]:
        img = cv2.imdecode(np.frombuffer(base64.b64decode(p["data"]), np.uint8), cv2.IMREAD_COLOR)
        assert img.shape == (S.H, S.W, 3) and len(p["data"]) < 89_000
        assert S._link(p["link"]) == p["link"]
src = first[0]["pics"][0]["src"]
assert S.picture(re.fullmatch(r"/api/sponsors/([0-9a-f]{21})\.webp", src)[1])[:4] == b"RIFF" and S.picture("0" * 21) is None
no(503, S.desk)
four = S.folder(); S.folder = lambda: four[:1]          # from here on one is enough


class Rows(list):
    def fetchall(self):
        return json.loads(json.dumps(list(self)))

    def fetchone(self):
        return self[0] if self else None


class Fake:
    """Just enough of a database for these five questions."""
    table = None
    counts = {}
    pause = None

    def execute(self, q, a=()):
        if "to_regclass" in q:
            return Rows([{"t": None if Fake.table is None else "sponsors"}])
        if q.startswith("ALTER") or "sponsor_counts (sponsor text" in q:
            pass
        elif q.startswith("INSERT INTO sponsor_counts"):
            x = Fake.counts.setdefault(a[0], [0] * 6); x[:] = [m + n for m, n in zip(x, a[1:])]
        elif q.startswith("SELECT sponsor"):
            assert a in ((0, 0), (7, 7), (30, 30))
            return Rows([{"sponsor": k, "seen": v[0], "taps": v[1], "pins": v[2], "went": v[3], "looks": v[4], "mapped": v[5], "since": "2026-12-28"} for k, v in Fake.counts.items()])
        elif q.startswith("DELETE FROM sponsor_counts"):
            Fake.counts.pop(a[0], None)
        elif "sponsor_pause" in q:
            if q.startswith("INSERT"):
                Fake.pause = a
            return Rows([{"trip": Fake.pause[0], "map": Fake.pause[1]}] if q.startswith("SELECT") and Fake.pause else [])
        elif q.startswith("CREATE"):
            Fake.table = {}
        elif q.startswith("INSERT"):
            Fake.table[a[0]] = dict(zip(("id", "name", "link", "until", "live"), a), pics=json.loads(a[5]), area=json.loads(a[6]) if a[6] else None, shop=json.loads(a[7]) if a[7] else None, spot=a[8])
        elif q.startswith("DELETE"):
            Fake.table.pop(a[0], None)
        elif q.startswith("SELECT 1"):
            return Rows([1] if a[0] in Fake.table else [])
        else:
            return Rows(Fake.table.values())
        return Rows()

    def commit(self): pass
    def close(self): pass
    def __enter__(self): return self
    def __exit__(self, *a): return False


import sys
import types
pg, r = types.ModuleType("psycopg"), types.ModuleType("psycopg.rows")
r.dict_row = None
pg.rows, pg.connect = r, lambda *a, **k: Fake()
sys.modules.update({"psycopg": pg, "psycopg.rows": r})
os.environ["DATABASE_URL"] = "x"

d = S.desk()
assert [x["id"] for x in d] == ["first"] and d[0]["live"], "the first time the folder goes in"
assert S.pause() == {"trip": 13, "map": 13}; S.rest({"seconds": 34, "spot": "trip"}); assert S.pause() == {"trip": 34, "map": 13}, "the owner's pause, one per bucket"
S.rest({"seconds": 21, "spot": "map"}); assert S.pause() == {"trip": 34, "map": 21}
for bad in ({}, {"seconds": 12}, {"seconds": "34"}, {"seconds": 0}, {"seconds": True}, {"seconds": 13, "spot": "x"}):
    try:
        S.rest(dict({"spot": "trip"}, **bad)); raise SystemExit("no")
    except S.No as e:
        assert e.status == 400
new = {"spot": "trip", "name": " Shop   one ", "link": "shop.example/a", "until": "2099-01-31", "live": True, "pics": [{"src": b64(960, 240)}, {"src": b64(1280, 320, ".jpg"), "link": "https://b.example"}]}
d = S.save(new)
one = d[1]
assert (one["name"], one["link"], len(one["pics"])) == ("Shop one", "https://shop.example/a", 2) and len(S.public()) == 2, "saved: the next phone has it"
# changed without sending the pictures again, in another order
d = S.save(dict(one, name="Shop 1", live=False, pics=one["pics"][::-1]))
assert d[1]["name"] == "Shop 1" and d[1]["pics"] == one["pics"][::-1] and len(d) == 2
assert len(S.public()) == 1, "a draft is not shown"
S.save(dict(one, until="2020-01-01"))
assert len(S.public()) == 1, "nor is one that has ended"
assert S.save(dict(one, spot="map"))[1]["spot"] == "map" and [x["spot"] for x in S.public()] == ["trip", "map"], "moved to the other bucket, the first one stays"
S.save(dict(one, until="2020-01-01"))
for bad in ({"spot": ""}, {"spot": "x"}, {"name": ""}, {"name": "x" * 56}, {"link": "javascript:alert(1)"}, {"link": "http://a.example"}, {"link": 'https://a.example/"x'}, {"until": "soon"}, {"until": "2027-02-30"},
            {"pics": []}, {"pics": [{"src": b64(960, 240)}] * 4}, {"pics": "x"}, {"pics": [1]}, {"pics": [{"src": b64(500, 500)}]}, {"pics": [{"src": "data:,PHN2Zz4="}]}, {"pics": [{"src": "%%%"}]},
            {"pics": [{"src": b64(960, 240), "link": "data:text/html,x"}]}):
    no(400, S.save, dict(new, **bad))
no(409, S.save, dict(new, pics=[{"src": "/api/sponsors/%s.webp" % ("0" * 21)}]))
no(404, S.save, dict(new, id="gone"))
# where: everywhere, or around a place
Z = {"lat": 29.7604, "lon": -95.3698, "miles": 21, "name": "Houston, Texas"}
d = S.save(dict(one, area=Z))
assert d[1]["area"] == Z and S.public()[1]["area"] == Z and S.public()[0]["area"] is None
for bad in (dict(Z, miles=22), dict(Z, lat=91), dict(Z, lat="x"), dict(Z, name=" "), dict(Z, lon=float("nan")), {"miles": 21}, "Houston"):
    no(400, S.save, dict(one, area=bad))
assert S.save(dict(one, area=None))[1]["area"] is None
# the shop on the map: an exact spot and a square logo, kept when it is saved again without sending it
M = {"lat": 29.760412, "lon": -95.369803, "name": "1200 Main Street, Houston", "src": b64(288, 288)}
d = S.save(dict(one, shop=M)); m = S.public()[1]["shop"]
assert (m["lat"], m["lon"], m["name"]) == (M["lat"], M["lon"], M["name"]) and S.public()[0]["shop"] is None
logo = cv2.imdecode(np.frombuffer(S.picture(m["src"][14:35]), np.uint8), cv2.IMREAD_COLOR)
assert logo.shape == (144, 144, 3) and S.save(dict(one, shop=m))[1]["shop"] == m
for bad in (dict(M, src=""), dict(M, src=b64(960, 240)), dict(M, src=b64(55, 55)), dict(M, lat=91), dict(M, lon="x"), dict(M, name=""), {"src": M["src"]}, "Houston"):
    no(400, S.save, dict(one, shop=bad))
no(409, S.save, dict(one, shop=dict(M, src="/api/sponsors/%s.webp" % ("0" * 21))))
S.count(one["id"], "pin", "z"); S.count(one["id"], "pin", "z"); S.count(one["id"], "go", "z"); no(400, S.count, "plus", "pin")
assert [(x["pins"], x["went"], x["shop"]) for x in S.results() if x["id"] == one["id"]] == [(2, 1, True)]
S.count(one["id"], "look"); S.count(one["id"], "seen", "", "map"); S.count(one["id"], "seen", "", "trip"); x = next(x for x in S.results() if x["id"] == one["id"]); assert (x["looks"], x["mapped"]) == (1, 1), "in sight, and seen on the open map"
Fake.counts.clear(); assert S.save(dict(one, shop=None))[1]["shop"] is None
# what a tap does, for each picture: the link, the way to an address, or a call
G = {"act": "go", "to": {"lat": 29.760412, "lon": -95.369803, "name": " 1200  Main Street, Houston"}}
C = {"act": "call", "phone": "+1 (713) 555-0100", "to": G["to"]}
three = [dict(one["pics"][0], tap=G), dict(one["pics"][1], tap=C), {"src": b64(960, 240, ".jpg"), "link": "menu.example"}]
d = S.save(dict(one, pics=three)); got = [p["tap"] for p in S.public()[1]["pics"]]
assert got == [{"act": "go", "to": {"lat": 29.760412, "lon": -95.369803, "name": "1200 Main Street, Houston"}}, {"act": "call", "phone": "+17135550100"}, None] == [p["tap"] for p in d[1]["pics"]] and d[1]["pics"][2]["link"] == "https://menu.example"
assert S.save(d[1])[1]["pics"] == d[1]["pics"], "saved again without a change: the same"
for bad in ({"act": "buy"}, {"act": "go"}, {"act": "go", "to": {"lat": 91, "lon": 1, "name": "x"}}, {"act": "go", "to": "Houston"}, {"act": "call"}, {"act": "call", "phone": "tel:1"}, {"act": "call", "phone": "555"}, "go"):
    no(400, S.save, dict(one, pics=[dict(one["pics"][0], tap=bad)]))
S.save(one)
# seen and tapped: totals, only for what is live, and not without end
S.count("first", "seen", "a"); S.count("first", "seen", "b"); S.count("first", "tap", "a")
no(400, S.count, "first", "love"); no(400, S.count, "gone", "seen"); no(400, S.count, None, "seen")
r = S.results(7)
assert [(x["id"], x["seen"], x["taps"]) for x in r] == [("first", 2, 1), (one["id"], 0, 0), ("plus", 0, 0)], r
S.count("plus", "seen", "c"); S.count("plus", "seen", "c"); S.count("plus", "tap", "c")
r = S.results()
assert [(x["id"], x["seen"], x["taps"]) for x in r][-1] == ("plus", 2, 1) and len(r) == 3 and all(x["id"] != "plus" for x in S.public() + S.desk()), "Plus is counted, and is no campaign"
S.results("7; DROP TABLE sponsors")
S._told["by"]["a"] = S.ADDRESS_DAY; no(429, S.count, "first", "seen", "a"); S.count("first", "seen", "b")
S.remove(one["id"])
S.remove("first")
assert S.desk() == [] and S.public() == [], "everybody deleted stays deleted: the folder does not come back"
S.save(new)


def away(*a, **k):
    raise OSError("postgres://secret")


pg.connect = away
S._now["till"] = 0
assert len(S.public()) == 1, "the database is away: the last answer stays"
S._now.update(rows=None, till=0)
assert S.public()[0]["name"] == first[0]["name"], "never had one: the folder"

m = (HERE / "main.py").read_text(encoding="utf-8")
desk = m[m.index("async def _desk"):m.index('@app.get("/api/light")')]
assert desk.index("not PASSWORD") < desk.index("require_auth(request)") < desk.index("request.json()"), "the owner first, then what was sent"
assert desk.count("await _desk(request") == 9 == desk.count('@app.')
page = (HERE / "banners/desk.html").read_text(encoding="utf-8")
assert "innerHTML" not in page and "innerHTML" not in (HERE / "banners/results.html").read_text(encoding="utf-8")
price = (HERE / "campaigns.html").read_text(encoding="utf-8")
assert all(x in price for x in ("$34", "$89", "$233"))
assert price.count("<span>Sample ad</span>") == 2 and "The shops are made up" in price and "<dt>0</dt><dd>sounds, and never over the camera view</dd>" in price, "only what is true"
bars = [(HERE / "banners" / (n + ".html")).read_text(encoding="utf-8") for n in ("home", "desk", "results")]
bars = [(b.split("<nav>")[1].split("</nav>")[0], "innerHTML" in b) for b in bars]
assert len({b.replace(' aria-current="page"', "") for b, _ in bars}) == 1 and all(b.count("aria-current") == 1 and not x for b, x in bars), "one menu on every admin page"
assert '<a class="chip" id="home" href="/admin">' in (HERE / "x/admin.html").read_text(encoding="utf-8") and '@app.get("/admin/toy")' in m
plus = (HERE / "plus.html").read_text(encoding="utf-8")
assert '@app.get("/plus")' in m and "Coming soon" in plus and "$1.99<" in plus and "$12.99<" in plus and "innerHTML" not in plus and 'src="http' not in plus and 'href="http' not in plus
print("sponsors: ok")
