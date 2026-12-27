"""BaYou-Light: Tread's own eyes. One small model, one look, two answers: the lane paint and every vehicle.

It is the only model Tread runs. The phone runs it on its own graphics chip (/api/light hands it the file). A phone that
can't, and uploaded clips, are looked at here, with the same file and the same steps.

Raw and honest: nothing is held, smoothed between frames, joined across gaps or guessed, so every point of a line is paint
seen in this frame. No box says nothing about people, animals or signs: it was never taught them. Lanes never feed Trae.

The file: LIGHT_MODEL_PATH if that is set, else fetched once from the storage in LX_MODEL_URL (the name is from when the lane
model lived there). The sha256 must match either way. Newest first, so a better one goes on top when it has passed its exam,
and the one before it is used if the newest is not in the storage yet.
"""
import collections, hashlib, itertools, logging, os, threading, time, urllib.error, urllib.parse, urllib.request, weakref
import cv2
import numpy as np

log = logging.getLogger(__name__)
# (name, file, sha256, how sure it must be to draw a box: chosen on its practice photos)
VERSIONS = [
    ("BaYou Light V1", "BaYou-Light-V1.onnx", "27230937ff937bc6f9be5b4c1aa826e05e587ef49e8caa7b0157e27352e57284", 0.45),
]
MODEL = VERSIONS[0][0]           # the version that is really running, set when it loads
W, H = 640, 360                  # it is taught on 640x360 pictures
TOP, GRID = 72, 4                # it sees rows 72 to 360, and answers about vehicles on a grid of 4 dots
LTOP = 168                       # lane lines are read from this row down
MIN_LEN = 6                      # shorter marks (in 640x360 dots) are specks
RETRY_S = 60                     # after a failed load, wait before trying again
_MEAN = np.array([0.485, 0.456, 0.406], np.float32)
_STD = np.array([0.229, 0.224, 0.225], np.float32)
_lock = threading.Lock()         # one load, one inference at a time
_session = None
_why = "lanes_unavailable"        # reason for the last failed load
_failed_at = None


class ModelError(RuntimeError):
    """Why the model is not running, in a word the live view can show."""
    engine = "BaYou-Light"

    def __init__(self, code, text):
        super().__init__(text)
        self.code = code


def _link(file=VERSIONS[0][1]):
    """LX_MODEL_URL, pointed at this version's file. It may be only the storage address, or name any model file in it."""
    url = os.environ.get("LX_MODEL_URL", "").strip().strip("\"'")
    if not url.startswith("https://"):
        raise ModelError("model_link_missing", "model file missing: set LX_MODEL_URL or LIGHT_MODEL_PATH")
    p = urllib.parse.urlsplit(url)
    if not p.path.strip("/"):
        return f"https://{p.netloc}/{file}"
    folder, last = p.path.rsplit("/", 1)
    return urllib.parse.urlunsplit(p._replace(path=f"{folder}/{file}")) if last.endswith(".onnx") else url


def _fetch(file, path):
    url, part = _link(file), path + ".part"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "tread"}), timeout=60) as r, open(part, "wb") as f:
            while chunk := r.read(1 << 20):
                f.write(chunk)
    except urllib.error.HTTPError as e:
        raise ModelError("model_not_found" if e.code == 404 else "model_blocked" if e.code in (401, 403) else "model_download_failed",
                         f"model file: the storage answered {e.code} for {url.rsplit('/', 1)[-1]}") from e
    except OSError as e:
        raise ModelError("model_download_failed", f"model file: download failed ({type(e).__name__})") from e
    os.replace(part, path)


def _known(path, versions=VERSIONS):
    """The version this file is, by its fingerprint. None if it is not one of ours."""
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        while chunk := f.read(1 << 20):
            digest.update(chunk)
    return next((name for name, _, sha, *_ in versions if sha == digest.hexdigest()), None)


def _get():
    """The newest BaYou-Light file we can reach: (path, name)."""
    return find(VERSIONS, os.environ.get("LIGHT_MODEL_PATH"))


def file():
    """(path, name, how sure, sha256), for a phone that will run it itself. Raises ModelError."""
    path, name = _get()
    return (path, name, _sure(name), next(v[2] for v in VERSIONS if v[0] == name))


def _sure(name):
    return next((v[3] for v in VERSIONS if v[0] == name), 0.5)


def find(versions, fixed=None):
    """The newest of these BaYou files we can reach: (path, name). fixed: a file already on this machine, instead of the storage."""
    first = None
    for _, file, *_ in versions:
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
            raise ModelError("model_wrong_file", "model file do not match the expected file")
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
    opts.intra_op_num_threads = 1            # leave the CPU to the other drivers
    opts.inter_op_num_threads = 1
    opts.enable_cpu_mem_arena = False        # keep memory small
    return Running(ort.InferenceSession(path, opts, providers=["CPUExecutionProvider"]), name)


def warm():
    """Fetch and load the model before the first drive. Same rules as a live look."""
    _raw(np.zeros((H, W, 3), np.uint8))


def _raw(bgr):
    """640x360 picture -> the model's two raw answers: vehicles (6, 72, 160) and road (4, 144, 320)."""
    global _session, _failed_at, _why
    x = (bgr[TOP:, :, ::-1].astype(np.float32) / 255 - _MEAN) / _STD
    x = np.ascontiguousarray(x.transpose(2, 0, 1))[None]
    with _lock:
        if _session is None:
            if _failed_at is not None and time.monotonic() - _failed_at < RETRY_S:
                raise ModelError(_why, "model unavailable, retrying soon")
            try:
                _session = _load()
            except Exception as e:
                _failed_at, _why = time.monotonic(), getattr(e, "code", "model_unavailable")
                raise
        cars, road = _session.run(None, {"x": x})
    return cars[0], road[0]


_seen, _shelf = collections.OrderedDict(), threading.Lock()   # the last few pictures' answers: vehicles and lanes are asked apart, but it is one look


def _view(img):
    """The centre 16:9 window of an upright frame at 640x360, and where that window sits."""
    h, w = img.shape[:2]
    cw, ch = min(w, round(h * 16 / 9)), min(h, round(w * 9 / 16))
    x0, y0 = (w - cw) // 2, (h - ch) // 2
    return cv2.resize(img[y0:y0 + ch, x0:x0 + cw], (W, H), interpolation=cv2.INTER_AREA), x0, y0, cw, ch


def _see(view):
    """One 640x360 picture -> its raw answers. The same picture again costs nothing."""
    k = hashlib.blake2b(np.ascontiguousarray(view), digest_size=16).digest()
    with _shelf:
        if k in _seen:
            return _seen[k]
    a = _raw(view)
    with _shelf:
        _seen[k] = a
        while len(_seen) > 5:
            _seen.popitem(last=False)
    return a


def look(img, least=None):
    """One upright BGR frame of any size -> vehicle boxes as shares of that frame."""
    h, w = img.shape[:2]
    view, x0, y0, cw, ch = _view(img)
    cars = _see(view)[0]
    return [{**b, "x": round((x0 + b["x"] * cw) / w, 4), "y": round((y0 + b["y"] * ch) / h, 4),
             "w": round(b["w"] * cw / w, 4), "h": round(b["h"] * ch / h, 4)} for b in _boxes(cars, _sure(MODEL) if least is None else least)]


def _boxes(o, least):
    """The raw vehicle answer -> boxes as shares of the 640x360 picture, surest first."""
    p = 1 / (1 + np.exp(-o[0]))
    j, i = np.nonzero((p >= cv2.dilate(p, np.ones((3, 3), np.uint8))) & (p >= least))
    d = np.exp(np.clip(o[1:5, j, i], -4, 6)); cx, cy = i + 0.5, j + 0.5
    b = np.stack([((cx - d[0]) * GRID).clip(0, W), ((cy - d[1]) * GRID + TOP).clip(0, H), ((cx + d[2]) * GRID).clip(0, W), ((cy + d[3]) * GRID + TOP).clip(0, H), p[j, i]], 1)
    out = []
    for q in b[np.argsort(-b[:, 4])]:
        if all(_same(q, r) < 0.5 for r in out):
            out.append(q)
    return [{"kind": "vehicle", "x": round(float(q[0] / W), 4), "y": round(float(q[1] / H), 4), "w": round(float((q[2] - q[0]) / W), 4),
             "h": round(float((q[3] - q[1]) / H), 4), "score": round(float(q[4]), 3)} for q in out]


def _same(a, b):
    i = max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1]))
    return i / max((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i, 1e-6)


def _mask(road):
    """The raw road answer, half size -> 0 no paint, 1 white line, 2 yellow line, for rows LTOP to H."""
    full = np.stack([cv2.resize(c, (W, H - TOP), interpolation=cv2.INTER_LINEAR) for c in road[:3]])
    return full.argmax(0).astype(np.uint8)[LTOP - TOP:]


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
        x = (t[:, 1] + t[:, 2]) / 2; y = t[:, 0] + LTOP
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
    """One upright BGR frame -> its lane lines. Points are [x, y, 1], 0 to 1."""
    t0 = time.monotonic()
    h, w = img.shape[:2]
    if w < h:                                 # taught on sideways pictures only; say so instead of guessing
        return {"lanes": [], "lane_error": "landscape_only", "lane_ms": 0.0, "engine": MODEL, "experimental": True}
    view, x0, y0, cw, ch = _view(img)
    lanes = []
    for p, color in _lines(_mask(_see(view)[1])):
        pts = [[round(float((x0 + px / W * cw) / w), 4), round(float((y0 + py / H * ch) / h), 4), 1] for px, py in p]
        lanes.append({"side": "left" if pts[0][0] < 0.5 else "right", "color": color,
                      "bottom_x": round(pts[0][0], 3), "points": pts})
    return {"lanes": lanes, "lane_ms": round((time.monotonic() - t0) * 1000, 1), "engine": MODEL, "experimental": True}
