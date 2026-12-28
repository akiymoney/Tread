"""The German motorway feed: what reaches a driver, what does not, and how often they are asked. The shape is a real one from the A3."""
import copy, json, os, time
import autobahn as A, chatter as C, directions as D
W = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "testdata", "autobahn_a3.json"), encoding="utf-8"))
NOW = 1798423200 + 1800     # half an hour after it began
def w(**k): return {**copy.deepcopy(W), **k}

assert A.read(w(), "A3", NOW) is None, "a report that says nothing is not passed on"
j = A.read(w(delayTimeValue="7", averageSpeed="20", abnormalTrafficType="QUEUING_TRAFFIC"), "A3", NOW)
assert j["what"] == "jam" and j["min"] == 7 and len(j["line"]) <= A.POINTS + 1 and j["line"][0] == [50.04136, 8.41649] and j["line"][-1] == [50.02938, 8.46307]
assert A.read(w(delayTimeValue="2"), "A3", NOW) is None and A.read(w(delayTimeValue="7", future=True), "A3", NOW) is None
for text, what in (("Falschfahrer unterwegs", "wrongway"), ("Unfall, rechter Fahrstreifen", "crash"), ("Gegenstände auf der Fahrbahn", "object"), ("defektes Fahrzeug", "breakdown"), ("Personen auf der Fahrbahn", "people")):
    assert A.read(w(description=[text]), "A3", NOW)["what"] == what, text
assert A.read(w(description=["Unfall"]), "A3", NOW + A.NEW) is None, "old news"
assert A.read(w(description=["Fahrbahnschäden"]), "A3", NOW) is None
assert A.read(w(isBlocked="true"), "A3", NOW)["what"] == "closed"
assert A.read({}, "A3", NOW) is None and A.read(w(geometry={"type": "Point", "coordinates": [8, 50]}), "A3", NOW) is None

asked = []
def get(road):
    asked.append(road); time.sleep(.05)
    if road == "A5": raise OSError("down")
    return {"warning": [w(delayTimeValue="7")]}
A._get = get
assert [x["road"] for x in A.ahead(["A3", "A67", "A3", "A 5", "../x", 7, "A5"])] == ["A3", "A67"] and sorted(asked) == ["A3", "A5", "A67"], "only real names, each once"
assert len(A.ahead(["A3", "A5"])) == 1 and len(asked) == 3, "kept for a while, and a silent road is left alone"
A._kept["A3"] = (0,) + A._kept["A3"][1:]; ok = A._get; A._get = lambda r: 1 / 0; assert len(A.ahead(["A3"])) == 1, "no answer: what we knew stays"
A._kept["A3"] = (0, A._kept["A3"][1], time.time() - A.OLD); assert A.ahead(["A3"]) == [], "but not forever"; A._get = ok
asked.clear(); list(A._pool.map(lambda _: A._one("A9"), range(6))); assert asked == ["A9"], "six phones, one question"
assert len(A.ahead(["A%d" % i for i in range(1, 40)])) <= A.MOST
try: A.ahead("A3"); raise SystemExit("no")
except ValueError: pass

S = [{"instruction": {"streets": ["E 35", "A 3"]}}, {"instruction": {"streets": ["A 67", "E 35"]}}, {"instruction": {"streets": ["Am A 12 Platz 3"]}}, {}]
assert D.motorways(S[:2] + S[3:], [[8.4, 50.04]]) == ["A3", "A67"] and D.motorways(S, [[-0.4, 51.3]]) == [], "the A3 in England is another road"

C._post = lambda *a: b"mp3"; os.environ["ELEVENLABS_API_KEY"] = "x"
r = C.line({"kind": "road", "what": "jam", "road": "A3", "m": 6437, "min": 7, "imp": True}); assert r["text"] == "Traffic on the A 3, 4 miles ahead. It adds about 7 minutes." and r["sound"], r
assert C.line({"kind": "road", "what": "closed", "road": "A3", "m": 3000, "min": 0, "imp": False})["text"] == "The A 3 is reported closed, 3 kilometers ahead."
for bad in ({"road": "A3; hello"}, {"what": "party"}, {"m": -1}, {"m": "x"}, {"min": 1e9}):
    try: C.line({"kind": "road", "what": "jam", "road": "A3", "m": 1, "min": 5, **bad}); raise SystemExit("let through %s" % bad)
    except ValueError: pass
print("autobahn: ok")
