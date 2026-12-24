"""Live lanes: opt-in, boxes first, latest wins, failure isolation.
Fake lane process; no model, no weights, no upstream code."""
import asyncio
import os
import threading
import time

import live


class FakeWS:
    def __init__(self):
        self.sent = []

    async def send_json(self, obj):
        self.sent.append(obj)


def _box_process(session, data):
    return {"corridor": [], "projected": [],
            "path": {"source": "none", "conf": 0}, "boxes": []}


async def _drive(sched, conn, seqs, want, timeout=5):
    sched.add(conn)
    for seq in seqs:
        sched.submit(conn, ({"seq": seq, "t_capture": seq}, b"jpeg"))
        await asyncio.sleep(0.05)  # let boxes drain; pending is newest-only
    t0 = time.time()
    while len(conn.ws.sent) < want and time.time() - t0 < timeout:
        await asyncio.sleep(0.02)
    sched.remove(conn)
    await asyncio.sleep(0.05)
    return conn.ws.sent


def test_disabled_no_lane_messages():
    sched = live.Scheduler(_box_process, lane_process=lambda d: 1 / 0,
                           lanes_enabled=False)
    sent = asyncio.run(_drive(sched, live._Conn(FakeWS(), None), [0, 1], 2))
    assert [m["seq"] for m in sent] == [0, 1]
    assert all(m.get("type") != "lanes" for m in sent), sent


def test_boxes_first_then_lanes_same_seq():
    def slow_lanes(data):
        time.sleep(0.15)
        return {"lanes": [{"slot": 1, "points": [[0.3, 1.0], [0.45, 0.6]]}],
                "lane_ms": 150, "model": "ufldv2_culane_res18"}
    sched = live.Scheduler(_box_process, lane_process=slow_lanes,
                           lanes_enabled=True)
    sent = asyncio.run(_drive(sched, live._Conn(FakeWS(), None), [7], 2))
    assert sent[0].get("type") != "lanes" and sent[0]["seq"] == 7, sent
    assert sent[1]["type"] == "lanes" and sent[1]["seq"] == 7, sent
    assert sent[1]["lanes"][0]["slot"] == 1 and sent[1]["lane_ms"] == 150


def test_lane_latest_wins_no_queue():
    gate = threading.Event()
    entered = threading.Event()
    calls = []

    def blocking_lanes(data):
        calls.append(data)
        entered.set()
        gate.wait(5)
        return {"lanes": [], "lane_ms": 1, "model": "ufldv2_culane_res18"}

    async def run():
        sched = live.Scheduler(_box_process, lane_process=blocking_lanes,
                               lanes_enabled=True)
        conn = live._Conn(FakeWS(), None)
        sched.add(conn)
        sched.submit(conn, ({"seq": 0, "t_capture": 0}, b"f0"))
        while not entered.is_set():
            await asyncio.sleep(0.01)
        for seq in (1, 2, 3):  # 1,2 superseded while lanes busy
            sched.submit(conn, ({"seq": seq, "t_capture": seq},
                                f"f{seq}".encode()))
        await asyncio.sleep(0.1)
        gate.set()
        t0 = time.time()
        while len([m for m in conn.ws.sent if m.get("type") == "lanes"]) < 2 \
                and time.time() - t0 < 5:
            await asyncio.sleep(0.02)
        sched.remove(conn)
        return conn.ws.sent

    sent = asyncio.run(run())
    lane_seqs = [m["seq"] for m in sent if m.get("type") == "lanes"]
    assert lane_seqs == [0, 3], sent
    assert calls == [b"f0", b"f3"], calls


def test_lane_failure_never_breaks_boxes():
    def boom(data):
        raise RuntimeError("lane boom")
    sched = live.Scheduler(_box_process, lane_process=boom,
                           lanes_enabled=True)
    sent = asyncio.run(_drive(sched, live._Conn(FakeWS(), None), [3], 2))
    box = [m for m in sent if m.get("type") != "lanes"]
    lane = [m for m in sent if m.get("type") == "lanes"]
    assert box and box[0]["detection_error"] is False, sent
    assert lane and lane[0]["error"] == "lanes_unavailable", sent
    assert lane[0]["lanes"] == [] and lane[0]["lane_ms"] is None


def test_env_switch():
    import lanes
    old = os.environ.pop("LANES_ENABLED", None)
    try:
        assert lanes.enabled() is False
        os.environ["LANES_ENABLED"] = "1"
        assert lanes.enabled() is True
        os.environ["LANES_ENABLED"] = "off"
        assert lanes.enabled() is False
    finally:
        os.environ.pop("LANES_ENABLED", None)
        if old is not None:
            os.environ["LANES_ENABLED"] = old


if __name__ == "__main__":
    test_disabled_no_lane_messages()
    test_boxes_first_then_lanes_same_seq()
    test_lane_latest_wins_no_queue()
    test_lane_failure_never_breaks_boxes()
    test_env_switch()
    print("test_lanes: all passed")
