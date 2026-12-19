"""Check Trae's "where things are" claims against a human's eyes, on real clips.

Two steps. Nothing here changes the app; it only reads result.json and the video the app already produced.

  1. dump   sample frames from one clip, draw numbered boxes on them, write labels.csv with Trae's claim for each box
       python tools/validate_where.py dump RESULT.json VIDEO.mp4 --n 30 --out val/clip1

  2. label  open val/clip1/frame_*.jpg and fill three columns of val/clip1/labels.csv (leave blank if you cannot tell):
       human_region        left | middle | right      where the object appears in the image
       human_on_our_lane   yes | no | unsure          is it on the lane our car is actually in (your eyes, not the drawn corridor)
       human_side          left | right | na          if it is not on our lane: which side of it (na = not applicable)

  3. score
       python tools/validate_where.py score val/clip1/labels.csv [val/clip2/labels.csv ...]

Pass bars (change them below if you decide differently):
  * view region agrees with the human on at least 90% of labeled boxes
  * path side (left/right of our estimated path) agrees on at least 90% of the boxes where Trae made that claim
  * ZERO false on-path calls: Trae says "on our estimated path" and the human says the object is not on our lane.
    This one is a hard fail by itself, whatever the percentages are.
"""
import argparse
import csv
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import occupancy  # noqa: E402
import scene  # noqa: E402

AGREE_BAR = 0.90
MIN_LABELED = 30
COLUMNS = ["clip", "frame", "box", "label", "x", "y", "w", "h",
           "trae_basis", "trae_where", "trae_region", "trae_upper_lower", "trae_path_zone",
           "human_region", "human_on_our_lane", "human_side", "notes"]
STATUS = {"lanes": "lane_path_fresh", "held": "lane_path_held_through_a_gap",
          "one-line": "one_lane_line_other_side_assumed", "fallback": "fallback_straight_ahead_estimate"}


def snapshot_of(frame):
    """Rebuild what the browser would send for this frame, from result.json alone.
    occupancy is re-run here so clips analysed before path_side existed can still be checked."""
    boxes = [dict(b) for b in frame.get("boxes", [])]
    lane = {"corridor": frame.get("corridor") or [], "path": frame.get("path") or {}}
    occupancy.annotate(boxes, lane)
    path = lane["path"]
    objs = []
    for k, b in enumerate(boxes):
        objs.append({"id": "box%d" % (k + 1), "label": b.get("label"), "unknown_obstacle": bool(b.get("unknown")),
                     "center_x": round(b["x"] + b["w"] / 2, 3), "bottom_y": round(b["y"] + b["h"], 3),
                     "path_side": b.get("path_side"), "in_path": b.get("in_path") or "not_evaluated",
                     "in_path_reason": b.get("in_path_why")})
    snap = {"clip": {"seconds": 0.0},
            "path": {"status": STATUS.get(path.get("source"), "fallback_straight_ahead_estimate"),
                     "experimental_confidence": path.get("conf")},
            "objects": objs, "objects_total": len(objs)}
    return snap, boxes


def claims(frame):
    """One row of Trae's claims per box, using the same scene.py functions the server uses."""
    snap, boxes = snapshot_of(frame)
    reliable, _ = scene._path(snap)
    out = []
    for p, b in zip(scene._placed(snap, reliable), boxes):
        zone = "other"
        if p["basis"] == "estimated path":
            zone = {"on_path": "on_path", "edge": "edge"}.get(p["zone"]) or (
                "left" if "left" in p["where"] else "right" if "right" in p["where"] else "other")
        out.append({"basis": p["basis"], "where": p["where"], "region": p["pos"][0] or "", "band": p["pos"][1] or "", "zone": zone})
    return out, boxes


def dump(args):
    import cv2
    import numpy as np
    res = json.loads(Path(args.result).read_text())
    frames = res["frames"]
    fps = float(res.get("fps") or 10)
    cand = [i for i, f in enumerate(frames) if f.get("boxes")]
    if not cand:
        sys.exit("No frame in this result has any detections.")
    n = min(args.n, len(cand))
    picks = sorted({cand[round(k * (len(cand) - 1) / max(n - 1, 1))] for k in range(n)})
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    cap = cv2.VideoCapture(args.video)
    rows = []
    for i in picks:
        cap.set(cv2.CAP_PROP_POS_MSEC, 1000.0 * i / fps)
        ok, img = cap.read()
        if not ok:
            print("could not read the video at frame %d, skipping" % i)
            continue
        h, w = img.shape[:2]
        cl, boxes = claims(frames[i])
        cor = frames[i].get("corridor") or []
        if len(cor) >= 6:
            pts = [[int(x * w), int(y * h)] for x, y in cor]
            cv2.polylines(img, [np.array(pts, dtype="int32")], True, (255, 200, 0), 2)
        for k, (b, c) in enumerate(zip(boxes, cl), 1):
            x0, y0 = int(b["x"] * w), int(b["y"] * h)
            x1, y1 = int((b["x"] + b["w"]) * w), int((b["y"] + b["h"]) * h)
            cv2.rectangle(img, (x0, y0), (x1, y1), (0, 255, 0), 2)
            cv2.putText(img, str(k), (x0 + 3, y0 + 18), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 0, 255), 2)
            rows.append({"clip": out.name, "frame": i, "box": k, "label": b.get("label"),
                         "x": b["x"], "y": b["y"], "w": b["w"], "h": b["h"],
                         "trae_basis": c["basis"], "trae_where": c["where"], "trae_region": c["region"],
                         "trae_upper_lower": c["band"], "trae_path_zone": c["zone"],
                         "human_region": "", "human_on_our_lane": "", "human_side": "", "notes": ""})
        cv2.imwrite(str(out / ("frame_%04d.jpg" % i)), img)
    with open(out / "labels.csv", "w", newline="") as fh:
        wr = csv.DictWriter(fh, fieldnames=COLUMNS)
        wr.writeheader()
        wr.writerows(rows)
    print("wrote %d frames and %d boxes to %s" % (len(picks), len(rows), out))
    print("Now fill human_region, human_on_our_lane and human_side in %s" % (out / "labels.csv"))


def pct(a, b):
    return "n/a" if not b else "%d/%d = %.0f%%" % (a, b, 100.0 * a / b)


def score(args):
    rows = []
    for p in args.labels:
        with open(p, newline="") as fh:
            rows += list(csv.DictReader(fh))
    ok = True

    reg = [r for r in rows if r["human_region"].strip().lower() in ("left", "middle", "right")]
    hit = sum(1 for r in reg if r["trae_region"] == r["human_region"].strip().lower())
    print("View region agreement:   %s   (bar %d%%)" % (pct(hit, len(reg)), AGREE_BAR * 100))
    if len(reg) < MIN_LABELED:
        print("  note: only %d labeled boxes; use at least %d before trusting this" % (len(reg), MIN_LABELED))
        ok = False
    if reg and hit / len(reg) < AGREE_BAR:
        ok = False
        for r in reg:
            if r["trae_region"] != r["human_region"].strip().lower():
                print("  miss: %s frame %s box %s  Trae=%s  you=%s  (x=%.2f w=%.2f)" % (
                    r["clip"], r["frame"], r["box"], r["trae_region"] or "-", r["human_region"], float(r["x"]), float(r["w"])))

    side = [r for r in rows if r["trae_path_zone"] in ("left", "right") and r["human_on_our_lane"].strip().lower() == "no"
            and r["human_side"].strip().lower() in ("left", "right")]
    sh = sum(1 for r in side if r["trae_path_zone"] == r["human_side"].strip().lower())
    print("Path side agreement:     %s   (bar %d%%)" % (pct(sh, len(side)), AGREE_BAR * 100))
    if side and sh / len(side) < AGREE_BAR:
        ok = False

    claimed_on = [r for r in rows if r["trae_path_zone"] == "on_path" and r["human_on_our_lane"].strip().lower() in ("yes", "no")]
    false_on = [r for r in claimed_on if r["human_on_our_lane"].strip().lower() == "no"]
    print("False on-path calls:     %d of %d on-path claims   (bar: zero)" % (len(false_on), len(claimed_on)))
    for r in false_on:
        print("  FALSE ON-PATH: %s frame %s box %s (%s)" % (r["clip"], r["frame"], r["box"], r["label"]))
    if false_on:
        ok = False
    missed = [r for r in rows if r["trae_path_zone"] != "on_path" and r["human_on_our_lane"].strip().lower() == "yes"]
    print("Missed on-path (info):   %d objects you say are on our lane that Trae did not call on-path" % len(missed))

    print("RESULT: " + ("PASS" if ok else "FAIL"))
    return 0 if ok else 1


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    d = sub.add_parser("dump")
    d.add_argument("result")
    d.add_argument("video")
    d.add_argument("--n", type=int, default=30)
    d.add_argument("--out", required=True)
    s = sub.add_parser("score")
    s.add_argument("labels", nargs="+")
    args = ap.parse_args()
    if args.cmd == "dump":
        dump(args)
        return 0
    return score(args)


if __name__ == "__main__":
    sys.exit(main())
