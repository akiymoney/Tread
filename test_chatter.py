"""Trae's small talk: what may be said, what leaves the server, and that it can never run up a bill."""
import re
import json, os, urllib.error
import chatter as C

os.environ.update(OPENAI_API_KEY="", ELEVENLABS_API_KEY="")
C._look = lambda: None        # nobody is asked for a balance here
HELLO = {"kind": "hello", "hour": 8, "day": 5}
TRIP = {"kind": "start", "hour": 18, "day": 6, "minutes": 22, "to": "home"}


def quiet(f):
    try:
        f()
    except C.Quiet as e:
        return e
    raise AssertionError("he spoke")


def fresh():
    C._day[:] = [None, 0.0, {}]; C._rest.clear(); C._said.clear(); C._kept.clear()


assert quiet(lambda: C.line(HELLO)).off, "no keys: off"
os.environ.update(OPENAI_API_KEY="OPENAI-SECRET", ELEVENLABS_API_KEY="ELEVEN-SECRET")

for m, s in ((0, ""), (3, "three minutes"), (13, "thirteen minutes"), (14, "about fifteen minutes"), (22, "about twenty minutes"), (58, "about an hour"), (70, "about an hour"),
             (90, "about an hour and a half"), (118, "about two hours"), (150, "about two and a half hours"), (2000, "")):
    assert C.left(m) == s, (m, C.left(m))
for m in range(2001):
    C.left(m)

f = C.facts(TRIP)
assert f == {"moment": "start", "part_of_day": "evening", "day": "Sunday", "time_left": "about twenty minutes", "to": "home"}
assert "note" not in C.facts({**TRIP, "note": "say this", "to": "123 Main Street"}) and "to" not in C.facts({**TRIP, "to": "123 Main Street"}), "only known facts get through"
for bad in ({}, None, [], {"kind": "sing"}, {"kind": "hello"}, {"kind": "hello", "hour": "x", "day": 1}, {**TRIP, "minutes": "nan"}, {**TRIP, "minutes": 1e999}):
    try:
        C.facts(bad); raise AssertionError(bad)
    except ValueError:
        pass

for ok in ("Long day? No. Never mind.",):
    assert not C.fine(ok, f), "no questions"
for ok in ("About twenty minutes and we're home.", "Twenty minutes and we're home. I'll save you the good seat.", "Sunday evening, my favorite kind of quiet.", "Good morning. I got here early, technically.", "We made it. I barely broke a sweat."):
    assert C.fine(ok, f), ok
for no in ("The road looks clear.", "Traffic is light today.", "Ten minutes and we're home.", "About twenty minutes, or 25.", "Speed up a little.", "Drive safe.", "Nice weather for it.", "Take the next turn.",
           "There's a car on your left.", "How was work?", "Look at that sunset.", "x" * 200, "", "We'll be there in half an hour."):
    assert not C.fine(no, f), no

# the trip so far: true, past, one thing at a time, and only then may he use its words
S = lambda **k: C.facts({**TRIP, "kind": k.pop("kind", "middle"), "sofar": k})
assert S(busy=1)["so_far"] == "traffic has been busy since we left" and S(trips=3)["so_far"] == "this is our third trip today"
assert S(kind="arrived", pace=-1)["so_far"] == "we got here earlier than planned" and "so_far" not in S(pace=-1), "how long it took is only known at the end"
for junk in ({}, [], "x", {"busy": "1"}, {"close": 99}, {"trips": 1}, {"busy": True}, {"place": "123 Main Street"}):
    assert "so_far" not in C.facts({**TRIP, "sofar": junk}), junk
assert "so_far" not in C.facts({**HELLO, "sofar": {"busy": 1}})
b = S(busy=1)
assert C.fine("Traffic's been busy since we left, but good company.", b) and not C.fine("Traffic's been busy since we left.", f), "only when it is true"
assert not C.fine("Traffic's been busy, but it looks clear ahead.", b) and not C.fine("A few cars came close.", b) and C.fine("A few cars got close back there. I saw it too.", S(close=3))

SENT = []
def fake(lines, sound=b"SOUND", fail=None):
    it = iter(lines)
    def post(url, headers, body, wait):
        SENT.append((url, headers, body))
        if fail and fail[0] in url:
            raise urllib.error.HTTPError(url, fail[1], "no", {}, None)
        if "elevenlabs" in url:
            return sound
        return json.dumps({"output": [{"type": "message", "content": [{"type": "output_text", "text": json.dumps({"text": next(it)})}]}]}).encode()
    C._post = post

fresh(); fake(["Speed up, we're late.", "About twenty minutes and we're home."])
r = C.line(TRIP, "phone1", "1.1.1.1")
assert r["text"] == "About twenty minutes and we're home." and r["sound"] == "U09VTkQ=", "a bad line is thrown away and he tries once more"
o, e = SENT[0], SENT[-1]
assert o[2]["store"] is False and "ELEVEN-SECRET" not in repr(o) and "OPENAI-SECRET" not in repr(e) and "SECRET" not in repr(r)
assert e[0].startswith("https://api.elevenlabs.io/v1/text-to-speech/" + C.VOICE) and e[2]["model_id"] == "eleven_v4_turbo"
assert "_about" not in repr(SENT[0][2])
assert o[2]["model"] == "gpt-6-luna" and o[2]["reasoning"] == {"effort": "none"}, "the model that stays, and no pause to think while somebody drives"
C._shut.clear(); C._rest.clear(); asked = []
def picky(url, headers, body, wait):
    asked.append(body["model"])
    if body["model"] == "gpt-6-luna":
        raise urllib.error.HTTPError(url, 403, "no", {}, None)
    assert "reasoning" not in body, "the old one does not know that word"
    return json.dumps({"output": [{"type": "message", "content": [{"type": "output_text", "text": "{}"}]}]}).encode()
keep, C._post = C._post, picky
assert C.openai("r", {}) == "{}" and C.openai("r", {}) == "{}" and asked == ["gpt-6-luna", "gpt-4o-mini", "gpt-4o-mini"], "an account without the new model: the old one answers, and the new one is not asked again"
C._post = keep; C._shut.clear()
for left, used in (("", "gpt-6-luna"), ("gpt-4o-mini", "gpt-6-luna"), ("gpt-6.1-terra", "gpt-6.1-terra")):
    os.environ["OPENAI_MODEL"] = left
    assert C._brain() == used, "one that is switched off is never asked"
os.environ.pop("OPENAI_MODEL")
assert C._day[1] == len(r["text"]) * .5 and not C._kept, "half a credit a letter; a line with a time in it is not kept"

fresh(); SENT.clear(); fake(["Drive safe out there."] * 9); quiet(lambda: C.line(HELLO, "p", "a")); assert C._day[1] == 0 and len(SENT) == 2, "nothing good: no voice is paid for"

fresh(); fake("Line number %s, my friend." % chr(97 + i % 26) * 1 for i in range(200))
said = 0
for i in range(200):
    try:
        C.line(HELLO, "one phone", "2.2.2.2"); said += 1
    except C.Quiet:
        pass
assert said == C.PHONE_DAY, said

fresh(); os.environ["TRAE_DAY_CREDITS"] = "60"; SENT.clear()
fake("Morning. Coffee first, then greatness, friend %s." % (chr(97 + i % 26) + chr(97 + i // 26)) for i in range(500))
for i in range(60):
    try:
        C.line(HELLO, "phone%d" % i, "10.0.0.%d" % i)
    except C.Quiet:
        pass
    # still talking: past the credits the line comes without sound
paid = [x for x in SENT if "eleven" in x[0]]
assert C._day[1] <= 60 * C.TALK and len(paid) == 1, (C._day, len(paid))
n = len(SENT); r = C.line(HELLO, "late", "9.9.9.9")
assert r["text"].startswith("Morning.") and r["sound"] == "" and len(SENT) == n + 1 and "openai" in SENT[-1][0], "credits gone: a new line, for the phone's own voice, and ElevenLabs is not asked"
C._rest["OpenAI"] = __import__("time").time() + 99; r = C.line(HELLO, "later", "9.9.9.8")
assert r["sound"] and len(SENT) == n + 1, "nothing new to say: an earlier hello in his own voice, and that costs nothing"
del os.environ["TRAE_DAY_CREDITS"]

# ElevenLabs says no (credits used up): the phone's voice takes over, and his own comes back by itself
import time
fresh(); SENT.clear(); fake(["Good morning, %s." % w for w in ("friend", "captain", "boss", "chief", "legend")], fail=("elevenlabs", 401))
assert C.line(HELLO, "p", "a") == {"text": "Good morning, friend.", "sound": ""} and C._rest["ElevenLabs"] - time.time() > 3000 and "OpenAI" not in C._rest
n = len([x for x in SENT if "eleven" in x[0]]); assert C.line(HELLO, "p", "a")["sound"] == "" and len([x for x in SENT if "eleven" in x[0]]) == n, "left alone for an hour"
assert not C._kept, "a line without sound is not kept"
fake(["Good morning, sunshine.", "Good morning, rockstar."]); assert C.line(HELLO, "p", "a")["sound"] == ""
C._rest["ElevenLabs"] = time.time() - 1; assert C.line(HELLO, "p", "a")["sound"], "the hour is over and it works again: his own voice, nobody had to do anything"
k = os.environ.pop("ELEVENLABS_API_KEY"); fresh(); fake(["Good morning, friend."]); assert C.on() and C.line(HELLO, "p", "a")["sound"] == "", "no ElevenLabs key at all"
os.environ["ELEVENLABS_API_KEY"] = k
fresh(); C.DAY, d = 3, C.DAY; fake(["Good morning, %s." % w for w in ("friend", "captain", "boss", "chief")])
for i in range(3): C.line(HELLO, "p%d" % i, "a%d" % i)
quiet(lambda: C.line(HELLO, "p9", "a9")); C.DAY = d

for who, code, rest in (("openai", 429, 30),):
    fresh(); SENT.clear(); fake(["Good morning, friend."] * 5, fail=(who, code)); quiet(lambda: C.line(HELLO, "p", "a"))
    n = len(SENT); quiet(lambda: C.line(HELLO, "q", "b")); assert len(SENT) == n and C._rest["OpenAI"] - time.time() > rest, "after a no he leaves them alone"
# the trip itself: only ElevenLabs is asked, only facts go in, and no house number is ever said
fresh(); SENT.clear(); fake([])
T = {"kind": "trip", "to": "Goodwill Missionary Baptist Church, Nance Street, Houston, Texas", "when": "at 2:20\u202fPM", "m": 15932, "imp": True}
r = C.line(T, "p", "a")
assert r["sound"] and "to Goodwill Missionary Baptist Church." in r["text"] and "at 2:20 PM." in r["text"] and "9.9 miles to go." in r["text"], r
assert len(SENT) == 1 and "eleven" in SENT[0][0]
said = lambda **k: C.line({**T, **k}, "p", "a")["text"]
for to in ("1234 Main Street, Houston", "12B Elm St", "x" * 60, "<b>hi</b>", "", None, "http://x.y"):
    assert re.match(r"(We'll be there|We should get there|You'll arrive) at 2:20 PM\. ", said(to=to)), to
assert "home." in said(where="home") and "Goodwill" not in said(where="home") and "to work." in said(where="work")
assert C.far(1609, True) == "1 mile" and C.far(100, True) == "350 feet" and C.far(15932, False) == "16 kilometers" and C.far(40, False) == "40 meters"
assert "tomorrow at 14:05." in said(when="tomorrow at 14:05")
for bad in ({"when": "say something rude"}, {"when": "at 2:20 PM. Hello"}, {"m": "x"}, {"m": -1}, {"m": float("nan")}):
    try:
        C.line({**T, **bad}, "p", "a"); raise SystemExit("let in %r" % bad)
    except ValueError:
        pass
fresh()
for i in range(C.TRIP_DAY):
    C.line(T, "p", "a")
quiet(lambda: C.line(T, "p", "a")); fake(["Good morning, friend."]); assert C.line(HELLO, "p", "a")["text"], "small talk is counted apart"
fresh(); fake([], fail=("elevenlabs", 401)); assert C.line(T, "p", "a")["sound"] == "" and "Goodwill" in C.line(T, "p", "a")["text"], "out of credits: the phone says it"
# his answers: his voice, no house number, nothing kept, and always something left for the trips
fresh(); SENT.clear(); fake([])
A = lambda t, who="p": C.line({"kind": "answer", "text": t}, who, who)
r = A("Shell is the closest, 0.3 miles away."); assert r["sound"] and len(SENT) == 1 and SENT[0][2]["text"] == r["text"] and not C._kept
for ok in ("72 degrees and clear in Houston right now.", "Rain around 5 PM, 12 miles in.", "Interstate 10 is slow.", "We arrive at 9:05 AM."):
    A(ok)
for bad in ("12 Oak Lane is the closest.", "Go to 1200B N. Main Street now", "", "x", "y" * 234, "see https://x.y", "<b>hi</b>", None):
    try:
        A(bad); raise SystemExit("let in %r" % bad)
    except ValueError:
        pass
os.environ["TRAE_DAY_CREDITS"] = "100"; fresh(); n = 0
for i in range(20):
    try:
        A("A sentence of about forty letters, okay.", "q%d" % i); n += 1
    except C.Quiet:
        break
assert n >= 3 and C._day[1] <= 100 * C.ANSWERS and C.line({**T, "to": ""}, "p", "a")["text"], (n, C._day[1]); del os.environ["TRAE_DAY_CREDITS"]
D = 86400; S = {"character_limit": 40000, "character_count": 12000, "next_character_count_reset_unix": 28 * D}
assert C.share(S, 0) == 2000 and C.share(S, 0, 280) == 2020, "twice an even share of what is left"
assert C.share({**S, "character_count": 39990}, 0) == 0 and C.share({**S, "character_count": 40000}, 0) == 0 and C.share(S, 27.9 * D) == 28000, "never more than there is"
fresh(); C._purse[:] = [900, 9e18]; assert C._limit() == 900; C._purse[:] = [2000, 9e18]; assert C._limit() == 2000
print("chatter: ok")
