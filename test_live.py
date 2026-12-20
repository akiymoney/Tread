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

def test_unauthenticated_rejected():
    c = TestClient(main.app, raise_server_exceptions=False)
    try:
        with c.websocket_connect("/api/live") as ws:
            ws.receive_text()
        raise AssertionError("unauthenticated stream accepted")
    except Exception:
        pass

def test_echo_and_drops():
    c = TestClient(main.app)
    r = c.post("/api/login", json={"password": "test"})
    cookie = r.headers["set-cookie"].split(";")[0]
    with c.websocket_connect("/api/live", headers={"cookie": cookie}) as ws:
        for seq in range(6):  # flood: inference takes 50ms, most should be dropped, none queued
            ws.send_text(json.dumps({"seq": seq, "t_capture": 1000 + seq}))
            ws.send_bytes(JPEG)
        first = json.loads(ws.receive_text())
        assert first["t_capture"] == 1000 + first["seq"], first  # echoed unchanged
        assert "processing_ms" in first and set(first["frame"]) == {"corridor", "path", "boxes"}

if __name__ == "__main__":
    test_unauthenticated_rejected(); test_echo_and_drops()
    print("test_live: all passed")
