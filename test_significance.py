"""Pure-function tests for significance.evaluate. Run: python3 test_significance.py"""
from significance import evaluate, events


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


if __name__ == "__main__":
    for name, fn in sorted(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
    print("test_significance: ok")
