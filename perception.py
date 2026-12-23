"""Perception core: one warmed YOLO model per worker.

Clip mode and live mode both feed frames through PerceptionSession and get
back the same data-format v1 frame: {corridor, projected, path, boxes}.
Corridor/projected/path are kept empty/none for shape compatibility only;
lane recognition was removed (detection reset Phase 1).
Strictly observational: detection only, no vehicle control.
"""
import threading


MODEL_NAME = "yolov8n"
CLASSES = {
    0: ("person", "Person"),
    2: ("vehicle", "Car"),
    5: ("vehicle", "Bus"),
    7: ("vehicle", "Truck"),
}

_model = None
_model_lock = threading.Lock()
_infer_lock = threading.Lock()  # inference is serialized: one frame at a time per worker


def get_model():
    """The single warmed model for this worker, loaded on first use."""
    global _model
    with _model_lock:
        if _model is None:
            from ultralytics import YOLO
            _model = YOLO(f"{MODEL_NAME}.pt")
        return _model


def clamp(v: float) -> float:
    return round(max(0.0, min(1.0, v)), 4)


class PerceptionSession:
    """Per-stream state; the model is shared and warmed.

    Track ids come from the shared model's tracker, so a new session resets
    the tracker state to keep ids starting over per clip/stream, as clip mode
    did when it built a fresh model per clip.

    SINGLE ACTIVE STREAM ONLY: ultralytics keeps tracking state on the shared
    model predictor, so sessions are not independently tracked. Inference is
    serialized and the server admits one clip/stream at a time; concurrent
    streams would need separate model instances or an external tracker.
    """

    def __init__(self, model=None):
        self.model = model if model is not None else get_model()
        self._reset_tracks()

    def _reset_tracks(self):
        # Best-effort: ultralytics keeps tracker state on the model predictor.
        try:
            predictor = getattr(self.model, "predictor", None)
            trackers = getattr(predictor, "trackers", None) if predictor else None
            if trackers:
                for t in trackers:
                    t.reset()
        except Exception:
            pass

    def process_frame(self, img):
        """One BGR frame -> one v1 frame dict."""
        import cv2
        h, w = img.shape[:2]
        if w > 640:
            img = cv2.resize(img, (640, int(h * 640 / w)))
        with _infer_lock:
            res = self.model.track(
                img, persist=True, conf=0.25, classes=list(CLASSES),
                tracker="bytetrack.yaml", verbose=False,
            )[0]
        ih, iw = res.orig_shape
        boxes = []
        for b in res.boxes:
            kind, label = CLASSES[int(b.cls[0])]
            x1, y1, x2, y2 = (float(v) for v in b.xyxy[0])
            box = {
                "kind": kind, "label": label,
                "conf": round(float(b.conf[0]), 3), "unknown": False,
                "x": clamp(x1 / iw), "y": clamp(y1 / ih),
                "w": clamp((x2 - x1) / iw), "h": clamp((y2 - y1) / ih),
            }
            if b.id is not None:
                box["id"] = "obj_%03d" % int(b.id[0])
            boxes.append(box)
        return {"corridor": [], "projected": [], "path": {"source": "none", "conf": 0}, "boxes": boxes}
