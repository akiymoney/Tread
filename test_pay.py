"""Money: paid once, by the right price, into the line only when paid, and back when we say no. And the way in for somebody who lost a phone."""
import os

import test_waiting as W0                                                   # the same little database, phones and pictures
import accounts as A
import mail
import pay
import sponsors as S
import waiting as W

T, no, want, member = W0.T, W0.no, W0.want, W0.member
os.environ["STRIPE_KEY"] = "test"
bills, back, posts, away = {}, {}, [], [False]


def stripe(path, data=None, once=""):
    if away[0]:
        raise A.No(503, pay.AWAY)
    if path == "checkout/sessions":
        assert data["mode"] == "payment" and data["line_items[0][price_data][currency]"] == "usd" and data["success_url"].startswith("https://www.treadrive.com/campaigns")
        n = "cs_%d" % len(bills)
        bills[n] = {"id": n, "url": "https://checkout.stripe.com/c/pay/" + n, "status": "open", "payment_status": "unpaid", "amount_total": data["line_items[0][price_data][unit_amount]"],
                    "metadata": {"campaign": data["metadata[campaign]"], "months": str(data["metadata[months]"])}, "payment_intent": None}
        return bills[n]
    if path == "refunds":
        k = data["payment_intent"]
        if back.setdefault(k, once) != once:
            raise pay.Refused("charge_already_refunded")
        return {}
    n = path.split("/")[2]
    if n not in bills:
        raise pay.Refused("resource_missing")
    if path.endswith("/expire"):
        if bills[n]["status"] != "open":
            raise pay.Refused("x")
        bills[n]["status"] = "expired"
    return bills[n]


def paid(n):
    bills[n].update(status="complete", payment_status="paid", payment_intent="pi_" + n)


pay._call = stripe
mail.on = lambda: True
mail.send = lambda to, subject, head, lines, button=None: posts.append((to, subject, lines, button))
me = member("pay@corner.example")
mine = lambda: W.page(me)["campaigns"]
line = lambda: [k["id"] for k in W.line()["line"]]
rest = line()

# not paid: not in the line. Paid: in it, once
g = W.send(me, want()); assert g == {"go": "https://checkout.stripe.com/c/pay/cs_0"} and bills["cs_0"]["amount_total"] == 8900
c = mine()[0]["id"]; assert mine()[0]["state"] == "pay" and line() == rest and not posts
g = W.bill(me, c); assert g["go"].endswith("cs_1") and bills["cs_0"]["status"] == "expired", "never two open bills"
assert W.send(me, want(id=c, months=12))["go"].endswith("cs_2") and bills["cs_2"]["amount_total"] == 23300
bills["cs_2"]["status"] = "expired"; assert mine()[0]["state"] == "pay" and W.bill(me, c)["go"].endswith("cs_3"), "a bill that ran out is written again"
paid("cs_3"); k = mine()[0]; assert k["state"] == "sent" and k["paid"] == 233 and line() == rest + [c]
assert [p[0] for p in posts] == ["info@treadrive.com", "pay@corner.example"] and mine() and len(posts) == 2
assert "go" not in W.bill(me, c) and len(bills) == 4, "nobody pays twice"
assert "go" not in W.send(me, want(id=c, months=1)) and mine()[0]["months"] == 12, "what is paid for stays"

# paid in the very moment they change their mind
W.send(me, want()); d = next(k for k in mine() if k["state"] == "pay")["id"]; paid("cs_4"); assert "go" not in W.send(me, want(id=d, months=1)) and next(k for k in mine() if k["id"] == d)["months"] == 3
W.send(me, want()); e = next(k for k in mine() if k["state"] == "pay")["id"]; bills["cs_5"]["amount_total"] = 1; paid("cs_5"); assert next(k for k in mine() if k["id"] == e)["state"] == "pay", "a wrong amount is not a payment"
W.leave(me, {"id": e})

# back it goes: turned down, taken back, account deleted. Stripe away: then nothing changes
mark = lambda i: next(k for k in W.line()["line"] if k["id"] == i)["mark"]
m = mark(c); away[0] = True; no(503, W.decide, {"what": "no", "id": c, "mark": m}); no(503, W.leave, me, {"id": d}); assert {k["state"] for k in mine()} == {"sent"} and line() == rest + [c, d]
away[0] = False; W.decide({"what": "no", "id": c, "mark": m, "said": "No"}); assert list(back) == ["pi_cs_3"] and "$233" in posts[-1][2][1]
W.leave(me, {"id": c}); assert list(back) == ["pi_cs_3"], "back once"
W.leave(me, {"id": d}); assert list(back) == ["pi_cs_3", "pi_cs_4"] and mine() == []
back["pi_x"] = "by hand"; pay.back("pi_x", "x")
W.send(me, want()); paid("cs_6"); f = mine()[0]["id"]; W.send(me, want()); W.decide({"what": "live", "id": f, "mark": mark(f)}); assert posts[-1][1] == "Your campaign is live"
W.send(me, want()); paid("cs_8"); assert sorted(k["state"] for k in mine()) == ["live", "pay", "sent"]
W.remove((me["id"], 1)); assert "pi_cs_8" in back and "pi_cs_6" not in back and bills["cs_7"]["status"] == "expired" and f not in [s["id"] for s in S.public()]

# without the key everything is as before
os.environ.pop("STRIPE_KEY"); you = member("free@corner.example"); assert W.send(you, want())["campaigns"][0]["state"] == "sent" and posts[-1][0] == "info@treadrive.com" and "Not paid." in posts[-1][2]

# trouble signing in
p = T.Phone(); T.fresh(); x = A.join(p.make(T.ask("lost@corner.example")), "1"); n = len(posts)
assert A.link_ask({"email": "nobody@corner.example"}, "1") == {} == A.link_ask({"email": " Lost@corner.example"}, "1") and len(posts) == n + 1
url = posts[-1][3][1]; key = url.split("#in=")[1]; assert url.startswith("https://www.treadrive.com/campaigns#in=") and not T.Db.file.execute("SELECT 1 AS x FROM member_links WHERE id=?", (key,)).fetchone(), "the table never holds the link"
A.link_ask({"email": "lost@corner.example"}, "1"); second = posts[-1][3][1].split("#in=")[1]
got = A.link_open({"link": key}, "1"); assert got["id"] == x["id"] and A.shown(got)["fresh"]
no(403, A.link_open, {"link": key}, "1"); no(403, A.link_open, {"link": second}, "1"); no(403, A.link_open, {}, "1"); no(403, A.link_open, {"link": got["fresh"]}, "1"); no(403, A.lost, {"fresh": key}, "1")
fresh = {"fresh": got["fresh"]}; new = A.lost(fresh, "1"); assert new["round"] == 2; no(401, A.me, (x["id"], 1)); no(404, A.enter, p.open(A.open_start({}, "1")), "1")
q = T.Phone(); o = A.add_start(fresh, "1"); no(403, A.add, dict(q.make(o), fresh="x"), "1"); no(400, A.join, dict(q.make(A.add_start(fresh, "1")), **fresh), "1")
assert A.add(dict(q.make(A.add_start(fresh, "1")), **fresh), "1")["id"] == x["id"] and A.enter(q.open(A.open_start({}, "1")), "1")["round"] == 2; no(403, A.add_start, fresh, "1")
T.fresh(); A.link_ask({"email": "lost@corner.example"}, "1"); T.Db.file.execute("UPDATE member_links SET till=1"); no(403, A.link_open, {"link": posts[-1][3][1].split("#in=")[1]}, "1")
A.link_ask({"email": "lost@corner.example"}, "2"); A.link_ask({"email": "lost@corner.example"}, "3"); no(429, A.link_ask, {"email": "lost@corner.example"}, "4")

# lost both: the owner gives a new email
no(409, A.move, {"id": x["id"], "email": "free@corner.example"}); no(404, A.move, {"id": "0", "email": "a@b.co"}); no(400, A.move, {"id": x["id"], "email": "x"})
assert next(k for k in A.move({"id": x["id"], "email": "New@corner.example"}) if k["id"] == x["id"])["email"] == "new@corner.example"

plain, dressed = mail.letter("<script>", ["a & b", "<img>"], ("Go", "https://x.example/?a&b")); assert "<script>" not in dressed and "<img>" not in dressed and "a &amp; b" in dressed and "Go: https://x.example/?a&b" in plain
print("pay: ok")
