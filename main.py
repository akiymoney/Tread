"""Tread server: upload a clip, detect vehicles and people, serve results to Tread Lab."""
import json
import os
import re
import shutil
import threading
import uuid
from pathlib import Path

from fastapi import BackgroundTasks, Body, FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse, HTMLResponse

from lanes import LaneTracker

try:  # path occupancy is optional: if the file is missing the viewer falls back to its own check
    from occupancy import annotate
except ImportError:
    annotate = None

try:  # the AI interpreter is optional and separate from perception
    import agent
except ImportError:
    agent = None

BASE = Path(__file__).parent
DATA = Path(os.environ.get("DATA_DIR", BASE / "data"))
JOBS = DATA / "jobs"
JOBS.mkdir(parents=True, exist_ok=True)

MAX_MB = 150        # largest upload accepted
MAX_SECONDS = 60    # only the first minute of a clip is analyzed
TARGET_FPS = 10     # analyzed frames per second of video
MODEL_NAME = "yolov8n"

# COCO class id -> (kind, label)
CLASSES = {
    0: ("person", "Person"),
    1: ("vehicle", "Bicycle"),
    2: ("vehicle", "Car"),
    3: ("vehicle", "Motorcycle"),
    5: ("vehicle", "Bus"),
    7: ("vehicle", "Truck"),
}

# No password: every route below is publicly reachable. Uploads and AI requests can use server resources and cost money,
# so the limits in this file (MAX_MB, MAX_SECONDS, one clip at a time) and the rate limit in agent.py stay in force.
app = FastAPI()
LOCK = threading.Lock()  # one clip at a time, so memory stays predictable


def job_dir(job_id: str) -> Path:
    if not re.fullmatch(r"[0-9a-f]{32}", job_id):
        raise HTTPException(404, "Unknown job")
    d = JOBS / job_id
    if not d.is_dir():
        raise HTTPException(404, "Unknown job")
    return d


def set_status(d: Path, **fields):
    (d / "status.json").write_text(json.dumps(fields))


def clamp(v: float) -> float:
    return round(max(0.0, min(1.0, v)), 4)


def process(d: Path):
    set_status(d, state="queued", progress=0)
    with LOCK:
        try:
            import cv2
            from ultralytics import YOLO

            model = YOLO(f"{MODEL_NAME}.pt")  # fresh model per clip so track ids start over
            tracker = LaneTracker()
            cap = cv2.VideoCapture(str(d / "video.mp4"))
            src_fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
            total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 1
            stride = max(1, round(src_fps / TARGET_FPS))
            last = min(total, int(MAX_SECONDS * src_fps))
            frames, idx = [], 0
            set_status(d, state="running", progress=0)

            while idx < last:
                ok, img = cap.read()
                if not ok:
                    break
                if idx % stride == 0:
                    h, w = img.shape[:2]
                    if w > 640:
                        img = cv2.resize(img, (640, int(h * 640 / w)))
                    res = model.track(
                        img, persist=True, conf=0.25, classes=list(CLASSES),
                        tracker="bytetrack.yaml", verbose=False,
                    )[0]
                    ih, iw = res.orig_shape
                    boxes = []
                    for b in res.boxes:
                        kind, label = CLASSES[int(b.cls[0])]
                        x1, y1, x2, y2 = (float(v) for v in b.xyxy[0])
                        box = {
                            "kind": kind, "label": label,
                            "conf": round(float(b.conf[0]), 3), "unknown": False,
                            "x": clamp(x1 / iw), "y": clamp(y1 / ih),
                            "w": clamp((x2 - x1) / iw), "h": clamp((y2 - y1) / ih),
                        }
                        if b.id is not None:
                            box["id"] = "obj_%03d" % int(b.id[0])
                        boxes.append(box)
                    # lane-following path; vehicles are masked out so their edges aren't mistaken for paint
                    vehicles = [(b["x"], b["y"], b["x"] + b["w"], b["y"] + b["h"]) for b in boxes if b["kind"] == "vehicle"]
                    try:
                        lane = tracker.update(img, vehicles)
                    except Exception:  # a lane failure must never kill the whole clip
                        lane = {"corridor": [], "path": {"source": "fallback", "conf": 0.0}}
                    if annotate:  # is each object on the estimated path? (detection only)
                        try:
                            annotate(boxes, lane)
                        except Exception:
                            pass
                    frames.append({"corridor": lane["corridor"], "path": lane["path"], "boxes": boxes})
                    if len(frames) % 5 == 0:
                        set_status(d, state="running", progress=idx / max(last, 1))
                idx += 1
            cap.release()

            if not frames:
                raise RuntimeError("No frames could be read. The video format may not be supported.")
            result = {"version": 1, "source": MODEL_NAME, "fps": round(src_fps / stride, 2), "frames": frames}
            (d / "result.json").write_text(json.dumps(result))
            set_status(d, state="done", progress=1, frames=len(frames))
        except Exception as e:  # report any failure to the viewer
            set_status(d, state="error", message=str(e)[:300])


def _read(name: str) -> str:
    p = BASE / name
    return p.read_text(encoding="utf-8") if p.exists() else ""


@app.get("/")
def home():
    """index.html, with the map-first layer (mapui.css, mapui.js) added when those files are present."""
    html = (BASE / "index.html").read_text(encoding="utf-8")
    css, js = _read("mapui.css"), _read("mapui.js")
    if css:
        html = html.replace("</head>", "<style>\n" + css + "\n</style>\n</head>", 1)
    if js:
        html = html.replace("</body>", "<script>\n" + js + "\n</script>\n</body>", 1)
    return HTMLResponse(html)


@app.post("/api/upload")
async def upload(bg: BackgroundTasks, file: UploadFile = File(...)):
    job_id = uuid.uuid4().hex
    d = JOBS / job_id
    d.mkdir()
    size = 0
    try:
        with open(d / "video.mp4", "wb") as out:
            while chunk := await file.read(1 << 20):
                size += len(chunk)
                if size > MAX_MB << 20:
                    raise HTTPException(413, f"Clip is over {MAX_MB} MB.")
                out.write(chunk)
    except HTTPException:
        shutil.rmtree(d, ignore_errors=True)
        raise
    set_status(d, state="queued", progress=0)
    bg.add_task(process, d)
    return {"id": job_id}


@app.get("/api/jobs/{job_id}")
def status(job_id: str):
    d = job_dir(job_id)
    p = d / "status.json"
    return json.loads(p.read_text()) if p.exists() else {"state": "queued", "progress": 0}


@app.get("/api/jobs/{job_id}/result")
def result(job_id: str):
    p = job_dir(job_id) / "result.json"
    if not p.exists():
        raise HTTPException(404, "Not finished yet")
    return FileResponse(p, media_type="application/json")


@app.get("/api/jobs/{job_id}/video")
def video(job_id: str):
    return FileResponse(job_dir(job_id) / "video.mp4", media_type="video/mp4")


@app.post("/api/agent")
def agent_message(payload: dict = Body(...)):
    """Tread AI: interpret one scene snapshot. The OpenAI key never leaves the server."""
    if agent is None:
        raise HTTPException(503, "The AI module (agent.py) is not installed.")
    try:
        return agent.interpret(payload)
    except agent.AgentError as e:
        raise HTTPException(e.status, e.message)
