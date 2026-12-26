"""BaYou Lx: Tread's own lane model, behind LANES_ENGINE=bayou-lx. Experimental, display only.

v3 is trained on 400 labeled road photos, v2 on 200. Marks white lines, yellow lines and crosswalks on
the road part of ONE frame, then follows each lane mark into a line. Raw and honest:
nothing is held, smoothed between frames, joined across gaps or guessed, so every point
is paint seen in this frame (observed = 1). Crosswalk areas are never returned as lanes.
Nothing here feeds Trae.

Weights: LX_MODEL_PATH if that file exists, else fetched once from LX_MODEL_URL on the
first lane frame. The sha256 must match either way. Any failure raises; live.py then
sends lane_error and boxes carry on untouched.
"""
import hashlib, itertools, logging, os, threading, time, urllib.error, urllib.parse, urllib.request, weakref
import cv2
import numpy as np

log = logging.getLogger(__name__)
# Newest first. If the storage does not have the newest file, the one before it is used, so lanes never go dark
VERSIONS = [
    ("BaYou Lx v3", "bayou-lx-lanes-v3.onnx", "b5228f8b8415261a9186574ed483ece37dd94ae52c41e8c5ab87fc7009f54733"),
    ("BaYou Lx v2", "bayou-lx-lanes-v2.onnx", "3d87b5b23f1d390b2405606921c7a6ae4efcc485cdedec6060d1ae9fdc5b8c62"),
]
MODEL = VERSIONS[0][0]           # the version that is really running, set when it loads
W, H, TOP = 640, 360, 168        # trained on 640x360; the model sees rows 168 to 360
MIN_LEN = 6                      # shorter marks (in 640x360 dots) are specks
RETRY_S = 60                     # after a failed load, wait before trying again
_MEAN = np.array([0.485, 0.456, 0.406], np.float32)
_STD = np.array([0.229, 0.224, 0.225], np.float32)
_lock = threading.Lock()         # one load, one inference at a time
_session = None
_why = "lanes_unavailable"        # reason for the last failed load
_failed_at = None


def enabled():
    return os.environ.get("LANES_ENGINE", "").strip().lower() == "bayou-lx"


class ModelError(RuntimeError):
    """Why the model is not running, in a word the live view can show."""
    engine = "BaYou Lx"

    def __init__(self, code, text):
        super().__init__(text)
        self.code = code


def _link(file=VERSIONS[0][1]):
    """LX_MODEL_URL, pointed at this version's file. It may be only the storage address, or name any BaYou file in it."""
    url = os.environ.get("LX_MODEL_URL", "").strip().strip("\"'")
    if not url.startswith("https://"):
        raise ModelError("model_link_missing", "lane weights missing: set LX_MODEL_URL or LX_MODEL_PATH")
    p = urllib.parse.urlsplit(url)
    if not p.path.strip("/"):
        return f"https://{p.netloc}/{file}"
    folder, last = p.path.rsplit("/", 1)
    return urllib.parse.urlunsplit(p._replace(path=f"{folder}/{file}")) if last in {v[1] for v in VERSIONS} else url


def _fetch(file, path):
    url, part = _link(file), path + ".part"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "tread"}), timeout=60) as r, open(part, "wb") as f:
            while chunk := r.read(1 << 20):
                f.write(chunk)
    except urllib.error.HTTPError as e:
        raise ModelError("model_not_found" if e.code == 404 else "model_blocked" if e.code in (401, 403) else "model_download_failed",
                         f"lane weights: the storage answered {e.code} for {url.rsplit('/', 1)[-1]}") from e
    except OSError as e:
        raise ModelError("model_download_failed", f"lane weights: download failed ({type(e).__name__})") from e
    os.replace(part, path)


def _known(path, versions=VERSIONS):
    """The version this file is, by its fingerprint. None if it is not one of ours."""
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        while chunk := f.read(1 << 20):
            digest.update(chunk)
    return next((name for name, _, sha in versions if sha == digest.hexdigest()), None)


def _get():
    """The newest lane model file we can reach: (path, name)."""
    return find(VERSIONS, os.environ.get("LX_MODEL_PATH"))


def find(versions, fixed=None):
    """The newest of these BaYou files we can reach: (path, name). fixed: a file already on this machine, instead of the storage."""
    first = None
    for _, file, _ in versions:
        path = fixed or "/tmp/" + file
        got = not os.path.exists(path)           # True only when this call downloads the file
        try:
            if got:
                _fetch(file, path)
            name = _known(path, versions)
            if name:
                return path, name
            if got:
                os.remove(path)                  # a wrong download is not kept, so the next try starts fresh
            raise ModelError("model_wrong_file", "lane weights do not match the expected file")
        except ModelError as e:
            first = first or e
            log.warning("%s: %s", file, e)
    raise first


def _load():
    global MODEL
    path, name = _get()
    loaded = session(path, name)
    MODEL = name
    return loaded


_open, _count, _door = weakref.WeakSet(), itertools.count(), threading.Lock()     # every BaYou model this server has open now


class Running:
    """An open model that remembers whether its last look worked. This is where the names on the Perception panel come from:
    nobody keeps a list. The name is the one its fingerprint gave it."""

    def __init__(self, model, name):
        self._model, self.name, self.works, self.order = model, name, False, next(_count)
        with _door:
            _open.add(self)

    def run(self, *a, **k):
        try:
            answer = self._model.run(*a, **k)
        except Exception:
            self.works = False
            raise
        self.works = True
        return answer

    def __getattr__(self, what):
        return getattr(self._model, what)


def running():
    """Names of the models that are open and answered their last look. A new BaYou model shows up by itself; one that is gone or failing does not."""
    with _door:
        now = list(_open)
    now = sorted((m for m in now if m.works), key=lambda m: m.order)
    return list(dict.fromkeys("-".join(m.name.split()).replace("-v", "-V") for m in now))


def session(path, name):
    """One BaYou model, ready to look, kept small for a small server. The only door: every BaYou model is opened here."""
    import onnxruntime as ort
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1            # leave the CPU to the boxes
    opts.inter_op_num_threads = 1
    opts.enable_cpu_mem_arena = False        # keep memory small
    return Running(ort.InferenceSession(path, opts, providers=["CPUExecutionProvider"]), name)


def warm():
    """Fetch and load the model before the first drive. Same rules as a live look."""
    _mask(np.zeros((H, W, 3), np.uint8))


def _mask(bgr):
    """640x360 frame -> 0 road, 1 white line, 2 yellow line, 3 crosswalk, for rows TOP to H."""
    global _session, _failed_at, _why
    x = (bgr[TOP:, :, ::-1].astype(np.float32) / 255 - _MEAN) / _STD
    x = np.ascontiguousarray(x.transpose(2, 0, 1))[None]
    with _lock:
        if _session is None:
            if _failed_at is not None and time.monotonic() - _failed_at < RETRY_S:
                raise ModelError(_why, "lane model unavailable, retrying soon")
            try:
                _session = _load()
            except Exception as e:
                _failed_at, _why = time.monotonic(), getattr(e, "code", "lanes_unavailable")
                raise
        return _session.run(None, {_session.get_inputs()[0].name: x})[0][0].argmax(0).astype(np.uint8)


def _follow(mask):
    """Walk up from the bottom row, linking marks that touch. A fork starts a new line."""
    live, done = [], []
    for y in range(mask.shape[0] - 1, -1, -1):
        on = np.flatnonzero(mask[y])
        runs = [(int(r[0]), int(r[-1])) for r in np.split(on, np.flatnonzero(np.diff(on) > 1) + 1)] if on.size else []
        pairs = sorted((abs((a + b) - (t[-1][1] + t[-1][2])), i, j) for i, t in enumerate(live)
                       for j, (a, b) in enumerate(runs) if a <= t[-1][2] + 2 and b >= t[-1][1] - 2)
        ti, rj = {}, set()
        for _, i, j in pairs:
            if i not in ti and j not in rj:
                ti[i] = j; rj.add(j)
        keep = []
        for i, t in enumerate(live):
            if i in ti:
                t.append((y, *runs[ti[i]])); keep.append(t)
            else:
                done.append(t)
        live = keep + [[(y, a, b)] for j, (a, b) in enumerate(runs) if j not in rj]
    return done + live


def _lines(mask):
    out = []
    for t in _follow(mask):
        t = np.array(t, float)
        if len(t) < 3:
            continue
        x = (t[:, 1] + t[:, 2]) / 2; y = t[:, 0] + TOP
        # a shallow line covers many columns per row: use its true ends, not row centres
        lean = np.sign(x[-1] - x[0])
        if t[:, 2].max() - t[:, 1].min() > 3 * len(t) and lean:
            x[0] = t[0, 1] if lean > 0 else t[0, 2]; x[-1] = t[-1, 2] if lean > 0 else t[-1, 1]
        k = min(9, len(x) // 3 * 2 + 1)
        x = np.convolve(np.pad(x, k // 2, mode="reflect", reflect_type="odd"), np.ones(k) / k, "valid")
        if np.hypot(x[-1] - x[0], y[-1] - y[0]) < MIN_LEN:
            continue
        kind = mask[t[:, 0].astype(int), np.clip(np.rint((t[:, 1] + t[:, 2]) / 2), 0, W - 1).astype(int)]
        p = cv2.approxPolyDP(np.stack([x, y], 1).astype(np.float32).reshape(-1, 1, 2), 1.0, False).reshape(-1, 2)
        out.append((p, "yellow" if (kind == 2).sum() > (kind == 1).sum() else "white"))
    return out


def detect_lanes(img, boxes=None):
    """One upright BGR frame -> the same dict lanes.py returns. Points are [x, y, 1], 0 to 1."""
    t0 = time.monotonic()
    h, w = img.shape[:2]
    if w < h:                                 # trained on landscape only; say so instead of guessing
        return {"lanes": [], "lane_error": "landscape_only", "lane_ms": 0.0, "engine": MODEL, "experimental": True}
    cw, ch = min(w, round(h * 16 / 9)), min(h, round(w * 9 / 16))      # centre 16:9 window
    x0, y0 = (w - cw) // 2, (h - ch) // 2
    view = cv2.resize(img[y0:y0 + ch, x0:x0 + cw], (W, H), interpolation=cv2.INTER_AREA)
    mask = _mask(view)
    lanes = []
    for p, color in _lines(np.where(mask == 3, 0, mask).astype(np.uint8)):   # a crosswalk is not a lane
        pts = [[round(float((x0 + px / W * cw) / w), 4), round(float((y0 + py / H * ch) / h), 4), 1] for px, py in p]
        lanes.append({"side": "left" if pts[0][0] < 0.5 else "right", "color": color,
                      "bottom_x": round(pts[0][0], 3), "points": pts})
    return {"lanes": lanes, "lane_ms": round((time.monotonic() - t0) * 1000, 1), "engine": MODEL, "experimental": True}
