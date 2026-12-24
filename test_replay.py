"""Replay comparison tests with a fake session (no model/cv2 needed)."""
import base64
import replay_frames

BOX = {"kind": "vehicle", "label": "Car", "conf": 0.9, "x": 0.1, "y": 0.5, "w": 0.2, "h": 0.25,
       "id": "obj_001", "state": "detected", "track_label": "Car"}

class FakeSession:
    def __init__(self, outputs): self.outputs = outputs; self.i = 0
    def process_frame(self, img):
        out = self.outputs[min(self.i, len(self.outputs) - 1)]; self.i += 1
        return {"boxes": out}

def doc(n):
    return {"format": "tread-frames-v1", "frames": [
        {"seq": i, "t_capture": 1000 + i, "width": 360, "height": 640, "rotation": 0,
         "jpeg_b64": base64.b64encode(b"\xff\xd8fake").decode()} for i in range(n)]}

def side(rows):
    return {"detector_commit": "abc", "frames": rows}

def row(seq, boxes=None, error=None):
    return {"seq": seq, "t_capture": 1000 + seq, "error": error,
            "frame": {"boxes": boxes if boxes is not None else [dict(BOX)]}}

def run(frames, rows, outputs):
    return replay_frames.replay(frames, side(rows), session=FakeSession(outputs),
                                decode=lambda raw: raw)

def test_match_ignores_tracker_fields():
    actual = [dict(BOX, id="obj_999", state="confirmed")]
    totals, diffs = run(doc(1), [row(0)], [actual])
    assert totals == {"frames": 1, "identical": 1, "different": 0, "no_result": 0, "final_no_result": 0, "detection_errors": 0}, totals
    assert diffs == []

def test_moved_and_missing_box_differ():
    moved = [dict(BOX, x=0.5)]
    totals, _ = run(doc(1), [row(0)], [moved])
    assert totals["different"] == 1, totals
    totals, _ = run(doc(1), [row(0)], [[]])
    assert totals["different"] == 1, totals

def test_no_result_and_error_counted_separately():
    totals, _ = run(doc(3), [row(0), row(1, boxes=[], error="detection_failed")], [[dict(BOX)]])
    assert totals["identical"] == 1 and totals["detection_errors"] == 1 and totals["no_result"] == 1, totals

def test_verdict_zero_compared_fails():
    code, msg = replay_frames.verdict({"frames": 0, "identical": 0, "different": 0, "no_result": 0, "detection_errors": 0})
    assert code != 0 and "zero" in msg, (code, msg)
    totals, _ = run(doc(2), [], [[dict(BOX)]])
    code, msg = replay_frames.verdict(totals)
    assert code != 0, (totals, code, msg)

def test_verdict_incomplete_not_pass():
    for totals in (
        {"frames": 2, "identical": 1, "different": 0, "no_result": 1, "detection_errors": 0},
        {"frames": 2, "identical": 1, "different": 0, "no_result": 0, "detection_errors": 1},
    ):
        code, msg = replay_frames.verdict(totals)
        assert code != 0 and msg.startswith("INCOMPLETE"), (totals, code, msg)
    code, msg = replay_frames.verdict({"frames": 1, "identical": 1, "different": 0, "no_result": 0, "detection_errors": 0})
    assert code == 0 and msg.startswith("PASS"), (code, msg)

def test_final_marked_no_result_separate():
    # Final frame marked no_result (in flight at stop): reported separately, replay passes.
    totals, _ = run(doc(2), [row(0), row(1, boxes=[], error="no_result")], [[dict(BOX)]])
    assert totals["identical"] == 1 and totals["final_no_result"] == 1 and totals["no_result"] == 0, totals
    code, msg = replay_frames.verdict(totals)
    assert code == 0 and "final no_result" in msg, (code, msg)
    # Non-final marked no_result is still incomplete.
    totals, _ = run(doc(2), [row(0, boxes=[], error="no_result"), row(1)], [[dict(BOX)]])
    assert totals["no_result"] == 1 and totals["final_no_result"] == 0, totals
    code, msg = replay_frames.verdict(totals)
    assert code != 0 and msg.startswith("INCOMPLETE"), (code, msg)
    # Unmarked missing final frame stays incomplete (not silently excused).
    totals, _ = run(doc(2), [row(0)], [[dict(BOX)]])
    assert totals["no_result"] == 1, totals
    code, _ = replay_frames.verdict(totals)
    assert code != 0, totals

if __name__ == "__main__":
    test_match_ignores_tracker_fields(); test_moved_and_missing_box_differ()
    test_no_result_and_error_counted_separately()
    test_verdict_zero_compared_fails(); test_verdict_incomplete_not_pass(); test_final_marked_no_result_separate()
    print("test_replay: all passed")
