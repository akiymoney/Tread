"""What somebody types to Trae: only things the app can do get through, and nothing but the words is sent."""
import json, os
import ask as A, chatter as C, directions as D

answer, sent = {}, []
def post(url, headers, body, wait):
    sent.append(body); return json.dumps({"output": [{"type": "message", "content": [{"type": "output_text", "text": answer["t"] if isinstance(answer["t"], str) else json.dumps(answer["t"])}]}]}).encode()
C._post = post
os.environ.pop("OPENAI_API_KEY", None)
try: A.understand({"text": "hello"}); raise SystemExit("no")
except C.Quiet as e: assert e.off, "no key: the phone goes on alone"
os.environ["OPENAI_API_KEY"] = "x"
def say(t, text="fly me to the moon", **k): answer["t"] = t; return A.understand({"text": text, **k}, "p", "a")

r = say({"do": "go", "kind": "airport", "place": "", "nearest": False, "stop": False, "way": "", "say": ""}, trip=True, lat=29.7, home="12 Oak Lane")
assert r["do"] == "go" and r["kind"] == "airport"
assert sent[-1]["store"] is False and json.loads(sent[-1]["input"][6:]) == {"typed": "fly me to the moon", "trip_under_way": True}, "no position, no saved place"
assert say({"do": "go", "place": "Big  Bend\nPark", "kind": "volcano", "way": "rocket"}) == {"do": "go", "kind": "", "place": "Big Bend Park", "nearest": False, "stop": False, "way": "", "say": ""}
assert say({"do": "say", "say": "I only do roads."})["say"] == "I only do roads."
k = say({"do": "know", "about": "weather", "place": "Dallas", "when": "tomorrow", "trip": "yes", "say": "It will rain."})
assert (k["about"], k["place"], k["when"], k["trip"], k["say"]) == ("weather", "Dallas", "tomorrow", False, ""), "he never answers with a fact of the AI"
assert say({"do": "say", "say": "Please call a doctor.", "serious": True})["serious"] is True
for made_up in ("It is 72 degrees.", "See https://x.y", "word " * 60): assert say({"do": "say", "say": made_up})["say"] == "", made_up
for bad in ({"do": "buy"}, {"do": "know", "about": "stocks"}, {"do": "know", "about": "place"}, {"do": "go"}, {"do": "list", "kind": "volcano"}, [], "not json", {}, {"do": None}):
    try: say(bad); raise SystemExit("no")
    except C.Quiet as e: assert not e.off
for text in ("", "x", None, "x" * 145, 7):
    try: A.understand({"text": text}); raise SystemExit("no")
    except ValueError: pass
try: A.understand("x"); raise SystemExit("no")
except ValueError: pass
assert all(k in A.RULES for k in D.NEAR)

# airports: the big ones, led to a terminal
D.key = lambda: "k"; asked = []
def geo(path, args, again=True):
    asked.append(args); c = args["categories"]
    if c == "airport.terminal": return {"features": [{"properties": {"lat": 29.6541, "lon": -95.2766}}] if "29.6459" in args["filter"] else []}
    return {"features": [{"properties": {"lat": 50.03, "lon": 8.57, "name": "Frankfurt Airport", "datasource": {"raw": {"iata": "FRA"}}}}, {"properties": {"lat": 50.0, "lon": 8.6, "name": "Glider field"}}, {"properties": {"lat": 50.0, "lon": 8.61}}]}
D._get = geo
h = D.nearby("airport", [29.76, -95.37])
assert [x["name"] for x in h] == ["Houston Hobby Airport", "Houston Bush Airport"] and h[0]["lat"] == 29.6541 and h[1]["lat"] == 29.9902 and len(asked) == 2, h
assert [x["name"] for x in D.nearby("airport", [50.1, 8.7])] == ["Frankfurt Airport"], "no grass strips"
src = open("main.py", encoding="utf-8").read(); assert '@app.post("/api/ask")' in src and '_read("trae.js")' in src
print("ask: ok")
