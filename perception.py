"""Perception core: BaYou Cx finds the vehicles.

Clip mode and live mode both feed frames through PerceptionSession and get
back the same data-format v1 frame: {corridor, projected, path, boxes}.
Corridor/projected/path are kept empty/none for shape compatibility only.
Strictly observational: detection only, no vehicle control.

Cx knows one thing: where a vehicle is. It does not see people, animals or
signs, so none are ever reported here. No box says nothing about them.
"""
import bayou_cx

MODEL_NAME = "BaYou-Cx"          # the version that is really running is bayou_cx.MODEL


def get_model():
    """Fetch and load the vehicle model before the first look."""
    bayou_cx.warm()
    return bayou_cx


def clamp(v: float) -> float:
    return round(max(0.0, min(1.0, v)), 4)


class PerceptionSession:
    """Per-stream state; the model is shared.

    IDs come from a per-session IoU tracker, so concurrent streams keep
    independent IDs on one shared model.
    WARNING: this tracker is UNMEASURED on real footage. Validate ID stability
    on clips before trusting growth/TTC derived from these IDs.
    """

    def __init__(self, model=None):
        self.model = model if model is not None else bayou_cx
        self._tracks=[];self._next_id=1;self._lost=[]

    def process_frame(self, img):
        """One BGR frame -> one v1 frame dict."""
        boxes = [{
            "kind": "vehicle", "label": "Vehicle", "conf": b["score"], "unknown": False,
            "x": clamp(b["x"]), "y": clamp(b["y"]), "w": clamp(b["w"]), "h": clamp(b["h"]),
        } for b in self.model.look(img)]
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
    # emitted immediately; association only adds id/state, and only within one
    # kind. Frame label/conf/box immutable; track_label is the track's latest
    # label, a separate field.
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
