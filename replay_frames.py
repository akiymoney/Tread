"""Replay exact sent JPEGs through PerceptionSession, compare to sidecar.
Usage: python replay_frames.py X.frames.json X.json
Exit 1 if any frame differs."""
import base64, json, sys


def _close(a, b, tol):
    return abs(float(a) - float(b)) <= tol


def boxes_match(expected, actual):
    if len(expected) != len(actual):
        return False
    used = [False] * len(actual)
    for e in expected:
        hit = None
        for i, a in enumerate(actual):
            if used[i] or a.get("kind") != e.get("kind") or a.get("label") != e.get("label"):
                continue
            if not _close(a["conf"], e["conf"], 0.02):
                continue
            if all(_close(a[k], e[k], 0.01) for k in ("x", "y", "w", "h")):
                hit = i
                break
        if hit is None:
            return False
        used[hit] = True
    return True


def replay(frames_doc, sidecar, session=None, decode=None):
    if session is None:
        from perception import PerceptionSession
        session = PerceptionSession()
    if decode is None:
        import cv2, numpy as np
        def decode(raw):
            return cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
    rows = {(r.get("seq"), r.get("t_capture")): r for r in sidecar.get("frames", [])}
    totals = {"frames": 0, "identical": 0, "different": 0, "no_result": 0, "detection_errors": 0}
    diffs = []
    for f in sorted(frames_doc.get("frames", []), key=lambda x: x["seq"]):
        totals["frames"] += 1
        row = rows.get((f.get("seq"), f.get("t_capture")))
        if row is None:
            totals["no_result"] += 1
            continue
        if row.get("error") or (row.get("frame") or {}).get("error"):
            totals["detection_errors"] += 1
            continue
        img = decode(base64.b64decode(f["jpeg_b64"]))
        actual = session.process_frame(img).get("boxes", [])
        expected = (row.get("frame") or {}).get("boxes", [])
        if boxes_match(expected, actual):
            totals["identical"] += 1
        else:
            totals["different"] += 1
            diffs.append({"seq": f.get("seq"), "expected": expected, "actual": actual})
    return totals, diffs


def main(argv):
    if len(argv) != 3:
        print(__doc__)
        return 2
    frames_doc = json.load(open(argv[1]))
    sidecar = json.load(open(argv[2]))
    print("detector_commit:", sidecar.get("detector_commit"))
    totals, diffs = replay(frames_doc, sidecar)
    print(totals)
    for d in diffs:
        print("DIFF", json.dumps(d))
    return 1 if totals["different"] else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
