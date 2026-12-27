"""Pure-function tests for significance.evaluate (live v2 parity).
Run: python3 test_significance.py"""
import re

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


def test_area_thresholds_one_vehicle_row_by_kind():
    # One vehicle row by kind, not label (w*h*100; h=0.2, area = w*20):
    # Vehicle/Car/Truck/Bus at the same size get the same result, and
    # older recordings with no kind field use the vehicle row too.
    for label in ("Vehicle", "Car", "Truck", "Bus"):
        assert events(frames([box(label=label, w=0.15)])) == [], label
        ev = events(frames([box(label=label, w=0.155)]))  # 3.1% speaks
        assert len(ev) == 1 and ev[0]["tier"] == "normal", label
        old = box(label=label, w=0.155)
        del old["kind"]                                   # older recording
        assert len(events(frames([old]))) == 1, label
    p = lambda h: box(label="Person", kind="person", w=0.1, h=h)
    assert events(frames([p(0.05)])) == []                # exactly 0.5%
    assert len(events(frames([p(0.051)]))) == 1          # person unchanged


def test_drop_hysteresis():
    # Near: 3.0 silent, 3.1 speaks, holds at 2.0, lets go at 1.9;
    # 2.6 after letting go cannot re-enter (must pass 3 again).
    d = evaluate(frames([box(w=0.15)], [box(w=0.155)], [box(w=0.1)],
                        [box(w=0.095)], [box(w=0.13)]))
    assert [x["area_percent"] for x in d] == [3.0, 3.1, 2.0, 1.9, 2.6]
    assert [x["narration_eligible"] for x in d] == \
        [False, True, True, False, False]
    assert [x["narration_event"] for x in d] == \
        [False, True, False, False, False]


def test_wobble_speaks_once():
    # 2.2-3.4 wobble: far/quiet first, speaks once at 3.4, then the
    # 2.0 let-go line holds it through every dip to 2.2.
    d = evaluate(frames(*[[box(w=w)] for w in
                          (0.11, 0.17, 0.11, 0.17, 0.11, 0.17)]))
    assert [x["narration_event"] for x in d] == \
        [False, True, False, False, False, False]
    assert [x["narration_eligible"] for x in d] == \
        [False, True, True, True, True, True]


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
    assert th == {"vehicle": {"speak_above": 3.0, "drop_below": 2.0},
                  "person": {"speak_above": 0.5, "drop_below": 0.4}}
    assert AREA_THRESHOLDS == {"vehicle": (3.0, 2.0), "person": (0.5, 0.4)}
    vc = d["thresholds"]["very_close_thresholds_percent"]
    assert vc == {"vehicle": {"speak_above": 8.0, "drop_below": 5.0},
                  "person": {"speak_above": 3.0, "drop_below": 2.5}}
    assert d["tier"] == "normal" and d["count"] == 1
    assert d["area_percent"] == 4.0 and d["zone"] == "ahead"


def test_very_close_thresholds_one_vehicle_row():
    # Vehicle very close >8 (h=0.2 => area=w*20), same for every label;
    # person >3 unchanged (w=0.1).
    for label in ("Vehicle", "Car", "Truck", "Bus"):
        ev = events(frames([box(label=label, w=0.4)]))
        assert len(ev) == 1 and ev[0]["tier"] == "normal", label   # 8.0%
        ev = events(frames([box(label=label, w=0.405)]))
        assert len(ev) == 1 and ev[0]["tier"] == "very_close", label  # 8.1%
    assert events(frames([box(w=0.405)]))[0]["reason"] == \
        "car_ahead_very_close"
    p = lambda h: box(label="Person", kind="person", w=0.1, h=h)
    assert events(frames([p(0.3)]))[0]["tier"] == "normal"   # exactly 3%
    assert events(frames([p(0.31)]))[0]["tier"] == "very_close"
    assert VERY_CLOSE_THRESHOLDS == {"vehicle": (8.0, 5.0),
                                     "person": (3.0, 2.5)}


def test_live_and_significance_numbers_match():
    # The two copies of the numbers (index.html live, significance.py
    # replay) must stay identical: parse the live rows and compare.
    html = open("index.html").read()

    def live_row(name):
        m = re.search(r"var %s=\{([^}]*)\}" % name, html)
        assert m, name
        return {k: (float(a), float(b)) for k, a, b in
                re.findall(r"(\w+):\[([\d.]+),([\d.]+)\]", m.group(1))}

    assert live_row("LIVE_AREA") == AREA_THRESHOLDS
    assert live_row("LIVE_VC_AREA") == VERY_CLOSE_THRESHOLDS


def test_same_recording_as_live():
    # Same recording as test_live_narration.js: areas 3.0, 3.1, 8.0,
    # 8.1, 5.0, 4.9, 2.0, 1.9 ahead, one frame a second. Live and
    # significance must agree: normal event at frame 1, very-close
    # event at frame 3, nothing else.
    widths = (0.15, 0.155, 0.4, 0.405, 0.25, 0.245, 0.1, 0.095)
    d = evaluate(frames(*[[box(label="Vehicle", w=w)] for w in widths]))
    assert [x["area_percent"] for x in d] == \
        [3.0, 3.1, 8.0, 8.1, 5.0, 4.9, 2.0, 1.9]
    assert [(x["frame_index"], x["tier"]) for x in d
            if x["narration_event"]] == [(1, "normal"), (3, "very_close")]
    assert [x["narration_eligible"] for x in d] == \
        [False, True, True, True, True, True, True, False]
    assert [x["very_close"] for x in d] == \
        [False, False, False, True, True, False, False, False]


def test_very_close_escalation_once_and_rearm():
    car = lambda w: box(w=w)
    fs = frames([car(0.2)], [car(0.45)], [car(0.45)], [car(0.26)],
                [car(0.24)], [car(0.3)], [car(0.45)], [car(0.2)],
                [car(0.45)], [car(0.2)], [car(0.45)])
    # 0 normal announce (4%); 1 escalation (9%); once; 5.2 stays VC;
    # 4.8 drops VC; 6 cannot re-enter; 9 back before 3s w/o VC
    # suppressed; VC gone at 7; back at 8 (1s) suppressed; gone at 9;
    # back at 10 is only 1s after last VC-present frame... see below
    ev = events(fs)
    assert [(e["frame_index"], e["tier"]) for e in ev] == \
        [(0, "normal"), (1, "very_close")]


def test_very_close_rearm_after_3s_without():
    car = lambda w: box(w=w)
    fs = frames([car(0.45)], [car(0.2)], [car(0.2)], [car(0.2)],
                [car(0.45)])
    # VC at 0 (9%), gone at 1, back at 4: 3s without very close
    assert [(e["frame_index"], e["tier"]) for e in events(fs)] == \
        [(0, "very_close"), (4, "very_close")]
    fs = frames([car(0.45)], [car(0.2)], [car(0.2)], [car(0.45)])
    assert [e["frame_index"] for e in events(fs)] == [0]  # 2s: suppressed


def test_very_close_drop_hysteresis():
    # Very close: 8.0 not VC, 8.1 is, holds at 5.0, lets go at 4.9;
    # 6 after letting go cannot re-enter (must pass 8 again).
    d = evaluate(frames([box(w=0.4)], [box(w=0.405)], [box(w=0.25)],
                        [box(w=0.245)], [box(w=0.3)]))
    assert [x["very_close"] for x in d] == [False, True, True, False, False]
    p = lambda h: box(label="Person", kind="person", w=0.1, h=h)
    d = evaluate(frames([p(0.31)], [p(0.26)], [p(0.24)], [p(0.28)]))
    assert [x["very_close"] for x in d] == [True, True, False, False]
    t = lambda w: box(label="Truck", w=w)   # truck: same vehicle row
    d = evaluate(frames([t(0.405)], [t(0.25)], [t(0.245)], [t(0.3)]))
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
                        box(oid="c", label="Truck", w=0.5, cx=0.5)]))
    assert len(ev) == 1
    assert ev[0]["object_id"] == "c" and ev[0]["tier"] == "very_close"
    assert ev[0]["count"] == 3 and ev[0]["reason"] == "truck_ahead_very_close"
    # several very close: largest wins
    ev = events(frames([box(oid="a", w=0.45, cx=0.44),
                        box(oid="b", label="Truck", w=0.55, cx=0.56)]))
    assert len(ev) == 1 and ev[0]["object_id"] == "b" and ev[0]["count"] == 2


if __name__ == "__main__":
    for name, fn in sorted(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
    print("test_significance: ok")
