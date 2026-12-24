"""Model-free lane paint detection, restored from commit 5b9c1994 and stripped
to evidence only.

Kept from the original: paint mask (thin-bright tophat + HSV colour),
vehicle masking, Hough segments, curve fit.
Removed: holding old lines, smoothing between frames, computing the unseen
side, corridor fill, projected extension, and the confidence/stability gate
that erased fitted lines.

Output is only lines seen in THIS frame:
  {"lanes": [{"side": "left"|"right", "color": "white"|"yellow",
              "points": [[x, y], ...] normalized to the sent frame,
              "fit": "curve"|"raw", "support": <segment length / frame width>}],
   "lane_ms": <added ms>}
Points span only the rows where paint was actually found; nothing is
extrapolated. Yellow and white are detected independently (yellow is on).
If paint segments are found but the curve fit fails, the raw segment
endpoints are emitted with fit="raw" instead of being suppressed.
The Rule-of-Thirds guide is a visual reference on the phone only; it never
filters, hides, moves or scores anything here.
"""
import logging
import os
import time

import cv2
import numpy as np

Y_SEARCH_TOP = 0.50    # highest row we look for paint (from 5b9c1994)
Y_BOTTOM = 0.82        # where the hood starts (from 5b9c1994); drawn only where found
DETECT_YELLOW = True   # yellow on, independent of white

# Rule-of-Thirds Guide (visual reference only, drawn on the phone):
# triangle base (1/3, 1)-(2/3, 1), tip (1/2, 1/2). Never used in detection.
RULE_OF_THIRDS_GUIDE = ((1 / 3, 1.0), (2 / 3, 1.0), (0.5, 0.5))

# Road search area: paint outside this polygon is never line evidence.
# Separate from the guide above (which filters nothing). Configurable via
# this constant or LANES_SEARCH_AREA="0,0.82;0.40,0.58;0.60,0.58;1,0.82".
ROAD_SEARCH_AREA = ((0.0, 0.82), (0.40, 0.58), (0.60, 0.58), (1.0, 0.82))
# Joined-dash extent (fraction of frame width) a cluster must span. Tuned on
# the search-masked highway frames: hillside/shoulder fragments span less,
# real dashed lines joined collinearly span more.
MIN_JOINED_EXTENT = 0.09

log = logging.getLogger(__name__)


def road_search_area():
    raw = os.environ.get("LANES_SEARCH_AREA", "").strip()
    if raw:
        try:
            pts = tuple(tuple(float(v) for v in pair.split(",")) for pair in raw.split(";"))
            if len(pts) >= 3 and all(len(pt) == 2 for pt in pts):
                return pts
        except ValueError:
            log.warning("bad LANES_SEARCH_AREA %r, using default", raw)
    return ROAD_SEARCH_AREA


def _inside_search(x, y, area=None):
    """Normalized point inside the (convex) search polygon, edges included."""
    area = area or road_search_area()
    signs = []
    for (ax, ay), (bx, by) in zip(area, area[1:] + area[:1]):
        signs.append((bx - ax) * (y - ay) - (by - ay) * (x - ax))
    return all(v >= -1e-9 for v in signs) or all(v <= 1e-9 for v in signs)


def lanes_enabled():
    return os.environ.get("LANES_ENABLED", "").strip().lower() in ("1", "true", "yes", "on")


def _segments(img, boxes, color):
    """Candidate paint segments for one colour, pixel coords of full frame."""
    h, w = img.shape[:2]
    y0, y1 = int(Y_SEARCH_TOP * h), int(Y_BOTTOM * h)
    roi = img[y0:y1]
    gray = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
    k = max(9, w // 40) | 1
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))
    thin_bright = cv2.threshold(
        cv2.morphologyEx(gray, cv2.MORPH_TOPHAT, kernel), 28, 255, cv2.THRESH_BINARY)[1]
    hsv = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)
    if color == "yellow":
        paint = cv2.inRange(hsv, (12, 70, 100), (38, 255, 255))
    else:
        paint = cv2.inRange(hsv, (0, 0, 120), (180, 70, 255))
    mask = cv2.bitwise_and(paint, thin_bright)
    for (bx1, by1, bx2, by2) in boxes:  # ignore paint-like edges on vehicles
        a, b = int(bx1 * w) - 4, int(by1 * h) - y0 - 4
        c, d = int(bx2 * w) + 4, int(by2 * h) - y0 + 4
        mask[max(0, b):max(0, d), max(0, a):max(0, c)] = 0
    search = np.zeros_like(mask)
    poly = np.array([[x * w, y * h - y0] for x, y in road_search_area()], np.int32)
    cv2.fillPoly(search, [poly], 255)
    mask = cv2.bitwise_and(mask, search)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    edges = cv2.Canny(mask, 50, 150)
    lines = cv2.HoughLinesP(edges, 1, np.pi / 180, 18,
                            minLineLength=int(w * 0.04), maxLineGap=int(w * 0.02))
    if lines is None:
        return []
    return [(float(x1), float(yy1 + y0), float(x2), float(yy2 + y0))
            for x1, yy1, x2, yy2 in lines.reshape(-1, 4)]


def _side_line(segs, w, h, side):
    """Best-supported line on one side: cluster nearest the centre.

    Returns dict with fitted coef (or None), observed y range, raw points and
    support length, or None if no paint cluster qualifies. No confidence
    gate: a fitted line is always emitted.
    """
    # Portrait frames make real lane lines steeper (smaller dx per row).
    min_slope = 0.12 if h > w else 0.3
    cands = []
    for x1, y1, x2, y2 in segs:
        dy = y2 - y1
        if abs(dy) < 6:
            continue
        slope = (x2 - x1) / dy
        if not min_slope <= abs(slope) <= 3.0:
            continue
        if (side == "left") != (slope < 0):
            continue
        xb = (x1 + (Y_BOTTOM * h - y1) * slope) / w
        if side == "left" and not 0.08 <= xb <= 0.45:
            continue
        if side == "right" and not 0.55 <= xb <= 0.92:
            continue
        cands.append((xb, slope, float(np.hypot(x2 - x1, dy)), (x1, y1, x2, y2)))
    cands.sort(key=lambda c: -c[0] if side == "left" else c[0])
    for xb0, s0, _, _ in cands:
        # Join collinear dash segments into one line BEFORE the length test:
        # a dashed line is several short segments on the same line (same
        # bottom crossing and slope), so test the joined extent they span,
        # not each dash alone.
        group = [c for c in cands if abs(c[0] - xb0) < 0.05 and abs(c[1] - s0) < 0.6]
        y_span = max(max(c[3][1], c[3][3]) for c in group) - min(min(c[3][1], c[3][3]) for c in group)
        length = float(np.hypot(y_span, s0 * y_span))
        if length < w * MIN_JOINED_EXTENT:
            continue
        pts = np.array([p for c in group for p in ((c[3][0], c[3][1]), (c[3][2], c[3][3]))])
        ys, xs = pts[:, 1] / h, pts[:, 0] / w
        coef = None
        try:
            span = ys.max() - ys.min()
            if span >= 0.18 and len(ys) >= 8:
                c2, c1, c0 = np.polyfit(ys, xs, 2)
                if abs(c2) < 2.0:
                    coef = np.array([c0, c1, c2])
            if coef is None and span > 0.02:
                c1, c0 = np.polyfit(ys, xs, 1)
                coef = np.array([c0, c1, 0.0])
        except Exception:
            coef = None  # fit failed: raw evidence below, never suppressed
        return {"coef": coef, "y_min": float(ys.min()), "y_max": float(ys.max()),
                "len": float(length),
                "raw": [[round(float(x), 4), round(float(y), 4)]
                        for x, y in sorted(zip(xs, ys), key=lambda p: p[1])]}
    return None


def detect_lanes(img, boxes=()):
    """One BGR frame + vehicle boxes (normalized x1,y1,x2,y2) -> lanes dict.

    Stateless: nothing is held, smoothed or inferred across frames.
    """
    t0 = time.monotonic()
    h, w = img.shape[:2]
    lanes = []
    for color in ("white", "yellow"):
        if color == "yellow" and not DETECT_YELLOW:
            continue
        segs = _segments(img, boxes, color)
        for side in ("left", "right"):
            found = _side_line(segs, w, h, side)
            if not found:
                continue
            if found["coef"] is not None:
                c = found["coef"]
                ys = np.linspace(found["y_min"], found["y_max"], 9)
                points = [[round(float(c[0] + c[1] * y + c[2] * y * y), 4), round(float(y), 4)]
                          for y in ys]
                points = [p for p in points if _inside_search(p[0], p[1])]
                fit = "curve"
                if len(points) < 2:  # fit left the frame: keep raw evidence
                    points, fit = found["raw"], "raw"
            else:
                points = [p for p in found["raw"] if _inside_search(p[0], p[1])]
                fit = "raw"
                if len(points) < 2:
                    continue
            lanes.append({"side": side, "color": color, "points": points,
                          "fit": fit, "support": round(found["len"] / w, 3)})
    lanes, dropped = _drop_crossing(lanes)
    out = {"lanes": lanes, "lane_ms": round((time.monotonic() - t0) * 1000, 1)}
    if dropped:
        out["dropped"] = dropped
    return out


def _x_at(points, y):
    pts = sorted(points, key=lambda p: p[1])
    if y < pts[0][1] or y > pts[-1][1]:
        return None
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        if y1 <= y <= y2:
            return x1 if y2 == y1 else x1 + (x2 - x1) * (y - y1) / (y2 - y1)
    return pts[-1][0]


def _drop_crossing(lanes):
    """Left and right lines must not cross inside the search area. If they
    do, keep the one with more paint support and log the dropped line."""
    dropped, keep = [], [True] * len(lanes)
    ys = np.linspace(0.58, 0.82, 25)
    for i, a in enumerate(lanes):
        for j, b in enumerate(lanes):
            if j <= i or not (keep[i] and keep[j]) or a["side"] == b["side"]:
                continue
            left, right = (a, b) if a["side"] == "left" else (b, a)
            crossed = any(
                (xl := _x_at(left["points"], y)) is not None
                and (xr := _x_at(right["points"], y)) is not None
                and xl >= xr and _inside_search(xl, y) and _inside_search(xr, y)
                for y in ys)
            if crossed:
                loser = i if a["support"] <= b["support"] else j
                keep[loser] = False
                entry = {"side": lanes[loser]["side"], "color": lanes[loser]["color"],
                         "support": lanes[loser]["support"], "reason": "crossing"}
                dropped.append(entry)
                log.info("lane dropped (crossing inside search area): %s", entry)
    return [l for l, k in zip(lanes, keep) if k], dropped
