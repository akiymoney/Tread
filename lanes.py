"""Lane-following path estimate from painted road markings.

Classic computer vision only (colour + thin-feature filter + line segments + a
curve fit). No model. It returns a corridor polygon, where it came from, and a
confidence. When the paint isn't trustworthy it returns an empty corridor so the
viewer falls back to the straight-ahead estimate and says so.

Honesty layer: `conf` is no longer just "how much paint was found". It is the paint
support scaled by how steadily BOTH lane lines have been seen over the last few frames.
When that is too low the tracker reports a fallback instead of drawing a corridor.
Specialist arbitration (2026-12-20): pattern-pair two-edge (yellow centre +
white edge, both independently supported, compatible geometry) wins first;
otherwise the existing white-line detector runs unchanged. Yellow is evidence
for a boundary only inside a compatible pair, never a line on its own.

Extra path fields (additive, the viewer may ignore them): support, stability, top, reason, side.

`side` says which lane line was actually SEEN, so the viewer never presents a computed edge as detected:
  "both"   both lane lines were found                      (source "lanes")
  "left"   only the left line was found, right is assumed   (source "one-line", or "held" from one)
  "right"  only the right line was found, left is assumed   (source "one-line", or "held" from one)
It is omitted for a fallback path, which has no corridor at all.
"""
import cv2
import numpy as np

Y_BOTTOM = 0.82        # where the hood starts, as a fraction of frame height
Y_SEARCH_TOP = 0.50    # highest row we look for paint
Y_HORIZON = 0.47       # assumed horizon row; used only to narrow a one-sided lane
Y_TOP_MAX = 0.68       # a path shorter than this is not worth drawing
MIN_CONF = 0.45
HOLD_FRAMES = 4        # frames to keep the last good path through a short gap
STABILITY_WINDOW = 6   # recent frames used to judge how steadily the lane lines are being seen
SOURCE_WEIGHT = {"lanes": 1.0, "one-line": 1.0, "held": 0.5}  # stability = seen steadily; one-line support is already capped, do not double-penalize
DETECT_YELLOW = False  # white-lined roads are the current scope; yellow paint is left out of the paint mask


def _poly(c, y):
    return c[0] + c[1] * y + c[2] * y * y


def _segments(img, boxes):
    """Candidate paint segments in pixel coordinates of the full frame."""
    h, w = img.shape[:2]
    y0, y1 = int(Y_SEARCH_TOP * h), int(Y_BOTTOM * h)
    roi = img[y0:y1]
    gray = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
    k = max(9, w // 40) | 1
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))
    thin_bright = cv2.threshold(cv2.morphologyEx(gray, cv2.MORPH_TOPHAT, kernel), 28, 255, cv2.THRESH_BINARY)[1]
    hsv = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)
    white = cv2.inRange(hsv, (0, 0, 120), (180, 70, 255))  # V>=120: real highway paint can read ~140 in shadow; 170 missed it entirely
    paint = white
    if DETECT_YELLOW:
        paint = cv2.bitwise_or(white, cv2.inRange(hsv, (12, 70, 100), (38, 255, 255)))
    mask = cv2.bitwise_and(paint, thin_bright)
    for (bx1, by1, bx2, by2) in boxes:  # ignore paint-like edges on detected vehicles
        a, b = int(bx1 * w) - 4, int(by1 * h) - y0 - 4
        c, d = int(bx2 * w) + 4, int(by2 * h) - y0 + 4
        mask[max(0, b):max(0, d), max(0, a):max(0, c)] = 0
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    edges = cv2.Canny(mask, 50, 150)
    lines = cv2.HoughLinesP(edges, 1, np.pi / 180, 18, minLineLength=int(w * 0.04), maxLineGap=int(w * 0.02))
    out = []
    if lines is not None:
        for x1, yy1, x2, yy2 in lines.reshape(-1, 4):
            out.append((float(x1), float(yy1 + y0), float(x2), float(yy2 + y0)))
    return out


def _yellow_segments(img, boxes):
    """Yellow paint segments, same extraction as white but yellow mask."""
    h, w = img.shape[:2]
    y0, y1 = int(Y_SEARCH_TOP * h), int(Y_BOTTOM * h)
    roi = img[y0:y1]
    gray = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
    k = max(9, w // 40) | 1
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))
    thin = cv2.threshold(cv2.morphologyEx(gray, cv2.MORPH_TOPHAT, kernel), 28, 255, cv2.THRESH_BINARY)[1]
    hsv = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)
    paint = cv2.inRange(hsv, (12, 70, 100), (38, 255, 255))
    mask = cv2.bitwise_and(paint, thin)
    for (bx1, by1, bx2, by2) in boxes:
        a, b = int(bx1 * w) - 4, int(by1 * h) - y0 - 4
        c, d = int(bx2 * w) + 4, int(by2 * h) - y0 + 4
        mask[max(0, b):max(0, d), max(0, a):max(0, c)] = 0
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    lines = cv2.HoughLinesP(cv2.Canny(mask, 50, 150), 1, np.pi / 180, 18,
                            minLineLength=int(w * 0.04), maxLineGap=int(w * 0.02))
    if lines is None:
        return []
    return [(float(x1), float(a + y0), float(x2), float(b + y0)) for x1, a, x2, b in lines.reshape(-1, 4)]


def _side(segs, w, h, side):
    """Best support for one lane boundary: the cluster of segments nearest the centre."""
    cands = []
    for x1, y1, x2, y2 in segs:
        dy = y2 - y1
        if abs(dy) < 6:
            continue
        slope = (x2 - x1) / dy                      # change in x per row
        if not 0.3 <= abs(slope) <= 3.0:            # drops crosswalk bars and poles
            continue
        if (side == "left") != (slope < 0):         # left lines lean one way, right lines the other
            continue
        xb = (x1 + (Y_BOTTOM * h - y1) * slope) / w
        if side == "left" and not 0.08 <= xb <= 0.45:
            continue
        if side == "right" and not 0.55 <= xb <= 0.92:
            continue
        cands.append((xb, slope, np.hypot(x2 - x1, dy), (x1, y1, x2, y2)))
    cands.sort(key=lambda c: -c[0] if side == "left" else c[0])   # nearest the centre first
    for xb0, s0, _, _ in cands:
        group = [c for c in cands if abs(c[0] - xb0) < 0.05 and abs(c[1] - s0) < 0.6]
        length = sum(c[2] for c in group)
        if length < w * 0.12:
            continue
        pts = np.array([p for c in group for p in ((c[3][0], c[3][1]), (c[3][2], c[3][3]))])
        ys, xs = pts[:, 1] / h, pts[:, 0] / w
        span = ys.max() - ys.min()
        coef = None
        if span >= 0.18 and len(ys) >= 8:
            c2, c1, c0 = np.polyfit(ys, xs, 2)
            if abs(c2) < 2.0:
                coef = np.array([c0, c1, c2])
        if coef is None:
            c1, c0 = np.polyfit(ys, xs, 1)
            coef = np.array([c0, c1, 0.0])
        return {"coef": coef, "y_min": float(ys.min()), "len": float(length)}
    return None


class LaneTracker:
    def __init__(self):
        self.left = self.right = self.y_top = None
        self.side = None           # which line(s) were actually seen in the path we are tracking: "both" / "left" / "right"
        self.width = 0.40          # typical lane width at the bottom row, as a fraction of frame width
        self.hold = 0
        self.last_conf = 0.0
        self.recent = []           # SOURCE_WEIGHT of the last few frames

    def update(self, img, boxes=()):
        """Same contract as before: {"corridor": [...], "path": {"source", "conf", ...}}."""
        out = self._estimate(img, boxes)
        path = out["path"]
        support = path["conf"]
        self.recent = (self.recent + [SOURCE_WEIGHT.get(path["source"], 0.0)])[-STABILITY_WINDOW:]
        stability = round(sum(self.recent) / len(self.recent), 2)
        if path["source"] == "fallback":
            path.update(support=support, stability=stability, reason="no usable lane lines")
            return out
        conf = round(support * (0.7 + 0.3 * stability), 2)
        if conf < MIN_CONF:       # we do not know the path well enough to draw it
            return {"corridor": [], "path": {"source": "fallback", "conf": conf, "support": support,
                                             "stability": stability, "reason": "lane lines seen too unsteadily"}}
        path.update(conf=conf, support=support, stability=stability)
        return out

    def _estimate(self, img, boxes=()):
        h, w = img.shape[:2]
        segs = _segments(img, boxes)
        L, R = _side(segs, w, h, "left"), _side(segs, w, h, "right")
        left = right = None
        y_top, conf, source, seen, method = Y_TOP_MAX, 0.0, "fallback", None, None

        if L and R:
            left, right = L["coef"], R["coef"]
            y_top = max(L["y_min"], R["y_min"])
            wd = _poly(right, Y_BOTTOM) - _poly(left, Y_BOTTOM)
            ok = 0.30 <= wd <= 0.65
            sl, sr = min(1.0, L["len"] / (w * 0.25)), min(1.0, R["len"] / (w * 0.25))
            conf = 0.5 * min(sl, sr) + 0.25 * (sl + sr) / 2 + 0.25 * ok
            source, seen, method = "lanes", "both", "white-pair"
            if ok:
                self.width = 0.8 * self.width + 0.2 * wd
        elif R and (YL := _side(_yellow_segments(img, boxes), w, h, "left")):
            wb = _poly(R["coef"], Y_BOTTOM) - _poly(YL["coef"], Y_BOTTOM)
            wt = _poly(R["coef"], Y_SEARCH_TOP) - _poly(YL["coef"], Y_SEARCH_TOP)
            quality = (YL["len"] >= w * 0.18 and R["len"] >= w * 0.18
                       and YL["y_min"] <= 0.68 and R["y_min"] <= 0.68)
            if quality and 0.35 <= wb <= 0.75 and 0.03 <= wt < wb:
                # Pattern-pair specialist: yellow centre + white edge, both
                # independently supported. Same conf formula as white two-line.
                left, right = YL["coef"], R["coef"]
                y_top = max(YL["y_min"], R["y_min"])
                sl, sr = min(1.0, YL["len"] / (w * 0.25)), min(1.0, R["len"] / (w * 0.25))
                conf = 0.5 * min(sl, sr) + 0.25 * (sl + sr) / 2 + 0.25
                source, seen, method = "lanes", "both", "pattern-pair"
                self.width = 0.8 * self.width + 0.2 * wb
            else:
                L = None  # incompatible pair: fall through to one-line below
                one = R
                k = 1.0 / (Y_BOTTOM - Y_HORIZON)
                other = one["coef"] + np.array([self.width * k * Y_HORIZON, -self.width * k, 0.0])
                left, right = other, one["coef"]
                y_top = one["y_min"]
                conf = min(0.55, 0.5 * min(1.0, one["len"] / (w * 0.25)) + 0.2)
                source, seen = "one-line", "right"
        elif L or R:
            one = L or R
            k = 1.0 / (Y_BOTTOM - Y_HORIZON)       # lane narrows toward the horizon
            sgn = 1.0 if L else -1.0
            other = one["coef"] + np.array([-sgn * self.width * k * Y_HORIZON, sgn * self.width * k, 0.0])
            left, right = (one["coef"], other) if L else (other, one["coef"])
            y_top = one["y_min"]
            conf = min(0.55, 0.5 * min(1.0, one["len"] / (w * 0.25)) + 0.2)
            source, seen = "one-line", ("left" if L else "right")   # the line we really found; the other edge is computed

        if left is not None:
            y_top = min(max(y_top, Y_SEARCH_TOP), 0.9)
            if y_top > Y_TOP_MAX or _poly(left, Y_BOTTOM) >= _poly(right, Y_BOTTOM):
                conf = 0.0
            elif self.left is not None and self.hold == 0:
                jump = max(abs(_poly(left, Y_BOTTOM) - _poly(self.left, Y_BOTTOM)),
                           abs(_poly(right, Y_BOTTOM) - _poly(self.right, Y_BOTTOM)))
                if jump > 0.12:
                    conf *= 0.6                      # sudden jump: lane change or a bad fit
                else:
                    left, right = 0.6 * left + 0.4 * self.left, 0.6 * right + 0.4 * self.right
                    y_top = 0.6 * y_top + 0.4 * self.y_top

        if left is not None and conf >= MIN_CONF:
            self.left, self.right, self.y_top, self.hold, self.last_conf, self.side = left, right, y_top, 0, conf, seen
            return self._out(left, right, y_top, source, conf, seen, method)

        if self.left is not None and self.hold < HOLD_FRAMES:   # short gap, e.g. a dashed line
            self.hold += 1
            held = self.last_conf * 0.85 ** self.hold
            return self._out(self.left, self.right, self.y_top, "held", held, self.side)   # same side as the path being held

        self.left = self.right = self.y_top = self.side = None
        self.hold = 0
        return {"corridor": [], "path": {"source": "fallback", "conf": round(float(conf), 2)}}

    @staticmethod
    def _out(left, right, y_top, source, conf, side=None, method=None):
        ys = np.linspace(Y_BOTTOM, y_top, 7)
        lp = [[float(np.clip(_poly(left, y), 0, 1)), float(y)] for y in ys]
        rp = [[float(np.clip(_poly(right, y), 0, 1)), float(y)] for y in ys][::-1]
        poly = [[round(x, 4), round(y, 4)] for x, y in lp + rp]
        # Projected extension: visual only, never evidence. Continue the
        # observed edges toward the horizon with damped curvature so
        # extrapolation cannot run away. Occupancy never reads this.
        proj = []
        y_proj_top = max(0.30, y_top - 0.22)
        if y_proj_top < y_top - 0.03:
            def damp(coef, y):
                # blend polynomial toward its tangent at y_top as y decreases
                t = (y_top - y) / max(y_top - y_proj_top, 1e-6)
                lin = _poly(coef, y_top) + (2 * coef[0] * y_top + coef[1]) * (y - y_top)
                return (1 - 0.65 * t) * _poly(coef, y) + 0.65 * t * lin
            pys = np.linspace(y_top, y_proj_top, 5)
            pl = [[float(np.clip(damp(left, y), 0, 1)), float(y)] for y in pys]
            pr = [[float(np.clip(damp(right, y), 0, 1)), float(y)] for y in pys][::-1]
            if pl[-1][0] < pr[0][0]:
                proj = [[round(x, 4), round(y, 4)] for x, y in pl + pr]
        path = {"source": source, "conf": round(float(conf), 2), "top": round(float(y_top), 3)}
        if side:
            path["side"] = side
        if method:
            path["method"] = method
        return {"corridor": poly, "projected": proj, "path": path}
