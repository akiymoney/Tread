"""The lane book: what the map says, which road is ours, one question per square, and a long rest after a no."""
import json
import time

import turnlanes as T

T.GAP = 0
way = lambda g, **t: {"type": "way", "tags": {k.replace("__", ":"): v for k, v in t.items()}, "geometry": [{"lat": a, "lon": b} for a, b in g]}
up = [(29.7000, -95.40), (29.7050, -95.40), (29.7100, -95.40)]
# reading
assert T.lanes("||through;slight_right", {}) == ["", "", "through;slight_right"] and T.lanes("none|none|right", {}) == ["", "", "right"]
assert T.lanes("right", {}) is None and T.lanes("|", {}) is None and T.lanes("<b>|x|right", {}) == ["", "", "right"], "one lane, nothing painted, and no foreign words"
assert T.lanes("||||right", {"hov:lanes": "designated||||"}) == ["", "", "", "right"], "a carpool lane is not for everybody"
assert T.lanes("left|through||right", {"bicycle:lanes": "||designated|"}) == ["left", "through", "right"]
p = T.read({"elements": [way(up, highway="motorway", turn__lanes="||slight_right"), way(up, highway="primary", turn__lanes__forward="left|through", turn__lanes__backward="through|right"), way(up, highway="primary", turn__lanes="left|right"), way(up[:1], highway="motorway", turn__lanes="|right")]})
assert len(p) == 3 and p[0][:3] == [29.71, -95.4, 0] and p[2][:3] == [29.7, -95.4, 180], "both directions; no direction on a two-way road: left out"
for bad in ({}, {"elements": [], "remark": "runtime error: timed out"}):
    try:
        T.read(bad); raise SystemExit("took a half answer")
    except ValueError:
        pass
# which road is ours
assert T.match(p[:1], 29.71, -95.4, 3) == ["", "", "slight_right"] and T.match(p[:1], 29.7102, -95.4, 3), "the line ends 22 m before the turn"
assert T.match(p[:1], 29.71, -95.4, 90) is None, "another direction"
assert T.match(p[:1], 29.71, -95.39985, 0) is None and T.match(p[:1], 29.7105, -95.4, 0) is None, "the frontage road beside it, and a mark that ended long ago"
# asking: once per square, in the background
asked = []
def ask(sq):
    asked.append(sq)
    return p
T._ask = ask
def until(f):
    t = time.time()
    while not f() and time.time() - t < 5:
        time.sleep(.01)
    assert f()
here = [29.71, -95.4, 0]
assert T.ahead([here, here]) == [None, None], "not known yet"
until(lambda: not T._state["busy"])
assert T.ahead([here, [29.75, -95.35, 10]]) == [["", "", "slight_right"], 0]
assert asked[0] == T.square(29.71, -95.4) == "29.7,-95.4" and asked.count("29.7,-95.4") == 1
assert T.square(-33.91, 151.2) == "-34.0,151.2"
assert T.ahead([[29.72, -95.4, 0]]) == [0], "nothing marked there"
# a no: a long rest, and longer after the next one. Nobody knocks again and again
def no(sq):
    asked.append(sq)
    raise OSError("busy")
T._ask, n = no, len(asked)
for lat in (40.01, 41.01, 42.01):
    T.ahead([[lat, -100.01, 0]])
until(lambda: not T._state["busy"])
assert len(asked) == n + 1, "one question, then quiet"
first = T._state["rest"] - time.time()
T._state["rest"] = 0
T.ahead([[43.01, -100.01, 0]])
until(lambda: not T._state["busy"])
assert 600 < first < 620 and 1200 < T._state["rest"] - time.time() < 1230 and len(asked) == n + 2
T._state.update(rest=0, n=T.DAY)
T.ahead([[44.01, -100.01, 0]])
until(lambda: not T._state["busy"])
assert len(asked) == n + 2, "the day is used up"
for bad in (None, [[1, 2]], [["a", 1, 2]], [[float("nan"), 1, 2]], [[95, 1, 2]], [here] * 14, [[True, 1, 2]]):
    try:
        T.ahead(bad); raise SystemExit("took nonsense: %r" % (bad,))
    except ValueError:
        pass
assert T.works()["houston"] == 3
# outside hears a square of map, and nothing else
import urllib.request
class A:
    headers = {}
    def __enter__(s): return s
    def __exit__(s, *a): pass
    def read(s, n): return json.dumps({"elements": []}).encode()
got = []
import importlib
urllib.request.urlopen = lambda r, timeout: got.append(r) or A()
importlib.reload(T)
assert T._ask("29.7,-95.4") == [] and b"29.7%2C-95.4%2C29.8%2C-95.3" in got[0].data and b"29.71" not in got[0].data and "treadrive.com" in got[0].get_header("User-agent")
print("turnlanes: ok")
