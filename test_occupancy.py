from occupancy import classify, annotate
# trapezoid corridor like lanes.py emits: left edge bottom->top, then right edge top->bottom
COR = [[0.30, 0.82], [0.34, 0.74], [0.38, 0.66], [0.42, 0.58],
       [0.58, 0.58], [0.66, 0.66], [0.70, 0.74], [0.74, 0.82]]
GOOD = {"source": "lanes", "conf": 0.95}
def box(x, y, w, h): return {"x": x, "y": y, "w": w, "h": h}
def st(b, c=COR, p=GOOD): return classify(b, c, p)["state"]
assert st(box(0.46, 0.55, 0.08, 0.10)) == "inside"            # centred in the lane
assert st(box(0.00, 0.60, 0.15, 0.10)) == "outside"           # far left
assert st(box(0.80, 0.60, 0.15, 0.10)) == "outside"           # far right
assert st(box(0.65, 0.60, 0.15, 0.10)) == "uncertain"         # straddles the right edge (share 0.2)
assert st(box(0.46, 0.40, 0.08, 0.10)) == "uncertain"         # bottom at 0.50, above corridor top 0.58
assert st(box(0.46, 0.55, 0.08, 0.10), c=[]) == "uncertain"   # no corridor
for p in ({"source": "fallback", "conf": 0.9}, {"source": "held", "conf": 0.9},
          {"source": "one-line", "conf": 0.9}, {"source": "lanes", "conf": 0.69}):
    assert st(box(0.46, 0.55, 0.08, 0.10), p=p) == "uncertain", p   # untrusted path never gives a call
    assert st(box(0.00, 0.60, 0.15, 0.10), p=p) == "uncertain", p   # ...in either direction
assert st(box(0.46, 0.80, 0.08, 0.30)) == "inside"            # box runs off the bottom of the frame
bs = [box(0.46, 0.55, 0.08, 0.10)]; annotate(bs, {"corridor": COR, "path": GOOD})
assert bs[0]["in_path"] == "inside" and bs[0]["path_overlap"] == 1.0
annotate(bs, {"corridor": [], "path": {"source": "fallback", "conf": 0.0}})
assert bs[0]["in_path"] == "uncertain" and bs[0]["in_path_why"] == "no lane path"
annotate(bs, {})                                              # missing keys must not crash
print("occupancy unit tests passed")
