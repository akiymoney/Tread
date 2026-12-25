"""YOLO-seg lane markings + rebuild segments, behind LANE_MODEL_ENABLED.

Model: models/best.onnx from github.com/remalanon/Jadiktus-Lane-Detection
at commit 54de6a2, sha256-verified in Dockerfile, fetched at image build,
never at runtime. That repo has no license file we could find, so rights
are unconfirmed; do not ship commercially without resolving them. Run with
onnxruntime as in lane_segments_prototype.py: 640 letterbox, padding
removed from masks, confidence 0.25, NMS 0.5.

Rebuild (from lane_segments_prototype.py): keep mask pixels only inside
the trapezoid (middle/lower centre of the 3x3 grid, widening LANE_ROI_SIDE of a
cell into the side cells at the bottom (default 0.40)), nearest fitted line each side,
short segments following detected paint so curves bend. Solid green only
where paint was detected this frame (point observed=1); gaps, extensions,
held (<=2 frames) and inferred (other side + last width) are dashed amber
(observed=0, kind says why). Held/inferred are never "seen" and nothing
here feeds Trae. Memory clears after a >=3s gap.
"""
import logging, os, time
import cv2
import numpy as np

log = logging.getLogger(__name__)
MODEL_NAME = "remalanon/Jadiktus-Lane-Detection@54de6a2:models/best.onnx"
WEIGHTS = os.environ.get("LANE_MODEL_WEIGHTS", "/app/models/best.onnx")
# Lane-line classes only; road-sign-line (pavement symbols/text) is dropped.
LANE_CLASSES = {"divider-line", "dotted-line", "double-line", "solid-line"}
_model = None

def lane_model_enabled():
    return os.environ.get("LANE_MODEL_ENABLED", "").strip().lower() in ("1", "true", "yes", "on")

def roi_side():
    """Trapezoid reach into side cells, fraction of a cell (LANE_ROI_SIDE)."""
    try:
        return float(os.environ.get("LANE_ROI_SIDE", "0.40"))
    except ValueError:
        log.warning("bad LANE_ROI_SIDE, using 0.40")
        return 0.40

def _roi(h, w):
    side = roi_side()
    z = np.zeros((h, w), np.uint8)
    pts = np.array([[w/3, h/3], [2*w/3, h/3],
                    [w*(2/3+side/3), h], [w*(1/3-side/3), h]], np.int32)
    cv2.fillPoly(z, [pts], 1)
    return z.astype(bool)

class RebuildState:
    """Per-connection memory: last seen line per side + last lane width."""
    def __init__(self):
        self.mem = {}; self.width = None; self.idx = -1; self.last_t = None

    def reset(self):
        self.mem = {}; self.width = None

    def rebuild(self, masks, shape, t_capture_ms=None):
        """masks: iterable of bool arrays at frame shape. Returns lanes list."""
        if t_capture_ms is not None and self.last_t is not None \
                and t_capture_ms - self.last_t >= 3000:
            self.reset()
        if t_capture_ms is not None:
            self.last_t = t_capture_ms
        self.idx += 1
        h, w = shape[:2]
        roi = _roi(h, w)
        cand = {"left": [], "right": []}
        for m in masks:
            ys, xs = np.nonzero(np.asarray(m, dtype=bool) & roi)
            if len(ys) < 25 or np.ptp(ys) < 12:
                continue
            a, b = np.polyfit(ys/h, xs/w, 1)
            x = a*.8 + b
            side = "left" if x < .5 else "right"
            if (side == "left" and a > -0.05) or (side == "right" and a < 0.05):
                continue
            cand[side].append((abs(x-.5), -len(ys), a, b, ys/h, xs/w))
        got = {k: min(v) for k, v in cand.items() if v}
        if len(got) == 2:
            wd = (got["right"][2] + got["right"][3]) - (got["left"][2] + got["left"][3])
            if .25 < wd < .85:
                self.width = wd
        lanes = []
        for side in ("left", "right"):
            other = "right" if side == "left" else "left"
            if side in got:
                _, _, a, b, Y, X = got[side]
                # segments from all candidate paint near the chosen line
                Y = np.concatenate([c[4] for c in cand[side]])
                X = np.concatenate([c[5] for c in cand[side]])
                near = np.abs(X - (a*Y + b)) < .05
                Y, X = Y[near], X[near]
                pts = []
                edges = np.arange(Y.min(), Y.max() + .04, .04)
                for lo, hi in zip(edges[:-1], edges[1:]):
                    q = (Y >= lo) & (Y < hi)
                    if q.sum() >= 6:
                        pts.append((float(np.median(Y[q])), float(np.median(X[q]))))
                if len(pts) < 2:
                    pts = [(0.55, a*.55+b), (1.0, a+b)]
                    points = [[round(x,4), round(y,4), 0] for y, x in pts]
                else:
                    points = _segment_points(pts, a)
                self.mem[side] = ((a, b), self.idx)
                lanes.append({"side": side, "kind": "seen", "points": points})
            elif side in self.mem and self.idx - self.mem[side][1] <= 2:
                a, b = self.mem[side][0]
                lanes.append({"side": side, "kind": "held",
                              "points": _line_points(a, b)})
            elif other in got and self.width:
                a, b = got[other][2], got[other][3]
                top = a*.45 + b
                bot = a + b + (self.width if side == "right" else -self.width)
                na = (bot - top) / .55
                lanes.append({"side": side, "kind": "inferred",
                              "points": _line_points(na, bot - na)})
        return lanes

def _line_points(a, b):
    return [[round(float(a*y+b),4), round(float(y),4), 0]
            for y in np.linspace(.55, 1, 19)]

def _segment_points(pts, fallback_a):
    """Observed segment points; gaps/extensions inserted observed=0."""
    P = np.array(pts)  # (y, x)
    out = []
    # extension up to y=.55 (amber)
    nb = P[:4]
    sl = np.polyfit(nb[:,0], nb[:,1], 1)[0] if np.ptp(nb[:,0]) > .08 else fallback_a
    if P[0][0] > .57:
        out.append([round(float(P[0][1] + sl*(.55-P[0][0])),4), 0.55, 0])
    for i, (y, x) in enumerate(P):
        if i and y - P[i-1][0] > .06:  # dash gap: amber midpoint
            out.append([round(float((x+P[i-1][1])/2),4),
                        round(float((y+P[i-1][0])/2),4), 0])
        out.append([round(float(x),4), round(float(y),4), 1])
    nb = P[-4:]
    sl = np.polyfit(nb[:,0], nb[:,1], 1)[0] if np.ptp(nb[:,0]) > .08 else fallback_a
    if P[-1][0] < .98:
        out.append([round(float(P[-1][1] + sl*(1.0-P[-1][0])),4), 1.0, 0])
    return out

_states = {}

def _load():
    global _model
    if _model is None:
        import ast
        import onnxruntime as ort
        sess = ort.InferenceSession(WEIGHTS, providers=["CPUExecutionProvider"])
        names = ast.literal_eval(sess.get_modelmeta().custom_metadata_map["names"])
        if isinstance(names, dict):
            names = [names[k] for k in sorted(names)]
        keep = [i for i, n in enumerate(names) if n in LANE_CLASSES]
        dropped = [n for n in names if n not in LANE_CLASSES]
        print(f"lane model classes: {names} kept={keep} "
              f"({[names[i] for i in keep]}) dropped={dropped}", flush=True)
        log.info("lane model classes %s kept %s dropped %s", names, keep, dropped)
        _model = (sess, len(names), set(keep))
    return _model

def _masks(img):
    """Prototype inference: 640 letterbox, conf 0.25, NMS 0.5, unpad masks."""
    sess, nc, keep_cls = _load()
    h, w = img.shape[:2]
    scale = min(640 / w, 640 / h)
    nw, nh = round(w * scale), round(h * scale)
    canvas = np.full((640, 640, 3), 114, np.uint8)
    top, left = (640 - nh) // 2, (640 - nw) // 2
    canvas[top:top+nh, left:left+nw] = cv2.resize(img, (nw, nh))
    x = canvas[:, :, ::-1].transpose(2, 0, 1)[None].astype(np.float32) / 255
    p, proto = sess.run(None, {sess.get_inputs()[0].name: x})
    p = p[0].T
    sc = p[:, 4:4+nc]; conf = sc.max(1); cls = sc.argmax(1)
    keep = (conf > 0.25) & np.isin(cls, list(keep_cls))
    p, conf = p[keep], conf[keep]
    bx = [[r[0]-r[2]/2, r[1]-r[3]/2, r[2], r[3]] for r in p]
    idx = np.array(cv2.dnn.NMSBoxes(bx, conf.tolist(), 0.25, 0.5)).flatten() if len(p) else []
    masks = []
    for j in idx:
        m = 1 / (1 + np.exp(-(p[j, 4+nc:] @ proto[0].reshape(32, -1)))).reshape(160, 160)
        m = cv2.resize(m.astype(np.float32), (640, 640)) > 0.5
        x0, y0, bw, bh = [int(v) for v in bx[j]]
        crop = np.zeros_like(m)
        crop[max(0, y0):y0+bh, max(0, x0):x0+bw] = True
        m = (m & crop)[top:top+nh, left:left+nw]
        masks.append(cv2.resize(m.astype(np.uint8), (w, h)) > 0)
    return masks

def detect_lane_model(img, conn_id=0, t_capture_ms=None):
    """Returns {lanes, lane_ms, model, experimental} or raises; caller isolates."""
    t0 = time.monotonic()
    masks = _masks(img)
    state = _states.setdefault(conn_id, RebuildState())
    lanes = state.rebuild(masks, img.shape, t_capture_ms)
    return {"lanes": lanes, "lane_ms": round((time.monotonic()-t0)*1000, 1),
            "model": MODEL_NAME, "experimental": True}

def forget(conn_id):
    _states.pop(conn_id, None)
