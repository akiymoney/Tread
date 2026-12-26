"""Pure-function tests for significance.evaluate (live v2 parity).
Run: python3 test_significance.py"""
from significance import evaluate, events, AREA_THRESHOLDS, VERY_CLOSE_THRESHOLDS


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


def test_zone_occupancy_once_and_rearm_3s():
    car = lambda oid="a": box(oid=oid)
    fs = frames([car()], [car()], [car("b")], [], [car()], [car()],
                [], [], [], [car()])
    # t=0 announce; stays/new ID silent; empty at 3s, back at 4s (1s
    # empty) suppressed; empty 6-8s, back at 9s (3s empty) announces
    assert [e["frame_index"] for e in events(fs)] == [0, 9]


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
    vc = d["thresholds"]["very_close_thresholds_percent"]
    assert vc["car"] == {"speak_above": 13.0, "drop_below": 11.0}
    assert vc["person"] == {"speak_above": 3.0, "drop_below": 2.5}
    assert d["tier"] == "normal" and d["count"] == 1
    assert d["area_percent"] == 4.0 and d["zone"] == "ahead"


def test_very_close_thresholds_per_class():
    # car >13 (h=0.2 => area=w*20); truck/bus >21; person >3 (w=0.1)
    ev = events(frames([box(w=0.65)]))
    assert len(ev) == 1 and ev[0]["tier"] == "normal"        # exactly 13%
    ev = events(frames([box(w=0.66)]))
    assert len(ev) == 1 and ev[0]["tier"] == "very_close"    # 13.2%
    assert ev[0]["reason"] == "car_ahead_very_close"
    ev = events(frames([box(label="Truck", w=1.05)]))
    assert ev[0]["tier"] == "normal"                         # exactly 21%
    ev = events(frames([box(label="Bus", w=1.06)]))
    assert ev[0]["tier"] == "very_close"
    p = lambda h: box(label="Person", kind="person", w=0.1, h=h)
    assert events(frames([p(0.3)]))[0]["tier"] == "normal"   # exactly 3%
    assert events(frames([p(0.31)]))[0]["tier"] == "very_close"
    assert VERY_CLOSE_THRESHOLDS == {"vehicle": (13.0, 11.0), "car": (13.0, 11.0),
                                     "truck": (21.0, 18.0),
                                     "bus": (21.0, 18.0),
                                     "person": (3.0, 2.5)}


def test_very_close_escalation_once_and_rearm():
    car = lambda w: box(w=w)
    fs = frames([car(0.2)], [car(0.7)], [car(0.7)], [car(0.56)],
                [car(0.54)], [car(0.6)], [car(0.7)], [car(0.2)],
                [car(0.7)], [car(0.2)], [car(0.7)])
    # 0 normal announce; 1 escalation (14%); once; 11.2 stays VC;
    # 10.8 drops VC; 12 cannot re-enter; 14 back before 3s w/o VC
    # suppressed; VC gone at 7; back at 8 (1s) suppressed; gone at 9;
    # back at 10 is only 1s after last VC-present frame... see below
    ev = events(fs)
    assert [(e["frame_index"], e["tier"]) for e in ev] == \
        [(0, "normal"), (1, "very_close")]


def test_very_close_rearm_after_3s_without():
    car = lambda w: box(w=w)
    fs = frames([car(0.7)], [car(0.2)], [car(0.2)], [car(0.2)],
                [car(0.7)])
    # VC at 0, gone at 1, back at 4: 3s without very close
    assert [(e["frame_index"], e["tier"]) for e in events(fs)] == \
        [(0, "very_close"), (4, "very_close")]
    fs = frames([car(0.7)], [car(0.2)], [car(0.2)], [car(0.7)])
    assert [e["frame_index"] for e in events(fs)] == [0]  # 2s: suppressed


def test_very_close_drop_hysteresis():
    d = evaluate(frames([box(w=0.66)], [box(w=0.56)], [box(w=0.54)],
                        [box(w=0.6)]))
    # 13.2 VC, 11.2 stays (>=11), 10.8 drops, 12 cannot re-enter
    assert [x["very_close"] for x in d] == [True, True, False, False]
    p = lambda h: box(label="Person", kind="person", w=0.1, h=h)
    d = evaluate(frames([p(0.31)], [p(0.26)], [p(0.24)], [p(0.28)]))
    assert [x["very_close"] for x in d] == [True, True, False, False]
    t = lambda w: box(label="Truck", w=w)
    d = evaluate(frames([t(1.06)], [t(0.91)], [t(0.89)], [t(1.0)]))
    assert [x["very_close"] for x in d] == [True, True, False, False]


def test_count_recorded_count_change_silent():
    two = [box(oid="a", cx=0.46), box(oid="b", cx=0.56)]
    three = two + [box(oid="c", cx=0.5)]
    ev = events(frames(two, three, [box(oid="a", cx=0.46)]))
    assert len(ev) == 1 and ev[0]["count"] == 2 and ev[0]["tier"] == "normal"
    # mixed vehicles count together; people separate
    mixed = [box(oid="a", cx=0.44), box(oid="b", label="Truck", w=0.3, cx=0.58),
             box(oid="p", label="Person", kind="person", w=0.1, h=0.1, cx=0.5)]
    ev = events(frames(mixed))
    assert sorted((e["kind"], e["count"]) for e in ev) == \
        [("person", 1), ("vehicle", 2)]
    # unconfirmed not counted
    ev = events(frames([box(oid="a"), box(oid="b", state="detected", cx=0.56)]))
    assert len(ev) == 1 and ev[0]["count"] == 1


def test_group_very_close_largest_named():
    ev = events(frames([box(oid="a", cx=0.44),
                        box(oid="b", cx=0.56),
                        box(oid="c", label="Truck", w=1.06, cx=0.5)]))
    assert len(ev) == 1
    assert ev[0]["object_id"] == "c" and ev[0]["tier"] == "very_close"
    assert ev[0]["count"] == 3 and ev[0]["reason"] == "truck_ahead_very_close"
    # several very close: largest wins
    ev = events(frames([box(oid="a", w=0.7, cx=0.44),
                        box(oid="b", label="Truck", w=1.1, cx=0.56)]))
    assert len(ev) == 1 and ev[0]["object_id"] == "b" and ev[0]["count"] == 2


if __name__ == "__main__":
    for name, fn in sorted(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
    print("test_significance: ok")
