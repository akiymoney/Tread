"""The lane book: what the map says, which road is ours, how it is made and read, and quiet after no answer."""
import gzip
import json
import os
import re
import tempfile
import time
from pathlib import Path

import lanebook as B
import turnlanes as T

up = [(29.7000, -95.40), (29.7050, -95.40), (29.7100, -95.40)]
# reading
assert T.lanes("||through;slight_right", {}) == ["", "", "through;slight_right"] and T.lanes("none|none|right", {}) == ["", "", "right"]
assert T.lanes("right", {}) is None and T.lanes("|", {}) is None and T.lanes("<b>|x|right", {}) == ["", "", "right"], "one lane, nothing painted, and no foreign words"
assert T.lanes("||||right", {"hov:lanes": "designated||||"}) == ["", "", "", "right"], "a carpool lane is not for everybody"
assert T.lanes("left|through||right", {"bicycle:lanes": "||designated|"}) == ["left", "through", "right"]
road = {"highway": "motorway", "turn:lanes": "||slight_right"}
p = T.pieces(road, up)
assert p == [[29.71, -95.4, 0, ["", "", "slight_right"]]]
both = T.pieces({"highway": "primary", "turn:lanes:forward": "left|through", "turn:lanes:backward": "through|right"}, up)
assert [x[:3] for x in both] == [[29.71, -95.4, 0], [29.7, -95.4, 180]]
assert T.pieces({"highway": "primary", "turn:lanes": "left|right"}, up) == [] and T.pieces(road, up[:1]) == [], "no direction on a two-way road: left out"
# which road is ours
assert T.match(p, 29.71, -95.4, 3) == ["", "", "slight_right"] and T.match(p, 29.7102, -95.4, 3), "the line ends 22 m before the turn"
assert T.match(p, 29.71, -95.4, 90) is None, "another direction"
assert T.match(p, 29.71, -95.39985, 0) is None and T.match(p, 29.7105, -95.4, 0) is None, "the frontage road beside it, and a mark that ended long ago"
assert T.square(29.71, -95.4) == "29.5_-95.5" and T.square(-33.91, 151.2) == "-34.0_151.0" and T.square(.1, -.1) == "0.0_-0.5"
# making it: what osmium writes, one road per line
line = lambda t, g, kind="LineString": "\x1e" + json.dumps({"type": "Feature", "geometry": {"type": kind, "coordinates": [[b, a] for a, b in g]}, "properties": t}) + "\n"
cells = {}
B.sort([line(road, up), line(road, up), line(road, up, "Polygon"), "\n", line(road, [(29.99, -95.2), (29.9998, -95.2)])], cells)
assert sorted(cells) == ["29.5_-95.5", "30.0_-95.5"] and len(cells["29.5_-95.5"]) == 2 and len(cells["30.0_-95.5"]) == 1, "each once, and at the edge in both squares"
assert set(B.PARTS) >= {"usa", "germany", "japan", "china", "india", "southeast", "orient"} and len(sum(B.PARTS.values(), [])) == len(set(sum(B.PARTS.values(), [])))
import io
assert all(re.fullmatch(r"[a-z]{3,13}", p) for p in B.PARTS), "the shelf takes no other names (worker/lanes.js)"
real = B.urllib.request.urlopen
def shelf(have):
    return lambda *a, **k: io.BytesIO(json.dumps({"built": "x", "cells": {"1.0_1.0": have}}).encode())
B.urllib.request.urlopen = shelf([p for p in B.PARTS if p not in ("japan", "orient")])
assert B.plan("new") == ["japan", "orient"] and B.plan() == list(B.PARTS) and B.plan("small") == ["small"]
B.urllib.request.urlopen = shelf(list(B.PARTS))
assert B.plan("new") == list(B.PARTS), "nothing is missing: all of it"
def down(*a, **k):
    raise OSError("away")
B.urllib.request.urlopen = down
assert B.plan("new") == list(B.PARTS)
B.urllib.request.urlopen = real
y = (Path(__file__).resolve().parent / ".github" / "workflows" / "lanes.yml").read_text()
assert "secrets." not in y and "github.event_name != 'pull_request'" in y and "contents: write" not in y and re.search(r"cron: \"\d+ \d+ \d+ \* \*\"", y)
with tempfile.TemporaryDirectory() as d:
    for name in ("usa", "america"):
        os.mkdir(d + "/" + name)
        Path(d, name, "29.5_-95.5.json.gz").write_bytes(gzip.compress(json.dumps(p if name == "usa" else []).encode()))
    # publishing: the squares first, their list last, each with a pass
    put, B._pass = [], lambda: "pass"
    B._put = lambda name, body, token: put.append((name, body, token))
    B.publish("usa", d)
    assert [x[0] for x in put] == ["usa/29.5_-95.5.json.gz", "usa/index.json"] and json.loads(put[1][1])["cells"] == ["29.5_-95.5"] and put[0][2] == "pass"
    Path(d, "index.json").write_text(json.dumps({"built": "x", "cells": {"29.5_-95.5": ["america", "usa"]}}))
    # reading it back
    asked = []
    def get(name):
        asked.append(name)
        b = Path(d, name).read_bytes()
        return json.loads(gzip.decompress(b) if name.endswith(".gz") else b)
    T._get = get
    here = [29.71, -95.4, 0]
    assert T.ahead([here, [29.75, -95.35, 10], [45, 7, 0]]) == [["", "", "slight_right"], 0, 0]
    assert asked == ["index.json", "america/29.5_-95.5.json.gz", "usa/29.5_-95.5.json.gz"] and T.ahead([here])[0] and len(asked) == 3, "each square once, and nobody outside hears of a turn"
    assert T.works()["houston"] == 1 and T.works()["squares"] == 1
# no answer: unknown, then quiet for a while
def no(name):
    asked.append(name)
    raise OSError("down")
T._get = no
T._list.update(cells=None, built="", till=0.0)
n = len(asked)
assert T.ahead([[40.01, -100.01, 0], [41.01, -100.01, 0]]) == [None, None] and len(asked) == n + 1 and T._rest[0] > time.time() + 55
for bad in (None, [[1, 2]], [["a", 1, 2]], [[float("nan"), 1, 2]], [[95, 1, 2]], [here] * 14, [[True, 1, 2]]):
    try:
        T.ahead(bad); raise SystemExit("took nonsense: %r" % (bad,))
    except ValueError:
        pass
print("turnlanes: ok")
