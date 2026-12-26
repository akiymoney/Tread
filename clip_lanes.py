"""Lanes for an uploaded clip: the same BaYou model as the live view, on every analyzed frame.

Screen recordings often have black bars. They are found once per clip and left out, so the
model and the corridor see the road picture, not the bars. Lanes are display only: they are
stored in the clip's result for playback and never go to Trae.
"""
import logging
import re

import numpy as np

log = logging.getLogger(__name__)
DARK = 14            # a bar is pure black, give or take what video compression does to it


def seconds(text):
    """'6:00', '1:02:03' or '360' -> seconds. Empty -> 0."""
    text = (text or "").strip()
    if not text:
        return 0.0
    if not re.fullmatch(r"\d+(:[0-5]?\d){0,2}(\.\d+)?", text):
        raise ValueError("Start time should look like 6:00 or 360.")
    out = 0.0
    for part in text.split(":"):
        out = out * 60 + float(part)
    return out


def _edge(share):
    """Share of lit dots per line, going inward -> where the picture starts.

    A bar can hold a clock or an app's name, so a few lit dots are not the picture yet. A real bar
    ends in one clean step from almost nothing lit to most of the line lit.
    """
    for i in range(1, int(len(share) * .4)):
        if share[i - 1] > .15:
            break                                                   # lit already, no bar here
        if share[min(i + 2, len(share) - 1)] > .6 and share[i] > .15:
            return i
    lit = np.flatnonzero(share > .02)
    return int(lit[0]) if lit.size else len(share)


def picture(samples):
    """Frames from across the clip -> (x, y, w, h) of the real picture, without black bars."""
    h, w = samples[0].shape[:2]
    lit = np.max([s.max(axis=2) for s in samples], axis=0) > DARK   # lit at any time
    if not lit.any():
        return 0, 0, w, h
    rows = lit.mean(axis=1)
    y0, y1 = _edge(rows), h - _edge(rows[::-1])
    cols = lit[y0:y1].mean(axis=0) if y1 > y0 else lit.mean(axis=0)
    x0, x1 = _edge(cols), w - _edge(cols[::-1])
    if x1 - x0 < w * .3 or y1 - y0 < h * .2:                        # too little left to trust: keep the whole frame
        return 0, 0, w, h
    if x0 + (w - x1) < w * .02:                                     # a dot or two of dark edge is not a bar
        x0, x1 = 0, w
    if y0 + (h - y1) < h * .02:
        y0, y1 = 0, h
    return x0, y0, x1 - x0, y1 - y0


class ClipLanes:
    """Holds the clip's picture area, and runs BaYou when the live view would."""

    def __init__(self, size, area):
        self.W, self.H = size
        self.x, self.y, self.w, self.h = area
        cw, ch = min(self.w, round(self.h * 16 / 9)), min(self.h, round(self.w * 9 / 16))
        self.win = (self.x + (self.w - cw) // 2, self.y + (self.h - ch) // 2, cw, ch)     # the 16:9 road picture the corridor works in
        self.engine = self.error = None
        self.on = False
        try:
            import bayou_lx
            import lanes
            self.model = bayou_lx
            self.on = bool(lanes.lanes_enabled() and bayou_lx.enabled())
        except Exception:
            log.exception("lanes unavailable for clips; boxes unaffected")

    def crop(self, img):
        return img[self.y:self.y + self.h, self.x:self.x + self.w]

    def boxes_back(self, frame):
        """Boxes were found in the trimmed picture; put them back on the whole frame."""
        for b in frame["boxes"]:
            b["x"] = round((self.x + b["x"] * self.w) / self.W, 4)
            b["y"] = round((self.y + b["y"] * self.h) / self.H, 4)
            b["w"] = round(b["w"] * self.w / self.W, 4)
            b["h"] = round(b["h"] * self.h / self.H, 4)
        return frame

    def look(self, img):
        """One whole frame -> its lane marks, in the 16:9 road picture. A failure never costs the boxes."""
        if not self.on:
            return None
        x, y, w, h = self.win
        try:
            if self.w < self.h * 1.2:
                raise _Upright()
            out = self.model.detect_lanes(img[y:y + h, x:x + w])
        except Exception as e:
            code = getattr(e, "code", None)
            self.on, self.error = False, code if isinstance(code, str) else "lanes_unavailable"
            log.warning("clip lanes stopped: %s", self.error)
            return None
        self.engine = out.get("engine")
        return [{"color": l["color"], "points": l["points"]} for l in out["lanes"]]

    def about(self):
        """What playback needs to know. None when lanes are switched off."""
        if not self.engine and not self.error:
            return None
        def share(x, y, w, h):
            return [round(x / self.W, 5), round(y / self.H, 5), round(w / self.W, 5), round(h / self.H, 5)]
        return {"engine": self.engine, "error": self.error, "window": share(*self.win),
                "picture": share(self.x, self.y, self.w, self.h)}


class _Upright(RuntimeError):
    code = "landscape_only"
