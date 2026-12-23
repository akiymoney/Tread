"""PerceptionSession tests with a fake model: v1 frame shape, ids, no lane recognition."""
import numpy as np
import perception

class FakeBox:
    def __init__(self, cls, xyxy, conf, bid):
        self.cls=[cls]; self.xyxy=[xyxy]; self.conf=[conf]; self.id=[bid] if bid else None
class FakeRes:
    orig_shape=(360,640)
    boxes=[FakeBox(2,(64,180,192,270),0.9123,7), FakeBox(0,(320,200,352,300),0.5,None)]
class FakeModel:
    predictor=None
    def predict(self, img, **kw):
        assert "persist" not in kw and kw["conf"]==0.25 and kw["classes"]==[0,2,5,7]
        return [FakeRes()]

def test_frame_shape():
    s=perception.PerceptionSession(model=FakeModel())
    f=s.process_frame(np.zeros((360,640,3),dtype=np.uint8))
    assert set(f)=={"corridor","projected","path","boxes","lost"}, f.keys()
    car,person=f["boxes"]
    for k,v in {"kind":"vehicle","label":"Car","conf":0.912,"unknown":False,
                "x":0.1,"y":0.5,"w":0.2,"h":0.25,"id":"obj_001"}.items():
        assert car[k]==v, (k,car)
    assert person["kind"]=="person" and person["id"]=="obj_002"
    assert car["state"]=="detected" and person["state"]=="detected" and f["lost"]==[]  # immediate raw emission, unconfirmed not withheld

def test_no_lane_recognition_and_classes():
    assert set(perception.CLASSES)=={0,2,5,7}  # person, car, bus, truck only
    s=perception.PerceptionSession(model=FakeModel())
    f=s.process_frame(np.zeros((360,640,3),dtype=np.uint8))
    assert f["corridor"]==[] and f["projected"]==[] and f["path"]=={"source":"none","conf":0}
    assert len(f["boxes"])==2 and all("in_path" not in b for b in f["boxes"])

class PortraitModel:
    predictor=None
    def predict(self, img, **kw):
        h, w = img.shape[:2]
        assert (h, w) == (640, 360), img.shape  # portrait sent frame, untouched
        r = FakeRes(); r.orig_shape = (h, w)
        r.boxes = [FakeBox(2, (36, 320, 180, 480), 0.9, 3)]
        return [r]

def test_portrait_frame():
    s = perception.PerceptionSession(model=PortraitModel())
    f = s.process_frame(np.zeros((640, 360, 3), dtype=np.uint8))
    (car,) = f["boxes"]
    assert (car["x"], car["y"], car["w"], car["h"]) == (0.1, 0.5, 0.4, 0.25), car


class SeqModel:
    predictor=None
    def __init__(self,frames): self.frames=frames; self.i=0
    def predict(self,img,**kw):
        r=FakeRes(); r.boxes=self.frames[min(self.i,len(self.frames)-1)]; self.i+=1; return [r]
def run(frames):
    s=perception.PerceptionSession(model=SeqModel(frames))
    return [s.process_frame(np.zeros((360,640,3),dtype=np.uint8)) for _ in frames]
def test_immediate_and_confirmed():
    car=lambda x=64: FakeBox(2,(x,180,x+128,270),0.9,None)
    fs=run([[car()],[car()],[car()]])
    assert [f["boxes"][0]["state"] for f in fs]==["detected","confirmed","confirmed"]
    assert len({f["boxes"][0]["id"] for f in fs})==1
def test_displacement_no_overlap():
    # box jumps right with zero overlap but within 2 box-sizes: same track
    fs=run([[FakeBox(2,(0,180,64,270),0.9,None)],[FakeBox(2,(100,180,164,270),0.9,None)]])
    assert fs[0]["boxes"][0]["id"]==fs[1]["boxes"][0]["id"], fs
def test_class_flicker_same_track():
    fs=run([[FakeBox(2,(64,180,192,270),0.9,None)],[FakeBox(7,(64,180,192,270),0.8,None)]])
    a,b=fs[0]["boxes"][0],fs[1]["boxes"][0]
    assert a["id"]==b["id"] and a["label"]=="Car" and b["label"]=="Truck" and b["track_label"]=="Truck"
def test_person_not_vehicle_and_lost_id_no_reuse():
    fs=run([[FakeBox(0,(64,180,192,270),0.9,None)]]+[[]]*4+[[FakeBox(0,(64,180,192,270),0.9,None)]])
    assert fs[4]["lost"] and fs[4]["lost"][0]["state"]=="lost"
    assert fs[5]["boxes"][0]["id"]!=fs[0]["boxes"][0]["id"]  # never reused

if __name__=="__main__":
    test_frame_shape(); test_no_lane_recognition_and_classes(); test_portrait_frame(); test_immediate_and_confirmed(); test_displacement_no_overlap(); test_class_flicker_same_track(); test_person_not_vehicle_and_lost_id_no_reuse()
    print("test_perception: all passed")
