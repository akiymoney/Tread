"""Path occupancy, detection only: is a detected object on the corridor the lane tracker estimated?

Pure function of the existing data (boxes + corridor + path). No driving logic, no timing.
Each object gets one of three states:
  inside     its ground contact (bottom edge of the box) lies mostly within the corridor
  outside    its ground contact lies clear of the corridor
  uncertain  we cannot say: no corridor, a corridor we do not trust, the object is farther than
             the corridor reaches, or it straddles a corridor edge
The corridor is experimental and can be confidently wrong, so a call of inside/outside is only
made when the path is a fresh two-line lane path with decent confidence. Otherwise: uncertain.
"""
INSIDE_AT = 0.6        # share of the box's ground contact inside the corridor to call it inside
OUTSIDE_AT = 0.1       # at or below this share it is outside
TRUST_CONF = 0.7       # path confidence needed before we make an inside/outside call
REACH_SLACK = 0.01     # how far above the corridor's top edge a box bottom may sit


def _edges(corridor):
    """Left and right edge as (x, y) lists from the bottom of the corridor to its top."""
    n = len(corridor) // 2
    return corridor[:n], corridor[n:][::-1]


def _x_at(edge, y):
    """x of an edge at row y (edge runs bottom to top, so y decreases). Clamped to the bottom row."""
    if y >= edge[0][1]:
        return edge[0][0]
    for (x0, y0), (x1, y1) in zip(edge, edge[1:]):
        if y1 <= y <= y0:
            return x0 if y0 == y1 else x0 + (x1 - x0) * (y0 - y) / (y0 - y1)
    return edge[-1][0]


def classify(box, corridor, path):
    """Return {"state", "overlap", "why"} for one box dict (x, y, w, h as fractions of the frame)."""
    if not corridor or len(corridor) < 6:
        return {"state": "uncertain", "overlap": None, "why": "no lane path"}
    left, right = _edges(corridor)
    top = left[-1][1]
    y = min(box["y"] + box["h"], 1.0)                       # ground contact row
    x0, x1 = box["x"], box["x"] + box["w"]
    if y < top - REACH_SLACK:
        return {"state": "uncertain", "overlap": None, "why": "farther than the path reaches"}
    lo, hi = _x_at(left, y), _x_at(right, y)
    share = max(0.0, min(x1, hi) - max(x0, lo)) / max(x1 - x0, 1e-6)
    share = round(share, 2)
    src, conf = path.get("source"), path.get("conf") or 0.0
    if src != "lanes" or conf < TRUST_CONF:
        return {"state": "uncertain", "overlap": share,
                "why": "lane path not trusted (%s, %d%%)" % (src, round(conf * 100))}
    if share >= INSIDE_AT:
        return {"state": "inside", "overlap": share, "why": "on the estimated path"}
    if share <= OUTSIDE_AT:
        return {"state": "outside", "overlap": share, "why": "clear of the estimated path"}
    return {"state": "uncertain", "overlap": share, "why": "straddles the path edge"}


def annotate(boxes, lane):
    """Add in_path / path_overlap / in_path_why to every box (additive fields)."""
    for b in boxes:
        r = classify(b, lane.get("corridor") or [], lane.get("path") or {})
        b["in_path"], b["path_overlap"], b["in_path_why"] = r["state"], r["overlap"], r["why"]
    return boxes
