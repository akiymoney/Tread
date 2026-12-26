"""Uploaded clips: black bars, start time, lanes per frame, and lanes never costing the boxes."""
import sys, types
import numpy as np
import clip_lanes as C


def frame(w, h, bars=(0, 0, 0, 0)):
    img = np.random.default_rng(1).integers(40, 220, (h, w, 3), dtype=np.uint8)
    l, t, r, b = bars
    img[:, :l] = img[:t] = 3
    img[:, w - r:] = 3
    img[h - b:] = 3
    return img


def fake(engine=None, on=True):
    b = types.ModuleType("bayou_lx"); b.enabled = lambda: on
    def detect(img, boxes=None):
        b.seen = img.shape
        if engine: raise engine
        return {"engine": "BaYou Lx test", "lanes": [{"side": "left", "color": "white", "bottom_x": .3, "points": [[.3, 1, 1], [.45, .5, 1]]}]}
    b.detect_lanes = detect
    l = types.ModuleType("lanes"); l.lanes_enabled = lambda: on
    sys.modules["bayou_lx"], sys.modules["lanes"] = b, l
    return b


def test_seconds():
    assert C.seconds("") == 0 and C.seconds("6:00") == 360 and C.seconds("360") == 360 and C.seconds("1:02:03") == 3723
    for bad in ("six", "-5", "1:99", "nan", "1:2:3:4"):
        try: C.seconds(bad)
        except ValueError: continue
        raise AssertionError(bad)


def test_bars():
    assert C.picture([frame(414, 186, (42, 0, 42, 0))]) == (42, 0, 330, 186)
    assert C.picture([frame(360, 640, (0, 200, 0, 200))]) == (0, 200, 360, 240)
    assert C.picture([frame(640, 360)]) == (0, 0, 640, 360)
    assert C.picture([np.zeros((360, 640, 3), np.uint8)]) == (0, 0, 640, 360)       # all dark: keep it all
    night = np.full((360, 640, 3), 2, np.uint8); night[200:] = 60                    # one dark sky, one lit frame
    assert C.picture([night, frame(640, 360)]) == (0, 0, 640, 360)


def test_label_inside_the_bar():
    img = frame(1152, 720, (0, 36, 0, 36)); img[12:24, 20:120] = 240                 # an app's name in the top bar
    assert C.picture([img]) == (0, 36, 1152, 648), C.picture([img])
    side = frame(414, 186, (42, 0, 42, 0)); side[80:90, 5:30] = 240                  # and one in a side bar
    assert C.picture([side]) == (42, 0, 330, 186), C.picture([side])


def test_look_and_boxes():
    b = fake(); img = frame(414, 186, (42, 0, 42, 0)); r = C.ClipLanes((414, 186), C.picture([img]))
    marks = r.look(img)
    assert b.seen[:2] == (186, 330) and marks[0]["color"] == "white" and r.about()["engine"] == "BaYou Lx test"
    f = r.boxes_back({"boxes": [{"x": 0, "y": .5, "w": 1, "h": .5}]})["boxes"][0]
    assert abs(f["x"] - 42 / 414) < 1e-3 and abs(f["w"] - 330 / 414) < 1e-3 and f["y"] == .5
    wide = C.ClipLanes((1000, 400), (0, 0, 1000, 400))
    assert wide.win == (144, 0, 711, 400)


def test_failures_keep_boxes():
    e = RuntimeError("x"); e.code = "model_not_found"; fake(e)
    r = C.ClipLanes((640, 360), (0, 0, 640, 360)); img = frame(640, 360)
    assert r.look(img) is None and r.about()["error"] == "model_not_found" and r.look(img) is None
    fake(); up = C.ClipLanes((360, 640), (0, 0, 360, 640))
    assert up.look(frame(360, 640)) is None and up.about()["error"] == "landscape_only"
    fake(on=False); off = C.ClipLanes((640, 360), (0, 0, 640, 360))
    assert off.look(img) is None and off.about() is None                             # lanes off: exactly as before


for n, f in list(globals().items()):
    if n.startswith("test_"): f()
print("test_clip_lanes: ok")
