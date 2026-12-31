"""From a sponsor's hands to the road: what may be sent, who sees it, and that nothing is on the road before the owner said so."""
import base64
import datetime
import re

import cv2
import numpy as np

import test_accounts as T                                                  # the same little database, and phones made of code
import accounts as A
import sponsors as S
import waiting as W
from pathlib import Path

no, HERE = T.no, Path(__file__).resolve().parent


def pic(shade, w=960, h=240):
    return "data:image/png;base64," + base64.b64encode(cv2.imencode(".png", np.full((h, w, 3), shade, np.uint8))[1].tobytes()).decode()


def member(mail, name="Corner Coffee"):
    T.fresh()
    return A.join(T.Phone().make(T.ask(mail, name)), "1")


SHOP = {"lat": 29.76, "lon": -95.36, "name": "1200 Main Street, Houston"}
GO, CALL = {"act": "go", "to": SHOP}, {"act": "call", "phone": "(713) 555-0100"}
want = lambda **x: {"kind": "trip", "pics": [{"src": pic(21), "tap": GO}, {"src": pic(89), "tap": CALL}, {"src": pic(144), "link": "corner.example/menu"}], "area": dict(SHOP, miles=13), "months": 3, **x}
road = lambda: [s["name"] for s in S.public()]
S.rows(True); before = road()
me, other = member("me@corner.example"), member("other@shop.example", "Other")

for bad in ({}, want(pics=[]), want(kind="x"), want(kind=None), want(kind=["trip"]), want(kind="pin"), want(pics=[{"src": pic(1), "tap": CALL}] * 4), want(pics=["x"]), want(months=2), want(months=True), want(months="3"), want(area={"lat": 1}), want(pics=[{"src": "x", "tap": CALL}]),
            want(pics=[{"src": pic(1), "link": "javascript:alert(1)"}]), want(pics=[{"src": pic(1), "tap": {"act": "call", "phone": "911"}}]), want(pics=[{"src": pic(1, 300, 300), "tap": CALL}])):
    no(400, W.send, me, bad)
assert no(400, W.send, me, want(pics=[{"src": pic(1), "tap": CALL}, {"src": pic(2)}])) == "Photo 2: pick what a tap does"

p = W.send(me, want()); c = p["campaigns"][0]
assert p["name"] == "Corner Coffee" and c["state"] == "sent" and [bool(x["tap"]) for x in c["pics"]] == [True, True, False] and c["pics"][2]["link"] == "https://corner.example/menu"
assert road() == before and S.picture(c["pics"][0]["src"][14:-5]) is None, "nothing is on the road, and no stranger gets the picture"
assert W.page(other)["campaigns"] == []

# somebody else's campaign and pictures are out of reach
no(409, W.send, other, want(id=c["id"])); W.leave(other, {"id": c["id"]}); assert len(W.page(me)["campaigns"]) == 1
no(409, W.send, other, want(pics=[{"src": c["pics"][0]["src"], "tap": CALL}]))

# the line: oldest first. A change keeps the place
T.Db.file.execute("UPDATE sponsor_campaigns SET sent='2026-01-01 00:00:00'"); W.send(other, want(months=1))
L = W.line()["line"]; assert [k["name"] for k in L] == ["Corner Coffee", "Other"] and L[0]["price"] == 89 and L[1]["price"] == 34 and L[0]["email"] == "me@corner.example"
seen = L[0]["mark"]; W.send(me, want(id=c["id"], pics=[{"src": c["pics"][1]["src"], "tap": CALL}]))
no(409, W.decide, {"what": "live", "id": c["id"], "mark": seen}); assert road() == before, "he only ever approves what he looked at"
L = W.line()["line"]; assert [k["name"] for k in L] == ["Corner Coffee", "Other"] and len(L[0]["pics"]) == 1

# asked for a change, changed, live
now = lambda: next(k for k in W.line()["line"] if k["id"] == c["id"])["mark"]
no(400, W.decide, {"what": "change", "id": c["id"], "mark": now()}); no(400, W.decide, {"what": "x", "id": c["id"], "mark": now()})
got = W.decide({"what": "change", "id": c["id"], "mark": now(), "said": "A bit dark"}); assert got["away"] == 1 and len(got["line"]) == 1
k = W.page(me)["campaigns"][0]; assert k["state"] == "change" and k["said"] == "A bit dark"
W.send(me, want(id=c["id"], shop=dict(SHOP, src=pic(55, 288, 288)))); assert W.page(me)["campaigns"][0]["said"] == ""
no(400, W.decide, {"what": "live", "id": c["id"], "mark": now(), "new": {"3": pic(5)}}); assert W.page(me)["campaigns"][0]["state"] == "sent", "all of it or nothing"
W.decide({"what": "live", "id": c["id"], "mark": now(), "new": {"1": pic(233)}})
day = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d"); up = next(s for s in S.public() if s["id"] == c["id"])
assert up["name"] == "Corner Coffee" and up["until"] == W.last(day, 3) and up["area"]["miles"] == 13 and up["shop"]["name"] == SHOP["name"] and up["pics"][0]["tap"]["to"]["name"] == SHOP["name"] and all(S.picture(x["src"][14:-5]) for x in up["pics"])
assert up["pics"][1]["src"] == W.page(me)["campaigns"][0]["pics"][1]["src"], "the better photo is theirs too"
k = W.page(me)["campaigns"][0]; assert k["state"] == "live" and k["until"] == up["until"]
no(409, W.send, me, want(id=c["id"])); W.leave(me, {"id": c["id"]}); assert W.page(me)["campaigns"][0]["state"] == "live"
T.Db.file.execute("INSERT INTO sponsor_counts VALUES (?,?,5,3,1,2,4,0)", (c["id"], day)); k = W.page(me)["campaigns"][0]; assert (k["seen"], k["taps"], k["went"]) == (5, 3, 2)
T.Db.file.execute("UPDATE sponsors SET until='2026-01-01' WHERE id=?", (c["id"],)); assert W.page(me)["campaigns"][0]["state"] == "over"
again = W.send(me, want(pics=[{"src": k["pics"][0]["src"], "tap": CALL}])); assert sorted(x["state"] for x in again["campaigns"]) == ["over", "sent"], "run it again, with the pictures they already sent"
A._hits.clear()
for _ in range(W.MOST - 1):
    W.send(me, want())
no(409, W.send, me, want()); A._hits.clear()

# turned down, and gone
x = next(k for k in W.line()["line"] if k["name"] == "Other"); W.decide({"what": "no", "id": x["id"], "mark": x["mark"]}); assert W.page(other)["campaigns"][0]["state"] == "no"; assert W.leave(other, {"id": x["id"]})["campaigns"] == []
T.Db.file.execute("UPDATE sponsors SET until='' WHERE id=?", (c["id"],)); S.rows(True); assert "Corner Coffee" in road()
A.remove((me["id"], 1)); assert road() == before and not T.Db.file.execute("SELECT 1 AS x FROM sponsor_campaigns WHERE member=?", (me["id"],)).fetchone(), "an account that is deleted takes its card off the road"
assert W.last("2027-01-31", 1) == "2027-02-28" and W.last("2026-12-29", 1) == "2027-01-29" and W.last("2028-02-29", 12) == "2029-02-28"

page = (HERE / "banners/waiting.html").read_text(encoding="utf-8"); fit = (HERE / "banners/fit.js").read_text(encoding="utf-8")
assert "innerHTML" not in page + fit and "<!--FIT-->" in page and "<!--FIT-->" in (HERE / "banners/desk.html").read_text(encoding="utf-8") and "<!--FIT-->" in (HERE / "campaigns.html").read_text(encoding="utf-8")
assert all("$%d" % v in (HERE / "campaigns.html").read_text(encoding="utf-8") for p in W.PLANS.values() for v in p.values()) and "print(" not in (HERE / "waiting.py").read_text(encoding="utf-8")

# four things to buy, four places. The page, the server and the phone agree on every price and every place
page_ = (HERE / "campaigns.html").read_text(encoding="utf-8")
for k, p in W.PLANS.items():
    assert re.search(k + r":\['[^']+','[^']+',\{" + ",".join("%d:%d" % x for x in p.items()) + r"\}\]", page_), "the page asks another price for " + k
assert all(W.PLANS["map"][m] + W.PLANS["trip"][m] == W.PLANS["both"][m] for m in (1, 3, 12)), "both cards cost what the two cost"
assert set(W.PLANS) == set(S.KINDS) == set(W.pay.NAMES)
logo = "data:image/png;base64," + base64.b64encode(cv2.imencode(".png", np.full((288, 288, 3), 77, np.uint8))[1].tobytes()).decode()
buyer = member("places@shop.example", "Four"); T.fresh()
p = W.send(buyer, want(kind="pin", months=1, shop=dict(SHOP, src=logo)))["campaigns"][0]
assert (p["kind"], p["pics"], p["area"]) == ("pin", [], None) and p["shop"]["name"] == SHOP["name"], "a sticker: the logo and the address, no pictures, no miles"
x = next(k for k in W.line()["line"] if k["id"] == p["id"]); assert (x["kind"], x["price"]) == ("pin", 13)
W.decide({"what": "live", "id": p["id"], "mark": x["mark"]}); up = next(s for s in S.public() if s["id"] == p["id"]); assert up["spot"] == "pin" and up["pics"] == [] and up["shop"]
for k in ("map", "both"):
    T.fresh(); c = next(q for q in W.send(buyer, want(kind=k))["campaigns"] if q["state"] == "sent"); x = next(q for q in W.line()["line"] if q["id"] == c["id"])
    assert x["price"] == W.PLANS[k][3]; W.decide({"what": "live", "id": c["id"], "mark": x["mark"]}); assert next(s for s in S.public() if s["id"] == c["id"])["spot"] == k
T.Db.file.execute("INSERT INTO sponsor_counts VALUES (?,?,8,1,0,1,0,5)", (c["id"], day)); q = next(q for q in W.page(buyer)["campaigns"] if q["id"] == c["id"]); assert (q["seen"], q["mapped"], q["began"]) == (8, 5, day)
print("waiting: ok")

for f in ("accounts.py", "waiting.py", "sponsors.py"):
    assert not re.search(r"\b(FROM|INTO|UPDATE|TABLE|EXISTS|JOIN) campaigns\b", open(f, encoding="utf-8").read()), "another app of ours owns the table named campaigns"
