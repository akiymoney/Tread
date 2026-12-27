"""BaYou-X on the server, with fake models: no weights, no network."""
import re
import cv2
import numpy as np
import bayou_light, bayou_x


def test_look():
    bayou_light._raw = lambda im: (np.zeros((6, 72, 160), np.float32), np.stack([np.ones((144, 320), np.float32)] + [np.zeros((144, 320), np.float32)] * 3))
    r = bayou_x.look(cv2.imencode(".jpg", np.zeros((360, 640, 3), np.uint8))[1].tobytes())
    assert r["lanes"] == [] and "boxes" not in r
    for bad in (b"no picture", cv2.imencode(".jpg", np.zeros((90, 90, 3), np.uint8))[1].tobytes()):
        try: bayou_x.look(bad); assert False
        except ValueError: pass


def test_page_is_whole_and_keeps_secrets():
    p = bayou_x.page()
    assert "<!--SCRIPTS-->" not in p and all(n in p for n in ("TreadCorridor", "BXDriver", "BXEyes", "TreadLight", "BXDraw"))
    assert not re.search(r"r2\.dev|r2\.cloudflarestorage|\.onnx['\"]", p), "no model link on a public page"


if __name__ == "__main__":
    for n, f in list(globals().items()):
        if n.startswith("test_"): f(); print("ok", n)
