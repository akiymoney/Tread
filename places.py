"""What a place on the map looks like: one free photo and a few words, from Wikipedia and Wikimedia Commons. For the card under a sticker (stickers.js).
This server asks and passes the picture on, so Wikipedia never sees a driver. Only public places; nothing is stored about who looked. The name of the photographer and the licence always travel with the picture.
A page counts only when it lies where the sticker lies. A logo or a map is no photo. Nothing found: the card simply stays without one."""
import hashlib
import html
import json
import re
import threading
import time
import urllib.parse
from collections import OrderedDict

import feeds

WIKI, COMMONS = "https://en.wikipedia.org/w/api.php?", "https://commons.wikimedia.org/w/api.php?"
WIDE, BIGGEST = 500, 300_000
KEEP, NONE, MOST, HOUR, EACH = 7 * 86400, 6 * 3600, 233, 987, 144     # seconds a find and a miss count; pictures in memory; questions an hour, all together and from one address
FREE = re.compile(r"^(CC BY|CC0|Public domain|PDM|No restrictions|Attribution|OGL|GODL)", re.I)
NO = re.compile(r"\.(svg|gif|tiff?|webm|ogv|pdf)$|logo|\bmap\b|locator|\bseal\b|\bflag\b|coat of arms|\bicon\b|\bsign\b|diagram|wordmark", re.I)
FAR = {"peaks": 144, "forest": 144, "beach": 89, "downtown": 34, "lake": 55, "camp": 34, "town": 21, "relic": 34, "columns": 21, "castle": 21, "church": 21, "dome": 21}      # km the page may lie from the sticker, 8 for all others
ALIAS = {"The Alamo": "Alamo Mission", "Lake Whitney": "Lake Whitney (Texas)", "Lake Buchanan": "Lake Buchanan (Texas)", "Lake Fork": "Lake Fork Reservoir", "Falcon Lake": "Falcon International Reservoir", "Triberger Wasserfälle": "Triberg Waterfalls",
         "Village Creek State Park": "Village Creek State Park (Texas)", "Devil’s Lake State Park": "Devil's Lake State Park (Wisconsin)", "Acropolis": "Acropolis of Athens", "Christ the Redeemer": "Christ the Redeemer (statue)", "Reichstag": "Reichstag building"}
PINNED = {  # their pages show a logo
    "Johnson Space Center": "JSC Aerial View - GPN-2000-001275.jpg", "Kennedy Space Center": "VAB Aerial - GPN-2000-000869 (cropped).jpg", "CN Tower": "Toronto - ON - Toronto Harbourfront7.jpg",
    "William P. Hobby Airport": "HoustonHobbyAirportAerial02.JPG", "George Bush Intercontinental Airport": "Bush Terminal E.jpg", "Frankfurt Airport": "Aerial View of Frankfurt Airport 1.jpg"}
_lock, _kept, _pics, _asked = threading.Lock(), OrderedDict(), OrderedDict(), []


class Slow(Exception):
    """Too many questions for now."""


def _allow(address):
    now = time.time()
    with _lock:
        while _asked and now - _asked[0][0] > 3600:
            _asked.pop(0)
        if len(_asked) >= HOUR or sum(a == address for _, a in _asked) >= EACH:
            raise Slow()
        _asked.append((now, address))


def _ask(base, **q):
    return json.loads(feeds.get(base + urllib.parse.urlencode({"action": "query", "format": "json", "formatversion": 2, **q}), wait=6, biggest=2_000_000)).get("query") or {}


def _plain(s, n):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", str(s or ""))).split())[:n].strip()


def _near(p, lat, lon, km):
    c = (p.get("coordinates") or [{}])[0]
    import directions
    return c.get("lat") is not None and directions.meters((lat, lon), (c["lat"], c["lon"])) <= km * 1000


def _words(s):
    return {w for w in re.split(r"\W+", s.lower()) if len(w) > 2 and w not in ("the", "and", "der", "die", "das")}


def page(name, k, lat, lon):
    """The article about this very place, or None."""
    km, base = FAR.get(k, 8), name.split(" - ")[0]
    city = re.sub(r"^Downtown | city center$", "", base) if k == "downtown" else base
    titles = [t for t in dict.fromkeys([ALIAS.get(base, base), *(["Downtown " + city, city] if k == "downtown" else [])]) if "|" not in t]
    prop = {"prop": "pageimages|description|coordinates", "piprop": "name", "pilicense": "free", "colimit": "max"}
    got = _ask(WIKI, titles="|".join(titles), redirects=1, **prop)
    to = {r["from"]: r["to"] for r in (got.get("normalized") or []) + (got.get("redirects") or [])}
    by = {p.get("title"): p for p in got.get("pages") or []}
    found = []
    for t in titles:
        t = to.get(t, t)
        p = by.get(to.get(t, t))
        if p and _near(p, lat, lon, km):
            found.append(p)
    best = next((p for p in found if p.get("pageimage") and not NO.search(p["pageimage"].replace("_", " "))), None) or (found[0] if found else None)
    if best:
        return best
    plain = re.sub(r"[^\w\s.-]", " ", city)
    head = re.split(r": | – ", city)[0]                  # "Kutná Hora: Historical Town Centre with ..." is told under its first words
    if len(head.split()) > 1:
        city = head
        plain = re.sub(r"[^\w\s.-]", " ", city)
    if k == "downtown":                                  # "Jackson" is Jackson, Mississippi there, never Jackson State University
        plain = f'intitle:"{plain}"'
    got = _ask(WIKI, generator="search", gsrlimit=8, gsrsearch=f"{plain} nearcoord:{km}km,{lat:.4f},{lon:.4f}", **prop)
    want, town = _words(city), re.compile(r"(Downtown )?" + re.escape(city) + r"(,|$| \()", re.I)
    fits = lambda t: town.match(t) if k == "downtown" else len(want & _words(t)) * 2 > len(want)
    return next((p for p in sorted(got.get("pages") or [], key=lambda p: p.get("index", 99)) if _near(p, lat, lon, km) and fits(p.get("title", ""))), None)


def photo(file):
    """One picture of Commons with its maker and licence, or None when it is not free or not a photo."""
    p = (_ask(COMMONS, titles="File:" + file, prop="imageinfo", iiprop="url|extmetadata|mime", iiurlwidth=WIDE, iiextmetadatafilter="Artist|LicenseShortName|LicenseUrl").get("pages") or [{}])[0]
    i = (p.get("imageinfo") or [{}])[0]
    m = {k: v.get("value") for k, v in (i.get("extmetadata") or {}).items()}
    licence, url = _plain(m.get("LicenseShortName"), 34), i.get("thumburl") or ""
    if not FREE.match(licence) or i.get("mime") not in ("image/jpeg", "image/png", "image/webp") or not re.match(r"https://(thumb|upload)\.wikimedia\.org/", url):
        return None
    pic = feeds.get(url, wait=8, biggest=BIGGEST)
    kind = "image/jpeg" if pic[:3] == b"\xff\xd8\xff" else "image/png" if pic[:8] == b"\x89PNG\r\n\x1a\n" else "image/webp" if pic[:4] == b"RIFF" and pic[8:12] == b"WEBP" else None
    if not kind:
        return None
    key = hashlib.sha256(file.encode()).hexdigest()[:21]
    with _lock:
        _pics[key] = (pic, kind)
        _pics.move_to_end(key)
        while len(_pics) > MOST:
            _pics.popitem(last=False)
    link = str(i.get("descriptionurl") or "")
    return {"src": "/api/place/" + key, "by": _plain(m.get("Artist"), 55) or "Wikimedia Commons", "licence": licence, "link": link if link.startswith("https://commons.wikimedia.org/") else "https://commons.wikimedia.org/"}


def _other(name):
    """An airport's page often shows its logo. Then a picture of the terminal or from the air."""
    got = _ask(COMMONS, generator="search", gsrnamespace=6, gsrlimit=5, gsrsearch='filetype:bitmap intitle:"%s" (aerial OR terminal) -intitle:logo' % re.sub(r'["\\]', " ", name.split(" - ")[0]))
    return next((t for t in (p["title"][5:] for p in sorted(got.get("pages") or [], key=lambda p: p.get("index", 99))) if not NO.search(t)), None)


def look(p, address=""):
    try:
        name, k, lat, lon = " ".join(str(p["name"]).split()), str(p.get("k") or ""), float(p["lat"]), float(p["lon"])
    except (KeyError, TypeError, ValueError):
        raise ValueError("place")
    if not 2 <= len(name) <= 89 or not (abs(lat) <= 90 and abs(lon) <= 180):
        raise ValueError("place")
    key, now = (name.lower(), k, round(lat, 1), round(lon, 1)), time.time()
    with _lock:
        until, had = _kept.get(key, (0, None))
        if now < until and (not had.get("photo") or had["photo"]["src"][11:] in _pics):
            return had
    _allow(address)
    out, good = {"what": "", "photo": None}, NONE
    try:
        a, base = page(name, k, lat, lon), name.split(" - ")[0]
        if a:
            out["what"] = _plain(a.get("description"), 89)
        file = PINNED.get(base) or (a or {}).get("pageimage")
        if file and NO.search(file.replace("_", " ")):
            file = None
        if not file and k == "airport":
            file = _other(base)
        out["photo"] = photo(file) if file else None
        good = KEEP if out["photo"] else NONE
    except Exception as e:                               # no answer is no news
        print("places: no answer (%s)" % type(e).__name__)
        good = 89
    with _lock:
        _kept[key] = (now + good, out)
        while len(_kept) > 4 * MOST:
            _kept.popitem(last=False)
    return out


def picture(key):
    with _lock:
        return _pics.get(key)
