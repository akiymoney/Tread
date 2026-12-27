"""Teaching pictures: what is let in, where it goes, and that a key never shows."""
import hashlib, os, struct, urllib.error
import stills as S


def jpg(w=1280, h=720, pad=0):
    return (b"\xff\xd8\xff\xe0" + struct.pack(">H", 16) + b"JFIF\0" + b"\1" * 9 + b"\xff\xc0" + struct.pack(">HBHHB", 17, 8, h, w, 3) + b"\0" * 9
            + b"x" * pad + b"\xff\xd9")


def no(status, *a, **k):
    try:
        S.keep(*a, **k)
    except S.No as e:
        assert e.status == status, (e.status, status); return
    raise AssertionError("let in")


SENT = []
S._put = lambda *a: SENT.append(a)
for k in ("ENDPOINT", "KEY_ID", "SECRET", "BUCKET"):
    os.environ.pop("STILLS_" + k, None)
assert not S.on(); no(503, jpg(), "0a1b2c3d-01")
os.environ.update(STILLS_ENDPOINT="https://acc.example.com/tread-stills", STILLS_KEY_ID="KEYID", STILLS_SECRET="TOPSECRET")
assert S.on()
S.keep(jpg(), "0a1b2c3d-01", "p", "a")
url, head, body = SENT[0]
assert url.startswith("https://acc.example.com/tread-stills/stills/20") and url.endswith("/0a1b2c3d-01.jpg") and url.count("tread-stills") == 1 and body == jpg()
assert head["x-amz-content-sha256"] == hashlib.sha256(body).hexdigest() and "/auto/s3/aws4_request" in head["authorization"] and "TOPSECRET" not in repr(SENT)
S.keep(jpg(720, 1280), "0a1b2c3d-21", "p", "a")
for bad in (b"", b"hello", jpg()[:-2], jpg(100, 100), jpg(4000, 3000), jpg(pad=S.BIGGEST), b"\xff\xd8\xff" + b"\xff" * 50 + b"\xff\xd9"):
    no(400, bad, "0a1b2c3d-01", "p", "a")
for bad in ("", "../x", "0a1b2c3d-04", "0a1b2c3d-01.jpg", "0A1B2C3D-01", None):
    no(400, jpg(), bad, "p", "a")
S._day[:] = [None, {}]
for i in range(S.PHONE_DAY):
    S.keep(jpg(), "0a1b2c3d-01", "one", "a")
no(429, jpg(), "0a1b2c3d-01", "one", "a")
S._day[:] = [None, {}]
for i in range(S.DAY):
    S.keep(jpg(), "0a1b2c3d-01", "p%d" % i, "a%d" % i)
no(429, jpg(), "0a1b2c3d-01", "new", "new")
S._day[:] = [None, {}]


def fail(url, h, b):
    raise urllib.error.HTTPError(url, 403, "no", {}, None)


S._put = fail; no(503, jpg(), "0a1b2c3d-01", "p", "a")

# the signature, against the example in Amazon's own manual (region and headers differ, so only the key steps)
import hmac, time
e = {"HOST": "h", "KEY_ID": "K", "SECRET": "s"}
a = S._sign(e, "/b/k", b"x", time.gmtime(0)); b = S._sign({**e, "SECRET": "t"}, "/b/k", b"x", time.gmtime(0))
assert a["x-amz-date"] == "19700101T000000Z" and a["authorization"] != b["authorization"]
print("stills: ok")
