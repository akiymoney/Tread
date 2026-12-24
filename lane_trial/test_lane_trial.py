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
from run_lane_trial import RULE_OF_THIRDS_GUIDE, guide_points  # noqa: E402


def test_rule_of_thirds_guide():
    assert RULE_OF_THIRDS_GUIDE == {"base_left": (1 / 3, 1.0),
                                    "base_right": (2 / 3, 1.0),
                                    "tip": (1 / 2, 1 / 2)}
    # Same fractions any resolution / orientation, no pixel constants.
    assert guide_points(900, 600) == [(300.0, 600.0), (450.0, 300.0),
                                      (600.0, 600.0)]
    assert guide_points(600, 900) == [(200.0, 900.0), (300.0, 450.0),
                                      (400.0, 900.0)]


def test_extract_from_zip():
    doc = {"frames": [{"seq": 7, "jpeg_b64": base64.b64encode(b"\xff\xd8x").decode()}]}
    with tempfile.TemporaryDirectory() as d:
        zpath = os.path.join(d, "rec.zip")
        with zipfile.ZipFile(zpath, "w") as z:
            z.writestr("rec.frames.json", json.dumps(doc))
            z.writestr("rec.json", "{}")
        assert extract_frames.frames_doc_from_zip(zpath) == doc


if __name__ == "__main__":
    test_rule_of_thirds_guide()
    test_extract_from_zip()
    print("lane_trial tests ok")
