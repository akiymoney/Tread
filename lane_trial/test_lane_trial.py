"""Unit tests for lane_trial helpers that need no weights/GPU.

Run: python3 -m pytest lane_trial/test_lane_trial.py
(or plain: python3 lane_trial/test_lane_trial.py)
"""
import base64
import json
import os
import sys
import tempfile
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import extract_frames  # noqa: E402
from run_lane_trial import GUIDE, guide_points  # noqa: E402


def test_guide_defaults():
    assert GUIDE == {"bottom_left_x": 0.33, "bottom_right_x": 0.67,
                     "bottom_y": 1.0, "tip_x": 0.5, "tip_y": 0.6}
    pts = guide_points(1000, 500, GUIDE)
    assert pts == [(330.0, 500.0), (500.0, 300.0), (670.0, 500.0)]


def test_extract_from_zip():
    doc = {"frames": [{"seq": 7, "jpeg_b64": base64.b64encode(b"\xff\xd8x").decode()}]}
    with tempfile.TemporaryDirectory() as d:
        zpath = os.path.join(d, "rec.zip")
        with zipfile.ZipFile(zpath, "w") as z:
            z.writestr("rec.frames.json", json.dumps(doc))
            z.writestr("rec.json", "{}")
        assert extract_frames.frames_doc_from_zip(zpath) == doc


if __name__ == "__main__":
    test_guide_defaults()
    test_extract_from_zip()
    print("lane_trial tests ok")
