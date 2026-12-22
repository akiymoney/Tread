"""PerceptionSession tests with a fake model: v1 frame shape, ids, lane failure isolation."""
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
    def track(self, img, **kw):
        assert kw["persist"] and kw["conf"]==0.25
        return [FakeRes()]

def test_frame_shape():
    s=perception.PerceptionSession(model=FakeModel())
    f=s.process_frame(np.zeros((360,640,3),dtype=np.uint8))
    assert set(f)=={"corridor","projected","path","boxes"}, f.keys()
    car,person=f["boxes"]
    for k,v in {"kind":"vehicle","label":"Car","conf":0.912,"unknown":False,
                "x":0.1,"y":0.5,"w":0.2,"h":0.25,"id":"obj_007"}.items():
        assert car[k]==v, (k,car)
    assert person["kind"]=="person" and "id" not in person

def test_lane_failure_degrades():
    s=perception.PerceptionSession(model=FakeModel())
    s.tracker.update=lambda img,boxes=(): (_ for _ in ()).throw(RuntimeError("boom"))
    f=s.process_frame(np.zeros((360,640,3),dtype=np.uint8))
    assert f["corridor"]==[] and f["path"]["source"]=="fallback" and len(f["boxes"])==2

def test_sessions_have_separate_trackers():
    a=perception.PerceptionSession(model=FakeModel())
    b=perception.PerceptionSession(model=FakeModel())
    assert a.tracker is not b.tracker

if __name__=="__main__":
    test_frame_shape(); test_lane_failure_degrades(); test_sessions_have_separate_trackers()
    print("test_perception: all passed")
