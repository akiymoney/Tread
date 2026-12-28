"""Who is on the sponsor card. The owner fills it on /admin/sponsors; every phone reads the list once per visit.

Kept in the database Tread already has (DATABASE_URL), in one table of its own that is made on first use and starts with
what is in the banners folder. Without a database, or while it does not answer, that folder is what the phones get.
Only what the sponsor wants shown is in here. Nothing about a driver is asked, counted or kept.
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
FRESH, AGAIN = 610, 21                             # seconds an answer is good; after a failure
TABLE = """CREATE TABLE sponsors (id text PRIMARY KEY, name text NOT NULL, link text NOT NULL DEFAULT '',
 until text NOT NULL DEFAULT '', live boolean NOT NULL DEFAULT false, pics jsonb NOT NULL, made timestamptz NOT NULL DEFAULT now())"""
_lock = threading.Lock()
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
        out.append({"id": s["id"], "name": s["name"], "link": s.get("link", ""), "until": s.get("until", ""), "live": True, "pics": pics})
    return out


def _open():
    url = os.environ.get("DATABASE_URL", "")
    if not url:
        raise No(503, "There is no database: DATABASE_URL is not set")
    import psycopg
    from psycopg.rows import dict_row
    c = psycopg.connect(url, connect_timeout=5, row_factory=dict_row)
    try:
        if c.execute("SELECT to_regclass('sponsors') AS t").fetchone()["t"] is None:
            c.execute(TABLE)
            for s in folder():
                _write(c, s)
            c.commit()
    except Exception:
        c.close()
        raise
    return c


def _write(c, s):
    c.execute("INSERT INTO sponsors (id,name,link,until,live,pics) VALUES (%s,%s,%s,%s,%s,%s::jsonb) ON CONFLICT (id) DO UPDATE SET "
              "name=EXCLUDED.name, link=EXCLUDED.link, until=EXCLUDED.until, live=EXCLUDED.live, pics=EXCLUDED.pics",
              (s["id"], s["name"], s["link"], s["until"], s["live"], json.dumps(s["pics"])))


def _read():
    with _open() as c:
        return c.execute("SELECT id,name,link,until,live,pics FROM sponsors ORDER BY made, id").fetchall()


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


def _show(s):
    return {"name": s["name"], "link": s["link"], "until": s["until"],
            "pics": [{"src": "/api/sponsors/%s.webp" % mark(p), "link": p.get("link", "")} for p in s["pics"]]}


def public():
    yesterday = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=1)).strftime("%Y-%m-%d")   # the phone knows its own day
    return [_show(s) for s in rows() if s["live"] and s["pics"] and (not s["until"] or s["until"] >= yesterday)]


def picture(name):
    for s in rows():
        for p in s["pics"]:
            if mark(p) == name:
                return base64.b64decode(p["data"])
    return None


def desk():
    return [dict(_show(s), id=s["id"], live=s["live"]) for s in rows(True)]


def _link(v):
    v = str(v or "").strip()
    if v and not re.match(r"[a-zA-Z][a-zA-Z0-9+.-]*:", v):
        v = "https://" + v
    if v and not (re.fullmatch(r"https://[^\s<>\"'\\]+\.[^\s<>\"'\\]+", v) and len(v) <= 610):
        raise No(400, "A link must look like https://name.com")
    return v


def shrink(raw):
    """Any JPEG, PNG or WebP of the right shape -> our own clean 960x240 WebP. Nothing of the file itself is kept."""
    if len(raw) > BIGGEST or not (raw[:3] == b"\xff\xd8\xff" or raw[:8] == b"\x89PNG\r\n\x1a\n" or (raw[:4] == b"RIFF" and raw[8:12] == b"WEBP")):
        raise No(400, "Pictures must be JPEG, PNG or WebP")
    try:
        img = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
    except cv2.error:
        img = None
    if img is None or img.shape[1] < 320 or not 3.9 <= img.shape[1] / img.shape[0] <= 4.1:
        raise No(400, "That picture could not be used")
    if img.shape[:2] != (H, W):
        img = cv2.resize(img, (W, H), interpolation=cv2.INTER_AREA)
    ok, b = cv2.imencode(".webp", img, [cv2.IMWRITE_WEBP_QUALITY, 89])
    if not ok:
        raise No(400, "That picture could not be used")
    return base64.b64encode(b.tobytes()).decode()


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
    link, asked = _link(d.get("link")), d.get("pics")
    if not isinstance(asked, list) or not 1 <= len(asked) <= MOST or not all(isinstance(p, dict) for p in asked):
        raise No(400, "One, two or three pictures")
    have = {mark(p): p["data"] for s in rows(True) for p in s["pics"]}
    sid = str(d.get("id") or "")
    pics = []
    for p in asked:
        src = str(p.get("src") or "")
        old = re.fullmatch(r"/api/sponsors/([0-9a-f]{21})\.webp", src)
        if old:
            if old[1] not in have:
                raise No(409, "That picture is gone. Upload it again")
            data = have[old[1]]
        else:
            try:
                data = shrink(base64.b64decode(src.split(",", 1)[-1], validate=True))
            except (binascii.Error, ValueError):
                raise No(400, "That picture could not be read")
        pics.append({"data": data, "link": _link(p.get("link"))})
    with _open() as c:
        if sid and not c.execute("SELECT 1 FROM sponsors WHERE id=%s", (sid,)).fetchone():
            raise No(404, "That sponsor is gone")
        _write(c, {"id": sid or secrets.token_hex(8), "name": name, "link": link, "until": until, "live": d.get("live") is True, "pics": pics})
    return desk()


def remove(sid):
    with _open() as c:
        c.execute("DELETE FROM sponsors WHERE id=%s", (str(sid),))
    return desk()
