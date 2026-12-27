"""bayou_light tests with a fake model, so CI needs no weights and no network."""
import os
import cv2
import numpy as np
import bayou_light as L


def fake(draw, cars=None):
    """Replace the model with a drawing of the paint at half size, the way it answers."""
    def raw(bgr):
        assert bgr.shape == (360, 640, 3), bgr.shape
        fake.looks += 1
        m = np.zeros((360, 640), np.uint8); draw(m); m = m[L.TOP:]
        road = np.stack([cv2.resize((m == k).astype(np.float32), (320, 144), interpolation=cv2.INTER_AREA) for k in range(3)] + [np.zeros((144, 320), np.float32)])
        road[0] -= .2
        c = np.zeros((6, 72, 160), np.float32); c[0] = -9
        if cars: cars(c)
        return c, road
    L._raw = raw; L._seen.clear(); fake.looks = 0


def two(m):
    cv2.line(m, (150, 359), (300, 220), 2, 5); cv2.line(m, (500, 359), (340, 220), 1, 5)


REAL = L._raw


def test_two_lines_format():
    fake(two); r = L.detect_lanes(np.zeros((360, 640, 3), np.uint8), [])
    assert [(l["side"], l["color"]) for l in sorted(r["lanes"], key=lambda l: l["bottom_x"])] == [("left", "yellow"), ("right", "white")], r
    for l in r["lanes"]:
        assert len(l["points"]) >= 2 and all(len(p) == 3 and p[2] == 1 and 0 <= p[0] <= 1 and 0 <= p[1] <= 1 for p in l["points"])
    left = min(r["lanes"], key=lambda l: l["bottom_x"])["points"]
    assert abs(left[0][0] - 150 / 640) < .02 and abs(left[-1][0] - 300 / 640) < .02, left


def test_dashes_are_not_joined():
    def d(m): cv2.line(m, (320, 350), (320, 310), 1, 5); cv2.line(m, (320, 270), (320, 240), 1, 5)
    fake(d); assert len(L.detect_lanes(np.zeros((360, 640, 3), np.uint8))["lanes"]) == 2


def test_empty_road_and_specks():
    fake(lambda m: cv2.circle(m, (300, 300), 2, 1, -1))
    r = L.detect_lanes(np.zeros((360, 640, 3), np.uint8)); assert r["lanes"] == [] and "lane_error" not in r


def one_car(c): c[1:5] = np.log(5); c[0, 30, 80] = 3; c[0, 30, 82] = 2      # and a weaker double right beside it


def test_one_look_gives_both():
    fake(two, one_car); im = np.full((720, 1280, 3), 9, np.uint8); b = L.look(im); r = L.detect_lanes(im, b)
    assert len(b) == 1 and len(r["lanes"]) == 2 and fake.looks == 1, "the same picture is looked at once"
    assert abs(b[0]["w"] - 40 / 640) < 1e-3 and abs(b[0]["y"] - (25.5 * 4 + 72) / 360) < 1e-3, b
    L.look(im + 1); assert fake.looks == 2, "a new picture is a new look"
    for k in range(9): L.look(im + k)
    assert len(L._seen) <= 5, "old answers are let go"


def test_how_sure():
    def half(c): one_car(c); c[0, 30, 82] = -9; c[0, 30, 80] = -.1     # 47.5 percent sure
    fake(two, half); im = np.zeros((360, 640, 3), np.uint8); assert len(L.look(im)) == 1 and L.look(im, .5) == []


def test_boxes_map_back_to_any_frame():
    for h, w, y in ((360, 640, 174 / 360), (480, 640, (60 + 174) / 480), (640, 360, None), (360, 960, 174 / 360)):
        fake(two, one_car); (b,) = L.look(np.zeros((h, w, 3), np.uint8)); cw = min(w, round(h * 16 / 9))
        assert abs(b["w"] - 40 / 640 * cw / w) < 2e-3 and (y is None or abs(b["y"] - y) < 2e-3), (h, w, b)


def test_names_the_model():
    fake(two); assert L.detect_lanes(np.zeros((360, 640, 3), np.uint8))["engine"] == L.MODEL == "BaYou Light V1"


def test_4x3_maps_back():
    fake(two); r = L.detect_lanes(np.zeros((480, 640, 3), np.uint8))
    assert abs(max(p[1] for l in r["lanes"] for p in l["points"]) - (60 + 359) / 480) < .01


def test_portrait_says_so():
    r = L.detect_lanes(np.zeros((640, 360, 3), np.uint8)); assert r["lanes"] == [] and r["lane_error"] == "landscape_only"


def test_missing_or_wrong_weights_raise():
    L._raw = REAL; L._seen.clear(); L._session = None; bad = "/tmp/not_the_model.onnx"
    open(bad, "wb").write(b"x"); L._failed_at = None
    os.environ["LIGHT_MODEL_PATH"] = bad
    try: L.detect_lanes(np.zeros((360, 640, 3), np.uint8)); raise SystemExit("should have raised")
    except Exception as e: assert "match" in str(e) or "onnxruntime" in str(e), e
    finally: os.environ.pop("LIGHT_MODEL_PATH")


def test_link_and_reasons():
    import io, urllib.error, urllib.request
    os.environ["LIGHT_MODEL_PATH"] = p = "/tmp/light_test_none.onnx"
    if os.path.exists(p): os.remove(p)
    os.environ["LX_MODEL_URL"] = "https://pub-x.r2.dev"; assert L._link() == "https://pub-x.r2.dev/BaYou-Light-V1.onnx"
    os.environ["LX_MODEL_URL"] = "https://pub-x.r2.dev/a/b.onnx"; assert L._link().endswith("/a/BaYou-Light-V1.onnx")
    os.environ["LX_MODEL_URL"] = "https://pub-x.r2.dev/bayou-lx-lanes-v2.onnx"; assert L._link() == "https://pub-x.r2.dev/BaYou-Light-V1.onnx", "the link already in Render finds the new file"
    try: import onnxruntime  # noqa: F401
    except ImportError: import sys, types; sys.modules["onnxruntime"] = types.ModuleType("onnxruntime")
    real = urllib.request.urlopen

    def http(c):
        def f(*a, **k): raise urllib.error.HTTPError("u", c, "x", {}, None)
        return f
    try:
        for fn, want in ((http(404), "model_not_found"), (http(403), "model_blocked"), (lambda *a, **k: io.BytesIO(b"hi"), "model_wrong_file")):
            urllib.request.urlopen = fn; L._raw = REAL; L._seen.clear(); L._session = None; L._failed_at = None
            for _ in range(2):                      # the reason stays the same while it waits to retry
                try: L.detect_lanes(np.zeros((360, 640, 3), np.uint8)); raise SystemExit("should have raised")
                except L.ModelError as e: assert e.code == want and e.engine == "BaYou-Light", (e.code, want)
            assert not os.path.exists(p), "a wrong download is not kept"
    finally:
        urllib.request.urlopen = real; os.environ.pop("LIGHT_MODEL_PATH"); os.environ.pop("LX_MODEL_URL")


def test_falls_back_to_the_version_before():
    import hashlib, io, urllib.error, urllib.request
    old, real, asked = L.VERSIONS, urllib.request.urlopen, []
    L.VERSIONS = [("new", "new-t.onnx", "0" * 64, .5), ("before", "before-t.onnx", hashlib.sha256(b"before").hexdigest(), .4)]
    os.environ.pop("LIGHT_MODEL_PATH", None); os.environ["LX_MODEL_URL"] = "https://pub-x.r2.dev/before-t.onnx"

    def f(req, **k):
        asked.append(req.full_url)
        if "new-t" in req.full_url: raise urllib.error.HTTPError("u", 404, "x", {}, None)
        return io.BytesIO(b"before")
    try:
        urllib.request.urlopen = f; assert L._get() == ("/tmp/before-t.onnx", "before"); assert asked == ["https://pub-x.r2.dev/new-t.onnx", "https://pub-x.r2.dev/before-t.onnx"], asked
    finally:
        L.VERSIONS, urllib.request.urlopen = old, real; os.environ.pop("LX_MODEL_URL"); os.path.exists("/tmp/before-t.onnx") and os.remove("/tmp/before-t.onnx")


def test_running_names_are_never_kept_by_hand():
    import gc, glob
    class M:
        bad = False
        def run(self, *a):
            if self.bad: raise RuntimeError("broken")
            return 1
    gc.collect(); assert L.running() == [], "nothing open, nothing listed"
    one = L.Running(M(), "BaYou Light V1"); assert L.running() == [], "open but has not answered yet"
    one.run(); assert L.running() == ["BaYou-Light-V1"], "only Light"
    m = M(); xx = L.Running(m, "BaYou Xx V2"); xx.run(); assert L.running() == ["BaYou-Light-V1", "BaYou-Xx-V2"], "both, the version that really loaded"
    new = L.Running(M(), "BaYou Vx V4"); new.run(); assert L.running()[-1] == "BaYou-Vx-V4", "a model nobody told the page about"
    m.bad = True
    try: xx.run(); assert False
    except RuntimeError: pass
    assert L.running() == ["BaYou-Light-V1", "BaYou-Vx-V4"], "a failing model is not listed"
    del one, xx, new; gc.collect(); assert L.running() == [], "gone means gone"
    here = os.path.dirname(os.path.abspath(__file__))
    for f in glob.glob(os.path.join(here, "*.py")):
        if os.path.basename(f) != "bayou_light.py" and not os.path.basename(f).startswith("test_"):
            assert not __import__("re").search(r"bayou_(lx|cx)\b|LANES_ENGINE|BaYou.?(Cx|Lx)\b", open(f, encoding="utf-8").read()), f + " still names a model that is gone"
            assert "InferenceSession" not in open(f, encoding="utf-8").read(), f + " opens a model by another door, the page would miss it"


if __name__ == "__main__":
    for n, f in list(globals().items()):
        if n.startswith("test_"): f(); print("ok", n)
