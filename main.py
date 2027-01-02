"""Tread server: upload a clip, detect vehicles and people, serve results to Tread Lab."""
import base64
import hashlib
import hmac
import json
import os
import time
import re
import shutil
import threading
import uuid
from pathlib import Path

from fastapi import BackgroundTasks, Body, Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response

from perception import MODEL_NAME, PerceptionSession
from live import make_live_endpoint
import clip_lanes
import accounts
import bayou_light
import bayou_x
import ask
import autobahn
import tomtom
import turnlanes
import chatter
import directions
import drivers
import feeds
import heritage
import know
import lines
import reports
import rests
import places
import waiting
import recording_rules
import sponsors
import stills
import memory_db


BASE = Path(__file__).parent
DATA = Path(os.environ.get("DATA_DIR", BASE / "data"))
JOBS = DATA / "jobs"
JOBS.mkdir(parents=True, exist_ok=True)

MAX_MB = 150        # largest upload accepted
MAX_SECONDS = 60    # one minute of a clip is analyzed, from the start time the user picks
TARGET_FPS = 10     # analyzed frames per second of video

# Single-user security boundary: set TREAD_PASSWORD in the server environment to require login.
# Login issues a signed, HttpOnly, Secure session cookie (no secret in URLs or local storage, which
# also lets the future live WebSocket authenticate by cookie). This stops casual abuse of the
# upload endpoint; it is not multi-user auth and must be replaced before any public launch.
# Without TREAD_PASSWORD the API is open, as before, for local development.
PASSWORD = os.environ.get("TREAD_PASSWORD", "")
SECRET = os.environ.get("TREAD_SECRET", "")
if PASSWORD and not SECRET:
    print("WARNING: TREAD_SECRET is not set; falling back to the password as the session signing key. "
          "Set a separate random TREAD_SECRET in the server environment.")
    SECRET = PASSWORD
SESSION_DAYS = 30
app = FastAPI()
_login_hits = {}


def _sign(exp: int) -> str:
    sig = hmac.new(SECRET.encode(), str(exp).encode(), hashlib.sha256).hexdigest()
    return f"{exp}.{sig}"


def _valid(token: str) -> bool:
    try:
        exp_s, sig = token.split(".", 1)
        exp = int(exp_s)
    except (ValueError, AttributeError):
        return False
    return exp > time.time() and hmac.compare_digest(_sign(exp), token)


def require_auth(request: Request):  # uploading a clip, and seeing one that was uploaded
    if PASSWORD and not _valid(request.cookies.get("tread_session", "")):
        raise HTTPException(401, "Login required")


def cleanup_jobs(max_age_h: float = 24):
    cutoff = time.time() - max_age_h * 3600
    for d in JOBS.iterdir():
        try:
            if d.is_dir() and d.stat().st_mtime < cutoff:
                shutil.rmtree(d, ignore_errors=True)
        except OSError:
            pass


cleanup_jobs()
LOCK = threading.Lock()  # one clip at a time, so memory stays predictable


def job_dir(job_id: str) -> Path:
    if not re.fullmatch(r"[0-9a-f]{32}", job_id):
        raise HTTPException(404, "Unknown job")
    d = JOBS / job_id
    if not d.is_dir():
        raise HTTPException(404, "Unknown job")
    return d


def set_status(d: Path, **fields):
    tmp = d / "status.tmp"                           # swap in one step: the app may be reading it right now
    tmp.write_text(json.dumps(fields))
    os.replace(tmp, d / "status.json")


def _run_config() -> dict:
    return {"target_fps": TARGET_FPS, "max_seconds": MAX_SECONDS, "model": MODEL_NAME}


def process(d: Path):
    set_status(d, state="queued", progress=0)
    with LOCK:
        try:
            import cv2

            session = PerceptionSession()
            cap = cv2.VideoCapture(str(d / "video.mp4"))
            src_fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
            total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 1
            meta = json.loads((d / "meta.json").read_text()) if (d / "meta.json").exists() else {}
            begin = float(meta.get("start", 0))
            left = total / src_fps - begin
            if left <= 0:
                raise RuntimeError("The start time is past the end of the clip.")
            length = min(left, MAX_SECONDS)
            samples = []                             # a few frames across that minute, to find black bars
            for k in range(8):
                cap.set(cv2.CAP_PROP_POS_MSEC, (begin + length * k / 8) * 1000)
                ok, img = cap.read()
                if ok:
                    samples.append(img)
            if not samples:
                raise RuntimeError("No frames could be read. The video format may not be supported.")
            road = clip_lanes.ClipLanes(samples[0].shape[1::-1], clip_lanes.picture(samples))
            cap.release()
            cap = cv2.VideoCapture(str(d / "video.mp4"))
            if begin:
                cap.set(cv2.CAP_PROP_POS_MSEC, begin * 1000)
            # Follow the video's own clock, not a frame count: screen recordings have uneven frames.
            step = max(1 / TARGET_FPS, 1 / src_fps)
            frames, idx = [], 0
            set_status(d, state="running", progress=0)

            while cap.grab():
                at = cap.get(cv2.CAP_PROP_POS_MSEC) / 1000 - begin
                if at <= 0 and idx:
                    at = idx / src_fps               # a file with no clock of its own
                idx += 1
                if at >= length:
                    break
                if at + .5 / src_fps < len(frames) * step:
                    continue
                ok, img = cap.retrieve()
                if not ok:
                    break
                while frames and len(frames) * step < at - step:
                    frames.append(frames[-1])        # the recording stood still here
                frame = road.boxes_back(session.process_frame(road.crop(img)))
                marks = road.look(img)
                if marks is not None:
                    frame["lanes"] = marks
                frames.append(frame)
                if len(frames) % 5 == 0:
                    set_status(d, state="running", progress=min(1, at / length))
            cap.release()

            if not frames:
                raise RuntimeError("No frames could be read. The video format may not be supported.")
            result = {"version": 1, "source": MODEL_NAME, "fps": round(1 / step, 3), "frames": frames,
                      "start": begin, "lanes": road.about()}
            (d / "result.json").write_text(json.dumps(result))
            set_status(d, state="done", progress=1, frames=len(frames))
            meta = json.loads((d / "meta.json").read_text()) if (d / "meta.json").exists() else {}
            memory_db.record_run(d / "video.mp4", status="done", model=MODEL_NAME,
                                 config=_run_config(), frames=frames, total_frames=total,
                                 duration_s=round(total / src_fps, 2) if src_fps else None,
                                 label=meta.get("label"), conditions=meta.get("conditions"))
        except Exception as e:  # report any failure to the viewer
            set_status(d, state="error", message=str(e)[:300])
            meta = json.loads((d / "meta.json").read_text()) if (d / "meta.json").exists() else {}
            memory_db.record_run(d / "video.mp4", status="error", model=MODEL_NAME,
                                 config=_run_config(), error=str(e)[:300],
                                 label=meta.get("label"), conditions=meta.get("conditions"))


def _read(name: str) -> str:
    p = BASE / name
    return p.read_text(encoding="utf-8") if p.exists() else ""


SITE = "https://www.treadrive.com/"


def _moved(request: Request):
    """Someone opened the page at its old address, the one Render gives. Not for previews, not for checks and programs, and /?old still opens it there (recordings and saved places stay with the address they were made on)."""
    old = os.environ.get("RENDER_EXTERNAL_HOSTNAME", "").lower()
    return bool(old) and request.headers.get("host", "").split(":")[0].lower() == old and os.environ.get("IS_PULL_REQUEST") != "true" \
        and "old" not in request.query_params and "text/html" in request.headers.get("accept", "")


@app.get("/")
def home(request: Request):
    """index.html, with the map-first layer (mapui.css, mapui.js) the lane corridor (corridor.js), the box follower (follow.js), the phone's own eyes (x/eyes.js, light.js), maps.js, Trae's languages (tongue.js) his recorded voice (voice.js) his small talk (chat.js) the teaching pictures (stills.js) the sponsor card (sponsor.js) and the shops (pins.js) and Home and Work (badges.js) on the map added when those files are present."""
    if _moved(request):
        return Response(status_code=302, headers={"Location": SITE, "Cache-Control": "no-store"})
    html = (BASE / "index.html").read_text(encoding="utf-8")
    css = _read("mapui.css")
    if css:
        html = html.replace("</head>", "<style>\n" + css + "\n</style>\n</head>", 1)
    html = html.replace("</body>", "<script>window.TreadLines=" + json.dumps(lines.book()).replace("<", "\\u003c") + "</script>\n</body>", 1)
    for js in (_read("corridor.js"), _read("follow.js"), _read("x/eyes.js"), _read("light.js"), _read("maps.js"), _read("tongue.js"), _read("voice.js"), _read("mapui.js"), _read("chat.js"), _read("stills.js"), _read("sponsor.js"), _read("pins.js"), _read("badges.js"), _read("stickers.js"), _read("know.js"), _read("ear.js"), _read("reports.js"), _read("trae.js"), _read("traffic.js"), _read("hours.js"), _read("tolls.js"), _read("jams.js"), _read("live.js"), _read("tap.js"), _read("turnlanes.js"), _read("parked.js"), _read("speed.js"), _read("seeing.js"), _read("drivers.js"), _read("memory.js"), _read("feeds.js"), _read("getapp.js"), _read("install.js")):
        if js:
            html = html.replace("</body>", "<script>\n" + js + "\n</script>\n</body>", 1)
    return HTMLResponse(html)


# ---- BaYou-X, the self-driving toy world. The page is open; the real eyes need the owner's password.
@app.get("/admin/toy")
def toy():
    return HTMLResponse(bayou_x.page())


@app.get("/admin/speed")
def speed_test():
    """How long this phone needs for one look: today's picture, and the taller one BaYou-Light-V2 wants for the traffic lights. Goes away when V2 is in."""
    return HTMLResponse(_read("x/speedtest.html").replace("<!--EYES-->", "<script>\n" + _read("x/eyes.js") + "\n</script>", 1), headers={"X-Frame-Options": "DENY"})


# ---- the owner's home page: the way to every admin page, and how things stand
@app.get("/admin")
def admin(request: Request):
    if "detect" in request.query_params:                                   # the toy lived here before; its saved link still works
        return RedirectResponse("/admin/toy?detect")
    return HTMLResponse((BASE / "banners" / "home.html").read_text(encoding="utf-8"), headers={"X-Frame-Options": "DENY"})


def _owner(request: Request):
    if not PASSWORD:
        raise HTTPException(503, "Real eyes are off: TREAD_PASSWORD must be set")
    require_auth(request)


def _fitted(name: str) -> str:
    """A page that takes photos, with the one script that brings every photo into shape."""
    return _read(name).replace("<!--FIT-->", "<script>\n" + _read("banners/fit.js") + "\n</script>", 1)


@app.get("/campaigns")
def campaigns(request: Request):
    """For businesses: what a campaign is, Create account, Log in, and the sponsor's own page. Everything is inside the one file."""
    html = _fitted("campaigns.html")
    if accounts.read(SECRET, request.cookies.get(accounts.COOKIE)):        # logged in: their own page at once, without the sales page flashing by
        html = html.replace('data-view="about"', 'data-view="wait"', 1)
    return HTMLResponse(html, headers={"X-Frame-Options": "DENY", "Cache-Control": "private, no-store"})


@app.get("/advertise")
def advertise():                                                           # the first name of that page: whoever has it still arrives
    return RedirectResponse("/campaigns", status_code=301)


async def _member(request: Request, work, login=False, most=13_000):
    if not SECRET:
        raise HTTPException(503, "TREAD_SECRET must be set")
    if request.method == "POST" and request.headers.get("origin") not in accounts.ORIGINS:
        raise HTTPException(403, "Open www.treadrive.com/campaigns")
    if int(request.headers.get("content-length") or 0) > most:
        raise HTTPException(413, "Too big")
    try:
        d = await request.json() if request.method == "POST" else {}
        if not isinstance(d, dict):
            raise ValueError
    except ValueError:
        raise HTTPException(400, "That could not be read")
    try:
        got = await run_in_threadpool(work, d)
    except accounts.No as e:
        raise HTTPException(e.status, e.text)
    except Exception as e:
        print("[accounts] %s" % type(e).__name__)
        raise HTTPException(503, "Our side did not answer. Try again")
    resp = JSONResponse(accounts.shown(got) if login else got, headers={"Cache-Control": "no-store"})
    if login:
        resp.set_cookie(accounts.COOKIE, accounts.note(SECRET, got), max_age=accounts.DAYS * 86400, httponly=True, secure=True, samesite="lax", path="/")
    return resp


def _whose(request: Request):
    return accounts.read(SECRET, request.cookies.get(accounts.COOKIE))


@app.post("/api/campaigns/join/start")
async def member_join_start(request: Request):
    return await _member(request, lambda d: accounts.join_start(d, _who(request)["address"]))


@app.post("/api/campaigns/join")
async def member_join(request: Request):
    return await _member(request, lambda d: accounts.join(d, _who(request)["address"]), login=True)


@app.post("/api/campaigns/open/start")
async def member_open_start(request: Request):
    return await _member(request, lambda d: accounts.open_start(d, _who(request)["address"]))


@app.post("/api/campaigns/open")
async def member_open(request: Request):
    return await _member(request, lambda d: accounts.enter(d, _who(request)["address"]), login=True)


@app.get("/api/campaigns/me")
async def member_me(request: Request):
    return await _member(request, lambda d: waiting.page(accounts.me(_whose(request))))


@app.post("/api/campaigns/send")
async def member_send(request: Request):
    return await _member(request, lambda d: waiting.send(accounts.me(_whose(request)), d), most=8_000_000)


@app.post("/api/campaigns/pay")
async def member_pay(request: Request):
    return await _member(request, lambda d: waiting.bill(accounts.me(_whose(request)), str(d.get("id") or "")))


@app.post("/api/campaigns/link")
async def member_link(request: Request):
    return await _member(request, lambda d: accounts.link_ask(d, _who(request)["address"]))


@app.post("/api/campaigns/link/open")
async def member_link_open(request: Request):
    return await _member(request, lambda d: accounts.link_open(d, _who(request)["address"]), login=True)


@app.post("/api/campaigns/lost")
async def member_lost(request: Request):
    return await _member(request, lambda d: accounts.lost(d, _who(request)["address"]), login=True)


@app.post("/api/campaigns/add/start")
async def member_add_start(request: Request):
    return await _member(request, lambda d: accounts.add_start(d, _who(request)["address"]))


@app.post("/api/campaigns/add")
async def member_add(request: Request):
    return await _member(request, lambda d: accounts.add(d, _who(request)["address"]), login=True)


@app.post("/api/campaigns/leave")
async def member_leave(request: Request):
    return await _member(request, lambda d: waiting.leave(accounts.me(_whose(request)), d))


@app.post("/api/campaigns/out")
async def member_out(request: Request):
    resp = await _member(request, lambda d: {})
    resp.delete_cookie(accounts.COOKIE, path="/", httponly=True, secure=True, samesite="lax")
    return resp


@app.post("/api/campaigns/delete")
async def member_delete(request: Request):
    resp = await _member(request, lambda d: waiting.remove(_whose(request)))
    resp.delete_cookie(accounts.COOKIE, path="/", httponly=True, secure=True, samesite="lax")
    return resp


@app.get("/plus")
def plus():
    """Treadrive without ads: not for sale yet. The page asks who wants it and counts the taps. Everything is inside the one file."""
    return HTMLResponse((BASE / "plus.html").read_text(encoding="utf-8"), headers={"X-Frame-Options": "DENY"})


@app.get("/download")
def download_page():
    """The link people send each other: Download and Share, nothing else. What the pills do is in getapp.js, the same as on the map."""
    html = (BASE / "download.html").read_text(encoding="utf-8").replace("<!--SCRIPT-->", "<script>\n" + _read("getapp.js") + "\n</script>", 1)
    return HTMLResponse(html, headers={"X-Frame-Options": "DENY"})


@app.get("/get")
def get_page():                                                            # the first name of that link: whoever has it still arrives
    return RedirectResponse("/download")


# ---- the sponsor card. Phones read; only the owner writes.
@app.get("/admin/sponsors")
def sponsor_desk():
    return HTMLResponse(_fitted("banners/desk.html"), headers={"X-Frame-Options": "DENY"})


@app.get("/admin/waiting")
def waiting_desk():
    """The owner's waiting line: what sponsors sent in, oldest first. The page is empty until he is logged in."""
    return HTMLResponse(_fitted("banners/waiting.html"), headers={"X-Frame-Options": "DENY"})


@app.get("/admin/results")
def result_desk():
    return HTMLResponse((BASE / "banners" / "results.html").read_text(encoding="utf-8"), headers={"X-Frame-Options": "DENY"})


@app.post("/api/sponsors/count")
def sponsor_count(request: Request, payload: dict = Body(...)):
    """A card or a sticker was seen or tapped: one total per campaign and day goes up. place = on a trip or on the open map. No phone and no position is kept."""
    try:
        sponsors.count(payload.get("id"), payload.get("what"), _who(request)["address"], payload.get("place"))
    except sponsors.No as e:
        return Response(status_code=e.status)
    except Exception as e:
        print("[sponsors] count: %s" % type(e).__name__)
        return Response(status_code=503)
    return Response(status_code=204)


@app.get("/api/sponsors")
def sponsor_list():
    return JSONResponse({"sponsors": sponsors.public(), "away": sponsors.pause()["trip"], "away_map": sponsors.pause()["map"]}, headers={"Cache-Control": "no-store"})


# ---- the home screen: what a phone needs to put Treadrive beside its other apps. The pictures ship as .b64 text, like the banners
@app.get("/app/{name}")
def home_screen(name: str):
    if name == "manifest.json":
        return Response(_read("app/manifest.json"), media_type="application/manifest+json", headers={"Cache-Control": "no-cache"})
    if name in ("share.jpg", "share-campaigns.jpg"):                       # what a link to us looks like in a message or a post
        return Response(base64.b64decode(_read("app/" + name + ".b64")), media_type="image/jpeg", headers={"Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff"})
    # icon-299: for the home screen, which Android shows small when the app opens. icon-open: for the opening screen of Chrome, which draws its picture 1.5 times as big, so the logo in it is two thirds: the same size on the glass
    if name not in ("icon-48.png", "icon-180.png", "icon-192.png", "icon-299.png", "icon-512.png", "icon-open.png"):
        raise HTTPException(404, "No such file")
    return Response(base64.b64decode(_read("app/" + name + ".b64")), media_type="image/png", headers={"Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff"})


@app.get("/api/sponsors/{name}.webp")
def sponsor_picture(name: str):
    b = sponsors.picture(name)
    if not b:
        raise HTTPException(404, "No such picture")
    return Response(b, media_type="image/webp", headers={"Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff"})


async def _desk(request: Request, work):
    if not PASSWORD:
        raise HTTPException(503, "TREAD_PASSWORD must be set")
    require_auth(request)
    if int(request.headers.get("content-length") or 0) > 13_000_000:
        raise HTTPException(413, "Too big")
    try:
        d = await request.json() if request.method == "POST" else {}
        if not isinstance(d, dict):
            raise ValueError
    except ValueError:
        raise HTTPException(400, "That could not be read")
    try:
        return JSONResponse({"sponsors": await run_in_threadpool(work, d), "away": sponsors._now["pause"]["trip"], "away_map": sponsors._now["pause"]["map"]}, headers={"Cache-Control": "no-store"})
    except sponsors.No as e:
        raise HTTPException(e.status, e.text)
    except Exception as e:
        print("[sponsors] %s" % type(e).__name__)
        raise HTTPException(503, "The database did not answer. Try again")


@app.get("/api/admin/sponsors")
async def desk_list(request: Request):
    return await _desk(request, lambda d: sponsors.desk())


@app.get("/api/admin/results")
async def desk_results(request: Request, days: int = 0):
    return await _desk(request, lambda d: sponsors.results(days))


@app.post("/api/admin/sponsors")
async def desk_save(request: Request):
    return await _desk(request, sponsors.save)


@app.post("/api/admin/sponsors/pause")
async def sponsor_pause(request: Request):
    return await _desk(request, sponsors.rest)


@app.post("/api/admin/sponsors/delete")
async def desk_delete(request: Request):
    return await _desk(request, lambda d: sponsors.remove(d.get("id")))


@app.get("/api/admin/waiting")
async def desk_waiting(request: Request):
    return await _desk(request, lambda d: waiting.line())


@app.post("/api/admin/waiting")
async def desk_decide(request: Request):
    return await _desk(request, waiting.decide)


@app.get("/api/admin/people")
async def desk_people(request: Request):
    return await _desk(request, lambda d: accounts.people())


@app.post("/api/admin/people")
async def desk_move(request: Request):
    return await _desk(request, accounts.move)


@app.get("/api/light")
def light_model(request: Request):
    """BaYou-Light for every phone: with it the phone looks at the road itself and this server does not. Fetched once, then only checked."""
    try:
        path, name, least, sha = bayou_light.file()
    except bayou_light.ModelError as e:
        raise HTTPException(424, e.code)
    h = {"X-Model": "-".join(name.split()), "X-Least": str(least), "Cache-Control": "public, no-cache", "ETag": '"%s"' % sha[:34]}
    if request.headers.get("if-none-match", "").removeprefix("W/") == h["ETag"]:
        return Response(status_code=304, headers=h)
    return FileResponse(path, media_type="application/octet-stream", headers=h)


VOICE_TAG = []   # from what is inside the file, so a new deploy with the same recordings downloads nothing


@app.get("/api/voice/en")
def trae_voice(request: Request):
    """Every English line Trae recorded, in one file. Fetched once, then only checked. Without it the phone's own voice speaks."""
    p = BASE / "voice" / "en.bin"
    if not p.is_file():
        raise HTTPException(404, "No recordings")
    if not VOICE_TAG:
        VOICE_TAG.append('"%s"' % hashlib.sha256(p.read_bytes()).hexdigest()[:32])
    h = {"Cache-Control": "public, no-cache", "ETag": VOICE_TAG[0]}
    if request.headers.get("if-none-match", "").removeprefix("W/") == h["ETag"]:
        return Response(status_code=304, headers=h)
    return FileResponse(p, media_type="application/octet-stream", headers=h)


@app.get("/api/voice/line/{key}")
def trae_line(key: str):
    """One of the sentences Trae always says the same way. A phone fetches it once and keeps it."""
    try:
        got = lines.sound(key)
    except chatter.Quiet:
        return Response(status_code=503)
    if not got:
        raise HTTPException(404, "No such line")
    return Response(got, media_type="audio/mpeg", headers={"Cache-Control": "public, max-age=31536000, immutable"})


@app.post("/api/x/look")
async def x_look(request: Request):
    """One toy picture -> lines, for a phone that can't run the models itself."""
    _owner(request)
    if int(request.headers.get("content-length") or 0) > 512 * 1024:
        raise HTTPException(413, "Picture too big")
    picture = await request.body()
    try:
        return await run_in_threadpool(bayou_x.look, picture)
    except ValueError as e:
        raise HTTPException(400, str(e))
    except bayou_x.ModelError as e:
        raise HTTPException(424, e.code)


@app.get("/api/version")
def version():
    """Deployed commit for recording sidecars (Render sets RENDER_GIT_COMMIT)."""
    return {"git_sha": os.environ.get("RENDER_GIT_COMMIT") or "unknown"}


@app.get("/api/models")
def models():
    """The BaYou models running on this server right now, by name. Never a list someone keeps: see bayou_light.running."""
    return JSONResponse({"running": bayou_light.running()}, headers={"Cache-Control": "no-store"})


@app.get("/api/regressions")
def regressions():
    """Engineering memory: baseline (dc70824) vs latest run per labeled clip."""
    return {"baseline_sha": memory_db.BASELINE_SHA, "clips": memory_db.regression_report()}


# ---- maps: directions, address lookup, and where a drive may be recorded ----
# Places come in the body, never in the address, so they are not in the server's request log. Nothing is stored.
def _who(request: Request):
    phone = re.sub(r"[^0-9a-zA-Z-]", "", request.headers.get("x-tread-phone", ""))[:55]
    ahead = request.headers.get("x-forwarded-for", "").split(",")[0].strip()[:55]
    return {"phone": phone, "address": ahead or (request.client.host if request.client else "?")}


def _no(e):
    return JSONResponse({"code": e.code, "text": e.text}, status_code=e.status)


def _mine(request: Request):
    """Is this the owner's own phone, logged in?"""
    return bool(PASSWORD) and bool(_valid(request.cookies.get("tread_session", "")))


@app.get("/api/maps")
def maps_status(request: Request):
    """traffic: "tomtom" on the open map, "owner" on trips too."""
    return {"directions": "geoapify" if directions.key() else None, "traffic": ("owner" if _mine(request) else "tomtom") if tomtom.on() else None}


@app.post("/api/route")
def maps_route(request: Request, payload: dict = Body(...)):
    try:
        return directions.route(payload.get("from"), payload.get("to"), way=payload.get("way", "car"), via=payload.get("via"), free=payload.get("free") is True, around=payload.get("around"), **_who(request))
    except directions.Refused as e:
        return _no(e)


@app.post("/api/find")
def maps_find(request: Request, payload: dict = Body(...)):
    try:
        return {"place": directions.find(payload.get("q"), payload.get("near"), **_who(request))}
    except directions.Refused as e:
        return _no(e)


@app.post("/api/suggest")
def maps_suggest(request: Request, payload: dict = Body(...)):
    try:
        return {"places": directions.suggest(payload.get("q"), payload.get("near"), **_who(request))}
    except directions.Refused as e:
        return _no(e)


@app.post("/api/traffic")
def maps_traffic(payload: dict = Body(...)):
    """What is reported on these motorways right now. Names of roads only, no place."""
    try:
        return {"ahead": autobahn.ahead(payload.get("roads"))}
    except ValueError:
        raise HTTPException(400, "Bad request.")


@app.get("/api/traffic")
def maps_traffic_works():
    """Does the German feed answer? For a check after a deploy."""
    got = autobahn.ahead(["A1", "A3", "A7", "A8"])
    return {"answers": sum(1 for r in ("A1", "A3", "A7", "A8") if autobahn.heard(r)), "of": 4, "reports": len(got)}


@app.post("/api/jams")
def maps_jams(request: Request, payload: dict = Body(...)):
    """Traffic and closed roads in these squares of map. No route, no place. null: nobody knows, which is not the same as nothing."""
    try:
        who = _who(request)
        directions.allow("a:" + who["address"], 987)
        directions.allow("j:" + (who["phone"] or who["address"]), 144)
        if not tomtom.on() or payload.get("trip") is not False and not _mine(request):          # switched off, or a trip that is not the owner's
            return {"ahead": []}
        return {"ahead": tomtom.ahead(payload.get("cells"))}
    except ValueError:
        raise HTTPException(400, "Bad request.")
    except directions.Refused as e:
        return _no(e)


@app.post("/api/turnlanes")
def maps_turnlanes(request: Request, payload: dict = Body(...)):
    """The lanes before the next turns of a trip. The turns are looked up here and forgotten."""
    try:
        who = _who(request)
        directions.allow("a:" + who["address"], 987)
        directions.allow("w:" + (who["phone"] or who["address"]), 233)
        return {"lanes": turnlanes.ahead(payload.get("turns"))}
    except ValueError:
        raise HTTPException(400, "Bad request.")
    except directions.Refused as e:
        return _no(e)


@app.get("/api/turnlanes")
def maps_turnlanes_work():
    """Does the lane book answer? For a check after a deploy."""
    return turnlanes.works()


@app.get("/api/admin/traffic")
def traffic_state(request: Request):
    """TomTom: on or off, and how much of the day is used."""
    _owner(request)
    return JSONResponse(tomtom.state(), headers={"Cache-Control": "no-store"})


@app.post("/api/admin/traffic")
def traffic_switch(request: Request, payload: dict = Body(...)):
    """The owner's switch for it."""
    _owner(request)
    try:
        return tomtom.switch(payload.get("on"))
    except ValueError:
        raise HTTPException(400, "On or off")
    except Exception as e:
        print("[tomtom] switch: %s" % type(e).__name__)
        raise HTTPException(503, "The database did not answer. Try again")


@app.post("/api/feeds")
def maps_feeds(payload: dict = Body(...)):
    """What the free public feeds know about these squares of map (feeds/). No route, no position, nothing kept."""
    try:
        return {"items": feeds.ahead(payload.get("tiles"), payload.get("sky"), payload.get("stops"))}
    except ValueError:
        raise HTTPException(400, "Bad request.")


@app.get("/api/feeds")
def maps_feeds_works():
    """Which feeds are on, and does each one answer? For a check after a deploy."""
    return feeds.works()


@app.post("/api/drivers")
def maps_drivers(request: Request, payload: dict = Body(...)):
    """Where other drivers were slowed down, in these squares of map."""
    try:
        return {"ahead": drivers.ahead(payload.get("tiles"), **_who(request))}
    except ValueError:
        raise HTTPException(400, "Bad request.")


@app.post("/api/drivers/tell")
def maps_drivers_tell(request: Request, payload: dict = Body(...)):
    """A stretch that was slow, or flows again. Kept in memory for 21 minutes, never written down."""
    try:
        drivers.tell(payload, **_who(request))
    except ValueError:
        raise HTTPException(400, "Bad request.")
    except drivers.Slow:
        return Response(status_code=429)
    return Response(status_code=204)


@app.post("/api/reports")
def road_reports(request: Request, payload: dict = Body(...)):
    """What drivers reported in these squares of map."""
    try:
        return {"items": reports.around(payload.get("tiles"), **_who(request))}
    except ValueError:
        raise HTTPException(400, "Bad request.")


@app.post("/api/reports/tell")
def road_reports_tell(request: Request, payload: dict = Body(...)):
    """A driver said what he sees, and yes to telling the others. What, where, which way: never who."""
    try:
        return {"id": reports.tell(payload, **_who(request))}
    except reports.Abroad:
        return JSONResponse({"code": "usa"}, status_code=403)
    except ValueError:
        raise HTTPException(400, "Bad request.")
    except drivers.Slow:
        return Response(status_code=429)


@app.post("/api/reports/still")
def road_reports_still(request: Request, payload: dict = Body(...)):
    """Somebody just passed it: still there, or gone."""
    try:
        reports.still(payload, **_who(request))
    except ValueError:
        raise HTTPException(400, "Bad request.")
    except drivers.Slow:
        return Response(status_code=429)
    return Response(status_code=204)


@app.post("/api/nearby")
def maps_nearby(request: Request, payload: dict = Body(...)):
    try:
        return {"places": directions.nearby(payload.get("kind"), payload.get("near"), **_who(request))}
    except directions.Refused as e:
        return _no(e)


@app.post("/api/hours")
def maps_hours(request: Request, payload: dict = Body(...)):
    """When one place is open, or null when the map does not say."""
    try:
        return {"open": directions.hours(payload.get("name"), payload.get("at"), **_who(request))}
    except directions.Refused as e:
        return _no(e)


@app.post("/api/trae")
def trae_small_talk(request: Request, payload: dict = Body(...)):
    """One friendly line in Trae's own voice, or nothing. 204: stay quiet. 503: not set up, stop asking."""
    try:
        return chatter.line(payload, **_who(request))
    except ValueError:
        raise HTTPException(400, "Bad request.")
    except chatter.Quiet as e:
        return Response(status_code=503 if e.off else 204)


@app.post("/api/place")
def place_look(request: Request, payload: dict = Body(...)):
    """A public place on the map: what it is, and a free photo of it."""
    try:
        return places.look(payload, _who(request)["address"])
    except ValueError:
        raise HTTPException(400, "Bad request.")
    except places.Slow:
        return Response(status_code=429)


@app.get("/api/place/{key}")
def place_picture(key: str):
    got = places.picture(key)
    if not got:
        raise HTTPException(404, "No such picture")
    return Response(got[0], media_type=got[1], headers={"Cache-Control": "public, max-age=604800", "X-Content-Type-Options": "nosniff"})


@app.get("/api/heritage")
def heritage_list():
    """The World Heritage sites for the map. The same list for everybody."""
    got = heritage.sites()
    if not got:
        return Response(status_code=503)
    return JSONResponse(got, headers={"Cache-Control": "public, max-age=86400"})


@app.get("/api/rests")
def rest_stops():
    """The rest stops along the big US highways. The same list for everybody."""
    got = rests.stops()
    if not got:
        return Response(status_code=503)
    return JSONResponse(got, headers={"Cache-Control": "public, max-age=86400"})


@app.post("/api/know")
def trae_know(request: Request, payload: dict = Body(...)):
    """What the live feeds know about one question to Trae: weather, storm warnings, airports."""
    try:
        return know.look(payload, _who(request)["address"])
    except ValueError:
        raise HTTPException(400, "Bad request.")
    except directions.Refused as e:
        return _no(e)


@app.post("/api/ask")
def trae_ask(request: Request, payload: dict = Body(...)):
    """Somebody typed to Trae: which one thing should the app do? 204: not understood. 503: not set up."""
    try:
        return ask.understand(payload, **_who(request))
    except ValueError:
        raise HTTPException(400, "Bad request.")
    except chatter.Quiet as e:
        return Response(status_code=503 if e.off else 204)


@app.get("/api/stills")
def stills_on():
    return {"on": stills.on()}


@app.post("/api/stills")
async def stills_keep(request: Request):
    """One clean picture from a driver who said yes. It goes to private storage and is not kept here."""
    body = bytearray()
    async for part in request.stream():
        body += part
        if len(body) > stills.BIGGEST:
            return Response(status_code=413)
    try:
        await run_in_threadpool(stills.keep, bytes(body), request.headers.get("x-still", ""), **_who(request))
    except stills.No as e:
        return Response(status_code=e.status)
    return Response(status_code=204)


@app.post("/api/recording-rule")
def recording_rule(payload: dict = Body(...)):
    try:
        return recording_rules.look(payload.get("lat"), payload.get("lon"), payload.get("acc"))
    except (TypeError, ValueError):
        raise HTTPException(400, "That place could not be read.")


@app.get("/api/auth")
def auth_status(request: Request):
    return {"required": False, "authenticated": True}  # password gate removed by owner decision 2026-12-20


@app.post("/api/login")
def login(request: Request, payload: dict = Body(...)):
    if not PASSWORD:
        return {"ok": True, "required": False}
    ip = request.client.host if request.client else "?"
    now = time.time()
    for k in list(_login_hits):  # prune stale entries so the dict cannot grow without bound
        _login_hits[k] = [t for t in _login_hits[k] if now - t < 60]
        if not _login_hits[k]:
            del _login_hits[k]
    hits = _login_hits.get(ip, [])
    if len(hits) >= 5:
        raise HTTPException(429, "Too many login attempts; wait a minute")
    if not hmac.compare_digest(str(payload.get("password", "")), PASSWORD):
        hits.append(now); _login_hits[ip] = hits
        raise HTTPException(401, "Wrong password")
    _login_hits.pop(ip, None)
    resp = JSONResponse({"ok": True})
    resp.set_cookie("tread_session", _sign(int(now + SESSION_DAYS * 86400)),
                    max_age=SESSION_DAYS * 86400, httponly=True, secure=True, samesite="lax", path="/")
    return resp


@app.post("/api/logout")
def logout():
    resp = JSONResponse({"ok": True})
    resp.delete_cookie("tread_session", path="/")
    return resp


@app.post("/api/upload")
async def upload(request: Request, bg: BackgroundTasks, file: UploadFile = File(...),
                 label: str = Form(""), conditions: str = Form(""), start: str = Form("")):
    if not PASSWORD or not os.environ.get("TREAD_SECRET"):
        raise HTTPException(503, "Upload disabled: TREAD_PASSWORD and TREAD_SECRET must be set")
    require_auth(request)
    try:
        begin = clip_lanes.seconds(start)
    except ValueError as e:
        raise HTTPException(400, str(e))
    cleanup_jobs()
    if sum(1 for _ in JOBS.iterdir()) >= 10:
        raise HTTPException(429, "Too many stored jobs; try again later")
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
    meta = {"start": begin} if begin else {}
    if label.strip():
        meta["label"] = label.strip()[:200]
    if conditions.strip():
        try:
            parsed = json.loads(conditions)
            if isinstance(parsed, dict):
                meta["conditions"] = parsed
        except Exception:
            meta["conditions"] = {"note": conditions.strip()[:500]}
    if meta:
        (d / "meta.json").write_text(json.dumps(meta))
    bg.add_task(process, d)
    return {"id": job_id}


@app.get("/api/jobs/{job_id}")
def status(job_id: str, request: Request):
    require_auth(request)                      # a clip of a drive: only for whoever may upload one
    d = job_dir(job_id)
    p = d / "status.json"
    return json.loads(p.read_text()) if p.exists() else {"state": "queued", "progress": 0}


@app.get("/api/jobs/{job_id}/result")
def result(job_id: str, request: Request):
    require_auth(request)
    p = job_dir(job_id) / "result.json"
    if not p.exists():
        raise HTTPException(404, "Not finished yet")
    return FileResponse(p, media_type="application/json")


@app.get("/api/jobs/{job_id}/video")
def video(job_id: str, request: Request):
    require_auth(request)
    return FileResponse(job_dir(job_id) / "video.mp4", media_type="video/mp4")


def _ws_authenticated(ws) -> bool:
    return True  # password gate removed by owner decision 2026-12-20; rate/session caps remain


app.websocket("/api/live")(make_live_endpoint(_ws_authenticated, PerceptionSession))
