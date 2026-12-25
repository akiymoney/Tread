"""Best-fit lane trapezoid (experimental), behind LANES_ENABLED.

From the offline trial (37 highway frames): zone x [0.27,0.73] at the
bottom edge, top point in the middle box, shared curve bend, score =
paint coverage under both sides. Same frame only: no holding, smoothing,
memory or inferred lines. A side under the coverage threshold is not
drawn. Added rule: left bottom must be left of x=0.5 and right bottom
right of it, otherwise draw nothing. Guide is phone-side reference only.
Points: [x, y, observed] normalized; observed=1 solid, 0 fitted gap.
"""
import logging, os, time
import cv2
import numpy as np

CFG = dict(zone_left=0.27, zone_right=0.73, top_x_min=1/3, top_x_max=2/3,
           top_y=0.55, score_y_min=0.62, score_y_max=1.0,
           width_min=0.30, width_max=0.46, curve_max=0.03,
           paint_tol_px=4, min_side_coverage=0.18, balance_weight=0.5)
RULE_OF_THIRDS_GUIDE = ((1/3, 1.0), (2/3, 1.0), (0.5, 0.5))
log = logging.getLogger(__name__)

def lanes_enabled():
    return os.environ.get("LANES_ENABLED", "").strip().lower() in ("1", "true", "yes", "on")

def _paint_mask(img, boxes):
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    blur = cv2.GaussianBlur(gray, (0, 0), 9)
    contrast = cv2.subtract(gray, blur)
    white = cv2.bitwise_and(cv2.inRange(hsv, np.array([0, 0, 138]), np.array([180, 85, 255])),
                            cv2.inRange(contrast, 14, 255))
    yellow = cv2.bitwise_and(cv2.inRange(hsv, np.array([12, 70, 90]), np.array([38, 255, 255])),
                             cv2.inRange(contrast, 10, 255))
    mask = cv2.bitwise_or(white, yellow)
    H, W = img.shape[:2]
    for b in boxes or []:
        try:
            x0 = int(max(0, b['x'] - 0.15 * b['w']) * W); x1 = int(min(1, b['x'] + 1.15 * b['w']) * W)
            y0 = int(max(0, b['y'] - 0.15 * b['h']) * H); y1 = int(min(1, b['y'] + 1.15 * b['h']) * H)
            mask[y0:y1, x0:x1] = 0
        except Exception:
            continue
    return mask

def _side_x(bottom, top_x, curve, ys):
    t = (1.0 - ys) / (1.0 - CFG['top_y'])
    return bottom + (top_x - bottom) * t + curve * np.sin(np.pi * np.clip(t, 0, 1))

def _search(score_img, ys):
    H, W = score_img.shape
    y_px = np.clip((ys * H).astype(int), 0, H - 1)
    def evaluate(Lb, Rb, Tx, Cv):
        xl = _side_x(Lb[:, None], Tx[:, None], Cv[:, None], ys[None, :])
        xr = _side_x(Rb[:, None], Tx[:, None], Cv[:, None], ys[None, :])
        cov_l = score_img[y_px[None, :], np.clip((xl * W).astype(int), 0, W - 1)].mean(axis=1)
        cov_r = score_img[y_px[None, :], np.clip((xr * W).astype(int), 0, W - 1)].mean(axis=1)
        return cov_l + cov_r + CFG['balance_weight'] * np.minimum(cov_l, cov_r), cov_l, cov_r
    def grid(lbs, rbs, txs, cvs):
        cand = [(lb, rb) for lb in lbs for rb in rbs
                if CFG['width_min'] <= rb - lb <= CFG['width_max'] and lb < 0.5 < rb]
        if not cand:
            return None
        cand = np.array(cand); best = None
        for tx in txs:
            for cv in cvs:
                s, cl, cr = evaluate(cand[:, 0], cand[:, 1],
                                     np.full(len(cand), tx), np.full(len(cand), cv))
                i = int(np.argmax(s))
                if best is None or s[i] > best['score']:
                    best = dict(lb=float(cand[i, 0]), rb=float(cand[i, 1]), tx=float(tx),
                                curve=float(cv), score=float(s[i]),
                                cov_l=float(cl[i]), cov_r=float(cr[i]))
        return best
    lbs = np.arange(CFG['zone_left'], CFG['zone_right'] + 1e-9, 0.01)
    best = grid(lbs, lbs, np.arange(CFG['top_x_min'], CFG['top_x_max'] + 1e-9, 0.02),
                np.linspace(-CFG['curve_max'], CFG['curve_max'], 5))
    if best is None:
        return None
    for step_b, step_t, step_c in [(0.0025, 0.005, 0.01), (0.0008, 0.0016, 0.003)]:
        refined = grid(
            np.unique(np.clip(np.arange(best['lb'] - 4*step_b, best['lb'] + 4*step_b + 1e-9, step_b), CFG['zone_left'], CFG['zone_right'])),
            np.unique(np.clip(np.arange(best['rb'] - 4*step_b, best['rb'] + 4*step_b + 1e-9, step_b), CFG['zone_left'], CFG['zone_right'])),
            np.unique(np.clip(np.arange(best['tx'] - 4*step_t, best['tx'] + 4*step_t + 1e-9, step_t), CFG['top_x_min'], CFG['top_x_max'])),
            np.unique(np.clip(np.arange(best['curve'] - 3*step_c, best['curve'] + 3*step_c + 1e-9, step_c), -CFG['curve_max'], CFG['curve_max'])))
        if refined and refined['score'] >= best['score']:
            best = refined
    return best

def detect_lanes(img, boxes=None):
    """Returns {lanes, lane_ms} or raises; caller isolates failure."""
    t0 = time.monotonic()
    H, W = img.shape[:2]
    mask = _paint_mask(img, boxes)
    tol = CFG['paint_tol_px']
    dil = cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_RECT, (2*tol + 1, 1))) // 255
    ys = np.arange(CFG['score_y_min'], CFG['score_y_max'] + 1e-9, 0.01)
    best = _search(dil, ys)
    lanes = []
    if best and best['lb'] < 0.5 < best['rb']:
        y_px = np.clip((ys * H).astype(int), 0, H - 1)
        for side, key, cov in [('left', 'lb', best['cov_l']), ('right', 'rb', best['cov_r'])]:
            if cov < CFG['min_side_coverage']:
                continue
            xs = _side_x(best[key], best['tx'], best['curve'], ys)
            rows = dil[y_px, np.clip((xs * W).astype(int), 0, W - 1)].astype(bool)
            lanes.append({"side": side, "coverage": round(float(cov), 3),
                          "bottom_x": round(float(best[key]), 3),
                          "points": [[round(float(x), 4), round(float(y), 4), int(o)]
                                     for x, y, o in zip(xs, ys, rows)]})
    return {"lanes": lanes, "lane_ms": round((time.monotonic() - t0) * 1000, 1),
            "experimental": True}
