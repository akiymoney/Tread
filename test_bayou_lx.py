"""bayou_lx tests with a fake model, so CI needs no weights and no network."""
import os
import cv2
import numpy as np
import bayou_lx as L


def fake(draw):
    """Replace the model with a drawing on the road part of the frame."""
    def mask(bgr):
        assert bgr.shape == (360, 640, 3), bgr.shape
        m = np.zeros((360, 640), np.uint8); draw(m); return m[L.TOP:]
    L._mask = mask


def two(m):
    cv2.line(m, (150, 359), (300, 220), 2, 5); cv2.line(m, (500, 359), (340, 220), 1, 5)


REAL = L._mask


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


def test_crosswalk_is_never_a_lane():
    def d(m): two(m); cv2.rectangle(m, (210, 325), (430, 350), 3, -1)
    fake(d); r = L.detect_lanes(np.zeros((360, 640, 3), np.uint8)); assert len(r["lanes"]) == 2, r
    fake(lambda m: cv2.rectangle(m, (100, 300), (500, 350), 3, -1)); assert L.detect_lanes(np.zeros((360, 640, 3), np.uint8))["lanes"] == []


def test_names_the_model():
    fake(two); assert L.detect_lanes(np.zeros((360, 640, 3), np.uint8))["engine"] == L.MODEL == "BaYou Lx v3"


def test_4x3_maps_back():
    fake(two); r = L.detect_lanes(np.zeros((480, 640, 3), np.uint8))
    assert abs(max(p[1] for l in r["lanes"] for p in l["points"]) - (60 + 359) / 480) < .01


def test_portrait_says_so():
    r = L.detect_lanes(np.zeros((640, 360, 3), np.uint8)); assert r["lanes"] == [] and r["lane_error"] == "landscape_only"


def test_missing_or_wrong_weights_raise():
    L._mask = REAL; L._session = None; bad = "/tmp/not_the_model.onnx"
    open(bad, "wb").write(b"x"); L._failed_at = None
    os.environ["LX_MODEL_PATH"] = bad
    try: L.detect_lanes(np.zeros((360, 640, 3), np.uint8)); raise SystemExit("should have raised")
    except Exception as e: assert "match" in str(e) or "onnxruntime" in str(e), e
    finally: os.environ.pop("LX_MODEL_PATH")


def test_link_and_reasons():
    import io, urllib.error, urllib.request
    os.environ["LX_MODEL_PATH"] = p = "/tmp/lx_test_none.onnx"
    if os.path.exists(p): os.remove(p)
    os.environ["LX_MODEL_URL"] = "https://pub-x.r2.dev"; assert L._link() == "https://pub-x.r2.dev/bayou-lx-lanes-v3.onnx"
    os.environ["LX_MODEL_URL"] = "https://pub-x.r2.dev/a/b.onnx"; assert L._link().endswith("/a/b.onnx")
    os.environ["LX_MODEL_URL"] = "https://pub-x.r2.dev/bayou-lx-lanes-v2.onnx"; assert L._link() == "https://pub-x.r2.dev/bayou-lx-lanes-v3.onnx", "an old link finds the new file"
    try: import onnxruntime  # noqa: F401
    except ImportError: import sys, types; sys.modules["onnxruntime"] = types.ModuleType("onnxruntime")
    real = urllib.request.urlopen

    def http(c):
        def f(*a, **k): raise urllib.error.HTTPError("u", c, "x", {}, None)
        return f
    try:
        for fn, want in ((http(404), "model_not_found"), (http(403), "model_blocked"), (lambda *a, **k: io.BytesIO(b"hi"), "model_wrong_file")):
            urllib.request.urlopen = fn; L._mask = REAL; L._session = None; L._failed_at = None
            for _ in range(2):                      # the reason stays the same while it waits to retry
                try: L.detect_lanes(np.zeros((360, 640, 3), np.uint8)); raise SystemExit("should have raised")
                except L.ModelError as e: assert e.code == want and e.engine == "BaYou Lx", (e.code, want)
            assert not os.path.exists(p), "a wrong download is not kept"
    finally:
        urllib.request.urlopen = real; os.environ.pop("LX_MODEL_PATH"); os.environ.pop("LX_MODEL_URL")


def test_falls_back_to_the_version_before():
    import hashlib, io, urllib.error, urllib.request
    old, real, asked = L.VERSIONS, urllib.request.urlopen, []
    L.VERSIONS = [("new", "new-t.onnx", "0" * 64), ("before", "before-t.onnx", hashlib.sha256(b"before").hexdigest())]
    os.environ.pop("LX_MODEL_PATH", None); os.environ["LX_MODEL_URL"] = "https://pub-x.r2.dev/before-t.onnx"

    def f(req, **k):
        asked.append(req.full_url)
        if "new-t" in req.full_url: raise urllib.error.HTTPError("u", 404, "x", {}, None)
        return io.BytesIO(b"before")
    try:
        urllib.request.urlopen = f; assert L._get() == ("/tmp/before-t.onnx", "before"); assert asked == ["https://pub-x.r2.dev/new-t.onnx", "https://pub-x.r2.dev/before-t.onnx"], asked
    finally:
        L.VERSIONS, urllib.request.urlopen = old, real; os.environ.pop("LX_MODEL_URL"); os.path.exists("/tmp/before-t.onnx") and os.remove("/tmp/before-t.onnx")


def test_switch():
    os.environ.pop("LANES_ENGINE", None); assert not L.enabled()
    os.environ["LANES_ENGINE"] = "bayou-lx"; assert L.enabled(); os.environ.pop("LANES_ENGINE")


def test_running_names_are_never_kept_by_hand():
    import gc, glob
    class M:
        bad = False
        def run(self, *a):
            if self.bad: raise RuntimeError("broken")
            return 1
    gc.collect(); assert L.running() == [], "nothing open, nothing listed"
    lx = L.Running(M(), "BaYou Lx v3"); assert L.running() == [], "open but has not answered yet"
    lx.run(); assert L.running() == ["BaYou-Lx-V3"], "only Lx"
    m = M(); cx = L.Running(m, "BaYou Cx V2"); cx.run(); assert L.running() == ["BaYou-Lx-V3", "BaYou-Cx-V2"], "both, the version that really loaded"
    new = L.Running(M(), "BaYou Vx V4"); new.run(); assert L.running()[-1] == "BaYou-Vx-V4", "a model nobody told the page about"
    m.bad = True
    try: cx.run(); assert False
    except RuntimeError: pass
    assert L.running() == ["BaYou-Lx-V3", "BaYou-Vx-V4"], "a failing model is not listed"
    del lx, cx, new; gc.collect(); assert L.running() == [], "gone means gone"
    here = os.path.dirname(os.path.abspath(__file__))
    for f in glob.glob(os.path.join(here, "*.py")):
        if os.path.basename(f) != "bayou_lx.py" and not os.path.basename(f).startswith("test_"):
            assert "InferenceSession" not in open(f, encoding="utf-8").read(), f + " opens a model by another door, the page would miss it"


if __name__ == "__main__":
    for n, f in list(globals().items()):
        if n.startswith("test_"): f(); print("ok", n)
