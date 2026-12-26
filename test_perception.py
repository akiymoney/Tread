"""PerceptionSession and BaYou Cx's frame handling, with a fake model: v1 frame shape, ids, no weights, no network."""
import numpy as np
import bayou_cx
import perception


def car(x=.1, y=.5, w=.2, h=.25, s=.9123): return {"kind": "vehicle", "x": x, "y": y, "w": w, "h": h, "score": s}


class Seq:
    def __init__(self, *frames): self.frames, self.i = frames, 0
    def look(self, img): self.i += 1; return self.frames[min(self.i, len(self.frames)) - 1]


def run(*frames):
    s = perception.PerceptionSession(model=Seq(*frames))
    return [s.process_frame(np.zeros((360, 640, 3), np.uint8)) for _ in frames]


def test_frame_shape():
    (f,) = run([car(), car(x=.6)])
    assert set(f) == {"corridor", "projected", "path", "boxes", "lost"}, f.keys()
    a, b = f["boxes"]
    for k, v in {"kind": "vehicle", "label": "Vehicle", "conf": .9123, "unknown": False, "x": .1, "y": .5, "w": .2, "h": .25, "id": "obj_001", "state": "detected"}.items():
        assert a[k] == v, (k, a)
    assert b["id"] == "obj_002" and f["lost"] == [] and f["corridor"] == [] and f["path"] == {"source": "none", "conf": 0}


def test_ids_follow_and_are_never_reused():
    fs = run([car()], [car()], [car()]); assert [f["boxes"][0]["state"] for f in fs] == ["detected", "confirmed", "confirmed"]
    assert len({f["boxes"][0]["id"] for f in fs}) == 1
    a, b = run([car(x=0, w=.1)], [car(x=.156, w=.1)]); assert a["boxes"][0]["id"] == b["boxes"][0]["id"]      # moved, no overlap
    fs = run([car()], [], [], [], [], [car()]); assert fs[4]["lost"][0]["state"] == "lost" and fs[5]["boxes"][0]["id"] != fs[0]["boxes"][0]["id"]


def test_look_maps_any_frame():
    keep, bayou_cx.detect = bayou_cx.detect, lambda view, least: [dict(car(x=.5, y=.5, w=.1, h=.2), n=view.shape)]
    try:
        for h, w, want in ((360, 640, (.5, .5, .1, .2)), (480, 640, (.5, .5, .1, .15)), (640, 360, (.5, .5, .1, .0633)), (360, 960, (.5, .5, .0667, .2))):
            (b,) = bayou_cx.look(np.zeros((h, w, 3), np.uint8)); assert b["n"] == (360, 640, 3)
            assert all(abs(b[k] - v) < 2e-3 for k, v in zip("xywh", want)), (h, w, b)
    finally:
        bayou_cx.detect = keep


def test_no_yolo_left():
    import re
    from pathlib import Path
    here = Path(__file__).parent
    assert not re.search(r"ultralytics|torch", (here / "requirements.txt").read_text())
    for f in here.glob("*.py"):
        if not f.name.startswith("test_"): assert not re.search(r"import (torch|ultralytics)|from ultralytics", f.read_text(encoding="utf-8")), f.name


if __name__ == "__main__":
    for n, f in list(globals().items()):
        if n.startswith("test_"): f()
    print("test_perception: all passed")
