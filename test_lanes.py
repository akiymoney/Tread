"""Model-free lanes: evidence only, env-gated, failure-isolated."""
import os

import cv2
import numpy as np

import lanes


def road(w=640, h=360, yellow_left=False):
    img = np.full((h, w, 3), 60, np.uint8)  # dark asphalt
    cv2.line(img, (int(w * .28), h), (int(w * .46), int(h * .55)),
             (0, 220, 220) if yellow_left else (240, 240, 240), 6)  # BGR yellow/white
    cv2.line(img, (int(w * .72), h), (int(w * .54), int(h * .55)), (240, 240, 240), 6)
    return img


def test_white_pair_seen_this_frame():
    r = lanes.detect_lanes(road(), ())
    sides = {(l["side"], l["color"]) for l in r["lanes"]}
    assert ("left", "white") in sides and ("right", "white") in sides, r
    for l in r["lanes"]:
        assert all(0 <= x <= 1 and 0.5 <= y <= 0.83 for x, y in l["points"]), l
    assert r["lane_ms"] >= 0


def test_yellow_independent():
    r = lanes.detect_lanes(road(yellow_left=True), ())
    assert any(l["side"] == "left" and l["color"] == "yellow" for l in r["lanes"]), r


def test_no_paint_no_lines_no_invention():
    r = lanes.detect_lanes(np.full((360, 640, 3), 60, np.uint8), ())
    assert r["lanes"] == []


def test_stateless_no_holding():
    assert lanes.detect_lanes(road(), ())["lanes"]
    assert lanes.detect_lanes(np.full((360, 640, 3), 60, np.uint8), ())["lanes"] == []


def test_env_gate():
    os.environ.pop("LANES_ENABLED", None)
    assert not lanes.lanes_enabled()
    os.environ["LANES_ENABLED"] = "1"
    assert lanes.lanes_enabled()
    os.environ.pop("LANES_ENABLED", None)


def test_guide_constant():
    assert lanes.RULE_OF_THIRDS_GUIDE == ((1 / 3, 1.0), (2 / 3, 1.0), (0.5, 0.5))


if __name__ == "__main__":
    for name, fn in sorted(list(globals().items())):
        if name.startswith("test_"):
            fn(); print(name, "ok")
