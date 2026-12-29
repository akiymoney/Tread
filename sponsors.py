"""Who is on the sponsor card. The owner fills it on /admin/sponsors; every phone reads the list once per visit.

Kept in the database Tread already has (DATABASE_URL), in one table of its own that is made on first use and starts with
what is in the banners folder. Without a database, or while it does not answer, that folder is what the phones get.
Only what the sponsor wants shown is in here. A campaign may be for everywhere or for the surroundings of one place; the phone checks that
itself and never says where it is. Counted is how often a card was seen and tapped, one total per campaign and day. Never by whom.
"""
import base64
import binascii
import datetime
import hashlib
import json
import os
import re
import secrets
import threading
import time
from pathlib import Path

import cv2
import numpy as np

HOME = Path(__file__).resolve().parent / "banners"
W, H, MOST, BIGGEST = 960, 240, 3, 3_000_000       # one picture; pictures per sponsor; bytes that come in for one
LOGO = 144                                         # the shop's logo on the map: a square, drawn as a circle
FRESH, AGAIN = 610, 21                             # seconds an answer is good; after a failure
TABLE = """CREATE TABLE sponsors (id text PRIMARY KEY, name text NOT NULL, link text NOT NULL DEFAULT '',
 until text NOT NULL DEFAULT '', live boolean NOT NULL DEFAULT false, pics jsonb NOT NULL, made timestamptz NOT NULL DEFAULT now())"""
OFFER = 34                                         # letters of an offer: two lines on the smallest card
ACTS = ("go", "call", "order", "book", "more")     # get directions, call now, order now, book now, learn more (sponsor.js)
MILES = (8, 13, 21, 34, 55, 89)
TODAY = "(now() AT TIME ZONE 'America/Chicago')::date"                     # the owner's day
LATER = ("ALTER TABLE sponsors ADD COLUMN IF NOT EXISTS area jsonb",       # added after the first version
         "ALTER TABLE sponsors ADD COLUMN IF NOT EXISTS shop jsonb",
         "ALTER TABLE sponsors ADD COLUMN IF NOT EXISTS story jsonb",
         "CREATE TABLE IF NOT EXISTS sponsor_counts (sponsor text NOT NULL, day date NOT NULL, seen integer NOT NULL DEFAULT 0, taps integer NOT NULL DEFAULT 0, PRIMARY KEY (sponsor, day))",
         "ALTER TABLE sponsor_counts ADD COLUMN IF NOT EXISTS pins integer NOT NULL DEFAULT 0",
         "ALTER TABLE sponsor_counts ADD COLUMN IF NOT EXISTS went integer NOT NULL DEFAULT 0")
PLUS = "plus"                                      # /plus counts here too: opened, and "I want this". Campaign ids are hex, so never the same
ADDRESS_DAY = 610                                  # counts taken from one internet address in a day
_lock = threading.Lock()
_ready = [False]
_told = {"day": "", "by": {}}                      # address -> counts today. In memory only
_now = {"rows": None, "till": 0.0}


class No(Exception):
    def __init__(self, status, text):
        super().__init__(text)
        self.status, self.text = status, text


def folder():
    """The sponsors that come with the app."""
    out = []
    for s in json.loads((HOME / "sponsors.json").read_text(encoding="utf-8")):
        pics = []
        for p in s["pics"]:
            f = HOME / p["file"]
            # Pictures ship as .b64 text (the repo tool cannot carry binary); content is unchanged.
            data = (HOME / (p["file"] + ".b64")).read_text().strip() if not f.exists() else base64.b64encode(f.read_bytes()).decode()
            pics.append({"data": data, "link": p.get("link", "")})
        out.append({"id": s["id"], "name": s["name"], "link": s.get("link", ""), "until": s.get("until", ""), "live": True, "pics": pics, "area": None, "shop": None, "story": None})
    return out


def _open():
    url = os.environ.get("DATABASE_URL", "")
    if not url:
        raise No(503, "There is no database: DATABASE_URL is not set")
    import psycopg
    from psycopg.rows import dict_row
    c = psycopg.connect(url, connect_timeout=5, row_factory=dict_row)
    try:
        if not _ready[0]:
            new = c.execute("SELECT to_regclass('sponsors') AS t").fetchone()["t"] is None
            for q in ((TABLE,) if new else ()) + LATER:
                c.execute(q)
            for s in folder() if new else ():
                _write(c, s)
            c.commit()
            _ready[0] = True
    except Exception:
        c.close()
        raise
    return c


def _write(c, s):
    c.execute("INSERT INTO sponsors (id,name,link,until,live,pics,area,shop,story) VALUES (%s,%s,%s,%s,%s,%s::jsonb,%s::jsonb,%s::jsonb,%s::jsonb) ON CONFLICT (id) DO UPDATE SET "
              "name=EXCLUDED.name, link=EXCLUDED.link, until=EXCLUDED.until, live=EXCLUDED.live, pics=EXCLUDED.pics, area=EXCLUDED.area, shop=EXCLUDED.shop, story=EXCLUDED.story",
              (s["id"], s["name"], s["link"], s["until"], s["live"], json.dumps(s["pics"]), json.dumps(s["area"]) if s.get("area") else None, json.dumps(s["shop"]) if s.get("shop") else None, json.dumps(s["story"]) if s.get("story") else None))


def _read():
    with _open() as c:
        return c.execute("SELECT id,name,link,until,live,pics,area,shop,story FROM sponsors ORDER BY made, id").fetchall()


def rows(fresh=False):
    """Everything on file. For phones an answer up to ten minutes old, and never an error."""
    if fresh:
        got = _read()
        with _lock:
            _now.update(rows=got, till=time.monotonic() + FRESH)
        return got
    with _lock:                                    # one question at a time: a hundred phones ask the database once
        if _now["rows"] is None or time.monotonic() >= _now["till"]:
            try:
                _now.update(rows=_read(), till=time.monotonic() + FRESH)
            except Exception as e:
                if os.environ.get("DATABASE_URL"):
                    print("[sponsors] database: %s" % type(e).__name__)      # never its address
                _now.update(rows=_now["rows"] if _now["rows"] is not None else folder(), till=time.monotonic() + AGAIN)
        return _now["rows"]


def mark(p):
    return hashlib.sha256(p["data"].encode()).hexdigest()[:21]


def _files(s):
    """Every picture of a campaign: its photos, and the logo on the map."""
    return s["pics"] + ([s["shop"]] if s.get("shop") else [])


def _show(s):
    p = s.get("shop")
    return {"shop": {"lat": p["lat"], "lon": p["lon"], "name": p["name"], "src": "/api/sponsors/%s.webp" % mark(p)} if p else None,
            "id": s["id"], "name": s["name"], "link": s["link"], "until": s["until"], "area": s.get("area"), "story": s.get("story"),
            "pics": [{"src": "/api/sponsors/%s.webp" % mark(p), "link": p.get("link", "")} for p in s["pics"]]}


def public():
    yesterday = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=1)).strftime("%Y-%m-%d")   # the phone knows its own day
    return [_show(s) for s in rows() if s["live"] and s["pics"] and (not s["until"] or s["until"] >= yesterday)]


def picture(name):
    for s in rows():
        for p in _files(s):
            if mark(p) == name:
                return base64.b64decode(p["data"])
    return None


def desk():
    return [dict(_show(s), live=s["live"]) for s in rows(True)]


def _link(v):
    v = str(v or "").strip()
    if v and not re.match(r"[a-zA-Z][a-zA-Z0-9+.-]*:", v):
        v = "https://" + v
    if v and not (re.fullmatch(r"https://[^\s<>\"'\\]+\.[^\s<>\"'\\]+", v) and len(v) <= 610):
        raise No(400, "A link must look like https://name.com")
    return v


def _area(v):
    """None = everywhere. Otherwise a place and how far around it."""
    if not v:
        return None
    try:
        lat, lon, miles, name = float(v["lat"]), float(v["lon"]), int(v["miles"]), " ".join(str(v["name"]).split())[:89]
        if not (-90 <= lat <= 90 and -180 <= lon <= 180 and miles in MILES and name):
            raise ValueError
    except (KeyError, TypeError, ValueError, OverflowError):
        raise No(400, "Pick the place from the list")
    return {"lat": round(lat, 4), "lon": round(lon, 4), "miles": miles, "name": name}


def shrink(raw, w=W, h=H, least=320):
    """Any JPEG, PNG or WebP of the right shape -> our own clean WebP, 960x240 or the square logo. Nothing of the file itself is kept."""
    if len(raw) > BIGGEST or not (raw[:3] == b"\xff\xd8\xff" or raw[:8] == b"\x89PNG\r\n\x1a\n" or (raw[:4] == b"RIFF" and raw[8:12] == b"WEBP")):
        raise No(400, "Pictures must be JPEG, PNG or WebP")
    try:
        img = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
    except cv2.error:
        img = None
    if img is None or img.shape[1] < least or not .975 <= img.shape[1] / img.shape[0] / (w / h) <= 1.025:
        raise No(400, "That picture could not be used")
    if img.shape[:2] != (h, w):
        img = cv2.resize(img, (w, h), interpolation=cv2.INTER_AREA)
    ok, b = cv2.imencode(".webp", img, [cv2.IMWRITE_WEBP_QUALITY, 89])
    if not ok:
        raise No(400, "That picture could not be used")
    return base64.b64encode(b.tobytes()).decode()


def _data(src, have, **shape):
    """A picture already on file, or a new one."""
    old = re.fullmatch(r"/api/sponsors/([0-9a-f]{21})\.webp", src)
    if old:
        if old[1] not in have:
            raise No(409, "That picture is gone. Upload it again")
        return have[old[1]]
    try:
        return shrink(base64.b64decode(src.split(",", 1)[-1], validate=True), **shape)
    except (binascii.Error, ValueError):
        raise No(400, "That picture could not be read")


def _shop(v, have):
    """None = not on the map. Otherwise the exact spot, its address and the logo."""
    if not v:
        return None
    try:
        lat, lon, name = float(v["lat"]), float(v["lon"]), " ".join(str(v["name"]).split())[:144]
        if not (-90 <= lat <= 90 and -180 <= lon <= 180 and name):
            raise ValueError
    except (KeyError, TypeError, ValueError, OverflowError):
        raise No(400, "Pick the shop's address from the list")
    if not v.get("src"):
        raise No(400, "Add the logo for the map")
    return {"lat": round(lat, 6), "lon": round(lon, 6), "name": name, "data": _data(str(v["src"]), have, w=LOGO, h=LOGO, least=89)}


def _story(v, link):
    """None = the pictures take turns by chance. "order" = they play in their own order. "story" = the photo, then an offer and a button that the phone draws in the sponsor's color."""
    if not v:
        return None
    if not isinstance(v, dict) or v.get("kind") not in ("order", "story"):
        raise No(400, "Pick how the cards play")
    if v["kind"] == "order":
        return {"kind": "order"}
    offer, color, act = " ".join(str(v.get("offer") or "").split()), str(v.get("color") or "").lower(), v.get("act")
    if not 1 <= len(offer) <= OFFER:
        raise No(400, "Write the offer, up to %d letters" % OFFER)
    if not re.fullmatch(r"#[0-9a-f]{6}", color):
        raise No(400, "Pick a color")
    if act not in ACTS:
        raise No(400, "Pick the button")
    out = {"kind": "story", "offer": offer, "color": color, "act": act}
    if act == "call":
        out["phone"] = re.sub(r"[\s().-]", "", str(v.get("phone") or ""))
        if not re.fullmatch(r"\+?[0-9]{7,15}", out["phone"]):
            raise No(400, "That phone number does not look right")
    elif act == "go":
        try:
            t = v["to"]
            lat, lon, name = float(t["lat"]), float(t["lon"]), " ".join(str(t["name"]).split())[:144]
            if not (-90 <= lat <= 90 and -180 <= lon <= 180 and name):
                raise ValueError
        except (KeyError, TypeError, ValueError, OverflowError):
            raise No(400, "Pick the address the button leads to")
        out["to"] = {"lat": round(lat, 6), "lon": round(lon, 6), "name": name}
    elif not link:
        raise No(400, "This button needs the web link")
    return out


def save(d):
    name = " ".join(str(d.get("name") or "").split())
    if not 1 <= len(name) <= 55:
        raise No(400, "Give the sponsor a name")
    until = str(d.get("until") or "").strip()
    if until:
        try:
            if datetime.date.fromisoformat(until).isoformat() != until:
                raise ValueError
        except ValueError:
            raise No(400, "The last day must be a date")
    link, asked, area = _link(d.get("link")), d.get("pics"), _area(d.get("area"))
    story = _story(d.get("story"), link)
    if not isinstance(asked, list) or not 1 <= len(asked) <= MOST or not all(isinstance(p, dict) for p in asked):
        raise No(400, "One, two or three pictures")
    if story and story["kind"] == "story" and len(asked) != 1:
        raise No(400, "A story has one photo. The app draws the other two cards")
    have = {mark(p): p["data"] for s in rows(True) for p in _files(s)}
    sid = str(d.get("id") or "")
    pics = []
    for p in asked:
        pics.append({"data": _data(str(p.get("src") or ""), have), "link": _link(p.get("link"))})
    shop = _shop(d.get("shop"), have)
    with _open() as c:
        if sid and not c.execute("SELECT 1 FROM sponsors WHERE id=%s", (sid,)).fetchone():
            raise No(404, "That sponsor is gone")
        _write(c, {"id": sid or secrets.token_hex(8), "name": name, "link": link, "until": until, "live": d.get("live") is True, "pics": pics, "area": area, "shop": shop, "story": story})
    return desk()


def remove(sid):
    with _open() as c:
        c.execute("DELETE FROM sponsor_counts WHERE sponsor=%s", (str(sid),))
        c.execute("DELETE FROM sponsors WHERE id=%s", (str(sid),))
    return desk()


def count(sid, what, address=""):
    """One more. Only for a campaign that is live, and one address can not run a number up for ever. Nothing about the phone is kept."""
    if what not in ("seen", "tap", "pin", "go") or not (sid == PLUS and what in ("seen", "tap") or any(s["id"] == sid for s in public())):
        raise No(400, "Bad request")
    today = time.strftime("%Y-%m-%d", time.gmtime())
    with _lock:
        if _told["day"] != today:
            _told.update(day=today, by={})
        n = _told["by"][address] = _told["by"].get(address, 0) + 1
    if n > ADDRESS_DAY:
        raise No(429, "Enough for today")
    one = [int(what == w) for w in ("seen", "tap", "pin", "go")]           # the card stood there, its link opened, the logo on the map tapped, the way there asked for
    with _open() as c:
        c.execute("INSERT INTO sponsor_counts (sponsor,day,seen,taps,pins,went) VALUES (%s," + TODAY + ",%s,%s,%s,%s) ON CONFLICT (sponsor,day) DO UPDATE SET "
                  "seen=sponsor_counts.seen+EXCLUDED.seen, taps=sponsor_counts.taps+EXCLUDED.taps, pins=sponsor_counts.pins+EXCLUDED.pins, went=sponsor_counts.went+EXCLUDED.went", (sid, *one))


def results(days=0):
    """Every campaign with its totals, the most seen first, and /plus at the end. days = how many days back, today included; 0 = since the beginning."""
    days = days if days in (7, 30) else 0
    with _open() as c:
        got = c.execute("SELECT sponsor, sum(seen)::int AS seen, sum(taps)::int AS taps, sum(pins)::int AS pins, sum(went)::int AS went, min(day)::text AS since FROM sponsor_counts WHERE %s=0 OR day > "
                        + TODAY + " - %s GROUP BY sponsor", (days, days)).fetchall()
    by = {g["sponsor"]: g for g in got}
    zero = {"seen": 0, "taps": 0, "pins": 0, "went": 0, "since": ""}
    out = [{"id": s["id"], "name": s["name"], "live": s["live"], "until": s["until"], "shop": bool(s.get("shop")), **{k: by.get(s["id"], zero)[k] for k in zero}} for s in rows(True)]
    return sorted(out, key=lambda s: -s["seen"]) + [dict(zero, **by.get(PLUS, {}), id=PLUS, name="Treadrive Plus", live=True, until="")]
