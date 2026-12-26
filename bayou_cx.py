"""BaYou Cx: Tread's own vehicle model. For now only BaYou-X, the toy world on /admin, uses it. Nothing here feeds Trae.

Same file rules as bayou_lx.py: the model is fetched once from the storage next to the lane model (CX_MODEL_PATH wins if
that file exists), and its sha256 must match. Newest first, so a better one goes on top when it has passed its exam.
"""
import os
import threading
import cv2
import numpy as np
import bayou_lx

VERSIONS = [
    ("BaYou Cx V2", "BaYou-Cx-V2.onnx", "36dafaebe2f4020629afbef22434494471e96f55876a766860a400c75ec39d18"),
    ("BaYou Cx V1", "BaYou-Cx-V1.onnx", "e5733b312c16f61f59bf855b00f2f4e24e353f147665c34e13005a640665175e"),
]
W, H, TOP, GRID = 640, 360, 72, 4        # the model sees rows 72 to 360 and answers on a grid of 4 dots
_lock = threading.Lock()
_session = None


def file():
    """(path, name) of the newest vehicle model we can reach. Raises bayou_lx.ModelError."""
    return bayou_lx.find(VERSIONS, os.environ.get("CX_MODEL_PATH"))


def detect(bgr, least=0.5):
    """One 640x360 frame -> vehicle boxes as shares of the picture, surest first."""
    global _session
    x = (bgr[TOP:, :, ::-1].astype(np.float32) / 255 - bayou_lx._MEAN) / bayou_lx._STD
    with _lock:
        if _session is None:
            _session = bayou_lx.session(file()[0])
        o = _session.run(None, {"x": np.ascontiguousarray(x.transpose(2, 0, 1))[None]})[0][0]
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
