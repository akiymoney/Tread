"""Replay exact sent JPEGs through PerceptionSession, compare to sidecar.
Usage: python replay_frames.py X.frames.json X.json
Exit 1 if any frame differs, zero frames compared, or incomplete (unmarked/non-final no_result, detection_errors).
A final frame explicitly marked no_result (in flight at stop, timed out) is reported separately and does not fail an otherwise identical replay."""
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
    totals = {"frames": 0, "identical": 0, "different": 0, "no_result": 0, "final_no_result": 0, "detection_errors": 0}
    diffs = []
    ordered = sorted(frames_doc.get("frames", []), key=lambda x: x["seq"])
    final_seq = ordered[-1].get("seq") if ordered else None
    for f in ordered:
        totals["frames"] += 1
        row = rows.get((f.get("seq"), f.get("t_capture")))
        if row is None:
            totals["no_result"] += 1
            continue
        if row.get("error") == "no_result":
            # Marked in-flight timeout: separate only when it is the final sent frame.
            totals["final_no_result" if f.get("seq") == final_seq else "no_result"] += 1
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


def verdict(totals):
    compared = totals["identical"] + totals["different"]
    if compared == 0:
        return 1, "INCOMPLETE: zero frames compared"
    if totals.get("no_result") or totals.get("detection_errors"):
        return 1, "INCOMPLETE: no_result=%d detection_errors=%d" % (totals["no_result"], totals["detection_errors"])
    if totals["different"]:
        return 1, "DIFFERENT: %d frame(s) differ" % totals["different"]
    note = " (+%d final no_result)" % totals["final_no_result"] if totals.get("final_no_result") else ""
    return 0, "PASS: %d frame(s) identical%s" % (totals["identical"], note)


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
    code, msg = verdict(totals)
    print(msg)
    return code


if __name__ == "__main__":
    sys.exit(main(sys.argv))
