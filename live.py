"""Live streaming endpoint, many drivers at once.

Protocol (WS /api/live):
  client -> text JSON header {"seq": n, "t_capture": <client ms>}, then one binary JPEG
  server -> text JSON {"seq", "t_capture" (echoed), "processing_ms", "dropped", "frame"}

No one-stream lock and no connection cap: each connection has its own
session/tracker and a newest-frame-only pending slot. One shared detector
model is fed by a fair round-robin scheduler (one frame per connection per
round), so a busy server delays everyone equally instead of locking anyone
out. Frames are processed in memory only: never stored, never logged.
Box age honesty is the client's job, measured from t_capture.
"""
import asyncio
import itertools
import json
import time

from fastapi import WebSocket, WebSocketDisconnect

MAX_FRAME_BYTES = 256 * 1024
MAX_SESSION_S = 30 * 60
IDLE_TIMEOUT_S = 30

_ids = itertools.count(1)


class _Conn:
    def __init__(self, ws, session):
        self.id = next(_ids)
        self.ws = ws
        self.session = session
        self.pending = None
        self.dropped = 0
        self.alive = True


class Scheduler:
    """Fair round-robin over connections with a pending frame."""

    def __init__(self, process):
        self.process = process
        self.conns = []
        self._wake = asyncio.Event()
        self._task = None

    def add(self, conn):
        self.conns.append(conn)
        if self._task is None or self._task.done():
            self._task = asyncio.create_task(self._run())
        self._wake.set()

    def remove(self, conn):
        conn.alive = False
        if conn in self.conns:
            self.conns.remove(conn)

    def submit(self, conn, item):
        if conn.pending is not None:
            conn.dropped += 1  # newest wins, counted not queued
        conn.pending = item
        self._wake.set()

    async def _run(self):
        idx = 0
        while self.conns:
            ready = [c for c in self.conns if c.pending is not None]
            if not ready:
                self._wake.clear()
                try:
                    await asyncio.wait_for(self._wake.wait(), timeout=5)
                except asyncio.TimeoutError:
                    pass
                continue
            conn = ready[idx % len(ready)]
            idx += 1
            item, conn.pending = conn.pending, None
            header, data = item
            t0 = time.monotonic()
            try:
                frame = await asyncio.to_thread(self.process, conn.session, data)
            except Exception:
                frame = {"corridor": [], "projected": [],
                         "path": {"source": "none", "conf": 0}, "boxes": []}
            if conn.alive:
                try:
                    await conn.ws.send_json({
                        "seq": header.get("seq"),
                        "t_capture": header.get("t_capture"),
                        "processing_ms": round((time.monotonic() - t0) * 1000),
                        "dropped": conn.dropped,
                        "frame": frame,
                    })
                except Exception:
                    self.remove(conn)
        self._task = None


_scheduler = Scheduler(lambda session, data: _process(session, data))


def make_live_endpoint(is_authenticated, session_factory):
    async def live(ws: WebSocket):
        if not is_authenticated(ws):
            await ws.close(code=4401)
            return
        await ws.accept()
        conn = _Conn(ws, session_factory())
        _scheduler.add(conn)
        started = time.monotonic()
        header = None
        try:
            while time.monotonic() - started < MAX_SESSION_S:
                msg = await asyncio.wait_for(ws.receive(), timeout=IDLE_TIMEOUT_S)
                if msg["type"] == "websocket.disconnect":
                    break
                if msg.get("text") is not None:
                    try:
                        header = json.loads(msg["text"])
                    except ValueError:
                        header = None
                elif msg.get("bytes") is not None and header is not None:
                    if len(msg["bytes"]) <= MAX_FRAME_BYTES:
                        _scheduler.submit(conn, (header, msg["bytes"]))
                    header = None
        except (WebSocketDisconnect, asyncio.TimeoutError):
            pass
        finally:
            _scheduler.remove(conn)
    return live


def _process(session, jpeg_bytes):
    import cv2
    import numpy as np
    try:
        img = cv2.imdecode(np.frombuffer(jpeg_bytes, np.uint8), cv2.IMREAD_COLOR)
    except Exception:
        img = None
    if img is None:
        return {"corridor": [], "projected": [], "path": {"source": "none", "conf": 0}, "boxes": []}
    return session.process_frame(img)
