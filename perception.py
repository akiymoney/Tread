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
    0: ("person", "Person", None),
    2: ("vehicle", "Car", None),
    5: ("vehicle", "Bus", None),
    7: ("vehicle", "Truck", None),
    # Stock yolov8n classes; UNTESTED accuracy, collector only.
    9: ("road_feature", "Traffic light", "traffic_light"),
    11: ("road_feature", "Stop sign", "stop_sign"),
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

    Multi-driver: shared model via predict(), per-session IoU tracker, inference serialized by fair scheduler in live.py.
    """

    def __init__(self, model=None):
        self.model = model if model is not None else get_model()
        self._tracks={}; self._next_id=1

    def _track(self, boxes):
        """Per-connection IoU tracker (shared model, independent IDs)."""
        used=set()
        for b in boxes:
            best,best_iou=None,0.3
            for tid,t in self._tracks.items():
                if tid in used or t["kind"]!=b["kind"]: continue
                x1,y1=max(b["x"],t["x"]),max(b["y"],t["y"])
                x2,y2=min(b["x"]+b["w"],t["x"]+t["w"]),min(b["y"]+b["h"],t["y"]+t["h"])
                inter=max(0,x2-x1)*max(0,y2-y1)
                union=b["w"]*b["h"]+t["w"]*t["h"]-inter
                iou=inter/union if union else 0
                if iou>best_iou: best,best_iou=tid,iou
            if best is None:
                best=self._next_id; self._next_id+=1
            used.add(best); b["id"]="obj_%03d"%best; nb=dict(b); nb["_missed"]=0; self._tracks[best]=nb
        # coast: keep ID through a few missed frames (detector flicker / dropped frame)
        kept={}
        for k,v in self._tracks.items():
            if k in used: kept[k]=v
            elif v.get("_missed",0)<3: v["_missed"]=v.get("_missed",0)+1; kept[k]=v
        self._tracks=kept
        return boxes

    def process_frame(self, img):
        """One BGR frame -> one v1 frame dict."""
        import cv2
        h, w = img.shape[:2]
        if w > 640:
            img = cv2.resize(img, (640, int(h * 640 / w)))
        with _infer_lock:
            res = self.model.predict(
                img, conf=0.25, classes=list(CLASSES), verbose=False,
            )[0]
        ih, iw = res.orig_shape
        boxes = []
        for b in res.boxes:
            kind, label, feature = CLASSES[int(b.cls[0])]
            x1, y1, x2, y2 = (float(v) for v in b.xyxy[0])
            box = {
                "kind": kind, "label": label,
                "conf": round(float(b.conf[0]), 3), "unknown": False,
                "x": clamp(x1 / iw), "y": clamp(y1 / ih),
                "w": clamp((x2 - x1) / iw), "h": clamp((y2 - y1) / ih),
            }
            if feature: box["feature"] = feature
            boxes.append(box)
        return {"corridor": [], "projected": [], "path": {"source": "none", "conf": 0}, "boxes": self._track(boxes)}
