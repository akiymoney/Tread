"""Live streaming endpoint, many drivers at once.

Protocol (WS /api/live):
  client -> text JSON header {"seq": n, "t_capture": <client ms>}, then one binary JPEG
  server -> text JSON {"seq", "t_capture" (echoed), "processing_ms", "dropped", "frame"}

Small cap (4) instead of one-stream lock: each connection has its own
session/tracker and a newest-frame-only pending slot. One shared detector
model is fed by a fair round-robin scheduler (one frame per connection per
round), so a busy server delays everyone equally instead of locking anyone
out. Frames are processed in memory only: never stored, never logged.
Box age honesty is the client's job, measured from t_capture.
"""
import asyncio
import itertools
import json
import logging
import time

from fastapi import WebSocket, WebSocketDisconnect

MAX_FRAME_BYTES = 256 * 1024
MAX_SESSION_S = 30 * 60
MAX_CONNECTIONS = 4
IDLE_TIMEOUT_S = 30

_ids = itertools.count(1)
log = logging.getLogger(__name__)


class _Conn:
    def __init__(self, ws, session):
        self.id = next(_ids)
        self.ws = ws
        self.session = session
        self.pending = None
        self.lane_pending = None  # newest frame awaiting lanes only
        self.outbox = {}  # kind -> newest unsent message ("box"/"lane")
        self.dropped = 0
        self.dropped_lanes = 0
        self.alive = True
        self._send_wake = None
        self._send_task = None


class Scheduler:
    """Fair round-robin over connections with a pending frame."""

    def __init__(self, process, lane_process=None, lanes_enabled=False):
        self.process = process
        self.lane_process = lane_process
        self.lanes_enabled = lanes_enabled
        self.conns = []
        self._wake = asyncio.Event()
        self._lane_wake = asyncio.Event()
        self._task = None
        self._lane_task = None
        self._last = None  # last served conn; stable cursor anchor

    @property
    def full(self):
        return len(self.conns) >= MAX_CONNECTIONS

    def add(self, conn):
        self.conns.append(conn)
        conn._send_wake = asyncio.Event()
        conn._send_task = asyncio.create_task(self._sender(conn))
        if self._task is None or self._task.done():
            self._task = asyncio.create_task(self._run())
        if self.lanes_enabled and (self._lane_task is None or self._lane_task.done()):
            self._lane_task = asyncio.create_task(self._run_lanes())
        self._wake.set()

    def remove(self, conn):
        conn.alive = False
        if conn in self.conns:
            self.conns.remove(conn)
        if conn._send_wake is not None:
            conn._send_wake.set()  # let sender exit

    def submit(self, conn, item):
        if conn.pending is not None:
            conn.dropped += 1  # newest wins, counted not queued
        conn.pending = item
        self._wake.set()
        if self.lanes_enabled:
            if conn.lane_pending is not None:
                conn.dropped_lanes += 1  # lanes: latest frame wins, no queue
            conn.lane_pending = item
            self._lane_wake.set()

    async def _sender(self, conn):
        # Per-connection: a slow/backed-up socket stalls only itself.
        while conn.alive:
            if not conn.outbox:
                conn._send_wake.clear()
                await conn._send_wake.wait()
                continue
            # Boxes first, then lanes: a lane message never delays or
            # replaces a box message, and vice versa.
            kind = "box" if "box" in conn.outbox else "lane"
            msg = conn.outbox.pop(kind)
            try:
                await conn.ws.send_json(msg)
            except Exception:
                self.remove(conn)
                return

    def _pick(self):
        # Stable cursor: scan self.conns starting after last served.
        n = len(self.conns)
        if not n:
            return None
        start = 0
        if self._last in self.conns:
            start = self.conns.index(self._last) + 1
        for k in range(n):
            conn = self.conns[(start + k) % n]
            if conn.pending is not None:
                self._last = conn
                return conn
        return None

    async def _run(self):
        while self.conns:
            conn = self._pick()
            if conn is None:
                self._wake.clear()
                try:
                    await asyncio.wait_for(self._wake.wait(), timeout=5)
                except asyncio.TimeoutError:
                    pass
                continue
            item, conn.pending = conn.pending, None
            header, data = item
            t0 = time.monotonic()
            try:
                frame = await asyncio.to_thread(self.process, conn.session, data)
            except Exception:
                log.exception("live detection failed (conn %s, seq %s)",
                              conn.id, header.get("seq"))
                # Never an empty road: flag it so the client shows detection
                # unavailable instead of presenting zero boxes as a clear scene.
                frame = {"corridor": [], "projected": [],
                         "path": {"source": "none", "conf": 0}, "boxes": [],
                         "error": "detection_failed"}
            if conn.alive:
                conn.outbox["box"] = {  # newest result wins; sender delivers
                    "seq": header.get("seq"),
                    "t_capture": header.get("t_capture"),
                    "processing_ms": round((time.monotonic() - t0) * 1000),
                    "dropped": conn.dropped,
                    "detection_error": bool(frame.get("error")) if isinstance(frame, dict) else False,
                    "frame": frame,
                }
                if conn._send_wake is not None:
                    conn._send_wake.set()
        self._task = None
        self._last = None  # last served conn; stable cursor anchor


    def _pick_lane(self):
        n = len(self.conns)
        if not n:
            return None
        start = 0
        if self._last in self.conns:
            start = self.conns.index(self._last) + 1
        for k in range(n):
            conn = self.conns[(start + k) % n]
            if conn.lane_pending is not None:
                return conn
        return None

    async def _run_lanes(self):
        # Separate from the box loop: boxes never wait for lanes. One lane
        # inference at a time, newest frame per connection only.
        while self.conns:
            conn = self._pick_lane()
            if conn is None:
                self._lane_wake.clear()
                try:
                    await asyncio.wait_for(self._lane_wake.wait(), timeout=5)
                except asyncio.TimeoutError:
                    pass
                continue
            item, conn.lane_pending = conn.lane_pending, None
            header, data = item
            try:
                result = await asyncio.to_thread(self.lane_process, data)
                msg = {"type": "lanes", "seq": header.get("seq"),
                       "t_capture": header.get("t_capture"),
                       "lanes": result["lanes"], "lane_ms": result["lane_ms"],
                       "model": result["model"],
                       "dropped_lanes": conn.dropped_lanes}
            except Exception:
                log.exception("live lanes failed (conn %s, seq %s)",
                              conn.id, header.get("seq"))
                # Never an empty road: explicit unavailable, boxes unaffected.
                msg = {"type": "lanes", "seq": header.get("seq"),
                       "t_capture": header.get("t_capture"),
                       "lanes": [], "lane_ms": None,
                       "model": "ufldv2_culane_res18",
                       "error": "lanes_unavailable",
                       "dropped_lanes": conn.dropped_lanes}
            if conn.alive:
                conn.outbox["lane"] = msg
                if conn._send_wake is not None:
                    conn._send_wake.set()
        self._lane_task = None


def _lanes_on():
    try:
        import lanes
        return lanes.enabled()
    except Exception:
        return False


def _process_lanes(data):
    import lanes
    return lanes.process_jpeg(data)


_scheduler = Scheduler(lambda session, data: _process(session, data),
                       lane_process=_process_lanes,
                       lanes_enabled=_lanes_on())


def make_live_endpoint(is_authenticated, session_factory):
    async def live(ws: WebSocket):
        if not is_authenticated(ws):
            await ws.close(code=4401)
            return
        if _scheduler.full:
            await ws.accept()
            await ws.send_json({"error": "busy", "detail": "Live slots are full."})
            await ws.close(code=4409)
            return
        conn = _Conn(ws, session_factory())
        _scheduler.add(conn)  # reserve slot before first await
        try:
            await ws.accept()
        except Exception:
            _scheduler.remove(conn); raise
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
        log.exception("live frame decode failed")
        img = None
    if img is None:
        log.warning("live frame undecodable (%d bytes)", len(jpeg_bytes))
        return {"corridor": [], "projected": [], "path": {"source": "none", "conf": 0}, "boxes": [],
                "error": "detection_failed"}
    return session.process_frame(img)
