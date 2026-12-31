"""Campaigns that sponsors send in, and the owner's waiting line: oldest first, he checks, one tap makes it live.

A campaign lives in its own table until the owner says Go live. Only then it is written where the phones read (sponsors), under the same id,
so nothing a stranger uploads is ever shown to a driver, or to anybody but its sender and the owner, before he has seen it.
"""
import calendar
import datetime
import hashlib
import json
import secrets

import accounts
import mail
import pay
import sponsors
from sponsors import No

PLANS = {"pin": {1: 13, 3: 34, 12: 89}, "map": {1: 21, 3: 55, 12: 144},     # what -> months -> dollars, as on /campaigns
         "trip": {1: 34, 3: 89, 12: 233}, "both": {1: 55, 3: 144, 12: 377}}   # pin: the sticker alone. It is free with every card
MOST = 5                                                                   # one sponsor's campaigns waiting at once
HAS = "id, member, kind, began, pics, area, shop, months, state, said, mark, bill, paid, intent, sent::text AS sent"


def _data(p):
    return "data:image/webp;base64," + p["data"]


def _src(p):
    return "/api/sponsors/%s.webp" % sponsors.mark(p)


def _pics(c):
    return [{"see": _data(p), "src": _src(p), "link": p.get("link", ""), "tap": p.get("tap")} for p in c["pics"]]


def _shop(c):
    p = c["shop"]
    return dict({k: p[k] for k in ("lat", "lon", "name")}, see=_data(p), src=_src(p)) if p else None


def _tapped(p, n):
    """Every picture says what a tap on it does."""
    tap, link = sponsors._tap(p.get("tap")), sponsors._link(p.get("link"))
    if not tap and not link:
        raise No(400, "Photo %d: pick what a tap does" % n)
    return {"link": "" if tap else link, "tap": tap}


def settle(member=None):
    """Ask Stripe what became of the open bills. Paid: into the line, at its end. member None = everybody's."""
    if not pay.on():
        return
    with accounts._open() as c:
        got = c.execute("SELECT c.id, c.bill, m.name, m.email FROM sponsor_campaigns c JOIN members m ON m.id=c.member WHERE c.state='pay' AND c.bill<>''" + (" AND c.member=%s" if member else ""), (member,) if member else ()).fetchall()
    for k in got:
        what, p = pay.look(k["bill"])
        if what == "open":
            continue
        fine = what == "paid" and p["campaign"] == k["id"] and PLANS.get(p["kind"], {}).get(p["months"], 0) * 100 == p["cents"]
        with accounts._open() as c:
            if fine:                                                       # they get as long as they paid for, whatever was tapped since
                new = c.execute("UPDATE sponsor_campaigns SET state='sent', paid=%s, kind=%s, months=%s, intent=%s, bill='', sent=CURRENT_TIMESTAMP WHERE id=%s AND bill=%s AND state='pay' RETURNING id",
                                (p["cents"] // 100, p["kind"], p["months"], p["intent"], k["id"], k["bill"])).fetchone()
            else:
                c.execute("UPDATE sponsor_campaigns SET bill='' WHERE id=%s AND bill=%s", (k["id"], k["bill"]))
        if fine and new:
            mail.waiting(k["name"], p["cents"] // 100)
            mail.got(k["email"], p["cents"] // 100)


def _calmly(member=None):
    try:
        settle(member)
    except No:                                                             # Stripe is away: everything else still works
        pass


def bill(m, cid):
    """The page to pay for one campaign. The bill before it is closed first, so nothing is ever paid twice."""
    for _ in range(2):
        settle(m["id"])                                                    # the second time: it was paid, or it ran out, in this very moment
        with accounts._open() as c:
            k = c.execute("SELECT kind, months, bill FROM sponsor_campaigns WHERE id=%s AND member=%s AND state='pay'", (cid, m["id"])).fetchone()
        if not k:
            return page(m)
        if not k["bill"] or pay.close(k["bill"]):
            break
    else:
        raise No(503, pay.AWAY)
    new, url = pay.begin(cid, m["name"], m["email"], k["months"], PLANS[k["kind"]][k["months"]], k["kind"])
    with accounts._open() as c:
        ok = c.execute("UPDATE sponsor_campaigns SET bill=%s WHERE id=%s AND bill=%s AND state='pay' RETURNING id", (new, cid, k["bill"])).fetchone()
    if not ok:                                                             # two taps at once: the other one has it
        pay.close(new)
        return page(m)
    return {"go": url}


def page(m):
    """What a sponsor sees of their own: every campaign, how far it is, and what it did."""
    _calmly(m["id"])
    with accounts._open() as c:
        got = c.execute("SELECT " + HAS + " FROM sponsor_campaigns WHERE member=%s ORDER BY sent DESC, id", (m["id"],)).fetchall()
        up = {s["id"]: s for s in c.execute("SELECT id, live, until FROM sponsors WHERE id IN (SELECT id FROM sponsor_campaigns WHERE member=%s)", (m["id"],)).fetchall()}
        n = {s["sponsor"]: s for s in c.execute("SELECT sponsor, sum(seen)::int AS seen, sum(taps)::int AS taps, sum(went)::int AS went, sum(pins)::int AS pins, sum(looks)::int AS looks, sum(mapped)::int AS mapped FROM sponsor_counts "
                                                "WHERE sponsor IN (SELECT id FROM sponsor_campaigns WHERE member=%s) GROUP BY sponsor", (m["id"],)).fetchall()}
        day = c.execute("SELECT " + sponsors.TODAY + "::text AS day").fetchone()["day"]
    out = []
    for k in got:
        s, state = up.get(k["id"]), k["state"]
        if state == "live" and not (s and s["live"] and (not s["until"] or s["until"] >= day)):
            state = "over"
        out.append({"id": k["id"], "kind": k["kind"], "began": k["began"], "state": state, "paid": k["paid"], "said": k["said"], "months": k["months"], "area": k["area"], "shop": _shop(k), "pics": _pics(k),
                    "until": s["until"] if s else "", **{w: n[k["id"]][w] if k["id"] in n else 0 for w in ("seen", "taps", "went", "pins", "looks", "mapped")}})
    return dict(accounts.shown(m), pay=pay.on(), mail=mail.on(), campaigns=out)


def send(m, d):
    """A sponsor hands in a campaign, or the same one again after a change. It keeps its place in the line."""
    kind, asked, area = d.get("kind"), d.get("pics"), sponsors._area(d.get("area"))
    if not isinstance(kind, str) or kind not in PLANS:
        raise No(400, "Pick what you want")
    if not isinstance(asked, list) or not len(asked) <= sponsors.MOST or not all(isinstance(p, dict) for p in asked):
        raise No(400, "One, two or three pictures")
    months = d.get("months")
    if isinstance(months, bool) or months not in PLANS[kind]:
        raise No(400, "Pick how long")
    does = [_tapped(p, n + 1) for n, p in enumerate(asked)]
    accounts._calm("send", m["id"])
    settle(m["id"])
    with accounts._open() as c:
        mine = c.execute("SELECT id, kind, state, paid, months, pics, shop FROM sponsor_campaigns WHERE member=%s", (m["id"],)).fetchall()
    have = {sponsors.mark(p): p["data"] for k in mine for p in sponsors._files(k)}          # only their own pictures can be used again
    pics = [dict(t, data=sponsors._data(str(p.get("src") or ""), have)) for p, t in zip(asked, does)]
    shop = sponsors._shop(d.get("shop"), have)
    old = str(d.get("id") or "")
    if not old and sum(k["state"] in ("pay", "sent", "change") for k in mine) >= MOST:
        raise No(409, "%d campaigns are waiting already" % MOST)
    was = next((k for k in mine if k["id"] == old), None)
    if was and was["paid"]:
        kind, months = was["kind"], was["months"]                          # what is paid for stays
    if kind == "pin":                                                      # a sticker stands where the shop is: no pictures, no miles
        pics, area = [], None
        if not shop:
            raise No(400, "A sticker needs your logo and your address")
    elif not pics:
        raise No(400, "One, two or three pictures")
    state, cid = "pay" if pay.on() and not (was and was["paid"]) else "sent", old or secrets.token_hex(8)
    j = lambda v: json.dumps(v, sort_keys=True) if v is not None else None
    mark = hashlib.sha256(json.dumps([kind, pics, area, shop, months], sort_keys=True).encode()).hexdigest()[:21]
    with accounts._open() as c:
        if old:
            if not c.execute("UPDATE sponsor_campaigns SET pics=%s::jsonb, area=%s::jsonb, shop=%s::jsonb, kind=%s, months=%s, state=%s, said='', mark=%s WHERE id=%s AND member=%s AND paid=%s AND state IN ('pay','sent','change') RETURNING id",
                             (j(pics), j(area), j(shop), kind, months, state, mark, old, m["id"], was["paid"] if was else 0)).fetchone():
                raise No(409, "This one can no longer be changed")
        else:
            c.execute("INSERT INTO sponsor_campaigns (id,member,pics,area,shop,kind,months,mark,state) VALUES (%s,%s,%s::jsonb,%s::jsonb,%s::jsonb,%s,%s,%s,%s)", (cid, m["id"], j(pics), j(area), j(shop), kind, months, mark, state))
    if state == "pay":
        return bill(m, cid)
    if not was or was["state"] == "change":
        mail.waiting(m["name"], was["paid"] if was else 0)
    return page(m)


def leave(m, d):
    """A sponsor takes back one that is not live. What was paid goes back too."""
    _drop(m["id"], str(d.get("id") or ""))
    return page(m)


def _drop(member, cid):
    settle(member)
    with accounts._open() as c:
        k = c.execute("DELETE FROM sponsor_campaigns WHERE id=%s AND member=%s AND state IN ('pay','sent','change','no') RETURNING state, bill, paid, intent", (cid, member)).fetchone()
        if k and k["bill"] and not pay.close(k["bill"]) and pay.look(k["bill"])[0] == "paid":
            raise No(409, "It was paid just now. Try again")              # and nothing is deleted
        if k and k["paid"] and k["state"] != "no":
            pay.back(k["intent"], cid)                                     # when this fails, nothing is deleted either


def remove(who):
    """An account goes: what is not live yet is paid back, what is live ends."""
    m = accounts.me(who)
    with accounts._open() as c:
        mine = c.execute("SELECT id FROM sponsor_campaigns WHERE member=%s AND state<>'live'", (m["id"],)).fetchall()
    for k in mine:
        _drop(m["id"], k["id"])
    return accounts.remove(who)


# ---- the owner's side
def line():
    _calmly()
    with accounts._open() as c:
        got = c.execute("SELECT c.id, c.kind, c.pics, c.area, c.shop, c.months, c.mark, c.paid, c.sent::text AS sent, m.name, m.email FROM sponsor_campaigns c JOIN members m ON m.id=c.member WHERE c.state='sent' ORDER BY c.sent, c.id").fetchall()
        away = c.execute("SELECT count(*)::int AS n FROM sponsor_campaigns WHERE state='change'").fetchone()["n"]
    return {"away": away, "line": [{"id": k["id"], "name": k["name"], "email": k["email"], "sent": k["sent"], "mark": k["mark"], "kind": k["kind"], "months": k["months"], "price": PLANS[k["kind"]][k["months"]], "paid": k["paid"],
                                    "area": k["area"], "shop": _shop(k), "pics": _pics(k)} for k in got]}


def last(day, months):
    d = datetime.date.fromisoformat(day)
    y, n = divmod(d.year * 12 + d.month - 1 + months, 12)
    return datetime.date(y, n + 1, min(d.day, calendar.monthrange(y, n + 1)[1])).isoformat()


def decide(d):
    """live = now, for as long as they asked. change = back to them with a word. no = not this one. Always about exactly what he looked at."""
    what, cid, mark, said = d.get("what"), str(d.get("id") or ""), str(d.get("mark") or ""), " ".join(str(d.get("said") or "").split())[:233]
    if what not in ("live", "change", "no"):
        raise No(400, "Bad request")
    if what == "change" and not said:
        raise No(400, "Say what should change")
    with accounts._open() as c:
        k = c.execute("UPDATE sponsor_campaigns SET state=%s, said=%s WHERE id=%s AND mark=%s AND state='sent' RETURNING member, kind, pics, area, shop, months, paid, intent", (what, said, cid, mark)).fetchone()
        if not k:
            raise No(409, "They changed it just now. Look again")
        who = c.execute("SELECT name, email FROM members WHERE id=%s", (k["member"],)).fetchone()
        if what == "no" and k["paid"]:
            pay.back(k["intent"], cid)                                     # when this fails, nothing is turned down
        if what == "live":
            pics = k["pics"]
            for n, src in (d.get("new") or {}).items():                    # a photo he made better
                if str(n) not in [str(i) for i in range(len(pics))]:
                    raise No(400, "Bad request")
                pics[int(n)]["data"] = sponsors._data(str(src), {})
            day = c.execute("SELECT " + sponsors.TODAY + "::text AS day").fetchone()["day"]
            until = last(day, k["months"])
            c.execute("UPDATE sponsor_campaigns SET pics=%s::jsonb, began=%s WHERE id=%s", (json.dumps(pics), day, cid))
            sponsors._write(c, {"id": cid, "name": who["name"], "link": "", "until": until, "live": True, "pics": pics, "area": k["area"], "shop": k["shop"], "spot": k["kind"]})
    if what == "live":
        sponsors.rows(True)                                                # phones get it with their next visit
        mail.live(who["email"], datetime.date.fromisoformat(until).strftime("%B %d, %Y").replace(" 0", " "))
    elif what == "change":
        mail.change(who["email"], said)
    else:
        mail.no(who["email"], said, k["paid"])
    return line()
