"""BaYou-X on the server, with fake models: no weights, no network."""
import os, re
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


def test_look():
    bayou_cx._session = Fake(); bayou_lx._mask = lambda im: np.zeros((192, 640), np.uint8)
    r = bayou_x.look(cv2.imencode(".jpg", np.zeros((360, 640, 3), np.uint8))[1].tobytes())
    assert r["lanes"] == [] and len(r["boxes"]) == 1 and r["cx_error"] is None
    for bad in (b"no picture", cv2.imencode(".jpg", np.zeros((90, 90, 3), np.uint8))[1].tobytes()):
        try: bayou_x.look(bad); assert False
        except ValueError: pass


def test_look_without_cx():
    keep, bayou_cx._session = bayou_cx._session, None
    bayou_lx._mask = lambda im: np.zeros((192, 640), np.uint8); os.environ.pop("LX_MODEL_URL", None); os.environ["CX_MODEL_PATH"] = ""
    r = bayou_x.look(cv2.imencode(".jpg", np.zeros((360, 640, 3), np.uint8))[1].tobytes()); bayou_cx._session = keep
    assert r["boxes"] is None and r["cx_error"] == "model_link_missing", r


def test_page_is_whole_and_keeps_secrets():
    p = bayou_x.page()
    assert "<!--SCRIPTS-->" not in p and all(n in p for n in ("TreadCorridor", "BXDriver", "BXEyes", "BXDraw"))
    assert not re.search(r"r2\.dev|r2\.cloudflarestorage|\.onnx['\"]", p), "no model link on a public page"


if __name__ == "__main__":
    for n, f in list(globals().items()):
        if n.startswith("test_"): f(); print("ok", n)
