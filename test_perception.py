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
    assert set(f)=={"corridor","projected","path","boxes"}, f.keys()
    car,person=f["boxes"]
    for k,v in {"kind":"vehicle","label":"Car","conf":0.912,"unknown":False,
                "x":0.1,"y":0.5,"w":0.2,"h":0.25,"id":"obj_001"}.items():
        assert car[k]==v, (k,car)
    assert person["kind"]=="person" and person["id"]=="obj_002"  # tracker always assigns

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

if __name__=="__main__":
    test_frame_shape(); test_no_lane_recognition_and_classes(); test_portrait_frame()
    print("test_perception: all passed")
