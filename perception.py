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

    IDs from a per-session IoU tracker over model.predict() so concurrent
    streams keep independent IDs on one shared model.
    WARNING: this IoU tracker is UNMEASURED vs ByteTrack on real footage;
    equivalence is not claimed. Validate ID stability on clips before
    trusting growth/TTC derived from these IDs.
    """

    def __init__(self, model=None):
        self.model = model if model is not None else get_model()
        self._tracks=[];self._next_id=1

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
            kind, label = CLASSES[int(b.cls[0])]
            x1, y1, x2, y2 = (float(v) for v in b.xyxy[0])
            box = {
                "kind": kind, "label": label,
                "conf": round(float(b.conf[0]), 3), "unknown": False,
                "x": clamp(x1 / iw), "y": clamp(y1 / ih),
                "w": clamp((x2 - x1) / iw), "h": clamp((y2 - y1) / ih),
            }
            boxes.append(box)
        boxes=self._assign_ids(boxes)
        return {"corridor": [], "projected": [], "path": {"source": "none", "conf": 0}, "boxes": boxes}


def _iou(a,b):
    x1,y1=max(a["x"],b["x"]),max(a["y"],b["y"])
    x2,y2=min(a["x"]+a["w"],b["x"]+b["w"]),min(a["y"]+a["h"],b["y"]+b["h"])
    inter=max(0,x2-x1)*max(0,y2-y1)
    union=a["w"]*a["h"]+b["w"]*b["h"]-inter
    return inter/union if union>0 else 0


def _assign(self,boxes):
    used=set()
    for box in boxes:
        best,best_iou=None,0.3
        for t in self._tracks:
            if t["id"] in used or t["kind"]!=box["kind"]:
                continue
            v=_iou(t["box"],box)
            if v>best_iou:
                best,best_iou=t,v
        if best is None:
            best={"id":self._next_id,"kind":box["kind"],"box":box,"missed":0}
            self._next_id+=1;self._tracks.append(best)
        best["box"]=box;best["missed"]=0;used.add(best["id"])
        box["id"]="obj_%03d"%best["id"]
    kept=[]
    for t in self._tracks:
        if t["id"] not in used:
            t["missed"]+=1
        if t["missed"]<=3:
            kept.append(t)
    self._tracks=kept
    return boxes


PerceptionSession._assign_ids=_assign
