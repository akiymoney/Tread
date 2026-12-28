"""Phones telling each other: counted, never named, forgotten after 21 minutes."""
import json
import chatter as C, drivers as D
L = [[29.7000, -95.4000], [29.7044, -95.4000], [29.7088, -95.4000]]          # 979 m north
B = L[::-1]
T = 1_000_000
def say(line=L, late=4, who="p1", at=T, ip="i"): D.tell({"line": line, "late": late, "name": "Bob"}, who, ip, at)
def see(at=T, tiles=("29.7,-95.4",), who="me"): return D.ahead(list(tiles), who, "", at)

say(); r = see(T + 60); assert len(r) == 1 and r[0] == {"what": "one", "line": L, "min": 4.0, "n": 1}, r
assert see(T + 60, who="p1") == [], "your own jam is no news to you"
say(late=5); assert see(T + 60)[0]["n"] == 1, "the same phone twice is one driver"
say(who="p2", late=8, at=T + 100); r = see(T + 120); assert r[0]["what"] == "drivers" and r[0]["n"] == 2 and r[0]["min"] in (5, 8)
assert "p1" not in json.dumps(r) and "Bob" not in repr(D._said) and "p1" not in repr(D._said) and "p1" not in repr(D._hits), "nobody is kept by name"
say(B, 3, "p3", T + 130); r = see(T + 140); assert len(r) == 2 and sorted(x["what"] for x in r) == ["drivers", "one"], "the other side is another road"
say(late=0, who="p4", at=T + 200); r = see(T + 210); assert [x["line"][0] for x in r] == [B[0]], "it flows again: gone"
say(late=6, who="p5", at=T + 300); r = [x for x in see(T + 310) if x["line"][0] == L[0]]; assert r[0]["what"] == "one" and r[0]["min"] == 6, "slow again: a new story, without the old voices"
assert see(T + 310, ["48.1,11.5"]) == [] and see(T + 300 + D.KEEP + 1) == [] and not D._said, "forgotten"
for bad in ({}, {"line": L}, {"line": L, "late": "x"}, {"line": L, "late": -1}, {"line": L, "late": 99}, {"line": L[:1], "late": 3}, {"line": [[29.7, -95.4], [30.7, -95.4]], "late": 3}, {"line": [[99, 0], [98, 0]], "late": 3}, {"line": "abc", "late": 3}, []):
    try: D.tell(bad, "p", "i", T); raise SystemExit("let through %s" % (bad,))
    except ValueError: pass
for bad in (None, "x", {}):
    try: D.ahead(bad); raise SystemExit("no")
    except ValueError: pass
assert D.ahead(["../x", 5, "29.70,-95.4"], now=T) == []
for i in range(D.PHONE_HOUR): say(who="busy", at=T + i, ip="z")
try: say(who="busy", at=T + 99, ip="z"); raise SystemExit("no limit")
except D.Slow: pass
C._post = lambda *a: b"mp3"; __import__("os").environ["ELEVENLABS_API_KEY"] = "x"
assert C.line({"kind": "road", "what": "drivers", "m": 3219, "min": 4, "imp": True})["text"] == "Other drivers report traffic, 2 miles ahead. It adds about 4 minutes."
assert C.line({"kind": "road", "what": "one", "m": 3219, "min": 4, "imp": True})["text"] == "A driver was slowed down, 2 miles ahead, by about 4 minutes."
print("drivers: ok")
