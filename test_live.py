"""Live endpoint tests: auth, echo, latest-frame-wins drop counting. Fake session, no YOLO."""
import json, os, time
os.environ.setdefault("TREAD_PASSWORD", "test")
import main
from fastapi.testclient import TestClient

class FakeSession:
    def process_frame(self, img):
        time.sleep(0.05)
        return {"corridor": [], "path": {"source": "fallback", "conf": 0.0}, "boxes": []}
main.PerceptionSession = FakeSession
# rewire endpoint with the fake factory
from live import make_live_endpoint
main.app.router.routes = [r for r in main.app.router.routes if getattr(r, "path", "") != "/api/live"]
main.app.websocket("/api/live")(make_live_endpoint(main._ws_authenticated, FakeSession))

JPEG = bytes.fromhex("ffd8ffe000104a46494600010100000100010000ffdb004300") + b"\x08"*64 + bytes.fromhex("ffd9")

def test_open_without_password():
    # password gate removed by owner decision 2026-12-20
    c = TestClient(main.app)
    with c.websocket_connect("/api/live") as ws:
        ws.send_text(json.dumps({"seq": 0, "t_capture": 1}))
        ws.send_bytes(JPEG)
        assert json.loads(ws.receive_text())["seq"] == 0

def test_echo_and_drops():
    c = TestClient(main.app)
    r = c.post("/api/login", json={"password": "test"})
    cookie = r.headers["set-cookie"].split(";")[0]
    with c.websocket_connect("/api/live", headers={"cookie": cookie}) as ws:
        for seq in range(3):
            ws.send_text(json.dumps({"seq": seq, "t_capture": 1000 + seq}))
            ws.send_bytes(JPEG)
            first = json.loads(ws.receive_text())
            assert first["seq"] == seq and first["t_capture"] == 1000 + seq, first
            assert "processing_ms" in first and set(first["frame"]) == {"corridor", "path", "boxes"}


def test_drops_under_load_deterministic():
    """Flood a slow fake session through the endpoint directly: newest wins, drops counted."""
    import asyncio
    from live import make_live_endpoint

    class SlowSession:
        def process_frame(self, img):
            time.sleep(0.2)
            return {"corridor": [], "path": {"source": "fallback", "conf": 0.0}, "boxes": []}

    class FakeWS:
        cookies = {}
        def __init__(self):
            self.inbox = asyncio.Queue()
            self.sent = []
        async def accept(self): pass
        async def close(self, code=1000): pass
        async def receive(self): return await self.inbox.get()
        async def send_json(self, obj): self.sent.append(obj)

    async def run():
        ws = FakeWS()
        task = asyncio.create_task(make_live_endpoint(lambda w: True, SlowSession)(ws))
        await asyncio.sleep(0.05)
        for seq in range(6):
            await ws.inbox.put({"type": "websocket.receive", "text": json.dumps({"seq": seq, "t_capture": seq})})
            await ws.inbox.put({"type": "websocket.receive", "bytes": JPEG})
        for _ in range(100):  # deterministic: wait until newest frame processed
            if ws.sent and ws.sent[-1].get("seq") == 5:
                break
            await asyncio.sleep(0.05)
        await ws.inbox.put({"type": "websocket.disconnect"})
        await asyncio.wait_for(task, timeout=5)
        return ws.sent

    sent = asyncio.run(run())
    assert sent, "no frames processed"
    assert sent[-1]["dropped"] >= 3, sent  # most of the flood superseded, counted not queued
    assert sent[-1]["seq"] == 5, sent      # newest frame wins

if __name__ == "__main__":
    test_open_without_password(); test_echo_and_drops(); test_drops_under_load_deterministic()
    print("test_live: all passed")
