"""Pure-function tests for significance.evaluate (live v2 parity).
Run: python3 test_significance.py"""
from significance import evaluate, events, AREA_THRESHOLDS


def box(oid="obj_001", label="Car", kind="vehicle", state="confirmed",
        cx=0.5, by=0.9, w=0.2, h=0.2, conf=0.8):
    # placed by bottom-center (cx, by), as live
    return {"id": oid, "label": label, "track_label": label, "kind": kind,
            "state": state, "conf": conf,
            "x": cx - w / 2, "y": by - h, "w": w, "h": h}


def frames(*box_lists, step_ms=1000):
    return [{"seq": i, "t_capture": i * step_ms,
             "frame": {"boxes": list(bs)}}
            for i, bs in enumerate(box_lists)]


def test_area_thresholds_per_class():
    # car >3 (w*h*100; h=0.2 so area = w*20)
    assert events(frames([box(w=0.15)])) == []            # exactly 3%
    assert len(events(frames([box(w=0.151)]))) == 1       # 3.02%
    assert events(frames([box(label="Truck", w=0.25)])) == []   # exactly 5%
    assert len(events(frames([box(label="Bus", w=0.251)]))) == 1
    p = lambda h: box(label="Person", kind="person", w=0.1, h=h)
    assert events(frames([p(0.05)])) == []                # exactly 0.5%
    assert len(events(frames([p(0.051)]))) == 1


def test_drop_hysteresis():
    d = evaluate(frames([box(w=0.16)], [box(w=0.13)], [box(w=0.12)],
                        [box(w=0.13)]))
    # 3.2 enters, 2.6 stays (>=2.5), 2.4 drops, 2.6 cannot re-enter
    assert [x["narration_eligible"] for x in d] == [True, True, False, False]
    assert [x["narration_event"] for x in d] == [True, False, False, False]


def test_grid_bottom_center_top_silent():
    for cx, zone in [(0.16, "left"), (0.5, "ahead"), (0.83, "right")]:
        for by in (0.5, 0.9):
            ev = events(frames([box(cx=cx, by=by)]))
            assert len(ev) == 1 and ev[0]["zone"] == zone, (cx, by)
        assert events(frames([box(cx=cx, by=0.2)])) == []  # top row
    # bottom-center, not box center: tall box centered in top row but
    # meeting the road in the middle row speaks
    ev = events(frames([box(cx=0.5, by=0.5, h=0.6)]))
    assert ev and ev[0]["zone"] == "ahead"


def test_unconfirmed_never_narrates():
    for st in ("detected", "provisional", None):
        assert events(frames([box(state=st, w=0.5, h=0.5)])) == []


def test_zone_occupancy_once_and_rearm_4s():
    car = lambda oid="a": box(oid=oid)
    fs = frames([car()], [car()], [car("b")], [], [car()], [car()],
                [], [], [], [], [car()])
    # t=0 announce; stays/new ID silent; empty at 3s, back at 4s (1s
    # empty) suppressed; empty 6-9s, back at 10s (4s empty) announces
    assert [e["frame_index"] for e in events(fs)] == [0, 10]


def test_edge_flicker_hysteresis():
    fs = frames([box(cx=0.32)], [box(cx=0.35)], [box(cx=0.32)],
                [box(cx=0.38)])
    ev = events(fs)
    assert [e["zone"] for e in ev] == ["left", "ahead"]


def test_biggest_box_wins_zone():
    ev = events(frames([box(oid="small", w=0.16), box(oid="big", w=0.3)]))
    assert len(ev) == 1 and ev[0]["object_id"] == "big"
    assert ev[0]["reason"] == "car_ahead"


def test_failed_frames_are_not_empty():
    err = lambda i: {"seq": i, "t_capture": i * 1000,
                     "error": "detection_failed",
                     "frame": {"boxes": [], "error": "detection_failed"}}
    fs = frames([box()]) + [err(i) for i in range(1, 8)] + \
        [{"seq": 8, "t_capture": 8000, "frame": {"boxes": [box()]}}]
    assert [e["frame_index"] for e in events(fs)] == [0]


def test_malformed_ignored():
    assert evaluate([{"frame": {"boxes": [{"id": "x"}, "junk", None]}},
                     None, {"boxes": []}]) == []


def test_thresholds_recorded():
    d = evaluate(frames([box()]))[0]
    th = d["thresholds"]["area_thresholds_percent"]
    assert th["car"] == {"speak_above": 3.0, "drop_below": 2.5}
    assert th["truck"]["speak_above"] == 5.0
    assert th["person"] == {"speak_above": 0.5, "drop_below": 0.4}
    assert AREA_THRESHOLDS["bus"] == (5.0, 4.5)
    assert d["area_percent"] == 4.0 and d["zone"] == "ahead"


if __name__ == "__main__":
    for name, fn in sorted(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
    print("test_significance: ok")
