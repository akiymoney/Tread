"""Smoke test for tools/validate_where.py on synthetic data (a generated video and result.json).
This proves the tool works end to end. It says nothing about how accurate Trae is on real clips: that needs your labels.
Run with: python -m unittest test_validate_where -v"""
import csv
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

try:
    import cv2
    import numpy as np
except ImportError:  # the server image has them; a bare test machine may not
    cv2 = None

TOOL = Path(__file__).parent / "tools" / "validate_where.py"
LEFT = [[0.30, 0.82], [0.36, 0.74], [0.42, 0.66], [0.46, 0.58]]
RIGHT = [[0.70, 0.82], [0.64, 0.74], [0.58, 0.66], [0.54, 0.58]]
COR = LEFT + RIGHT[::-1]
# (label, x, y, w, h, truth region, on our lane, side of our lane)
BOXES = [("Person", 0.05, 0.60, 0.08, 0.15, "left", "no", "left"),
         ("Person", 0.46, 0.60, 0.08, 0.15, "middle", "yes", "na"),
         ("Car", 0.85, 0.60, 0.10, 0.15, "right", "no", "right")]


def read_rows(path):
    with open(path, newline="") as fh:
        return list(csv.DictReader(fh))


def run(*args):
    return subprocess.run([sys.executable, "-I", str(TOOL), *map(str, args)], capture_output=True, text=True)


@unittest.skipIf(cv2 is None, "OpenCV not installed")
class ValidateTool(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        vw = cv2.VideoWriter(str(self.tmp / "v.mp4"), cv2.VideoWriter_fourcc(*"mp4v"), 10, (640, 360))
        for i in range(24):
            vw.write(np.full((360, 640, 3), 60 + i, np.uint8))
        vw.release()
        frames = [{"corridor": COR, "path": {"source": "lanes", "conf": 0.9},
                   "boxes": [{"kind": "x", "label": b[0], "conf": 0.9, "unknown": False, "x": b[1], "y": b[2], "w": b[3], "h": b[4]} for b in BOXES]}
                  for _ in range(24)]
        (self.tmp / "result.json").write_text(json.dumps({"version": 1, "fps": 10, "frames": frames}))
        r = run("dump", self.tmp / "result.json", self.tmp / "v.mp4", "--n", 12, "--out", self.tmp / "clip")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.labels = self.tmp / "clip" / "labels.csv"
        self.assertTrue(list((self.tmp / "clip").glob("frame_*.jpg")))

    def fill(self, mutate=None):
        rows = read_rows(self.labels)
        for r in rows:
            truth = BOXES[int(r["box"]) - 1]
            r["human_region"], r["human_on_our_lane"], r["human_side"] = truth[5], truth[6], truth[7]
        if mutate:
            mutate(rows)
        with open(self.labels, "w", newline="") as fh:
            wr = csv.DictWriter(fh, fieldnames=list(rows[0]))
            wr.writeheader()
            wr.writerows(rows)

    def test_claims_in_the_dump_match_the_scene_layer(self):
        rows = read_rows(self.labels)
        by_box = {r["box"]: r for r in rows}
        self.assertEqual(by_box["1"]["trae_where"], "to the left of our estimated path")
        self.assertEqual(by_box["2"]["trae_where"], "on our estimated path")
        self.assertEqual(by_box["3"]["trae_where"], "to the right of our estimated path")
        self.assertEqual(len(rows), 36)

    def test_correct_labels_pass(self):
        self.fill()
        r = run("score", self.labels)
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertIn("RESULT: PASS", r.stdout)
        self.assertIn("False on-path calls:     0 of 12", r.stdout)

    def test_one_false_on_path_is_a_hard_fail(self):
        def flip(rows):
            next(r for r in rows if r["box"] == "2")["human_on_our_lane"] = "no"
        self.fill(flip)
        r = run("score", self.labels)
        self.assertEqual(r.returncode, 1)
        self.assertIn("FALSE ON-PATH", r.stdout)
        self.assertIn("RESULT: FAIL", r.stdout)

    def test_wrong_regions_fail(self):
        def wreck(rows):
            for r in rows[:6]:
                r["human_region"] = "left" if r["human_region"] != "left" else "right"
        self.fill(wreck)
        r = run("score", self.labels)
        self.assertEqual(r.returncode, 1)
        self.assertIn("miss:", r.stdout)

    def test_unlabeled_rows_do_not_pass(self):
        r = run("score", self.labels)
        self.assertEqual(r.returncode, 1)
        self.assertIn("only 0 labeled boxes", r.stdout)


if __name__ == "__main__":
    unittest.main()
