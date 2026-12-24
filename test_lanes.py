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




def test_search_area_constant_and_config():
    assert lanes.ROAD_SEARCH_AREA == ((0.0, 0.82), (0.40, 0.58), (0.60, 0.58), (1.0, 0.82))
    assert lanes._inside_search(0.5, 0.7)
    assert not lanes._inside_search(0.9, 0.55)   # hillside, above search edge
    assert not lanes._inside_search(0.5, 0.9)    # below bottom edge
    os.environ["LANES_SEARCH_AREA"] = "0,1;0,0;1,0;1,1"
    assert lanes._inside_search(0.9, 0.55)
    os.environ.pop("LANES_SEARCH_AREA", None)


def test_paint_outside_search_area_ignored():
    img = np.full((360, 640, 3), 60, np.uint8)
    # bright hillside streak above the search polygon only
    cv2.line(img, (500, 200), (620, 150), (240, 240, 240), 6)
    assert lanes.detect_lanes(img, ())["lanes"] == []


def test_dashes_joined_before_length_test():
    img = np.full((360, 640, 3), 60, np.uint8)
    # left dashed line: three short collinear dashes, none long alone
    for t in (0.0, 0.32, 0.64):
        x1, y1 = int(640*(.30+.13*t)), int(360*(.82-.20*t))
        x2, y2 = int(640*(.30+.13*(t+.20))), int(360*(.82-.20*(t+.20)))
        cv2.line(img, (x1, y1), (x2, y2), (240, 240, 240), 8)
    r = lanes.detect_lanes(img, ())
    assert any(l["side"] == "left" for l in r["lanes"]), r
    for l in r["lanes"]:
        assert all(lanes._inside_search(x, y) for x, y in l["points"]), l


def test_crossing_lines_keep_more_support():
    left = {"side": "left", "color": "white", "support": 0.10,
            "points": [[0.45, 0.6], [0.60, 0.82]]}
    right = {"side": "right", "color": "white", "support": 0.30,
             "points": [[0.55, 0.6], [0.50, 0.82]]}
    kept, dropped = lanes._drop_crossing([left, right])
    assert kept == [right] and dropped[0]["side"] == "left", (kept, dropped)
    assert dropped[0]["reason"] == "crossing"


if __name__ == "__main__":
    for name, fn in sorted(list(globals().items())):
        if name.startswith("test_"):
            fn(); print(name, "ok")
