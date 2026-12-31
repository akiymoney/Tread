"""Sponsor accounts: a phone made of code opens the door, and everything that is not that phone stays outside."""
import hashlib
import json
import os
import re
import sqlite3
import struct
import time
from pathlib import Path

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, padding, rsa

for k in ("DATABASE_URL", "STRIPE_KEY", "EMAIL_KEY", "EMAIL_ACCOUNT"):
    os.environ.pop(k, None)
import accounts as A
import sponsors as S

HERE = Path(__file__).resolve().parent


def no(status, f, *a):
    try:
        f(*a)
    except A.No as e:
        assert e.status == status, (e.status, e.text)
        return e.text
    raise AssertionError("allowed")


no(503, A.join_start, {"name": "Corner Coffee", "email": "a@b.co"}, "1")          # no database: said plainly


class Db:
    """A real little database that takes the same questions."""
    file = sqlite3.connect(":memory:")
    file.row_factory = lambda c, r: {d[0]: json.loads(v) if d[0] in ("pics", "area", "shop") and v else v for d, v in zip(c.description, r)}

    def execute(self, q, a=()):
        q = q.replace(S.TODAY, "date('now')").replace("ADD COLUMN IF NOT EXISTS", "ADD COLUMN").replace("%s", "?").replace("timestamptz NOT NULL DEFAULT now()", "text NOT NULL DEFAULT CURRENT_TIMESTAMP").replace("CURRENT_TIMESTAMP", "(strftime('%Y-%m-%d %H:%M:%f', 'now'))")      # finer than a second, like the real one
        return Db.file.execute(re.sub(r"::(jsonb|int|text|date)", "", q), a)

    def commit(self):
        Db.file.commit()

    def close(self):
        pass

    def __enter__(self):
        return self

    def __exit__(self, t, *_):
        Db.file.rollback() if t else Db.file.commit()


Db.file.execute("PRAGMA foreign_keys=ON")
Db.file.execute(S.TABLE.replace("timestamptz NOT NULL DEFAULT now()", "text NOT NULL DEFAULT ''").replace("made ", "area jsonb, shop jsonb, spot text NOT NULL DEFAULT 'trip', made "))
Db.file.execute("CREATE TABLE sponsor_counts (sponsor text, day text, seen integer, taps integer, pins integer, went integer, looks integer, mapped integer)")
Db.file.execute("CREATE TABLE sponsor_pause (one boolean, seconds integer, map integer)")
S._open = Db
SITE = A.ORIGINS[0]


class Phone:
    def __init__(self, kind="ec", counts=False):
        self.k = ec.generate_private_key(ec.SECP256R1()) if kind == "ec" else rsa.generate_private_key(65537, 2048)
        self.id, self.n, self.counts, self.user = os.urandom(32), 0, counts, b""

    def say(self, kind, q, origin=SITE, **x):
        return json.dumps({"type": kind, "challenge": q, "origin": origin, "crossOrigin": False, **x}).encode()

    def state(self, flags, rp=A.RP):
        self.n += self.counts
        return hashlib.sha256(rp.encode()).digest() + bytes([flags]) + struct.pack(">I", self.n)

    def make(self, o, flags=0x45, rp=A.RP, **x):
        self.user = A._raw(o["user"]["id"])
        pub = self.k.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
        return {"client": A.b64(self.say("webauthn.create", o["challenge"], **x)), "auth": A.b64(self.state(flags, rp) + bytes(16) + struct.pack(">H", 32) + self.id + b"\xa0"), "pub": A.b64(pub)}

    def open(self, o, flags=5, rp=A.RP, kind="webauthn.get", **x):
        c, a = self.say(kind, o["challenge"], **x), self.state(flags, rp)
        said = a + hashlib.sha256(c).digest()
        sig = self.k.sign(said, ec.ECDSA(hashes.SHA256())) if isinstance(self.k, ec.EllipticCurvePrivateKey) else self.k.sign(said, padding.PKCS1v15(), hashes.SHA256())
        return {"id": A.b64(self.id), "client": A.b64(c), "auth": A.b64(a), "sig": A.b64(sig), "user": A.b64(self.user)}


def fresh():
    A._hits.clear()


ask = lambda mail="Owner@Corner.example ", name=" Corner   Coffee ": A.join_start({"name": name, "email": mail}, "1")
go = lambda: A.open_start({}, "1")

# what may be typed
for d in ({}, {"name": "", "email": "a@b.co"}, {"name": "x" * 56, "email": "a@b.co"}, *({"name": "A", "email": e} for e in ("", "a", "a@b", "a b@c.co", "a@b..co", "<a@b.co>", "a@b.co\nx@y.co", "a@" + "b" * 144 + ".co"))):
    fresh(); no(400, A.join_start, d, "1")
fresh()

# a phone joins, and opens again
o = ask()
assert o["user"]["name"] == "owner@corner.example" and o["user"]["displayName"] == "Corner Coffee" and o["rp"]["id"] == "treadrive.com" and o["authenticatorSelection"]["userVerification"] == "required"
p = Phone(); m = A.join(p.make(o), "1")
assert A.shown(m) == {"name": "Corner Coffee", "email": "owner@corner.example"}
assert A.enter(p.open(go()), "1") == m and A.enter(p.open(go(), origin="https://treadrive.com"), "1") == m
no(409, ask)                                                                       # one email, one account
r = Phone("rsa", counts=True); fresh(); m2 = A.join(r.make(ask("two@shop.example", "Two")), "1"); assert A.enter(r.open(go()), "1") == m2   # a Windows computer signs this way

# and nobody else does
o = go(); d = p.open(o); A.enter(d, "1"); no(400, A.enter, d, "1")                  # the same answer twice
no(400, A.enter, p.open({"challenge": A.b64(os.urandom(32))}), "1")               # a question we never asked
no(400, A.enter, p.open(ask("three@shop.example")), "1")                          # a question for something else
o = go(); A._asked[o["challenge"]]["till"] = 0; no(400, A.enter, p.open(o), "1")   # too late
no(400, A.enter, p.open(go(), origin="https://treadrive.com.evil.example"), "1"); no(400, A.enter, p.open(go(), crossOrigin=True), "1")
no(400, A.enter, p.open(go(), kind="webauthn.create"), "1"); no(400, A.enter, p.open(go(), rp="evil.example"), "1")
assert "not unlocked" in no(400, A.enter, p.open(go(), flags=1), "1")              # touched, but not unlocked
q = Phone(); q.id, q.user = p.id, p.user; no(403, A.enter, q.open(go()), "1")      # knows the key's name, not its secret
d = p.open(go()); d["auth"] = A.b64(p.state(0x1D)); no(403, A.enter, d, "1")       # changed on the way
no(404, A.enter, Phone().open(go()), "1"); d = p.open(go()); d["user"] = A.b64(r.user); no(404, A.enter, d, "1")
r.n = 0; no(403, A.enter, r.open(go()), "1")                                       # a copied key counts from the start again
fresh()
for bad in ({}, {"client": 5}, {"client": "!!"}, {"client": A.b64(b"[]")}, {"client": A.b64(b"\xff")}):
    no(400, A.enter, bad, "1"); no(400, A.join, bad, "1")
o = ask("four@shop.example"); d = Phone().make(o); d["pub"] = A.b64(b"nonsense"); no(400, A.join, d, "1")
o = ask("four@shop.example"); w = Phone(); w.k = ec.generate_private_key(ec.SECP384R1()); no(400, A.join, w.make(o), "1")
no(400, A.join, Phone().make(ask("four@shop.example"), flags=5), "1"); no(400, A.join, Phone().make(ask("four@shop.example"), flags=0x41), "1")
a, b = ask("four@shop.example"), ask("four@shop.example"); A.join(Phone().make(a), "1"); no(409, A.join, Phone().make(b), "1")   # two at the same moment
n = Db().execute("SELECT count(*) AS n FROM members").fetchone()["n"]
x = Phone(); x.id = p.id; no(409, A.join, x.make(ask("five@shop.example")), "1")
assert Db().execute("SELECT count(*) AS n FROM members").fetchone()["n"] == n, "half an account is never left behind"

# not without end
fresh(); [go() for _ in range(A.HOUR["start"])]; no(429, go); A.open_start({}, "2")
fresh(); keep, A.MOST_WAITING = A.MOST_WAITING, 3; [go() for _ in range(9)]; assert len(A._asked) == 3; A.MOST_WAITING = keep

# the note in the cookie
c = A.note("s", m); who = A.read("s", c)
assert who == (m["id"], 1) and A.shown(A.me(who)) == A.shown(m)
for bad in ("", None, "a.b.c.d", c + "x", c[:-1] + ("0" if c[-1] != "0" else "1"), c.replace(".1.", ".2.", 1), m2["id"] + c[32:], c + ".x", c[:-1] + "é"):
    assert A.read("s", bad) is None, bad
assert A.read("other", c) is None and A.read("", c) is None
keep, A.DAYS = A.DAYS, -1; assert A.read("s", A.note("s", m)) is None; A.DAYS = keep
Db().execute("UPDATE members SET round=2 WHERE id=?", (m2["id"],)); no(401, A.me, (m2["id"], 1)); no(401, A.me, None)
A.remove(who); no(401, A.me, who); fresh(); no(404, A.enter, p.open(go()), "1")     # gone, and its key with it
assert not Db().execute("SELECT 1 AS x FROM member_keys WHERE member=?", (m["id"],)).fetchone()

# the doors in main.py, and the page
s = (HERE / "main.py").read_text(encoding="utf-8"); s = s[s.index('@app.get("/campaigns")'):s.index('@app.get("/plus")')]
assert s.count("await _member(request") == 15 == s.count('("/api/campaigns/'); assert 'httponly=True, secure=True, samesite="lax"' in s
assert s.index("not in accounts.ORIGINS") < s.index("await request.json()"), "only our own page may ask"
assert all(x not in (HERE / n).read_text(encoding="utf-8") for n in ("mail.py", "pay.py") for x in ("sk_", "rk_", "whsec_", "@proton")), "no key and no private address in the repo"
assert "print(" not in (HERE / "accounts.py").read_text(encoding="utf-8") and s.count("print(") == 1
page = (HERE / "campaigns.html").read_text(encoding="utf-8")
assert page.count('data-view="about"') == 1 and "innerHTML" not in page and 'type="password"' not in page and not re.search(r'(src|href)="https?:', page) and "localStorage" not in page
print("accounts: ok")
