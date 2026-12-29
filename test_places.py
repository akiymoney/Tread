"""A photo of a public place: the right place, a real photo, a free one, and its maker named."""
import json
import urllib.parse

import feeds
import places

JPG, ASKED, SAID = b"\xff\xd8\xff" + b"x" * 99, [], []
WIKI = {
    "Big Bend National Park": ("Canyon, Rio Grande, Texas.jpeg", "U.S. national park located in West Texas", 29.25, -103.25),
    "Springfield": ("Far.jpg", "City in Oregon", 44.0, -123.0),
    "Johnson Space Center": ("NASA logo.svg", "NASA field center", 29.56, -95.09),
    "Some Airport": ("Some Airport logo.png", "Airport in Texas", 30.0, -95.0),
    "Quiet Forest": ("Welcome sign.jpg", "Forest in Texas", 31.0, -95.0),
    "Austin State Hospital": ("Hospital.jpg", "Hospital", 30.3, -97.74),
    "Austin": (None, "Topics referred to by the same term", None, None),
    "Austin, Texas": ("Austin skyline.jpg", "Capital city of Texas", 30.27, -97.74),
    "Paid Place": ("Paid.jpg", "Museum", 10.0, 10.0)}


def _page(t, i=1):
    f, d, la, lo = WIKI[t]
    return {"title": t, "index": i, "description": d, **({"pageimage": f.replace(" ", "_")} if f else {}), **({"coordinates": [{"lat": la, "lon": lo}]} if la is not None else {})}


def fake(url, headers=None, wait=8, biggest=0):
    ASKED.append(url)
    host, q = urllib.parse.urlsplit(url).hostname, dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(url).query))
    if host == "thumb.wikimedia.org":
        return b"<html>" if "Broken" in url else JPG
    if host == "en.wikipedia.org":
        if q.get("generator"):
            assert "nearcoord:" in q["gsrsearch"]
            hit = [t for t in WIKI if t.startswith(q["gsrsearch"].split(" nearcoord")[0].replace("intitle:", "").strip('"'))]
            return json.dumps({"query": {"pages": [_page(t, i) for i, t in enumerate(hit)]}}).encode()
        return json.dumps({"query": {"pages": [_page(t) if t in WIKI else {"title": t, "missing": True} for t in q["titles"].split("|")]}}).encode()
    assert host == "commons.wikimedia.org", host
    if q.get("generator"):
        return json.dumps({"query": {"pages": [{"title": "File:Some Airport logo 2.png", "index": 1}, {"title": "File:Some terminal.jpg", "index": 2}]}}).encode()
    f = q["titles"][5:]
    return json.dumps({"query": {"pages": [{"imageinfo": [{"mime": "image/jpeg", "thumburl": "https://thumb.wikimedia.org/500px-" + urllib.parse.quote(f), "descriptionurl": "https://commons.wikimedia.org/wiki/File:X",
        "extmetadata": {"Artist": {"value": '<a href="//x">Ann &amp; Bob</a><script>'}, "LicenseShortName": {"value": "Fair use" if f == "Paid.jpg" else "CC BY-SA 4.0"}}}]}]}}).encode()


feeds.get = fake
look = lambda n, k, la, lo, a="1": places.look({"name": n, "k": k, "lat": la, "lon": lo}, a)

p = look("Big Bend National Park", "peaks", 29.3, -103.2)
assert p["what"].startswith("U.S. national park") and p["photo"]["by"] == "Ann & Bob" and p["photo"]["licence"] == "CC BY-SA 4.0" and p["photo"]["link"].startswith("https://commons.wikimedia.org/")
assert places.picture(p["photo"]["src"][11:]) == (JPG, "image/jpeg") and places.picture("nope") is None
n = len(ASKED)
assert look("Big Bend National Park", "peaks", 29.3, -103.2, "2") == p and len(ASKED) == n, "asked once for everybody"
assert look("Springfield", "downtown", 39.8, -89.6)["photo"] is None, "a city of the same name somewhere else"
assert "JSC" in [look("Johnson Space Center", "rocket", 29.56, -95.09), ASKED[-1]][1], "a logo is no photo"
assert look("Some Airport - Texas", "airport", 30, -95)["photo"] and "Some%20terminal" in ASKED[-1]
q = look("Quiet Forest", "forest", 31, -95)
assert q["photo"] is None and q["what"] == "Forest in Texas", "words without a photo"
assert "Austin_skyline" in [look("Austin", "downtown", 30.27, -97.74), ASKED[-1]][1]
assert look("Paid Place", "museum", 10, 10)["photo"] is None, "only free pictures"
assert look("Nowhere At All", "museum", 1, 1) == {"what": "", "photo": None}
assert all(urllib.parse.urlsplit(u).hostname in ("en.wikipedia.org", "commons.wikimedia.org", "thumb.wikimedia.org") for u in ASKED)
WIKI["Broken"] = ("Broken.jpg", "Thing", 5, 5)
assert look("Broken", "museum", 5, 5)["photo"] is None, "not a picture"
for bad in ({}, {"name": "x", "lat": 1, "lon": 1}, {"name": "Good", "lat": "a", "lon": 1}, {"name": "Good", "lat": 1e9, "lon": 1}, {"name": "Good", "lat": float("nan"), "lon": 1}, {"name": "y" * 99, "lat": 1, "lon": 1}):
    try:
        places.look(bad)
        raise SystemExit("took %r" % bad)
    except ValueError:
        pass


def down(*a, **k):
    raise OSError("down")


feeds.get = down
places.print = lambda *a: SAID.append(a[0])
assert look("Later", "museum", 1, 1) == {"what": "", "photo": None}, "no answer, no trouble"
try:
    for i in range(places.EACH + 1):
        look("Many %d" % i, "museum", 1, 1, "same")
    raise SystemExit("no limit")
except places.Slow:
    pass
assert set(SAID) == {"places: no answer (OSError)"}, "a place is never written to a log"
print("places: ok")
