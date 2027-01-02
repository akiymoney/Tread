"""Trae's small talk: OpenAI writes one short line, ElevenLabs says it in Trae's own voice.
When ElevenLabs is out of credits, down, or not set up, the line goes out without sound and the phone's own free
voice says it. ElevenLabs is asked again by itself after the rest below, so his own voice comes back on its own.

A hello, trip talk, and the trip itself: where to, when we get there and how far. Turns and warnings are recordings on the phone (voice.js) and never come from here.
Render settings: OPENAI_API_KEY (without it this is simply off) and ELEVENLABS_API_KEY.
Optional: ELEVENLABS_VOICE_ID, ELEVENLABS_MODEL, TRAE_DAY_CREDITS (a fixed limit a day instead of the one below).

What a day may cost follows what is really left on the ElevenLabs account: twice an even share of it until the next refill, asked once an hour.
A quiet day leaves more for a busy one, a bigger plan counts by itself, and it can never run dry. A key that may not see the balance: 900.

The phone sends the kind of moment, its hour and weekday, the minutes left, whether the trip goes to home or work,
and a few small counts from the trip so far, which it keeps itself.
For the trip itself it also sends the name of the place, never a house number. OpenAI is not asked then, only ElevenLabs gets the finished sentence.
No position. Nothing is stored about a driver, and no name of a place is written to a log.
"""
import base64
import json
import os
import random
import re
import threading
import time
import urllib.error
import urllib.request
from collections import deque

VOICE = "vTbKs2Em7QTWNOxgX8DT"     # Trae M.
MODEL = "eleven_v4_turbo"          # the quick one, half a credit a letter
BRAIN = "gpt-6-luna"               # OpenAI: writes the small talk, and understands what people ask (ask.py)
PHONE_DAY = 13                     # lines one phone may ask for in a day
TRIP_DAY = 34                      # and how often it may hear where the trip goes and when it gets there
TALK = .5                          # small talk may use this much of the day's credits
ANSWERS = .89                      # and with his answers to what people ask him, this much. The rest is kept for the trips
ANSWER_DAY, ANSWER = 89, 233       # answers one phone may hear in a day, letters in one of them
ADDRESS_DAY = 233                  # and everyone behind one internet address
DAY = 987                          # and all phones together: what OpenAI may be asked, whoever does the talking
LONGEST = 120                      # letters in one line
KINDS = ("hello", "start", "middle", "arrived")
NTH = {2: "second", 3: "third", 4: "fourth", 5: "fifth"}
# so_far: what he may be told about the trip, and the words that fact allows him, which are off limits otherwise
FREE = {"busy": r"traffic|roads?", "close": r"cars?|vehicles?|trucks?", "turns": r"roads?|turn\w*"}
DAYS = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")

RULES = """You are Trae, the voice of Treadrive, a maps app. You ride along like a good friend in the passenger seat: calm, warm, brief, a little dry humor.
Write ONE thing to say out loud right now. At most 14 words, one or two short sentences, plain spoken English, contractions, no emoji, no quotation marks.

You know only what is in the JSON. You do not know the weather, the traffic, the road, the turns, the other cars, the driver's name or their plans: never mention or guess any of them, and never claim anything is safe, clear or easy.
Never tell the driver how to drive, never hurry them, never ask a question (they cannot answer you) and never ask them to look at or touch the phone.
If there is a "so_far", it is true about this trip and already past: you may mention it lightly, in the past tense, as someone who was there. Never say what it means for the road ahead, never blame or praise the driving.
Times: use the words in "time_left" exactly as given or leave time out. Never say another number.
If "to" is home or work you may say so. Otherwise do not guess where they are going.

moment: hello = they just opened the app. start = the trip has just begun. middle = about halfway. arrived = they have just reached the place.
Reply with ONLY a JSON object: {"text": "..."}"""

FLAVORS = ("warm and simple", "a dry little joke about yourself riding along", "a kind word that fits the time of day", "playful", "quiet and easy, very few words",
           "something about the day of the week", "cheerful")

# What he must not touch, whatever the model writes
NO = re.compile(r"\?|https?:|\b(brak\w*|steer\w*|swerv\w*|accelerat\w*|speed\w*|slow down|faster|hurry\w*|rush\w*|floor it|step on it|safe\w*|all clear|clear|traffic|weather|sunny|rain\w*|storm\w*|snow\w*|fog\w*|"
                r"roads?|streets?|highways?|freeways?|lanes?|turn\w*|exits?|ahead|cars?|trucks?|vehicles?|pedestrians?|police|cops?|crash\w*|accident\w*|phone|screen|text|look at|drink\w*|beers?|"
                r"on (?:the|your|our) (?:left|right)|to (?:the|your|our) (?:left|right))\b", re.I)
NUMBER = re.compile(r"\d+|\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fifteen|sixteen|eighteen|twenty|thirty|forty|fifty|sixty|half|quarter|hours?|minutes?|miles?|kilometers?)\b", re.I)


# Small talk that is true any day. Each is recorded once and then free (lines.py, so they stand in voice/lines.txt too). For when the small talk's share of the day is used up, or nothing new comes to mind
STOCK = {
    "hello": ("Hey, you. Ready when you are.", "There you are. I was getting bored.", "Hello. I kept your seat warm.", "Hi. I'm up if you're up."),
    "start": ("Here we go. I call shotgun.", "Off we go. I'll keep you company.", "All right, let's roll.", "You and me. Good team."),
    "middle": ("Still here. Still enjoying the ride.", "About halfway. You're good company.", "I could do this all day. I literally do.", "Halfway there, my friend."),
    "arrived": ("And here we are. Nice riding with you.", "That's us. Thanks for having me.", "Made it. I'll wait right here.", "We made it. Go be great."),
}


class Quiet(Exception):
    """Nothing to say. off = no keys, so the phone stops asking."""
    def __init__(self, why, off=False):
        super().__init__(why)
        self.why, self.off = why, off


_lock = threading.Lock()
_day = [None, 0.0, {}]             # which day, credits used, who -> lines asked for. In memory only
_purse = [900, 0.0]               # credits for today, and when to ask for the balance again
_rest = {}                         # service -> no asking before this time, after it said no
_said = deque(maxlen=13)           # Trae's own last lines, so he does not repeat himself
_kept = {}                         # (moment, part of day) -> lines without a time in them, said again when there is nothing new to say


def on():
    return bool(os.environ.get("OPENAI_API_KEY", "").strip())


def _limit():
    try:
        return max(0, int(os.environ["TRAE_DAY_CREDITS"]))
    except (KeyError, ValueError):
        pass
    if time.time() > _purse[1] and os.environ.get("ELEVENLABS_API_KEY", "").strip():
        _purse[1] = time.time() + 3600
        threading.Thread(target=_look, daemon=True).start()              # nobody waits for it
    return _purse[0]


def _look():
    try:
        r = urllib.request.Request("https://api.elevenlabs.io/v1/user/subscription", headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"].strip()})
        with urllib.request.urlopen(r, timeout=8) as a:
            _purse[0] = share(json.loads(a.read()), time.time(), _day[1])
    except Exception as e:
        print("[trae] balance: %s" % (getattr(e, "code", 0) or type(e).__name__))


def share(d, now, used=0):
    """Today's limit from what is left on the account. used: already spent today, so it is not counted twice."""
    left, days = d["character_limit"] - d["character_count"], max(1, (d["next_character_count_reset_unix"] - now) / 86400)
    return max(0, int(min(left, (left + used) / days * 2)))


def _today():
    d = time.strftime("%Y-%m-%d", time.gmtime())
    if _day[0] != d:
        _day[:] = [d, 0.0, {}]


def allow(phone, address, kind="", most=PHONE_DAY):
    with _lock:
        _today()
        for who, most in ((kind + "p:" + (phone or address), most), ("a:" + address, ADDRESS_DAY), ("all", DAY)):
            if _day[2].get(who, 0) >= most:
                raise Quiet("enough for today")
        for who in (kind + "p:" + (phone or address), "a:" + address, "all"):
            _day[2][who] = _day[2].get(who, 0) + 1


def spend(letters, share=1):
    cost = letters * (.5 if re.search("turbo|flash", _model()) else 1)
    with _lock:
        _today()
        if _day[1] + cost > _limit() * share:
            raise Quiet("the day's credits are used")
        _day[1] += cost


def _model():
    return os.environ.get("ELEVENLABS_MODEL", "").strip() or MODEL


def part(hour):
    return "late night" if hour < 5 else "morning" if hour < 12 else "afternoon" if hour < 17 else "evening" if hour < 22 else "night"


ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen".split()
TENS = {15: "fifteen", 20: "twenty", 25: "twenty-five", 30: "thirty", 35: "thirty-five", 40: "forty", 45: "forty-five", 50: "fifty", 55: "fifty-five"}


def left(minutes):
    """Minutes as a person would say them."""
    m = int(minutes)
    if m < 2:
        return ""
    if m < 14:
        return ONES[m] + " minutes"
    m = int(m / 5 + .5) * 5
    if m < 60:
        return "about " + TENS[m] + " minutes"
    h, r = divmod(m, 60)
    if r >= 45:
        h, r = h + 1, 0
    if h > 13:
        return ""
    if r >= 15:
        return "about an hour and a half" if h == 1 else "about " + ONES[h] + " and a half hours"
    return "about an hour" if h == 1 else "about " + ONES[h] + " hours"


def so_far(p):
    """One true thing about the trip, picked at random from the phone's own counts."""
    s = p.get("sofar")
    if not isinstance(s, dict):
        return "", ""
    def n(k):
        v = s.get(k)
        return v if isinstance(v, int) and not isinstance(v, bool) and -9 <= v <= 9 else 0
    out = []
    if n("busy") > 0:
        out.append(("busy", "traffic has been busy since we left"))
    if n("close") > 0:
        out.append(("close", "a vehicle came very close earlier" if n("close") == 1 else "a few vehicles came very close along the way"))
    if n("turns") > 0:
        out.append(("turns", "we took a new route along the way" if n("turns") == 1 else "we changed routes a few times"))
    if n("trips") > 1:
        out.append(("trips", "this is our %s trip today" % NTH[n("trips")] if n("trips") in NTH else "we have been on the go all day"))
    if p.get("kind") == "arrived" and n("pace"):
        out.append(("pace", "we got here earlier than planned" if n("pace") < 0 else "it took longer than planned"))
    return random.choice(out) if out else ("", "")


def facts(p):
    if not isinstance(p, dict) or p.get("kind") not in KINDS:
        raise ValueError("kind")
    n = lambda k, lo, hi: min(hi, max(lo, int(float(p.get(k)))))
    try:
        f = {"moment": p["kind"], "part_of_day": part(n("hour", 0, 23)), "day": DAYS[n("day", 0, 6)]}
        t = left(n("minutes", 0, 2000)) if p["kind"] in ("start", "middle") and p.get("minutes") is not None else ""
    except (TypeError, ValueError, OverflowError):
        raise ValueError("facts")
    if t:
        f["time_left"] = t
    kind, words = so_far(p) if p["kind"] != "hello" else ("", "")
    if words:
        f["so_far"], f["_about"] = words, kind
    if p["kind"] != "hello" and p.get("to") in ("home", "work"):
        f["to"] = p["to"]
    return f


def fine(text, f):
    """May he say this? Every number and unit in it must come from time_left, word for word."""
    free = FREE.get(f.get("_about", ""))
    if not 3 <= len(text) <= LONGEST or NO.search(re.sub(r"\b(?:%s)\b" % free, " ", text, flags=re.I) if free else text):
        return False
    t = f.get("time_left", "")
    rest = re.sub(re.escape(t), " ", text, flags=re.I) if t else text
    short = t.replace("about ", "")
    if short:
        rest = re.sub(re.escape(short), " ", rest, flags=re.I)
    return not NUMBER.search(rest)


def _post(url, headers, body, wait):
    r = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Content-Type": "application/json", **headers}, method="POST")
    with urllib.request.urlopen(r, timeout=wait) as a:
        return a.read()


def _refused(who, e):
    """Status only: an answer can echo parts of a key. Then leave them alone for a while."""
    status = getattr(e, "code", 0)
    print("[trae] %s said no (%s)" % (who, status or "no answer"))
    _rest[who] = time.time() + (3600 if status in (400, 401, 402, 403, 404, 422) else 60)
    raise Quiet(who + " said no")


def _resting(who):
    if time.time() < _rest.get(who, 0):
        raise Quiet(who + " is resting")


def openai(rules, data):
    """One question, one JSON answer as text ("" if it said nothing). No thinking pause: he answers while somebody drives."""
    _resting("OpenAI")
    try:
        d = json.loads(_post(os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/") + "/responses", {"Authorization": "Bearer " + os.environ["OPENAI_API_KEY"].strip()},
                             {"model": BRAIN, "reasoning": {"effort": "none"}, "instructions": rules, "input": "JSON:\n" + json.dumps(data, ensure_ascii=False), "max_output_tokens": 1000,
                              "text": {"format": {"type": "json_object"}}, "store": False}, 8))
    except Exception as e:
        _refused("OpenAI", e)
    return next((c.get("text", "") for i in d.get("output") or [] if i.get("type") == "message" for c in i.get("content") or [] if c.get("type") == "output_text"), "")


def write(f):
    for _ in range(2):
        ask = {**{k: v for k, v in f.items() if k[0] != "_"}, "flavor": random.choice(FLAVORS), "do_not_repeat": list(_said)}
        said = openai(RULES, ask)
        try:
            text = " ".join(str(json.loads(said)["text"]).split()).strip(' "“”')
        except (ValueError, KeyError, TypeError):
            continue
        if fine(text, f) and text not in _said:
            return text
    raise Quiet("nothing good to say")


def speak(text, share=1):
    if not os.environ.get("ELEVENLABS_API_KEY", "").strip():
        raise Quiet("no ElevenLabs")
    _resting("ElevenLabs")
    voice = os.environ.get("ELEVENLABS_VOICE_ID", "").strip() or VOICE
    spend(len(text), share)
    try:
        return _post("https://api.elevenlabs.io/v1/text-to-speech/" + voice + "?output_format=mp3_44100_64", {"xi-api-key": os.environ["ELEVENLABS_API_KEY"].strip()},
                     {"text": text, "model_id": _model()}, 8)
    except Exception as e:
        _refused("ElevenLabs", e)


WHEN = re.compile(r"(?:(?:tomorrow|(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day) )?at \d{1,2}:\d\d(?: ?[AP]M)?")


def far(m, miles):
    if miles:
        if m < 305:
            return "%d feet" % max(50, round(m * 3.28084 / 50) * 50)
        n, unit = m / 1609.344, "mile"
    else:
        if m < 1000:
            return "%d meters" % max(10, round(m / 10) * 10)
        n, unit = m / 1000, "kilometer"
    n = "%d" % round(n) if n >= 10 else ("%.1f" % n).replace(".0", "")
    return n + " " + unit + ("" if n == "1" else "s")


def place(name):
    """The name of the place, first part only. Nothing when it is a house number and street, or when it is not a name."""
    s = " ".join(str(name or "").split(",")[0].split())
    return "" if len(s) > 55 or re.match(r"\d+\w?\s", s) or not re.fullmatch(r"[^\W_][\w &'’.()/+-]*", s) else s


def trip(p, phone="", address=""):
    """Where to, when, how far, in his own voice. Without sound when ElevenLabs is out: the phone says it."""
    try:
        m, when = float(p["m"]), " ".join(str(p["when"]).split())
    except (KeyError, TypeError, ValueError):
        raise ValueError("trip")
    if not 0 <= m <= 9e6 or not WHEN.fullmatch(when):
        raise ValueError("trip")
    to = {"home": "home", "work": "to work"}.get(p.get("where")) or ("to " + place(p.get("to")) if place(p.get("to")) else "")
    text = " ".join(([random.choice(("Heading %s.", "We're headed %s.", "We're on our way %s.")) % to] if to else []) + [
        random.choice(("We'll be there %s.", "We should get there %s.", "You'll arrive %s.")) % when, random.choice(("%s to go.", "That's %s to go.")) % far(m, p.get("imp") is not False)])
    allow(phone, address, "trip ", TRIP_DAY)
    try:
        return {"text": text, "sound": base64.b64encode(speak(text)).decode()}
    except Quiet:
        return {"text": text, "sound": ""}


ROADS = {"jam": "Traffic on the %s%s. It adds about %s.", "closed": "The %s is reported closed%s.", "crash": "An accident is reported on the %s%s.",
         "people": "People or animals are reported on the %s%s.", "object": "Something is reported lying on the %s%s.", "breakdown": "A broken-down vehicle is reported on the %s%s.",
         "drivers": "Other drivers report traffic%s%s. It adds about %s.", "one": "A driver was slowed down%s%s, by about %s.",
         "wrongway": "Careful. A wrong-way driver is reported on the %s%s. Keep right and do not pass anyone."}


def road(p, phone="", address=""):
    """What is ahead on the motorway, in his own voice. The words are fixed; the phone only fills in the road, the distance and the minutes."""
    try:
        ours = p["what"] in ("drivers", "one")               # from Treadrive phones: no road name
        name = "" if ours else "A " + re.fullmatch(r"A([1-9]\d{0,2})", str(p["road"])).group(1)
        m, n, text = float(p["m"]), round(float(p.get("min") or 0)), ROADS[p["what"]]
    except (AttributeError, KeyError, TypeError, ValueError, OverflowError):
        raise ValueError("road")
    if not 0 <= m <= 9e6 or not 0 <= n <= 1000:
        raise ValueError("road")
    where = ", %s ahead" % far(m, p.get("imp") is not False) if m > 89 else ""
    text = text % ((name, where) + (("%d minute%s" % (max(1, n), "" if n <= 1 else "s"),) if ours or p["what"] == "jam" else ()))
    allow(phone, address, "road ", TRIP_DAY)
    try:
        return {"text": text, "sound": base64.b64encode(speak(text)).decode()}
    except Quiet:
        return {"text": text, "sound": ""}


REPORTS = {"police": "police", "crash": "a crash", "object": "something on the road", "stalled": "a stopped vehicle", "pothole": "a pothole", "closed": "the road closed", "water": "high water",
           "animal": "an animal on the road", "light": "a traffic light out", "works": "construction"}


def report(p, phone="", address=""):
    """What another driver said he saw (reports.py), and that a driver said so. The words are fixed."""
    try:
        what, m, n = REPORTS[p["what"]], float(p["m"]), int(p["n"])
    except (KeyError, TypeError, ValueError, OverflowError):
        raise ValueError("report")
    if not 0 <= m <= 9e6:
        raise ValueError("report")
    text = "%s reported %s%s." % ("Drivers" if n > 1 else "A driver", what, ", %s ahead" % far(m, p.get("imp") is not False) if m > 89 else "")
    allow(phone, address, "road ", TRIP_DAY)
    try:
        return {"text": text, "sound": base64.b64encode(speak(text)).decode()}
    except Quiet:
        return {"text": text, "sound": ""}


def feed(p, phone="", address=""):
    """News from a free public feed (feeds/), in his own voice. The phone names the item, the words are the server's own."""
    import feeds
    i = feeds.find(str(p.get("id", ""))[:89])
    try:
        m, n, text = float(p["m"]), round(float(p.get("n") or 0)), i["say"]["en"]
    except (KeyError, TypeError, ValueError, OverflowError):
        raise ValueError("feed")
    if not 0 <= m <= 9e6 or not 0 <= n <= 240:
        raise ValueError("feed")
    text = text.replace("{d}", ", %s ahead" % far(m, p.get("imp") is not False) if m > 89 else "").replace("{n}", "%d minute%s" % (max(1, n), "" if n <= 1 else "s"))
    allow(phone, address, "road ", TRIP_DAY)
    try:
        return {"text": text, "sound": base64.b64encode(speak(text)).decode()}
    except Quiet:
        return {"text": text, "sound": ""}


STREET = re.compile(r"\b\d{1,6}[A-Za-z]?\s+(?:[NSEW]\.?\s+)?[A-Z][\w'’.-]*(?:\s+[A-Z][\w'’.-]*){0,3}\s+(?:Street|St|Road|Rd|Lane|Ln|Drive|Dr|Avenue|Ave|Boulevard|Blvd|Court|Ct|Circle|Parkway|Pkwy|Highway|Hwy|Trail|Terrace)\b")


def answer(p, phone="", address=""):
    """What he answers to somebody who asked him something. The phone made the sentence (know.js); here it only gets his voice. Never a house number. Not kept, not logged."""
    text = " ".join(str(p.get("text") or "").split())
    if not 2 <= len(text) <= ANSWER or STREET.search(text) or re.search(r"https?:|www\.|[<>{}\[\]|\\]", text):
        raise ValueError("answer")
    allow(phone, address, "say ", ANSWER_DAY)
    return {"text": text, "sound": base64.b64encode(speak(text, ANSWERS)).decode()}


def again(moment, keep):
    """Something he has said before, in his own voice. It costs nothing. Never the phone's voice for small talk: then he rather says nothing."""
    import lines
    old = [x for x in _kept.get(keep, ()) if x[0] not in _said] or list(_kept.get(keep, ()))
    stock = random.sample(STOCK[moment], len(STOCK[moment]))
    for text in sorted(stock, key=lambda t: t in _said):
        if old and random.random() < len(old) / (len(old) + len(stock)):
            break
        try:
            sound = base64.b64encode(lines.sound(lines.key(text))).decode()
        except Quiet:
            continue
        _said.append(text)
        return {"text": text, "sound": sound}
    if not old:
        raise Quiet("no voice")
    text, sound = random.choice(old)
    return {"text": text, "sound": sound}


def line(payload, phone="", address=""):
    if isinstance(payload, dict) and payload.get("kind") == "answer":
        return answer(payload, phone, address)
    if isinstance(payload, dict) and payload.get("kind") == "report":
        return report(payload, phone, address)
    if isinstance(payload, dict) and payload.get("kind") == "feed":
        return feed(payload, phone, address)
    if isinstance(payload, dict) and payload.get("kind") == "road":
        return road(payload, phone, address)
    if isinstance(payload, dict) and payload.get("kind") == "trip":
        return trip(payload, phone, address)
    if not on():
        raise Quiet("off", off=True)
    f = facts(payload)
    allow(phone, address)
    keep = (f["moment"], f["part_of_day"])
    try:
        text = write(f)
        sound = base64.b64encode(speak(text, TALK)).decode()
    except Quiet:
        return again(f["moment"], keep)
    _said.append(text)
    if not NUMBER.search(text) and "to" not in f and "so_far" not in f and not any(d in text for d in DAYS):
        _kept.setdefault(keep, deque(maxlen=5)).append((text, sound))
    return {"text": text, "sound": sound}
