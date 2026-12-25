"""Perception core: one warmed YOLO model per worker.

Clip mode and live mode both feed frames through PerceptionSession and get
back the same data-format v1 frame: {corridor, projected, path, boxes}.
Corridor/projected/path are kept empty/none for shape compatibility only;
lane recognition was removed (detection reset Phase 1).
Strictly observational: detection only, no vehicle control.
"""
import os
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


def _one_thread(model):
    """Warm the model, then hold it to one thread.

    Ultralytics picks its own thread count on the first predict and ignores
    OMP_NUM_THREADS, so the limit has to come after that first run.
    TREAD_THREADS raises it on a bigger server.
    """
    import cv2
    import numpy as np
    import torch
    n = max(1, int(os.environ.get("TREAD_THREADS", "1") or 1))
    model.predict(np.zeros((360, 640, 3), np.uint8), conf=0.25, classes=list(CLASSES), verbose=False)
    torch.set_num_threads(n)
    cv2.setNumThreads(n)


def get_model():
    """The single warmed model for this worker, loaded on first use."""
    global _model
    with _model_lock:
        if _model is None:
            from ultralytics import YOLO
            model = YOLO(f"{MODEL_NAME}.pt")
            _one_thread(model)
            _model = model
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
        self._tracks=[];self._next_id=1;self._lost=[]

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
        return {"corridor": [], "projected": [], "path": {"source": "none", "conf": 0}, "boxes": boxes, "lost": self._lost}


def _iou(a,b):
    x1,y1=max(a["x"],b["x"]),max(a["y"],b["y"])
    x2,y2=min(a["x"]+a["w"],b["x"]+b["w"]),min(a["y"]+a["h"],b["y"]+b["h"])
    inter=max(0,x2-x1)*max(0,y2-y1)
    union=a["w"]*a["h"]+b["w"]*b["h"]-inter
    return inter/union if union>0 else 0


def _disp(a,b):
    # center displacement normalized by mean box size (1fps: boxes may not overlap)
    import math
    d=math.hypot((a["x"]+a["w"]/2)-(b["x"]+b["w"]/2),(a["y"]+a["h"]/2)-(b["y"]+b["h"]/2))
    size=max((a["w"]+a["h"]+b["w"]+b["h"])/4,1e-6)
    return d/size


def _assign(self,boxes):
    # Detection preservation is independent of tracking: every raw box is
    # emitted immediately; association only adds id/state. Vehicle family
    # (car/bus/truck, kind="vehicle") may associate across class flicker;
    # person never associates with vehicle. Frame label/conf/box immutable;
    # track_label is the track's latest class, a separate field.
    pairs=[]
    for bi,box in enumerate(boxes):
        for t in self._tracks:
            if t["kind"]!=box["kind"]:
                continue
            iou=_iou(t["box"],box); disp=_disp(t["box"],box)
            if iou>0.3 or disp<=2.0:
                pairs.append((-(iou-0.1*disp),bi,t["id"]))
    pairs.sort(); used_b=set(); used_t=set(); match={}
    for _,bi,tid in pairs:
        if bi in used_b or tid in used_t:
            continue
        used_b.add(bi); used_t.add(tid); match[bi]=tid
    by_id={t["id"]:t for t in self._tracks}
    for bi,box in enumerate(boxes):
        t=by_id.get(match.get(bi))
        if t is None:
            t={"id":self._next_id,"kind":box["kind"],"box":box,"missed":0,
               "hits":0,"hist":[],"label":box.get("label"),"_new":True}
            self._next_id+=1; self._tracks.append(t)  # ids never reused
        t["box"]=box; t["missed"]=0; t["hits"]+=1; t["label"]=box.get("label")
        box["id"]="obj_%03d"%t["id"]; box["track_label"]=t["label"]
        box["_track"]=t
    kept=[]; self._lost=[]
    for t in self._tracks:
        hit=t["id"] in used_t or t.pop("_new",False)
        if not hit:
            t["missed"]+=1
        t["hist"]=(t["hist"]+[bool(hit)])[-3:]
        if t["missed"]>3:
            self._lost.append({"id":"obj_%03d"%t["id"],"state":"lost","label":t["label"]})
        else:
            kept.append(t)
    self._tracks=kept
    for box in boxes:
        t=box.pop("_track")
        box["state"]="confirmed" if sum(t["hist"])>=2 else ("detected" if t["hits"]==1 else "provisional")
    return boxes


PerceptionSession._assign_ids=_assign
