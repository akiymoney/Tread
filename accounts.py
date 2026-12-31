"""Sponsor accounts on /campaigns. The sponsor's phone is the key: a passkey (WebAuthn), opened with the lock the phone already has.

No password exists, so none can be guessed, lost or stolen. The phone makes a key pair; the secret half never leaves it, and neither face,
fingerprint nor passcode is ever sent. We keep the business name, the email and the public half, and check a signature with it.
On a computer the browser itself shows a QR code and the phone answers it; for this server that is the same thing.

Kept in the database Tread already has, in tables of their own that are made on first use. Nothing here is ever printed to the log.
"""
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import struct
import threading
import time

from cryptography.exceptions import InvalidSignature, UnsupportedAlgorithm
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, padding, rsa

import mail
import sponsors
from sponsors import No

RP = "treadrive.com"                                                       # keys belong to this name, with and without www, and work nowhere else
ORIGINS = ("https://www.treadrive.com", "https://treadrive.com")
WAIT = 377                                                                 # seconds a question to a phone stays good
MOST_WAITING = 2584                                                        # questions kept at once; the oldest goes first
DAYS = 34                                                                  # logged in on one device
HOUR = {"start": 55, "join": 8, "send": 21, "link": 8, "mail": 3}                                # per internet address and hour; campaigns sent, per sponsor; links, per email
COOKIE = "tread_member"
# Never plain "campaigns": another app of ours has a table with that name, and the two once shared a database
TABLES = ("""CREATE TABLE IF NOT EXISTS members (id text PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE,
 round integer NOT NULL DEFAULT 1, made timestamptz NOT NULL DEFAULT now())""",
          """CREATE TABLE IF NOT EXISTS member_keys (id text PRIMARY KEY, member text NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 pub text NOT NULL, uses bigint NOT NULL DEFAULT 0, made timestamptz NOT NULL DEFAULT now())""",
          """CREATE TABLE IF NOT EXISTS sponsor_campaigns (id text PRIMARY KEY, member text NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 pics jsonb NOT NULL, area jsonb, shop jsonb, months integer NOT NULL, state text NOT NULL DEFAULT 'sent', said text NOT NULL DEFAULT '',
 mark text NOT NULL, sent timestamptz NOT NULL DEFAULT now())""",
          "ALTER TABLE sponsor_campaigns ADD COLUMN IF NOT EXISTS bill text NOT NULL DEFAULT ''",                       # the open bill at Stripe
          "ALTER TABLE sponsor_campaigns ADD COLUMN IF NOT EXISTS paid integer NOT NULL DEFAULT 0",                     # dollars
          "ALTER TABLE sponsor_campaigns ADD COLUMN IF NOT EXISTS intent text NOT NULL DEFAULT ''",                     # what a refund needs
          "ALTER TABLE sponsor_campaigns ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'trip'",           # what they bought: waiting.PLANS
          "ALTER TABLE sponsor_campaigns ADD COLUMN IF NOT EXISTS began text NOT NULL DEFAULT ''",              # the day it went live
          "CREATE TABLE IF NOT EXISTS member_links (id text PRIMARY KEY, member text NOT NULL REFERENCES members(id) ON DELETE CASCADE, kind text NOT NULL, till bigint NOT NULL)")
LINK = 13                                                                  # minutes a link from an email is good, once
_lock = threading.Lock()
_ready = [False]
_asked = {}                                                                # question -> what it was for. In memory only, each good once
_hits = {}
AGAIN = "That took too long. Try again"
UNKNOWN = "This phone has no account here yet"


def _open():
    c = sponsors._open()                                                   # the same door, the same timeouts
    if not _ready[0]:
        try:
            for q in TABLES:
                c.execute(q)
            c.commit()
            _ready[0] = True
        except Exception:
            c.close()
            raise
    return c


def b64(b):
    return base64.urlsafe_b64encode(b).decode().rstrip("=")


def _raw(v, most=2048):
    if not isinstance(v, str) or not 0 < len(v) <= most * 2 or not re.fullmatch(r"[A-Za-z0-9_-]+", v):
        raise No(400, "That could not be read")
    try:
        return base64.urlsafe_b64decode(v + "=" * (-len(v) % 4))
    except ValueError:
        raise No(400, "That could not be read")


def _calm(what, address):
    """So nobody can fill the list of accounts or ask without end."""
    now = time.time()
    with _lock:
        if len(_hits) > 2584:
            for k in [k for k, v in _hits.items() if now - v[-1] > 3600]:
                del _hits[k]
        got = [t for t in _hits.get((what, address), ()) if now - t < 3600]
        if len(got) >= HOUR[what]:
            raise No(429, "That was a lot of tries. Wait an hour")
        _hits[(what, address)] = got + [now]


def _ask(**what):
    q, now = b64(secrets.token_bytes(32)), time.monotonic()
    with _lock:
        for k in [k for k, v in _asked.items() if v["till"] < now]:
            del _asked[k]
        while len(_asked) >= MOST_WAITING:
            del _asked[next(iter(_asked))]
        _asked[q] = dict(what, till=now + WAIT)
    return q


def _person(d):
    name = " ".join(str(d.get("name") or "").split())
    mail_ = str(d.get("email") or "").strip().lower()
    if not 1 <= len(name) <= 55:
        raise No(400, "Your business name, please")
    if len(mail_) > 144 or not re.fullmatch(r"[^\s@<>\"',;:\\()\[\]]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}", mail_) or ".." in mail_:
        raise No(400, "That email does not look right")
    return name, mail_


def join_start(d, address):
    _calm("start", address)
    name, mail_ = _person(d)
    with _open() as c:
        if c.execute("SELECT 1 AS x FROM members WHERE email=%s", (mail_,)).fetchone():
            raise No(409, "This email already has an account. Log in")
    who = secrets.token_hex(16)
    return _create(_ask(kind="join", id=who, name=name, email=mail_), who, name, mail_)


def _create(q, who, name, mail_):
    return {"challenge": q, "rp": {"id": RP, "name": "Treadrive"}, "user": {"id": b64(bytes.fromhex(who)), "name": mail_, "displayName": name},
            "pubKeyCredParams": [{"type": "public-key", "alg": -7}, {"type": "public-key", "alg": -257}], "timeout": WAIT * 1000,
            "authenticatorSelection": {"residentKey": "required", "requireResidentKey": True, "userVerification": "required"}, "attestation": "none"}


def open_start(d, address):
    _calm("start", address)
    return {"challenge": _ask(kind="open"), "rpId": RP, "userVerification": "required", "timeout": WAIT * 1000}


def _client(d, kind):
    """What the phone says it answered: our question, asked by our page, and only once."""
    raw = _raw(d.get("client"))
    try:
        said = json.loads(raw)
        q = said["challenge"]
        fine = said["type"] == {"join": "webauthn.create", "add": "webauthn.create", "open": "webauthn.get"}[kind] and said["origin"] in ORIGINS and not said.get("crossOrigin")
    except (ValueError, KeyError, TypeError):
        raise No(400, "That could not be read")
    with _lock:
        was = _asked.pop(q, None) if isinstance(q, str) else None
    if not was or was["till"] < time.monotonic() or was["kind"] != kind:
        raise No(400, AGAIN)
    if not fine:
        raise No(400, "That came from another page")
    return raw, was


def _auth(v):
    """The phone's own statement: which site, and that its owner unlocked it just now."""
    a = _raw(v)
    if len(a) < 37 or not hmac.compare_digest(a[:32], hashlib.sha256(RP.encode()).digest()):
        raise No(400, "That key belongs to another site")
    if a[32] & 5 != 5:                                                     # 1 = someone touched it, 4 = and unlocked it
        raise No(400, "The phone was not unlocked")
    return a, struct.unpack(">I", a[33:37])[0]


def _key(der):
    try:
        k = serialization.load_der_public_key(der)
    except (ValueError, TypeError, UnsupportedAlgorithm):
        k = None
    if isinstance(k, ec.EllipticCurvePublicKey) and k.curve.name == "secp256r1" or isinstance(k, rsa.RSAPublicKey) and 2048 <= k.key_size <= 4096:
        return k
    raise No(400, "This phone's key could not be read")


def _made(d, kind):
    """The new key a phone just made -> what it was asked for, the key's name, its public half, its count."""
    _, was = _client(d, kind)
    a, uses = _auth(d.get("auth"))
    if not a[32] & 64 or len(a) < 55:
        raise No(400, "That could not be read")
    size = struct.unpack(">H", a[53:55])[0]
    key = a[55:55 + size]
    if not 16 <= size <= 1023 or len(key) != size:
        raise No(400, "That could not be read")
    pub = _raw(d.get("pub"))
    _key(pub)
    return was, b64(key), b64(pub), uses


def join(d, address):
    was, key, pub, uses = _made(d, "join")
    _calm("join", address)
    with _open() as c:
        if not c.execute("INSERT INTO members (id,name,email) VALUES (%s,%s,%s) ON CONFLICT DO NOTHING RETURNING id", (was["id"], was["name"], was["email"])).fetchone():
            raise No(409, "This email already has an account. Log in")
        if not c.execute("INSERT INTO member_keys (id,member,pub,uses) VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING RETURNING id", (key, was["id"], pub, uses)).fetchone():
            raise No(409, "This phone already has an account. Log in")     # leaving here takes the new account back too
    return {"id": was["id"], "round": 1, "name": was["name"], "email": was["email"]}


def enter(d, address):
    raw, _ = _client(d, "open")
    a, uses = _auth(d.get("auth"))
    key, sig = b64(_raw(d.get("id"))), _raw(d.get("sig"))
    with _open() as c:
        m = c.execute("SELECT m.id, m.name, m.email, m.round, k.pub, k.uses FROM member_keys k JOIN members m ON m.id=k.member WHERE k.id=%s", (key,)).fetchone()
        if not m or d.get("user") and _raw(d["user"]) != bytes.fromhex(m["id"]):
            raise No(404, UNKNOWN)
        k, said = _key(_raw(m["pub"])), a + hashlib.sha256(raw).digest()
        try:
            if isinstance(k, rsa.RSAPublicKey):
                k.verify(sig, said, padding.PKCS1v15(), hashes.SHA256())
            else:
                k.verify(sig, said, ec.ECDSA(hashes.SHA256()))
        except InvalidSignature:
            raise No(403, "That did not open. Try again")
        if (uses or m["uses"]) and uses <= m["uses"]:                       # a key that counts must count up; most phones never count
            raise No(403, "That did not open. Try again")
        if uses:
            c.execute("UPDATE member_keys SET uses=%s WHERE id=%s", (uses, key))
    return {x: m[x] for x in ("id", "round", "name", "email")}


# ---- staying logged in: a signed note in a cookie that no script can read
def _seal(secret, body):
    return hmac.new(secret.encode(), ("member|" + body).encode(), hashlib.sha256).hexdigest()


def note(secret, m):
    body = "%s.%d.%d" % (m["id"], m["round"], time.time() + DAYS * 86400)
    return body + "." + _seal(secret, body)


def read(secret, cookie):
    """Whose note this is: (id, round). None for anything else."""
    p = str(cookie or "").split(".")
    if not secret or len(p) != 4 or not re.fullmatch(r"[0-9a-f]{32}", p[0]) or not re.fullmatch(r"[0-9]{1,9}", p[1]) or not re.fullmatch(r"[0-9]{1,12}", p[2]):
        return None
    if not hmac.compare_digest(_seal(secret, ".".join(p[:3])).encode(), p[3].encode()) or int(p[2]) < time.time():
        return None
    return p[0], int(p[1])


def me(who):
    if not who:
        raise No(401, "Log in first")
    with _open() as c:
        m = c.execute("SELECT id, name, email, round FROM members WHERE id=%s", (who[0],)).fetchone()
    if not m or m["round"] != who[1]:                                       # a new round ends every login of the old one
        raise No(401, "Log in first")
    return dict(m)


def remove(who):
    m = me(who)
    with _open() as c:
        c.execute("DELETE FROM sponsor_counts WHERE sponsor IN (SELECT id FROM sponsor_campaigns WHERE member=%s)", (m["id"],))
        c.execute("DELETE FROM sponsors WHERE id IN (SELECT id FROM sponsor_campaigns WHERE member=%s)", (m["id"],))      # a card on the road ends too
        c.execute("DELETE FROM members WHERE id=%s", (m["id"],))            # its keys and campaigns go with it
    sponsors.rows(True)
    return {}


def shown(m):
    return {k: m[k] for k in ("name", "email", "fresh") if k in m}


# ---- trouble signing in: a link to the email on file. It works once. Whoever comes in that way may lock a lost phone out
def _hide(t):
    return hashlib.sha256(str(t).encode()).hexdigest()                     # the table never holds what opens the door


def _give(c, member, kind):
    t = b64(secrets.token_bytes(32))
    c.execute("INSERT INTO member_links (id,member,kind,till) VALUES (%s,%s,%s,%s)", (_hide(t), member, kind, int(time.time()) + LINK * 60))
    return t


def link_ask(d, address):
    """The same answer whether the email is known or not."""
    if not mail.on():
        raise No(503, "Write to info@treadrive.com and we help you in")
    _calm("link", address)
    to = _person({"name": "x", "email": d.get("email")})[1]
    _calm("mail", to)
    with _open() as c:
        m = c.execute("SELECT id FROM members WHERE email=%s", (to,)).fetchone()
        c.execute("DELETE FROM member_links WHERE till<%s", (int(time.time()),))
        t = _give(c, m["id"], "in") if m else ""
    if t:
        mail.link(to, t, LINK)
    return {}


def link_open(d, address):
    _calm("start", address)
    with _open() as c:
        k = c.execute("DELETE FROM member_links WHERE id=%s AND kind='in' AND till>=%s RETURNING member", (_hide(d.get("link")), int(time.time()))).fetchone()
        if not k:
            raise No(403, "This link was used already, or its time is up. Ask for a new one")
        c.execute("DELETE FROM member_links WHERE member=%s", (k["member"],))
        m = dict(c.execute("SELECT id, name, email, round FROM members WHERE id=%s", (k["member"],)).fetchone())
        m["fresh"] = _give(c, m["id"], "fresh")                            # for the next minutes this page may change the keys
    return m


def _fresh(c, d):
    k = c.execute("SELECT member FROM member_links WHERE id=%s AND kind='fresh' AND till>=%s", (_hide(d.get("fresh")), int(time.time()))).fetchone()
    if not k:
        raise No(403, "That took too long. Ask for a new link")
    return k["member"]


def lost(d, address):
    """The lost phone: its key is gone, and so is every login anywhere."""
    with _open() as c:
        who = _fresh(c, d)
        c.execute("DELETE FROM member_keys WHERE member=%s", (who,))
        return dict(c.execute("UPDATE members SET round=round+1 WHERE id=%s RETURNING id, name, email, round", (who,)).fetchone())


def add_start(d, address):
    _calm("start", address)
    with _open() as c:
        m = c.execute("SELECT id, name, email FROM members WHERE id=%s", (_fresh(c, d),)).fetchone()
    return _create(_ask(kind="add", id=m["id"]), m["id"], m["name"], m["email"])


def add(d, address):
    was, key, pub, uses = _made(d, "add")
    with _open() as c:
        if _fresh(c, d) != was["id"]:
            raise No(403, "That took too long. Ask for a new link")
        if not c.execute("INSERT INTO member_keys (id,member,pub,uses) VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING RETURNING id", (key, was["id"], pub, uses)).fetchone():
            raise No(409, "This phone already has an account. Log in")
        c.execute("DELETE FROM member_links WHERE member=%s", (was["id"],))
        return dict(c.execute("SELECT id, name, email, round FROM members WHERE id=%s", (was["id"],)).fetchone())


# ---- the owner's side: who has an account, and a new email for somebody who lost both phone and email
def people():
    with _open() as c:
        return c.execute("SELECT id, name, email, made::date::text AS since FROM members ORDER BY made DESC, id").fetchall()


def move(d):
    to = _person({"name": "x", "email": d.get("email")})[1]
    with _open() as c:
        if c.execute("SELECT 1 AS x FROM members WHERE email=%s AND id<>%s", (to, str(d.get("id") or ""))).fetchone():
            raise No(409, "Another account has this email")
        if not c.execute("UPDATE members SET email=%s WHERE id=%s RETURNING id", (to, str(d.get("id") or ""))).fetchone():
            raise No(404, "That account is gone")
        c.execute("DELETE FROM member_links WHERE member=%s", (str(d.get("id") or ""),))
    return people()
