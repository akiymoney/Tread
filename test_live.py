"""Live endpoint tests: auth, echo, latest-frame-wins drop counting. Fake session, no YOLO."""
import json, os, time
os.environ.setdefault("TREAD_PASSWORD", "test")
import main
from fastapi.testclient import TestClient

class FakeSession:
    def process_frame(self, img):
        time.sleep(0.05)
        return {"corridor": [], "path": {"source": "none", "conf": 0}, "boxes": []}
main.PerceptionSession = FakeSession
# rewire endpoint with the fake factory
from live import make_live_endpoint
main.app.router.routes = [r for r in main.app.router.routes if getattr(r, "path", "") != "/api/live"]
main.app.websocket("/api/live")(make_live_endpoint(main._ws_authenticated, FakeSession))

import cv2 as _cv2, numpy as _np
JPEG = _cv2.imencode(".jpg", _np.full((36, 64, 3), 90, _np.uint8))[1].tobytes()  # decodable, so process_frame actually runs

def _reset_scheduler():
    # Each test runs on a fresh event loop (TestClient portal / asyncio.run),
    # but live._scheduler is module-global: its runner task and wake Event stay
    # bound to the first test's loop, which is closed by the second test, so
    # no runner ever starts there and receive_text() hangs until CI timeout.
    # A fresh Scheduler per test binds to that test's loop.
    import live
    live._scheduler = live.Scheduler(lambda session, data: live._process(session, data))

def test_open_without_password():
    _reset_scheduler()
    # password gate removed by owner decision 2026-12-20
    c = TestClient(main.app)
    with c.websocket_connect("/api/live") as ws:
        ws.send_text(json.dumps({"seq": 0, "t_capture": 1}))
        ws.send_bytes(JPEG)
        assert json.loads(ws.receive_text())["seq"] == 0

def test_echo_and_drops():
    _reset_scheduler()
    c = TestClient(main.app)
    r = c.post("/api/login", json={"password": "test"})
    cookie = r.headers["set-cookie"].split(";")[0]
    with c.websocket_connect("/api/live", headers={"cookie": cookie}) as ws:
        for seq in range(3):
            ws.send_text(json.dumps({"seq": seq, "t_capture": 1000 + seq}))
            ws.send_bytes(JPEG)
            first = json.loads(ws.receive_text())
            assert first["seq"] == seq and first["t_capture"] == 1000 + seq, first
            assert "processing_ms" in first and {"corridor", "path", "boxes"} <= set(first["frame"])


def test_drops_under_load_deterministic():
    """Block processing explicitly, flood, release: newest wins, drops counted."""
    _reset_scheduler()
    import asyncio, threading
    from live import make_live_endpoint
    gate = threading.Event(); entered = threading.Event()
    class BlockingSession:
        def process_frame(self, img):
            entered.set(); gate.wait(5)
            return {"corridor": [], "projected": [], "path": {"source": "none", "conf": 0}, "boxes": []}
    class FakeWS:
        cookies = {}
        def __init__(self):
            self.inbox = asyncio.Queue(); self.sent = []
        async def accept(self): pass
        async def close(self, code=1000): pass
        async def receive(self): return await self.inbox.get()
        async def send_json(self, obj): self.sent.append(obj)
    async def run():
        ws = FakeWS()
        task = asyncio.create_task(make_live_endpoint(lambda w: True, BlockingSession)(ws))
        await ws.inbox.put({"type": "websocket.receive", "text": json.dumps({"seq": 0, "t_capture": 0})})
        await ws.inbox.put({"type": "websocket.receive", "bytes": JPEG})
        while not entered.is_set(): await asyncio.sleep(0.01)  # frame 0 processing, blocked
        for seq in range(1, 6):  # flood while blocked: 1-4 superseded, 5 pending
            await ws.inbox.put({"type": "websocket.receive", "text": json.dumps({"seq": seq, "t_capture": seq})})
            await ws.inbox.put({"type": "websocket.receive", "bytes": JPEG})
        await asyncio.sleep(0.2)  # let receiver consume flood into pending slot
        gate.set()
        for _ in range(100):
            if ws.sent and ws.sent[-1].get("seq") == 5: break
            await asyncio.sleep(0.05)
        await ws.inbox.put({"type": "websocket.disconnect"})
        await asyncio.wait_for(task, timeout=5)
        return ws.sent
    sent = asyncio.run(run())
    assert [m["seq"] for m in sent] == [0, 5], sent
    assert sent[-1]["dropped"] == 4, sent

def test_detector_crash_is_flagged_not_empty_road():
    _reset_scheduler()
    import live
    class CrashSession:
        def process_frame(self, img): raise RuntimeError("detector boom")
    # endpoint closure uses live._scheduler global; swap factory via new route is
    # messy, so drive the scheduler process path the endpoint uses directly.
    import asyncio
    class FakeWS:
        cookies = {}
        def __init__(self): self.sent = []
        async def send_json(self, obj): self.sent.append(obj)
    async def run():
        sched = live.Scheduler(lambda session, data: live._process(session, data))
        conn = live._Conn(FakeWS(), CrashSession())
        sched.add(conn)
        sched.submit(conn, ({"seq": 7, "t_capture": 42}, JPEG))
        for _ in range(100):
            if conn.ws.sent: break
            await asyncio.sleep(0.02)
        sched.remove(conn)
        return conn.ws.sent
    import logging
    records = []
    class Cap(logging.Handler):
        def emit(self, r): records.append(r)
    live.log.addHandler(Cap()); live.log.setLevel(logging.DEBUG)
    try:
        sent = asyncio.run(run())
    finally:
        live.log.handlers.clear()
    assert any(r.levelno >= logging.ERROR and r.exc_info
               and "detector boom" in str(r.exc_info[1]) for r in records), records
    assert sent and sent[0]["detection_error"] is True, sent
    assert sent[0]["frame"]["error"] == "detection_failed", sent
    assert sent[0]["frame"]["boxes"] == [], sent

def test_undecodable_frame_is_flagged():
    import live
    import logging
    records = []
    class Cap(logging.Handler):
        def emit(self, r): records.append(r.getMessage())
    live.log.addHandler(Cap()); live.log.setLevel(logging.DEBUG)
    try:
        frame = live._process(FakeSession(), b"not a jpeg")
    finally:
        live.log.handlers.clear()
    assert any("undecodable" in m for m in records), records
    assert not any("not a jpeg" in m for m in records), records  # no frame data
    assert frame["error"] == "detection_failed" and frame["boxes"] == [], frame

if __name__ == "__main__":
    test_open_without_password(); test_echo_and_drops(); test_drops_under_load_deterministic()
    test_detector_crash_is_flagged_not_empty_road(); test_undecodable_frame_is_flagged()
    print("test_live: all passed")
