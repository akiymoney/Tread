"""Live lane detection (UFLDv2 CULane ResNet18), strictly opt-in.

LANES_ENABLED unset/off: nothing here is imported by the live path and the
app behaves exactly as before. On: the model loads once (lazily, on the
first lane frame, so a load failure can never break startup, boxes or
recording), inference is serialized, and raw output is returned as-is:
every slot the model returns, no smoothing, no ego-lane selection, no
inferred lines, no guide filtering. The Rule-of-Thirds Guide is a phone
-side visual reference only and never touches this data.

Weights/code are pinned at Docker build time (see Dockerfile):
LANES_CODE_DIR = upstream checkout at a fixed commit,
LANES_WEIGHTS  = stripped state_dict (weights_only-loadable).
If either is missing the lane path reports unavailable; it never falls
back to a runtime download in production paths that set these vars.
"""
import logging
import os
import threading
import time

log = logging.getLogger(__name__)
MODEL = "ufldv2_culane_res18"

_lock = threading.Lock()       # one lane inference at a time
_runner = None
_failed = False


def enabled():
    return os.environ.get("LANES_ENABLED", "").strip().lower() in (
        "1", "true", "yes", "on")


def _load_runner():
    """Load once. Raises on failure; caller reports lanes unavailable."""
    global _runner, _failed
    with _lock:
        if _runner is not None:
            return _runner
        if _failed:
            raise RuntimeError("lane model previously failed to load")
        try:
            # Leave CPU for YOLO: lane inference must not starve boxes.
            try:
                import torch
                torch.set_num_threads(max(1, min(2, (os.cpu_count() or 2) - 1)))
            except Exception:
                pass
            from lane_trial.run_lane_trial import UFLDv2Runner
            weights = os.environ.get("LANES_WEIGHTS") or None
            if weights and not os.path.isfile(weights):
                raise RuntimeError(f"pinned lane weights missing: {weights}")
            _runner = UFLDv2Runner(
                "cpu", weights_path=weights,
                repo_path=os.environ.get("LANES_CODE_DIR") or None)
            log.info("live lanes loaded (%s)", MODEL)
            return _runner
        except Exception:
            _failed = True
            raise


def infer(img_bgr):
    """One BGR frame -> {lanes:[{slot,points}], lane_ms, model}. Raw."""
    runner = _load_runner()
    t0 = time.monotonic()
    with _lock:
        _drawn, data = runner.run(img_bgr)
    lanes = [{"slot": lane["lane_index"],
              "points": lane["points_frac"]} for lane in data["lanes"]]
    return {"lanes": lanes,
            "lane_ms": round((time.monotonic() - t0) * 1000),
            "model": MODEL}


def process_jpeg(jpeg_bytes):
    """Decode + infer. Raises on any failure (caller flags unavailable)."""
    import cv2
    import numpy as np
    img = cv2.imdecode(np.frombuffer(jpeg_bytes, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise RuntimeError("lane frame undecodable")
    return infer(img)
