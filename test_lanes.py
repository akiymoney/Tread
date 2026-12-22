"""Checks path.side on synthetic frames: a grey road with white lane lines drawn on it. No video or model needed."""
import cv2
import numpy as np
import lanes
from lanes import LaneTracker, HOLD_FRAMES

W, H = 640, 360


def frame(left=True, right=True, color=(255, 255, 255)):
    img = np.full((H, W, 3), 90, np.uint8)
    y_bot, y_top = int(0.82 * H), int(0.52 * H)
    if left:
        cv2.line(img, (int(0.30 * W), y_bot), (int(0.44 * W), y_top), color, 6)
    if right:
        cv2.line(img, (int(0.70 * W), y_bot), (int(0.56 * W), y_top), color, 6)
    return img


def warmed():
    """A tracker that has steadily seen both lines, so a later one-line frame is allowed to draw a path."""
    t = LaneTracker()
    for _ in range(4):
        p = t.update(frame())["path"]
    return t, p


# both lines -> "both"
t, p = warmed()
assert p["source"] == "lanes" and p["side"] == "both", p

# left line only -> "left"; right line only -> "right" (the assumed edge is never reported as seen)
t, _ = warmed()
p = t.update(frame(right=False))["path"]
assert p["source"] == "one-line" and p["side"] == "left", p
t, _ = warmed()
p = t.update(frame(left=False))["path"]
assert p["source"] == "one-line" and p["side"] == "right", p

# a gap after a one-line path: held carries the SAME side, and never upgrades itself to "both".
# (Checked on _estimate, where "held" is produced; update() may still turn a weak held path into a fallback.)
t, _ = warmed()
t.update(frame(right=False))
p = t._estimate(frame(left=False, right=False))["path"]
assert p["source"] == "held" and p["side"] == "left", p
t, _ = warmed()
t.update(frame(left=False))
p = t._estimate(frame(left=False, right=False))["path"]
assert p["source"] == "held" and p["side"] == "right", p

# a gap after a two-line path: held keeps "both"
t, _ = warmed()
p = t.update(frame(left=False, right=False))["path"]
assert p["source"] == "held" and p["side"] == "both", p

# once the hold runs out the path is a fallback: empty corridor, no side field, and no stale side kept
t, _ = warmed()
out = None
for _ in range(HOLD_FRAMES + 2):
    out = t.update(frame(left=False, right=False))
assert out["corridor"] == [] and out["path"]["source"] == "fallback" and "side" not in out["path"], out
assert t.side is None
out = t.update(frame(right=False))     # starting over: nothing carries across the reset
assert "side" not in out["path"] or out["path"]["source"] != "fallback", out

# no lines at all on a fresh tracker: fallback, no side
out = LaneTracker().update(frame(left=False, right=False))
assert out["corridor"] == [] and out["path"]["source"] == "fallback" and "side" not in out["path"], out

# side is additive: the fields older viewers read are all still there
t, _ = warmed()
p = t.update(frame(right=False))["path"]
for k in ("source", "conf", "top", "support", "stability"):
    assert k in p, k

# --- through the public update(), which applies the confidence and stability gate after _estimate() ---
BOTH, LEFT, RIGHT, NONE = {}, {"right": False}, {"left": False}, {"left": False, "right": False}


def run(kinds):
    t = LaneTracker()
    return [t.update(frame(**k))["path"] for k in kinds]


SIDE_OK = {"lanes": {"both"}, "one-line": {"left", "right"}, "held": {"both", "left", "right"}}


def check_invariants(paths):
    for p in paths:
        if p["source"] == "fallback":
            assert "side" not in p, p                      # a fallback has no corridor, so it never reports a side
        else:
            assert p.get("side") in SIDE_OK[p["source"]], p


# one-line frames after a steady two-line run reach the viewer with the right side
ps = run([BOTH] * 6 + [LEFT] * 2)
assert [p["source"] for p in ps[-2:]] == ["one-line"] * 2 and [p["side"] for p in ps[-2:]] == ["left"] * 2, ps[-2:]
ps = run([BOTH] * 6 + [RIGHT] * 2)
assert [p["side"] for p in ps[-2:]] == ["right"] * 2, ps[-2:]

# Phase 4: a steady one-line path is no longer double-penalized by the stability gate
# (its support is already capped), so a short gap after it is held with its side, then falls back.
ps = run([LEFT] * 6)
assert ps[-1]["source"] == "one-line" and ps[-1]["side"] == "left", ps[-1]
ps = run([BOTH] * 6 + [LEFT] + [NONE] * 6)
assert ps[7]["source"] == "held" and ps[7]["side"] == "left", ps[7]
assert ps[-1]["source"] == "fallback" and "side" not in ps[-1], ps[-1]

# a gap after a two-line path is held for a couple of frames with side "both", then falls back
ps = run([BOTH] * 6 + [NONE] * 5)
assert ps[6]["source"] == "held" and ps[6]["side"] == "both", ps[6]
assert ps[-1]["source"] == "fallback", ps[-1]

# whatever the sequence, side only ever agrees with the source
for seq in ([BOTH] * 6 + [LEFT, NONE, LEFT, NONE, BOTH, RIGHT, RIGHT, NONE, NONE, NONE],
            [LEFT, RIGHT, BOTH, NONE] * 4, [NONE] * 3 + [BOTH] * 3 + [LEFT] * 6):
    check_invariants(run(seq))

# --- scope: white lane lines only. Yellow paint must not be taken for a lane boundary ---
YELLOW = (0, 200, 255)    # BGR
t = LaneTracker()
for _ in range(4):
    out = t.update(frame(color=YELLOW))
assert out["corridor"] == [] and out["path"]["source"] == "fallback", out
t = LaneTracker()
for _ in range(4):
    out = t.update(frame(right=False, color=YELLOW))      # a lone yellow line (e.g. a freeway's left edge) draws nothing
assert out["path"]["source"] == "fallback" and "side" not in out["path"], out
# pattern-pair specialist: yellow centre + white edge, both supported, is a
# genuine two-edge lane (2026-12-20). Yellow alone still draws nothing (above).
mixed = frame(left=False)
cv2.line(mixed, (int(0.30 * W), int(0.82 * H)), (int(0.44 * W), int(0.52 * H)), YELLOW, 6)
t = LaneTracker()
for _ in range(4):
    t.update(frame())                                      # steady history
p = t.update(mixed)["path"]
assert p["source"] == "lanes" and p["side"] == "both", p
# the old behaviour is one switch away
lanes.DETECT_YELLOW = True
try:
    t = LaneTracker()
    for _ in range(4):
        out = t.update(frame(color=YELLOW))
    assert out["path"]["source"] == "lanes" and out["path"]["side"] == "both", out
finally:
    lanes.DETECT_YELLOW = False

print("lanes unit tests passed")


# projected extension: visual only, sits above observed corridor top
t, _ = warmed()
r = t.update(frame())
assert r.get("projected"), r
assert min(p[1] for p in r["projected"]) < min(p[1] for p in r["corridor"]), r

# pattern-pair positive: yellow centre-left + white right edge
img = np.full((H, W, 3), 90, np.uint8)
cv2.line(img, (int(0.30 * W), int(0.82 * H)), (int(0.44 * W), int(0.52 * H)), (0, 200, 255), 6)
cv2.line(img, (int(0.70 * W), int(0.82 * H)), (int(0.56 * W), int(0.52 * H)), (255, 255, 255), 6)
t = LaneTracker()
for _ in range(4):
    r = t.update(img)
assert r["path"].get("method") == "pattern-pair", r["path"]
print("projected + pattern-pair ok")
