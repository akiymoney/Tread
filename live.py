"""Multi-driver live streaming endpoint.

Many phones at once: each connection has its own ID, pending slot (newest
frame only) and tracker (in its PerceptionSession); one shared detector
model is fed by a fair round-robin scheduler, one frame at a time.
No password/account. Frames in memory only, never stored.
Protocol: client text header {seq,t_capture,gps?} then binary JPEG;
server {seq,t_capture,processing_ms,dropped,conn_id,frame}.
Road-feature observations (traffic light/stop sign only) are saved
best-effort to shared road memory; failure never breaks the stream.
"""
import asyncio, json, time, uuid
from collections import deque
from fastapi import WebSocket, WebSocketDisconnect
import road_memory

MAX_FRAME_BYTES = 256 * 1024
MAX_SESSION_S = 30 * 60
IDLE_TIMEOUT_S = 30
MAX_CONNECTIONS = 50

class FairScheduler:
    """Round-robin over connections; newest frame per connection only."""
    def __init__(self, process):
        self.process = process  # async (conn_id, header, data) -> result dict
        self.pending = {}       # conn_id -> (header, data, future-ish queue)
        self.order = deque()
        self.dropped = {}
        self._wake = asyncio.Event()
        self._task = None
    def submit(self, conn_id, header, data, out_queue):
        if conn_id in self.pending:
            self.dropped[conn_id] = self.dropped.get(conn_id, 0) + 1
        else:
            self.order.append(conn_id)
        self.pending[conn_id] = (header, data, out_queue)
        self._wake.set()
        if self._task is None or self._task.done():
            self._task = asyncio.create_task(self._run())
    def remove(self, conn_id):
        self.pending.pop(conn_id, None)
    async def _run(self):
        while self.order:
            conn_id = self.order.popleft()
            item = self.pending.pop(conn_id, None)
            if item is None:
                continue
            header, data, out_queue = item
            try:
                result = await self.process(conn_id, header, data)
                result["dropped"] = self.dropped.get(conn_id, 0)
                out_queue.put_nowait(result)
            except Exception:
                pass
        self._task = None

_sessions = {}
_scheduler = None

def _get_scheduler(session_factory):
    global _scheduler
    if _scheduler is None:
        async def process(conn_id, header, data):
            session = _sessions.get(conn_id)
            if session is None:
                session = _sessions[conn_id] = session_factory()
            t0 = time.monotonic()
            frame = await asyncio.to_thread(_process, session, data)
            # shared road memory: features only, background, never blocks
            try:
                for obs in road_memory.observations_from_frame(
                        frame, header, header.get("drive_id") or conn_id,
                        header.get("app_version")):
                    road_memory.record_async(obs)
            except Exception:
                pass
            return {"seq": header.get("seq"), "t_capture": header.get("t_capture"),
                    "conn_id": conn_id,
                    "processing_ms": round((time.monotonic()-t0)*1000),
                    "frame": frame}
        _scheduler = FairScheduler(process)
    return _scheduler

def make_live_endpoint(is_authenticated, session_factory):
    async def live(ws: WebSocket):
        if len(_sessions) >= MAX_CONNECTIONS:
            await ws.accept(); await ws.send_json({"error":"full","detail":"Server full, try again shortly."}); await ws.close(code=4409); return
        await ws.accept()
        conn_id = uuid.uuid4().hex[:12]
        scheduler = _get_scheduler(session_factory)
        out_queue = asyncio.Queue()
        started = time.monotonic()
        async def receiver():
            header = None
            while True:
                msg = await asyncio.wait_for(ws.receive(), timeout=IDLE_TIMEOUT_S)
                if msg["type"] == "websocket.disconnect":
                    raise WebSocketDisconnect()
                if msg.get("text") is not None:
                    try: header = json.loads(msg["text"])
                    except ValueError: header = None
                elif msg.get("bytes") is not None and header is not None:
                    if len(msg["bytes"]) <= MAX_FRAME_BYTES:
                        scheduler.submit(conn_id, header, msg["bytes"], out_queue)
                    header = None
        recv = asyncio.create_task(receiver())
        try:
            while time.monotonic() - started < MAX_SESSION_S:
                if recv.done(): break
                try:
                    result = await asyncio.wait_for(out_queue.get(), timeout=1)
                    await ws.send_json(result)
                except asyncio.TimeoutError:
                    continue
        except (WebSocketDisconnect, asyncio.TimeoutError):
            pass
        finally:
            recv.cancel(); scheduler.remove(conn_id); _sessions.pop(conn_id, None)
    return live

def _process(session, jpeg_bytes):
    import cv2, numpy as np
    try: img = cv2.imdecode(np.frombuffer(jpeg_bytes, np.uint8), cv2.IMREAD_COLOR)
    except Exception: img = None
    if img is None:
        return {"corridor": [], "projected": [], "path": {"source": "none", "conf": 0}, "boxes": []}
    return session.process_frame(img)
