"""Live streaming endpoint, many drivers at once.

Protocol (WS /api/live):
  client -> text JSON header {"seq": n, "t_capture": <client ms>}, then one binary JPEG
  server -> text JSON {"seq", "t_capture" (echoed), "processing_ms", "dropped", "frame"}

Small cap (8) instead of one-stream lock: each connection has its own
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
import os
import threading
import time

from fastapi import WebSocket, WebSocketDisconnect

MAX_FRAME_BYTES = 256 * 1024
MAX_SESSION_S = 30 * 60
MAX_EACH = 3              # of those, from one internet address: nobody takes all of them
MAX_CONNECTIONS = 8      # phones that cannot look for themselves. BaYou-Light needs one short look a second for each
IDLE_TIMEOUT_S = 30

_ids = itertools.count(1)
log = logging.getLogger(__name__)


def _address(ws):
    """Whose connection this is, only to count them. Not kept, not logged."""
    try:
        ahead = [a.strip() for a in ws.headers.get("x-forwarded-for", "").split(",") if a.strip()]
        return (ws.headers.get("cf-connecting-ip", "") or (ahead[0] if ahead else "") or (ws.client.host if ws.client else ""))[:55]
    except AttributeError:
        return ""


class _Conn:
    def __init__(self, ws, session):
        self.address = _address(ws)
        self.id = next(_ids)
        self.ws = ws
        self.session = session
        self.pending = None
        self.outbox = None  # newest unsent box result only
        self.lane_outbox = None  # newest unsent lane result only
        self.lane_pending = None  # newest frame awaiting lanes; latest wins
        self._lane_task = None
        self.dropped = 0
        self.alive = True
        self._send_wake = None
        self._send_task = None


class Scheduler:
    """Fair round-robin over connections with a pending frame."""

    def __init__(self, process, lane_process=None):
        self.process = process
        self.lane_process = lane_process  # None = lanes off, exactly as before
        self.conns = []
        self._wake = asyncio.Event()
        self._task = None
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

    async def _sender(self, conn):
        # Per-connection: a slow/backed-up socket stalls only itself.
        while conn.alive:
            if conn.outbox is None and conn.lane_outbox is None:
                conn._send_wake.clear()
                await conn._send_wake.wait()
                continue
            if conn.outbox is not None:  # boxes never wait behind lanes
                msg, conn.outbox = conn.outbox, None
            else:
                msg, conn.lane_outbox = conn.lane_outbox, None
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

    async def _lane_run(self, conn):
        # Separate from boxes: a lane failure/slowness never delays or
        # breaks box results or recording. Latest frame wins, no queue.
        while conn.alive and conn.lane_pending is not None:
            header, data, boxes = conn.lane_pending
            conn.lane_pending = None
            try:
                result = await asyncio.to_thread(self.lane_process, data, boxes)
                msg = {"type": "lanes", "seq": header.get("seq"),
                       "t_capture": header.get("t_capture"), **result}
            except Exception as e:
                log.exception("lane detection failed (conn %s, seq %s)",
                              conn.id, header.get("seq"))
                msg = {"type": "lanes", "seq": header.get("seq"),
                       "t_capture": header.get("t_capture"),
                       "lanes": [], "lane_error": getattr(e, "code", None) if isinstance(getattr(e, "code", None), str) else "lanes_unavailable",
                       "engine": getattr(e, "engine", None),
                       "experimental": True}
            if conn.alive:
                conn.lane_outbox = msg
                if conn._send_wake is not None:
                    conn._send_wake.set()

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
            except Exception as e:
                code = getattr(e, "code", None)
                (log.warning if code else log.exception)("live detection failed (conn %s, seq %s): %s",
                              conn.id, header.get("seq"), code or e)
                # Never an empty road: flag it so the client shows detection
                # unavailable instead of presenting zero boxes as a clear scene.
                frame = {"corridor": [], "projected": [],
                         "path": {"source": "none", "conf": 0}, "boxes": [],
                         "error": code if isinstance(code, str) else "detection_failed"}
            if conn.alive:
                conn.outbox = {  # newest result wins; sender task delivers
                    "seq": header.get("seq"),
                    "t_capture": header.get("t_capture"),
                    "processing_ms": round((time.monotonic() - t0) * 1000),
                    "dropped": conn.dropped,
                    "detection_error": bool(frame.get("error")) if isinstance(frame, dict) else False,
                    "frame": frame,
                }
                if conn._send_wake is not None:
                    conn._send_wake.set()
                if self.lane_process is not None and frame.get("error") != "detection_failed":   # a missing vehicle model must not take the lanes down with it
                    conn.lane_pending = (header, data, frame.get("boxes") or [])
                    if conn._lane_task is None or conn._lane_task.done():
                        conn._lane_task = asyncio.create_task(self._lane_run(conn))
        self._task = None
        self._last = None  # last served conn; stable cursor anchor


def _lane_process(jpeg_bytes, boxes):
    import cv2
    import numpy as np
    import bayou_light
    img = cv2.imdecode(np.frombuffer(jpeg_bytes, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("undecodable frame")
    return bayou_light.detect_lanes(img, boxes)      # the same look that found the vehicles, not a second one


def _make_scheduler():
    try:
        import lanes as lanes_mod
        lane_process = _lane_process if lanes_mod.lanes_enabled() else None
    except Exception:
        log.exception("lanes module unavailable; boxes unaffected")
        lane_process = None
    return Scheduler(lambda session, data: _process(session, data),
                     lane_process=lane_process)


_scheduler = _make_scheduler()


def warm_models():
    """Load the model when the server starts, so the first look is not the slow one."""
    try:
        from perception import get_model
        get_model()
    except Exception:
        log.exception("warm-up: the model is not ready, it loads on the first frame")


if os.environ.get("RENDER"):      # set by Render; tests and local runs stay lazy
    threading.Thread(target=warm_models, name="warm", daemon=True).start()


def make_live_endpoint(is_authenticated, session_factory):
    async def live(ws: WebSocket):
        if not is_authenticated(ws):
            await ws.close(code=4401)
            return
        here = _address(ws)
        if _scheduler.full or here and sum(1 for c in _scheduler.conns if c.address == here) >= MAX_EACH:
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
