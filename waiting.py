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
import sponsors
from sponsors import No

PLANS = {1: 34, 3: 89, 12: 233}                                            # months -> dollars, as on /campaigns
MOST = 5                                                                   # one sponsor's campaigns waiting at once
HAS = "id, member, pics, area, shop, months, state, said, mark, sent::text AS sent"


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


def page(m):
    """What a sponsor sees of their own: every campaign, how far it is, and what it did."""
    with accounts._open() as c:
        got = c.execute("SELECT " + HAS + " FROM campaigns WHERE member=%s ORDER BY sent DESC, id", (m["id"],)).fetchall()
        up = {s["id"]: s for s in c.execute("SELECT id, live, until FROM sponsors WHERE id IN (SELECT id FROM campaigns WHERE member=%s)", (m["id"],)).fetchall()}
        n = {s["sponsor"]: s for s in c.execute("SELECT sponsor, sum(seen)::int AS seen, sum(taps)::int AS taps, sum(went)::int AS went FROM sponsor_counts "
                                                "WHERE sponsor IN (SELECT id FROM campaigns WHERE member=%s) GROUP BY sponsor", (m["id"],)).fetchall()}
        day = c.execute("SELECT " + sponsors.TODAY + "::text AS day").fetchone()["day"]
    out = []
    for k in got:
        s, state = up.get(k["id"]), k["state"]
        if state == "live" and not (s and s["live"] and (not s["until"] or s["until"] >= day)):
            state = "over"
        out.append({"id": k["id"], "state": state, "said": k["said"], "months": k["months"], "area": k["area"], "shop": _shop(k), "pics": _pics(k),
                    "until": s["until"] if s else "", **{w: n[k["id"]][w] if k["id"] in n else 0 for w in ("seen", "taps", "went")}})
    return dict(accounts.shown(m), campaigns=out)


def send(m, d):
    """A sponsor hands in a campaign, or the same one again after a change. It keeps its place in the line."""
    asked, area = d.get("pics"), sponsors._area(d.get("area"))
    if not isinstance(asked, list) or not 1 <= len(asked) <= sponsors.MOST or not all(isinstance(p, dict) for p in asked):
        raise No(400, "One, two or three pictures")
    months = d.get("months")
    if isinstance(months, bool) or months not in PLANS:
        raise No(400, "Pick how long")
    does = [_tapped(p, n + 1) for n, p in enumerate(asked)]
    accounts._calm("send", m["id"])
    with accounts._open() as c:
        mine = c.execute("SELECT id, state, pics, shop FROM campaigns WHERE member=%s", (m["id"],)).fetchall()
    have = {sponsors.mark(p): p["data"] for k in mine for p in sponsors._files(k)}          # only their own pictures can be used again
    pics = [dict(t, data=sponsors._data(str(p.get("src") or ""), have)) for p, t in zip(asked, does)]
    shop = sponsors._shop(d.get("shop"), have)
    old = str(d.get("id") or "")
    if not old and sum(k["state"] in ("sent", "change") for k in mine) >= MOST:
        raise No(409, "%d campaigns are waiting already" % MOST)
    j = lambda v: json.dumps(v, sort_keys=True) if v else None
    mark = hashlib.sha256(json.dumps([pics, area, shop, months], sort_keys=True).encode()).hexdigest()[:21]
    with accounts._open() as c:
        if old:
            if not c.execute("UPDATE campaigns SET pics=%s::jsonb, area=%s::jsonb, shop=%s::jsonb, months=%s, state='sent', said='', mark=%s WHERE id=%s AND member=%s AND state IN ('sent','change') RETURNING id",
                             (j(pics), j(area), j(shop), months, mark, old, m["id"])).fetchone():
                raise No(409, "This one can no longer be changed")
        else:
            c.execute("INSERT INTO campaigns (id,member,pics,area,shop,months,mark) VALUES (%s,%s,%s::jsonb,%s::jsonb,%s::jsonb,%s,%s)", (secrets.token_hex(8), m["id"], j(pics), j(area), j(shop), months, mark))
    return page(m)


def leave(m, d):
    """A sponsor takes back one that is not live."""
    with accounts._open() as c:
        c.execute("DELETE FROM campaigns WHERE id=%s AND member=%s AND state IN ('sent','change','no')", (str(d.get("id") or ""), m["id"]))
    return page(m)


# ---- the owner's side
def line():
    with accounts._open() as c:
        got = c.execute("SELECT c.id, c.pics, c.area, c.shop, c.months, c.mark, c.sent::text AS sent, m.name, m.email FROM campaigns c JOIN members m ON m.id=c.member WHERE c.state='sent' ORDER BY c.sent, c.id").fetchall()
        away = c.execute("SELECT count(*)::int AS n FROM campaigns WHERE state='change'").fetchone()["n"]
    return {"away": away, "line": [{"id": k["id"], "name": k["name"], "email": k["email"], "sent": k["sent"], "mark": k["mark"], "months": k["months"], "price": PLANS[k["months"]],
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
        k = c.execute("UPDATE campaigns SET state=%s, said=%s WHERE id=%s AND mark=%s AND state='sent' RETURNING member, pics, area, shop, months", (what, said, cid, mark)).fetchone()
        if not k:
            raise No(409, "They changed it just now. Look again")
        if what == "live":
            pics = k["pics"]
            for n, src in (d.get("new") or {}).items():                    # a photo he made better
                if str(n) not in [str(i) for i in range(len(pics))]:
                    raise No(400, "Bad request")
                pics[int(n)]["data"] = sponsors._data(str(src), {})
            who = c.execute("SELECT name FROM members WHERE id=%s", (k["member"],)).fetchone()
            day = c.execute("SELECT " + sponsors.TODAY + "::text AS day").fetchone()["day"]
            c.execute("UPDATE campaigns SET pics=%s::jsonb WHERE id=%s", (json.dumps(pics), cid))
            sponsors._write(c, {"id": cid, "name": who["name"], "link": "", "until": last(day, k["months"]), "live": True, "pics": pics, "area": k["area"], "shop": k["shop"]})
    if what == "live":
        sponsors.rows(True)                                                # phones get it with their next visit
    return line()
