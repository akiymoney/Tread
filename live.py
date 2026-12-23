"""Phase 2: synthetic live streaming endpoint. No camera UI yet.

Protocol (WS /api/live, cookie-authenticated like the other experimental endpoints):
  client -> text JSON header {"seq": n, "t_capture": <client ms>}, then one binary JPEG
  server -> text JSON {"seq", "t_capture" (echoed unchanged), "processing_ms",
                       "dropped", "frame": {corridor, projected, path, boxes}}

Latest-frame-wins: a separate receive task fills a single replaceable pending
slot while inference runs; a newer frame replaces a pending one and the discard
is counted. Latency is bounded by construction; stale frames are dropped,
never queued. Frames are processed in memory only: never stored, never logged.
One active stream per worker (shared ultralytics tracker state).
"""
import asyncio
import json
import time

from fastapi import WebSocket, WebSocketDisconnect

MAX_FRAME_BYTES = 256 * 1024
MAX_SESSION_S = 30 * 60
IDLE_TIMEOUT_S = 30

_live_lock = asyncio.Lock()


def make_live_endpoint(is_authenticated, session_factory):
    async def live(ws: WebSocket):
        if not is_authenticated(ws):
            await ws.close(code=4401)
            return
        if _live_lock.locked():
            await ws.accept()
            await ws.send_json({"error": "busy", "detail": "Another live stream is active."})
            await ws.close(code=4409)
            return
        async with _live_lock:
            await ws.accept()
            session = session_factory()
            pending = {"item": None}
            dropped = {"n": 0}
            wake = asyncio.Event()
            started = time.monotonic()

            async def receiver():
                header = None
                while True:
                    msg = await asyncio.wait_for(ws.receive(), timeout=IDLE_TIMEOUT_S)
                    if msg["type"] == "websocket.disconnect":
                        raise WebSocketDisconnect()
                    if msg.get("text") is not None:
                        try:
                            header = json.loads(msg["text"])
                        except ValueError:
                            header = None
                    elif msg.get("bytes") is not None and header is not None:
                        data = msg["bytes"]
                        if len(data) <= MAX_FRAME_BYTES:
                            if pending["item"] is not None:
                                dropped["n"] += 1  # replaced before processing: counted, not queued
                            pending["item"] = (header, data)
                            wake.set()
                        header = None

            recv = asyncio.create_task(receiver())
            try:
                while time.monotonic() - started < MAX_SESSION_S:
                    if recv.done():
                        break  # client gone or idle: release the single-stream lock
                    if pending["item"] is None:
                        try:
                            await asyncio.wait_for(wake.wait(), timeout=1)
                        except asyncio.TimeoutError:
                            continue
                    item, pending["item"] = pending["item"], None
                    wake.clear()
                    if item is None:
                        continue
                    header, data = item
                    t0 = time.monotonic()
                    frame = await asyncio.to_thread(_process, session, data)
                    await ws.send_json({
                        "seq": header.get("seq"),
                        "t_capture": header.get("t_capture"),  # echoed; client computes latency on its own clock
                        "processing_ms": round((time.monotonic() - t0) * 1000),
                        "dropped": dropped["n"],
                        "frame": frame,
                    })
            except (WebSocketDisconnect, asyncio.TimeoutError):
                pass
            finally:
                recv.cancel()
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
