"""Trae's small talk: OpenAI writes one short line, ElevenLabs says it in Trae's own voice.
When ElevenLabs is out of credits, down, or not set up, the line goes out without sound and the phone's own free
voice says it. ElevenLabs is asked again by itself after the rest below, so his own voice comes back on its own.

Only a hello and trip talk. Turns, distances and warnings are recordings on the phone (voice.js) and never come from here.
Render settings: OPENAI_API_KEY (without it this is simply off) and ELEVENLABS_API_KEY.
Optional: ELEVENLABS_VOICE_ID, ELEVENLABS_MODEL, TRAE_DAY_CREDITS.

The phone sends the kind of moment, its hour and weekday, the minutes left, whether the trip goes to home or work,
and a few small counts from the trip so far, which it keeps itself.
No address, no position, no words of its own, so nobody can use this to make Trae say things. Nothing is stored about a driver.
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
PHONE_DAY = 13                     # lines one phone may ask for in a day
ADDRESS_DAY = 89                   # and everyone behind one internet address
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


class Quiet(Exception):
    """Nothing to say. off = no keys, so the phone stops asking."""
    def __init__(self, why, off=False):
        super().__init__(why)
        self.why, self.off = why, off


_lock = threading.Lock()
_day = [None, 0.0, {}]             # which day, credits used, who -> lines asked for. In memory only
_rest = {}                         # service -> no asking before this time, after it said no
_said = deque(maxlen=13)           # Trae's own last lines, so he does not repeat himself
_kept = {}                         # (moment, part of day) -> lines without a time in them, said again when there is nothing new to say


def on():
    return bool(os.environ.get("OPENAI_API_KEY", "").strip())


def _limit():
    try:
        return max(0, int(os.environ.get("TRAE_DAY_CREDITS", "900")))
    except ValueError:
        return 900


def _today():
    d = time.strftime("%Y-%m-%d", time.gmtime())
    if _day[0] != d:
        _day[:] = [d, 0.0, {}]


def allow(phone, address):
    with _lock:
        _today()
        for who, most in (("p:" + (phone or address), PHONE_DAY), ("a:" + address, ADDRESS_DAY), ("all", DAY)):
            if _day[2].get(who, 0) >= most:
                raise Quiet("enough for today")
        for who in ("p:" + (phone or address), "a:" + address, "all"):
            _day[2][who] = _day[2].get(who, 0) + 1


def spend(letters):
    cost = letters * (.5 if re.search("turbo|flash", _model()) else 1)
    with _lock:
        _today()
        if _day[1] + cost > _limit():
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


def write(f):
    _resting("OpenAI")
    base = os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    for _ in range(2):
        ask = {**{k: v for k, v in f.items() if k[0] != "_"}, "flavor": random.choice(FLAVORS), "do_not_repeat": list(_said)}
        try:
            d = json.loads(_post(base + "/responses", {"Authorization": "Bearer " + os.environ["OPENAI_API_KEY"].strip()},
                                 {"model": os.environ.get("OPENAI_MODEL", "gpt-4o-mini"), "instructions": RULES, "input": "JSON:\n" + json.dumps(ask), "max_output_tokens": 1000,
                                  "text": {"format": {"type": "json_object"}}, "store": False}, 8))
        except Exception as e:
            _refused("OpenAI", e)
        said = next((c.get("text", "") for i in d.get("output") or [] if i.get("type") == "message" for c in i.get("content") or [] if c.get("type") == "output_text"), "")
        try:
            text = " ".join(str(json.loads(said)["text"]).split()).strip(' "“”')
        except (ValueError, KeyError, TypeError):
            continue
        if fine(text, f) and text not in _said:
            return text
    raise Quiet("nothing good to say")


def speak(text):
    if not os.environ.get("ELEVENLABS_API_KEY", "").strip():
        raise Quiet("no ElevenLabs")
    _resting("ElevenLabs")
    voice = os.environ.get("ELEVENLABS_VOICE_ID", "").strip() or VOICE
    spend(len(text))
    try:
        return _post("https://api.elevenlabs.io/v1/text-to-speech/" + voice + "?output_format=mp3_44100_64", {"xi-api-key": os.environ["ELEVENLABS_API_KEY"].strip()},
                     {"text": text, "model_id": _model()}, 8)
    except Exception as e:
        _refused("ElevenLabs", e)


def line(payload, phone="", address=""):
    if not on():
        raise Quiet("off", off=True)
    f = facts(payload)
    allow(phone, address)
    keep = (f["moment"], f["part_of_day"])
    try:
        text = write(f)
    except Quiet:
        old = [x for x in _kept.get(keep, ()) if x[0]]
        if not old:
            raise
        text, sound = random.choice(old)
        return {"text": text, "sound": sound}
    _said.append(text)
    try:
        sound = base64.b64encode(speak(text)).decode()
    except Quiet:
        return {"text": text, "sound": ""}     # the phone's own voice says it
    if not NUMBER.search(text) and "to" not in f and "so_far" not in f and not any(d in text for d in DAYS):
        _kept.setdefault(keep, deque(maxlen=5)).append((text, sound))
    return {"text": text, "sound": sound}
