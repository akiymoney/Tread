"""BaYou Cx: Tread's own vehicle model. One question: where is every vehicle? Cars, trucks, buses, trailers, motorcycles.

It draws every box in Tread: live, clips, and what Trae hears about vehicles. It does not know people.

Same file rules as bayou_lx.py: the model is fetched once from the storage next to the lane model (CX_MODEL_PATH wins if
that file exists), and its sha256 must match. Newest first, so a better one goes on top when it has passed its exam, and
the one before it is used if the newest is not in the storage yet.
"""
import os
import threading
import time
import cv2
import numpy as np
import bayou_lx

VERSIONS = [
    ("BaYou Cx V3", "BaYou-Cx-V3.onnx", "473713e947990ec06f72f5c00906355ce5566e56c53f37672e91aeb54b29fc14"),
    ("BaYou Cx V2", "BaYou-Cx-V2.onnx", "36dafaebe2f4020629afbef22434494471e96f55876a766860a400c75ec39d18"),
    ("BaYou Cx V1", "BaYou-Cx-V1.onnx", "e5733b312c16f61f59bf855b00f2f4e24e353f147665c34e13005a640665175e"),
]
SURE = {"BaYou Cx V3": 0.55}             # how sure a version must be to draw a box, chosen on its practice photos. 0.5 for the others
W, H, TOP, GRID = 640, 360, 72, 4        # the model sees rows 72 to 360 and answers on a grid of 4 dots
MODEL = VERSIONS[0][0]                   # the version that is really running, set when it loads
RETRY_S = 60                             # after a failed load, wait before trying again
_lock = threading.Lock()                 # one load, one look at a time
_session = None
_failed = None                           # (when, the error) of the last failed load


def file():
    """(path, name) of the newest vehicle model we can reach. Raises bayou_lx.ModelError."""
    return bayou_lx.find(VERSIONS, os.environ.get("CX_MODEL_PATH"))


def warm():
    """Fetch and load the model before the first drive. Same rules as a live look."""
    detect(np.zeros((H, W, 3), np.uint8))


def _load():
    global _session, _failed, MODEL
    if _session is None:
        if _failed and time.monotonic() - _failed[0] < RETRY_S:
            raise _failed[1]
        try:
            path, name = file()
            _session, MODEL, _failed = bayou_lx.session(path, name), name, None
        except Exception as e:
            _failed = (time.monotonic(), e)
            raise
    return _session


def look(img, least=None):
    """One upright BGR frame of any size -> vehicle boxes as shares of that frame. Looks at its centre 16:9 window, the same one the lanes use."""
    h, w = img.shape[:2]
    cw, ch = min(w, round(h * 16 / 9)), min(h, round(w * 9 / 16))
    x0, y0 = (w - cw) // 2, (h - ch) // 2
    view = cv2.resize(img[y0:y0 + ch, x0:x0 + cw], (W, H), interpolation=cv2.INTER_AREA)
    return [{**b, "x": round((x0 + b["x"] * cw) / w, 4), "y": round((y0 + b["y"] * ch) / h, 4),
             "w": round(b["w"] * cw / w, 4), "h": round(b["h"] * ch / h, 4)} for b in detect(view, least)]


def detect(bgr, least=None):
    """One 640x360 frame -> vehicle boxes as shares of the picture, surest first. least: how sure, or the running version's own."""
    x = (bgr[TOP:, :, ::-1].astype(np.float32) / 255 - bayou_lx._MEAN) / bayou_lx._STD
    with _lock:
        o = _load().run(None, {"x": np.ascontiguousarray(x.transpose(2, 0, 1))[None]})[0][0]
        least = SURE.get(MODEL, 0.5) if least is None else least
    p = 1 / (1 + np.exp(-o[0]))
    j, i = np.nonzero((p >= cv2.dilate(p, np.ones((3, 3), np.uint8))) & (p >= least))
    d = np.exp(np.clip(o[1:5, j, i], -4, 6)); cx, cy = i + 0.5, j + 0.5
    b = np.stack([((cx - d[0]) * GRID).clip(0, W), ((cy - d[1]) * GRID + TOP).clip(0, H), ((cx + d[2]) * GRID).clip(0, W), ((cy + d[3]) * GRID + TOP).clip(0, H), p[j, i]], 1)
    out = []
    for q in b[np.argsort(-b[:, 4])]:
        if all(_same(q, r) < 0.5 for r in out):
            out.append(q)
    return [{"kind": "vehicle", "x": round(float(q[0] / W), 4), "y": round(float(q[1] / H), 4), "w": round(float((q[2] - q[0]) / W), 4),
             "h": round(float((q[3] - q[1]) / H), 4), "score": round(float(q[4]), 3)} for q in out]


def _same(a, b):
    i = max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1]))
    return i / max((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i, 1e-6)
