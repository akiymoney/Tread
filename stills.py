"""Still pictures of the road, for teaching BaYou. Only from drivers who said yes.

The phone sends a clean JPEG with no name, no place and no phone number on it. It goes straight into a private
bucket of its own (stills/<day>/), so this key can never touch the training and exam photos. Nothing is kept on this server.
Render settings: STILLS_ENDPOINT, STILLS_KEY_ID, STILLS_SECRET. Without all three this is off and nobody is asked.
Optional: STILLS_BUCKET (tread-stills). Any storage that speaks S3 will do.
"""
import hashlib
import hmac
import os
import re
import threading
import time
import urllib.parse
import urllib.request

BIGGEST = 1_600_000                # bytes in one picture
PHONE_DAY, ADDRESS_DAY, DAY = 89, 233, 987
NAME = re.compile(r"[0-9a-f]{8}-(01|02|03|05|08|13|21)")
_lock = threading.Lock()
_day = [None, {}]                  # which day, who -> pictures. In memory only


class No(Exception):
    def __init__(self, status):
        super().__init__(status)
        self.status = status


def _set():
    e = {k: os.environ.get("STILLS_" + k, "").strip() for k in ("ENDPOINT", "KEY_ID", "SECRET", "BUCKET")}
    e["BUCKET"] = e["BUCKET"] or "tread-stills"
    u = urllib.parse.urlsplit(e["ENDPOINT"])
    e["HOST"] = u.netloc if u.scheme == "https" else ""      # the address may be pasted with the bucket's name behind it
    return e


def on():
    e = _set()
    return bool(e["HOST"] and e["KEY_ID"] and e["SECRET"])


def size(b):
    """Width and height out of a JPEG's own header, or None when it is not a whole JPEG."""
    if b[:3] != b"\xff\xd8\xff" or b[-2:] != b"\xff\xd9":
        return None
    i = 2
    while i + 9 < len(b) and b[i] == 255:
        kind, n = b[i + 1], int.from_bytes(b[i + 2:i + 4], "big")
        if kind in (0xC0, 0xC1, 0xC2):
            return int.from_bytes(b[i + 7:i + 9], "big"), int.from_bytes(b[i + 5:i + 7], "big")
        if n < 2:
            return None
        i += 2 + n
    return None


def _allow(phone, address):
    today = time.strftime("%Y-%m-%d", time.gmtime())
    with _lock:
        if _day[0] != today:
            _day[:] = [today, {}]
        who = (("p:" + (phone or address), PHONE_DAY), ("a:" + address, ADDRESS_DAY), ("all", DAY))
        if any(_day[1].get(w, 0) >= most for w, most in who):
            raise No(429)
        for w, _ in who:
            _day[1][w] = _day[1].get(w, 0) + 1
    return today


def _put(url, headers, body):
    r = urllib.request.Request(url, data=body, headers=headers, method="PUT")
    with urllib.request.urlopen(r, timeout=21) as a:
        a.read()


def _sign(e, path, body, now):
    """AWS signature 4, which every S3 kind of storage understands."""
    stamp, day = time.strftime("%Y%m%dT%H%M%SZ", now), time.strftime("%Y%m%d", now)
    h = {"host": e["HOST"], "x-amz-content-sha256": hashlib.sha256(body).hexdigest(), "x-amz-date": stamp}
    names, scope = ";".join(h), day + "/auto/s3/aws4_request"
    ask = "\n".join(["PUT", path, "", *(k + ":" + v for k, v in h.items()), "", names, h["x-amz-content-sha256"]])
    todo = "\n".join(["AWS4-HMAC-SHA256", stamp, scope, hashlib.sha256(ask.encode()).hexdigest()])
    k = ("AWS4" + e["SECRET"]).encode()
    for part in scope.split("/"):
        k = hmac.new(k, part.encode(), hashlib.sha256).digest()
    sig = hmac.new(k, todo.encode(), hashlib.sha256).hexdigest()
    return {**h, "content-type": "image/jpeg",
            "authorization": "AWS4-HMAC-SHA256 Credential=%s/%s, SignedHeaders=%s, Signature=%s" % (e["KEY_ID"], scope, names, sig)}


def keep(body, name, phone="", address=""):
    if not on():
        raise No(503)
    wh = size(body) if len(body) <= BIGGEST else None
    if not NAME.fullmatch(name or "") or not wh or not 300 <= min(wh) <= max(wh) <= 2000:
        raise No(400)
    e, day = _set(), _allow(phone, address)
    path = "/%s/stills/%s/%s.jpg" % (urllib.parse.quote(e["BUCKET"], safe="-._"), day, name)
    try:
        _put("https://" + e["HOST"] + path, _sign(e, path, body, time.gmtime()), body)
    except Exception as x:
        print("[stills] storage said no (%s)" % (getattr(x, "code", 0) or "no answer"))      # never the address or a key
        raise No(503)
