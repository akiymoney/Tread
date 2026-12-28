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
assert len(first) == 1 and 1 <= len(first[0]["pics"]) <= S.MOST
for s in S.folder():
    for p in s["pics"]:
        img = cv2.imdecode(np.frombuffer(base64.b64decode(p["data"]), np.uint8), cv2.IMREAD_COLOR)
        assert img.shape == (S.H, S.W, 3) and len(p["data"]) < 89_000
        assert S._link(p["link"]) == p["link"]
src = first[0]["pics"][0]["src"]
assert S.picture(re.fullmatch(r"/api/sponsors/([0-9a-f]{21})\.webp", src)[1])[:4] == b"RIFF" and S.picture("0" * 21) is None
no(503, S.desk)


class Rows(list):
    def fetchall(self):
        return json.loads(json.dumps(list(self)))

    def fetchone(self):
        return self[0] if self else None


class Fake:
    """Just enough of a database for these five questions."""
    table = None

    def execute(self, q, a=()):
        if "to_regclass" in q:
            return Rows([{"t": None if Fake.table is None else "sponsors"}])
        if q.startswith("CREATE"):
            Fake.table = {}
        elif q.startswith("INSERT"):
            Fake.table[a[0]] = dict(zip(("id", "name", "link", "until", "live"), a), pics=json.loads(a[5]))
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
new = {"name": " Shop   one ", "link": "shop.example/a", "until": "2099-01-31", "live": True, "pics": [{"src": b64(960, 240)}, {"src": b64(1280, 320, ".jpg"), "link": "https://b.example"}]}
d = S.save(new)
one = d[1]
assert (one["name"], one["link"], len(one["pics"])) == ("Shop one", "https://shop.example/a", 2) and len(S.public()) == 2, "saved: the next phone has it"
# changed without sending the pictures again, in another order
d = S.save(dict(one, name="Shop 1", live=False, pics=one["pics"][::-1]))
assert d[1]["name"] == "Shop 1" and d[1]["pics"] == one["pics"][::-1] and len(d) == 2
assert len(S.public()) == 1, "a draft is not shown"
S.save(dict(one, until="2020-01-01"))
assert len(S.public()) == 1, "nor is one that has ended"
for bad in ({"name": ""}, {"name": "x" * 56}, {"link": "javascript:alert(1)"}, {"link": "http://a.example"}, {"link": 'https://a.example/"x'}, {"until": "soon"}, {"until": "2027-02-30"},
            {"pics": []}, {"pics": [{"src": b64(960, 240)}] * 4}, {"pics": "x"}, {"pics": [1]}, {"pics": [{"src": b64(500, 500)}]}, {"pics": [{"src": "data:,PHN2Zz4="}]}, {"pics": [{"src": "%%%"}]},
            {"pics": [{"src": b64(960, 240), "link": "data:text/html,x"}]}):
    no(400, S.save, dict(new, **bad))
no(409, S.save, dict(new, pics=[{"src": "/api/sponsors/%s.webp" % ("0" * 21)}]))
no(404, S.save, dict(new, id="gone"))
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
assert desk.count("await _desk(request") == 3 == desk.count('@app.')
page = (HERE / "banners/desk.html").read_text(encoding="utf-8")
assert "innerHTML" not in page
print("sponsors: ok")
