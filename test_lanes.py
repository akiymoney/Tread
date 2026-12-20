"""Checks path.side on synthetic frames: a grey road with white lane lines drawn on it. No video or model needed."""
import cv2
import numpy as np
from lanes import LaneTracker, HOLD_FRAMES

W, H = 640, 360


def frame(left=True, right=True):
    img = np.full((H, W, 3), 90, np.uint8)
    y_bot, y_top = int(0.82 * H), int(0.52 * H)
    if left:
        cv2.line(img, (int(0.30 * W), y_bot), (int(0.44 * W), y_top), (255, 255, 255), 6)
    if right:
        cv2.line(img, (int(0.70 * W), y_bot), (int(0.56 * W), y_top), (255, 255, 255), 6)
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

print("lanes unit tests passed")
