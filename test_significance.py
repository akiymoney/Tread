"""Pure-function tests for significance.evaluate. Run: python3 test_significance.py"""
from significance import evaluate, events, GROWTH_AREA_MIN


def box(oid="obj_001", label="Car", kind="vehicle", state="confirmed",
        cx=0.5, cy=0.6, w=0.1, h=0.1, conf=0.8):
    return {"id": oid, "label": label, "track_label": label, "kind": kind,
            "state": state, "conf": conf,
            "x": cx - w / 2, "y": cy - h / 2, "w": w, "h": h}


def frames(*box_lists):
    return [{"seq": i, "frame": {"boxes": list(bs)}}
            for i, bs in enumerate(box_lists)]


def test_center_prominent_after_persistence():
    # area 1.2% center: eligible only once persistent (3rd obs)
    b = lambda: box(w=0.12, h=0.10)
    d = evaluate(frames([b()], [b()], [b()], [b()]))
    assert [x["narration_eligible"] for x in d] == [False, False, True, True]
    assert [x["narration_event"] for x in d] == [False, False, True, False]  # dedupe
    assert d[2]["reason"] == "center_prominent"
    assert d[2]["position"] == {"horizontal": "center", "vertical": "middle",
                                "center_x": 0.5, "center_y": 0.6}
    assert abs(d[2]["area_percent"] - 1.2) < 1e-9


def test_unconfirmed_never_narrates():
    b = lambda: box(state="detected", w=0.5, h=0.5)  # huge but unconfirmed
    assert events(frames([b()], [b()], [b()])) == []


def test_huge_confirmed_immediate():
    d = evaluate(frames([box(w=0.4, h=0.4)]))  # 16% confirmed, first obs
    assert d[0]["narration_event"] and d[0]["reason"] == "huge_confirmed"


def test_rapid_growth_sustained():
    areas = [0.1, 0.12, 0.3, 0.6]  # % ; w=h=sqrt(area/100)
    import math
    fs = frames(*[[box(w=math.sqrt(a / 100), h=math.sqrt(a / 100))] for a in areas])
    d = evaluate(fs)
    assert d[-1]["triggers"]["rapid_growth"] and d[-1]["narration_event"]
    assert d[-1]["reason"] == "rapid_growth_near_center"


def test_single_spike_is_jitter_not_growth():
    import math
    areas = [0.2, 0.2, 0.2, 4.0, 0.2]  # one-frame spike downtown-style
    fs = frames(*[[box(cx=0.28, w=math.sqrt(a / 100), h=math.sqrt(a / 100))]
                  for a in areas])
    d = evaluate(fs)
    assert not any(x["triggers"]["rapid_growth"] for x in d)
    assert events(fs) == []


def test_edge_prominent_needs_persistence():
    b = lambda: box(cx=0.1, w=0.25, h=0.24)  # 6% left edge
    d = evaluate(frames([b()], [b()], [b()]))
    assert [x["narration_event"] for x in d] == [False, False, True]
    assert d[2]["reason"] == "prominent_area"


def test_rearm_after_clearing():
    big = lambda: box(w=0.12, h=0.10)
    small = lambda: box(w=0.02, h=0.02)
    fs = frames([big()], [big()], [big()], [small()], [small()],
                [small()], [big()])
    ev = events(fs)
    assert [e["frame_index"] for e in ev] == [2, 6]


def test_person_long_axis():
    # tall narrow: area only 1.6% but long axis 16%
    b = lambda: box(label="Person", kind="person", w=0.10, h=0.16)
    d = evaluate(frames([b()], [b()], [b()]))
    assert d[2]["narration_event"] and d[2]["triggers"]["area_floor"]


def test_gap_resets_persistence():
    b = lambda: box(w=0.12, h=0.10)
    fs = frames([b()], [b()], [], [], [], [], [], [], [b()])
    d = evaluate(fs)
    assert d[-1]["persistence_frames"] == 1 and not d[-1]["narration_eligible"]


def test_malformed_ignored():
    assert evaluate([{"frame": {"boxes": [{"id": "x"}, "junk", None]}},
                     None, {"boxes": []}]) == []


def test_small_center_car_doubling_triggers():
    # The review example: center car reaching only 0.3% area, doubling.
    # Old 0.5% growth floor blocked this; evidence floor is 0.25%.
    import math
    areas = [0.075, 0.08, 0.15, 0.30]
    fs = frames(*[[box(w=math.sqrt(a / 100), h=math.sqrt(a / 100))]
                  for a in areas])
    d = evaluate(fs)
    assert d[-1]["triggers"]["rapid_growth"] and d[-1]["narration_event"]
    assert d[-1]["reason"] == "rapid_growth_near_center"


def test_growth_below_floor_stays_silent():
    # Downtown obj_006-style bogus regrowth peaked at 0.17%: below floor.
    import math
    areas = [0.04, 0.05, 0.12, 0.17]
    fs = frames(*[[box(w=math.sqrt(a / 100), h=math.sqrt(a / 100))]
                  for a in areas])
    d = evaluate(fs)
    assert not d[-1]["triggers"]["rapid_growth"]
    assert events(fs) == []


def test_triggers_and_thresholds_recorded():
    d = evaluate(frames([box(cx=0.7, w=0.4, h=0.4)]))[0]  # 16%, near-center edge
    t = d["triggers"]
    assert t["huge_area"] is True
    assert t["near_center_position"] is True
    assert t["center_position"] is False
    assert "growth_sustained" in t
    th = d["thresholds"]
    assert th["growth_area_min_percent"] == GROWTH_AREA_MIN == 0.25
    assert th["vehicle_huge_area_percent"] == 10.0
    assert th["rearm_absent_frames"] == 3
    assert d["absent_frames_before"] == 0


def test_rearm_after_vanishing():
    big = lambda: box(w=0.12, h=0.10)  # 1.2% center
    # event at f2, vanish 3 frames, return eligible -> re-emits
    fs = frames([big()], [big()], [big()], [], [], [], [big()])
    ev = events(fs)
    assert [e["frame_index"] for e in ev] == [2, 6]
    assert ev[1]["absent_frames_before"] == 3
    # vanish only 2 frames -> still deduped
    fs2 = frames([big()], [big()], [big()], [], [], [big()])
    assert [e["frame_index"] for e in events(fs2)] == [2]


def test_failed_frames_are_not_vanishing():
    big = lambda: box(w=0.12, h=0.10)  # 1.2% center, event at 3rd obs
    err = lambda i: {"seq": i, "error": "detection_failed",
                     "frame": {"boxes": [], "error": "detection_failed"}}
    # 6 failed frames would rearm + reset the segment if counted as absence
    fs = frames([big()], [big()], [big()]) + [err(i) for i in range(3, 9)] \
        + [{"seq": 9, "frame": {"boxes": [big()]}}]
    ev = events(fs)
    assert [e["frame_index"] for e in ev] == [2], ev  # no re-announce
    d = evaluate(fs)
    assert d[-1]["absent_frames_before"] == 0
    assert d[-1]["persistence_frames"] == 4  # segment survived the outage
    # top-level detection_error shape (live result) also counts as failed
    fs2 = frames([big()], [big()], [big()]) \
        + [{"seq": i, "detection_error": True, "frame": {"boxes": []}}
           for i in range(3, 7)] \
        + [{"seq": 7, "frame": {"boxes": [big()]}}]
    assert [e["frame_index"] for e in events(fs2)] == [2]


if __name__ == "__main__":
    for name, fn in sorted(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
    print("test_significance: ok")
