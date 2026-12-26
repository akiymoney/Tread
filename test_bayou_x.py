"""BaYou-X on the server, with fake models: no weights, no network."""
import re
import cv2
import numpy as np
import bayou_cx, bayou_lx, bayou_x


class Fake:
    """One vehicle in the middle, and a weaker double of it right beside."""
    def run(self, _, feed):
        assert feed["x"].shape == (1, 3, 288, 640) and feed["x"].dtype == np.float32
        o = np.zeros((1, 6, 72, 160), np.float32); o[0, 0] = -9; o[0, 1:5] = np.log(5); o[0, 0, 30, 80] = 3; o[0, 0, 30, 82] = 2
        return [o]


def test_cx_reads_one_box():
    bayou_cx._session = Fake(); b = bayou_cx.detect(np.zeros((360, 640, 3), np.uint8))
    assert len(b) == 1 and abs(b[0]["w"] - 40 / 640) < 1e-3 and abs(b[0]["y"] - (25.5 * 4 + 72) / 360) < 1e-3, b


def test_each_version_has_its_own_sureness():
    class Half(Fake):
        def run(self, _, feed): o = super().run(_, feed)[0]; o[0, 0, 30, 80:83] = -9; o[0, 0, 30, 80] = 0.1; return [o]      # 52 percent sure
    keep = bayou_cx.MODEL, bayou_cx._session; bayou_cx._session = Half(); im = np.zeros((360, 640, 3), np.uint8)
    try:
        bayou_cx.MODEL = "BaYou Cx V3"; assert bayou_cx.detect(im) == []
        bayou_cx.MODEL = "BaYou Cx V2"; assert len(bayou_cx.detect(im)) == 1
    finally: bayou_cx.MODEL, bayou_cx._session = keep


def test_look():
    bayou_lx._mask = lambda im: np.zeros((192, 640), np.uint8)
    r = bayou_x.look(cv2.imencode(".jpg", np.zeros((360, 640, 3), np.uint8))[1].tobytes())
    assert r["lanes"] == [] and "boxes" not in r
    for bad in (b"no picture", cv2.imencode(".jpg", np.zeros((90, 90, 3), np.uint8))[1].tobytes()):
        try: bayou_x.look(bad); assert False
        except ValueError: pass


def test_page_is_whole_and_keeps_secrets():
    p = bayou_x.page()
    assert "<!--SCRIPTS-->" not in p and all(n in p for n in ("TreadCorridor", "BXDriver", "BXEyes", "BXDraw"))
    assert not re.search(r"r2\.dev|r2\.cloudflarestorage|\.onnx['\"]", p), "no model link on a public page"


if __name__ == "__main__":
    for n, f in list(globals().items()):
        if n.startswith("test_"): f(); print("ok", n)
