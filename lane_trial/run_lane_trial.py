#!/usr/bin/env python3
"""Offline lane-model trial. Does NOT touch the live Tread app.

Runs, in order, TwinLiteNet then Ultra-Fast-Lane-Detection-v2 (UFLDv2,
CULane ResNet18) with official pretrained weights, on a folder of original
frames extracted from a Tread recording ZIP (see extract_frames.py).

Raw output only: no smoothing, no cross-frame filtering, no ego-lane
selection. Frames where a model finds one lane line or none are kept.

Per model, under <out>/<model>/:
  raw/     every frame with the raw lane output drawn on it
  guide/   second copy: same drawing + Rule-of-Thirds Guide triangle
           (comparison only; see RULE_OF_THIRDS_GUIDE.md;
           the guide never influences model output)
  frames.jsonl  one JSON object per frame (raw data + inference ms)
  summary.json  median/slowest inference time, machine, weights source

Upstream code/weights are fetched into lane_trial/.cache/ on first run
(git clone + official weight download) and are never committed.
Weights are loaded with torch.load(weights_only=True) where possible.
"""
import argparse
import json
import os
import platform
import statistics
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, ".cache")

# Tread's Rule-of-Thirds Guide: a triangle in normalized video-frame
# coordinates (3x3 grid, origin top-left), same for any resolution and
# for portrait or landscape. No pixel constants. Visual reference only:
# it must never filter, hide, move or score a detection or lane point.
# For y in [1/2, 1]: x = 1/2 +/- (y - 1/2)/3. See RULE_OF_THIRDS_GUIDE.md.
RULE_OF_THIRDS_GUIDE = {
    "base_left": (1 / 3, 1.0),
    "base_right": (2 / 3, 1.0),
    "tip": (1 / 2, 1 / 2),
}

TWIN_REPO = "https://github.com/chequanghuy/TwinLiteNet"
UFLD_REPO = "https://github.com/cfzd/Ultra-Fast-Lane-Detection-v2"
# Official UFLDv2 CULane ResNet18 weights, Google Drive id from upstream README.
UFLD_WEIGHTS_DRIVE_ID = "1oEjJraFr-3lxhX_OXduAGFWalWa6Xh3W"

IMG_EXTS = (".jpg", ".jpeg", ".png", ".bmp", ".webp")


def ensure_clone(url, name):
    path = os.path.join(CACHE, name)
    if not os.path.isdir(os.path.join(path, ".git")):
        os.makedirs(CACHE, exist_ok=True)
        print(f"cloning {url} -> {path}", flush=True)
        subprocess.run(["git", "clone", "--depth", "1", url, path], check=True)
    return path


def guide_points(w, h, guide=RULE_OF_THIRDS_GUIDE):
    """Guide triangle outline: base-left -> tip -> base-right."""
    return [(guide[k][0] * w, guide[k][1] * h)
            for k in ("base_left", "tip", "base_right")]


def draw_guide(img, guide=RULE_OF_THIRDS_GUIDE):
    import cv2
    import numpy as np

    h, w = img.shape[:2]
    pts = np.array(guide_points(w, h, guide), dtype=np.int32)
    cv2.polylines(img, [pts], isClosed=False, color=(0, 165, 255), thickness=2)
    return img


def machine_info(device):
    info = {
        "platform": platform.platform(),
        "processor": platform.processor() or platform.machine(),
        "python": platform.python_version(),
        "device": str(device),
    }
    try:
        import torch

        info["torch"] = torch.__version__
        if str(device).startswith("cuda"):
            info["gpu"] = torch.cuda.get_device_name(0)
    except Exception:
        pass
    return info


def load_weights(path):
    import torch

    try:
        return torch.load(path, map_location="cpu", weights_only=True)
    except Exception:
        # Older checkpoints with plain dicts of tensors load fine above;
        # only fall back for checkpoints weights_only cannot parse, and
        # say so loudly: unpickling executes code in the file.
        print(
            f"WARNING: weights_only load failed for {path}; "
            "falling back to full unpickle. Only do this with official weights.",
            file=sys.stderr,
        )
        return torch.load(path, map_location="cpu", weights_only=False)


def strip_module_prefix(state):
    return {(k[7:] if k.startswith("module.") else k): v for k, v in state.items()}


class TwinLiteRunner:
    """TwinLiteNet: drivable-area + lane-line segmentation, 640x360 in."""

    name = "twinlitenet"
    weights_source = f"{TWIN_REPO} pretrained/best.pth (in upstream repo)"

    def __init__(self, device):
        import torch

        repo = ensure_clone(TWIN_REPO, "TwinLiteNet")
        sys.path.insert(0, repo)
        from model.TwinLite import TwinLiteNet

        self.device = device
        self.model = TwinLiteNet().to(device)
        weights = os.path.join(repo, "pretrained", "best.pth")
        if not os.path.isfile(weights):
            raise SystemExit(f"TwinLiteNet weights not found at {weights}")
        state = load_weights(weights)
        if isinstance(state, dict) and "model" in state:
            state = state["model"]
        self.model.load_state_dict(strip_module_prefix(state), strict=True)
        self.model.eval()
        self.torch = torch

    def run(self, img_bgr):
        """Return (drawn_bgr, per-frame dict). Raw argmax masks, unsmoothed."""
        import cv2
        import numpy as np

        torch = self.torch
        h0, w0 = img_bgr.shape[:2]
        img = cv2.resize(img_bgr, (640, 360))
        rgb = img[:, :, ::-1].transpose(2, 0, 1)
        x = torch.from_numpy(np.ascontiguousarray(rgb)).unsqueeze(0)
        x = x.to(self.device).float() / 255.0
        t0 = time.perf_counter()
        with torch.no_grad():
            da_out, ll_out = self.model(x)
        if str(self.device).startswith("cuda"):
            torch.cuda.synchronize()
        ms = (time.perf_counter() - t0) * 1000.0
        da = da_out.argmax(1)[0].cpu().numpy().astype(np.uint8)
        ll = ll_out.argmax(1)[0].cpu().numpy().astype(np.uint8)
        # Draw at original frame size: drivable area tinted blue, lane green.
        da_big = cv2.resize(da, (w0, h0), interpolation=cv2.INTER_NEAREST)
        ll_big = cv2.resize(ll, (w0, h0), interpolation=cv2.INTER_NEAREST)
        drawn = img_bgr.copy()
        drawn[da_big > 0] = (drawn[da_big > 0] * 0.6 + np.array([255, 0, 0]) * 0.4).astype(np.uint8)
        drawn[ll_big > 0] = (0, 255, 0)
        lane_px = int(ll.sum())
        data = {
            "model": self.name,
            "inference_ms": round(ms, 3),
            "lane_mask_pixels_640x360": lane_px,
            "lane_mask_fraction": round(lane_px / float(ll.size), 6),
            "drivable_mask_fraction": round(float(da.mean()), 6),
            "lane_rows_with_pixels": int((ll.sum(axis=1) > 0).sum()),
            "has_lane_output": lane_px > 0,
        }
        return drawn, data


def _stub_training_only_deps():
    """UFLDv2 utils.common imports DALI/tensorboard (training only) at
    module load; inference never calls them. Stub if absent."""
    import types as _t
    for name in ("nvidia", "nvidia.dali", "nvidia.dali.pipeline",
                 "nvidia.dali.types", "nvidia.dali.fn",
                 "nvidia.dali.plugin", "nvidia.dali.plugin.pytorch",
                 "tensorboard", "tensorboardX"):
        if name not in sys.modules:
            try:
                __import__(name)
            except Exception:
                sys.modules[name] = _t.ModuleType(name)
    dali = sys.modules.get("nvidia.dali.pipeline")
    if dali is not None and not hasattr(dali, "Pipeline"):
        dali.Pipeline = object
    try:
        __import__("torch.utils.tensorboard")
    except Exception:
        tb = _t.ModuleType("torch.utils.tensorboard")
        tb.SummaryWriter = object
        sys.modules["torch.utils.tensorboard"] = tb
    plug = sys.modules.get("nvidia.dali.plugin.pytorch")
    if plug is not None:
        for attr in ("DALIGenericIterator", "LastBatchPolicy"):
            if not hasattr(plug, attr):
                setattr(plug, attr, object)


class UFLDv2Runner:
    """UFLDv2 CULane ResNet18: hybrid row/col anchor classification.

    Unlike upstream demo.py pred2coords (which drops lanes whose valid
    anchors are <= half), every lane with >= 1 valid anchor point is kept
    and recorded, including single-line and empty frames.
    """

    name = "ufldv2_culane_res18"
    weights_source = (
        f"{UFLD_REPO} README Google Drive id {UFLD_WEIGHTS_DRIVE_ID} "
        "(CULane ResNet18)"
    )
    # configs/culane_res18.py
    CFG = dict(
        backbone="18", num_cell_row=200, num_row=72, num_cell_col=100,
        num_col=81, num_lanes=4, train_width=1600, train_height=320,
        crop_ratio=0.6, fc_norm=True,
    )

    def __init__(self, device, weights_path=None, repo_path=None):
        import torch

        _stub_training_only_deps()
        repo = repo_path or ensure_clone(UFLD_REPO, "Ultra-Fast-Lane-Detection-v2")
        sys.path.insert(0, repo)
        from model.model_culane import parsingNet

        self.device = device
        c = self.CFG
        self.model = parsingNet(
            pretrained=False, backbone=c["backbone"],
            num_grid_row=c["num_cell_row"], num_cls_row=c["num_row"],
            num_grid_col=c["num_cell_col"], num_cls_col=c["num_col"],
            num_lane_on_row=c["num_lanes"], num_lane_on_col=c["num_lanes"],
            use_aux=False, input_height=c["train_height"],
            input_width=c["train_width"], fc_norm=c["fc_norm"],
        ).to(device)
        weights = weights_path or self._download_weights()
        state = load_weights(weights)
        if isinstance(state, dict) and "model" in state:
            state = state["model"]
        result = self.model.load_state_dict(
            strip_module_prefix(state), strict=False)
        print(f"UFLDv2 missing_keys: {result.missing_keys}")
        print(f"UFLDv2 unexpected_keys: {result.unexpected_keys}")
        if result.missing_keys or result.unexpected_keys:
            raise SystemExit("UFLDv2 weights did not fully load; stopping.")
        self.model.eval()
        self.torch = torch
        import numpy as np

        self.row_anchor = np.linspace(0.42, 1, c["num_row"])
        self.col_anchor = np.linspace(0, 1, c["num_col"])

    def _download_weights(self):
        path = os.path.join(CACHE, "ufld_culane_res18.pth")
        if os.path.isfile(path) and os.path.getsize(path) > 1_000_000:
            return path
        os.makedirs(CACHE, exist_ok=True)
        print("downloading UFLDv2 CULane ResNet18 weights (~825 MB checkpoint)…",
              flush=True)
        try:
            import gdown

            gdown.download(id=UFLD_WEIGHTS_DRIVE_ID, output=path, quiet=False)
        except Exception as e:
            raise SystemExit(
                f"Could not download UFLDv2 weights ({e}). Download the "
                f"CULane ResNet18 file from {UFLD_REPO} README manually and "
                "pass --ufld-weights PATH."
            )
        return path

    def _coords(self, pred, w, h):
        """All lanes, raw anchor points. Row lanes 1,2; col lanes 0,3
        (upstream convention). No validity-count filtering."""
        torch = self.torch
        lanes = []
        loc_row, exist_row = pred["loc_row"].cpu(), pred["exist_row"].cpu()
        loc_col, exist_col = pred["loc_col"].cpu(), pred["exist_col"].cpu()
        max_row = loc_row.argmax(1)
        valid_row = exist_row.argmax(1)
        max_col = loc_col.argmax(1)
        valid_col = exist_col.argmax(1)
        num_grid_row = loc_row.shape[1]
        num_grid_col = loc_col.shape[1]
        for lane_idx in (1, 2):
            pts = []
            for k in range(valid_row.shape[1]):
                if valid_row[0, k, lane_idx]:
                    idx = max_row[0, k, lane_idx].item()
                    lo, hi = max(0, idx - 1), min(num_grid_row - 1, idx + 1)
                    inds = torch.arange(lo, hi + 1)
                    out = (loc_row[0, lo:hi + 1, k, lane_idx].softmax(0)
                           * inds.float()).sum().item() + 0.5
                    pts.append([round(out / (num_grid_row - 1), 6),
                                round(float(self.row_anchor[k]), 6)])
            lanes.append({"lane_index": lane_idx, "anchor": "row",
                          "points_frac": pts})
        for lane_idx in (0, 3):
            pts = []
            for k in range(valid_col.shape[1]):
                if valid_col[0, k, lane_idx]:
                    idx = max_col[0, k, lane_idx].item()
                    lo, hi = max(0, idx - 1), min(num_grid_col - 1, idx + 1)
                    inds = torch.arange(lo, hi + 1)
                    out = (loc_col[0, lo:hi + 1, k, lane_idx].softmax(0)
                           * inds.float()).sum().item() + 0.5
                    pts.append([round(float(self.col_anchor[k]), 6),
                                round(out / (num_grid_col - 1), 6)])
            lanes.append({"lane_index": lane_idx, "anchor": "col",
                          "points_frac": pts})
        return lanes

    def run(self, img_bgr):
        import cv2
        import numpy as np

        torch = self.torch
        h0, w0 = img_bgr.shape[:2]
        c = self.CFG
        # Upstream test transform: resize to (train_height/crop_ratio,
        # train_width), normalize ImageNet, crop bottom train_height rows.
        resized = cv2.resize(
            img_bgr, (c["train_width"], int(c["train_height"] / c["crop_ratio"])))
        rgb = resized[:, :, ::-1].astype(np.float32) / 255.0
        rgb = (rgb - np.array([0.485, 0.456, 0.406])) / np.array(
            [0.229, 0.224, 0.225])
        x = torch.from_numpy(rgb.transpose(2, 0, 1)).unsqueeze(0)
        x = x[:, :, -c["train_height"]:, :].to(self.device).float()
        t0 = time.perf_counter()
        with torch.no_grad():
            pred = self.model(x)
        if str(self.device).startswith("cuda"):
            torch.cuda.synchronize()
        ms = (time.perf_counter() - t0) * 1000.0
        lanes = self._coords(pred, w0, h0)
        drawn = img_bgr.copy()
        colors = [(0, 255, 0), (0, 255, 255), (255, 0, 255), (255, 255, 0)]
        for lane in lanes:
            color = colors[lane["lane_index"] % len(colors)]
            for fx, fy in lane["points_frac"]:
                cv2.circle(drawn, (int(fx * w0), int(fy * h0)), 4, color, -1)
        nonempty = [l for l in lanes if l["points_frac"]]
        data = {
            "model": self.name,
            "inference_ms": round(ms, 3),
            "lanes": lanes,
            "lane_count": len(nonempty),
            "has_lane_output": len(nonempty) > 0,
        }
        return drawn, data


def run_model(runner, frame_paths, out_root):
    import cv2

    out_dir = os.path.join(out_root, runner.name)
    raw_dir = os.path.join(out_dir, "raw")
    guide_dir = os.path.join(out_dir, "guide")
    os.makedirs(raw_dir, exist_ok=True)
    os.makedirs(guide_dir, exist_ok=True)
    rows = []
    times = []
    for path in frame_paths:
        img = cv2.imread(path)
        if img is None:
            rows.append({"frame": os.path.basename(path), "error": "unreadable"})
            continue
        drawn, data = runner.run(img)
        data = {"frame": os.path.basename(path),
                "width": int(img.shape[1]), "height": int(img.shape[0]), **data}
        stem = os.path.splitext(os.path.basename(path))[0] + ".jpg"
        cv2.imwrite(os.path.join(raw_dir, stem), drawn)
        cv2.imwrite(os.path.join(guide_dir, stem), draw_guide(drawn.copy()))
        rows.append(data)
        times.append(data["inference_ms"])
    with open(os.path.join(out_dir, "frames.jsonl"), "w") as f:
        for r in rows:
            f.write(json.dumps(r) + "\n")
    summary = {
        "model": runner.name,
        "weights_source": runner.weights_source,
        "frames": len(rows),
        "frames_with_lane_output": sum(1 for r in rows if r.get("has_lane_output")),
        "inference_ms_median": round(statistics.median(times), 3) if times else None,
        "inference_ms_slowest": round(max(times), 3) if times else None,
        "rule_of_thirds_guide_frac": RULE_OF_THIRDS_GUIDE,
        "machine": machine_info(runner.device),
        "notes": "Raw per-frame output. No smoothing, no cross-frame "
                 "filtering, no ego-lane selection. Guide is comparison only.",
    }
    with open(os.path.join(out_dir, "summary.json"), "w") as f:
        json.dump(summary, f, indent=2)
    print(json.dumps(summary, indent=2))
    return summary


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--frames", required=True,
                    help="folder of original frames (jpg/png) from a recording ZIP")
    ap.add_argument("--out", default=os.path.join(HERE, "out"))
    ap.add_argument("--model", choices=["both", "twinlite", "ufldv2"],
                    default="both", help="default both, TwinLiteNet first")
    ap.add_argument("--device", default=None, help="cpu or cuda (default: auto)")
    ap.add_argument("--ufld-weights", default=None,
                    help="path to manually downloaded culane_res18 checkpoint")
    args = ap.parse_args()

    frame_paths = sorted(
        os.path.join(args.frames, n) for n in os.listdir(args.frames)
        if n.lower().endswith(IMG_EXTS))
    if not frame_paths:
        raise SystemExit(f"no frames ({IMG_EXTS}) in {args.frames}")
    print(f"{len(frame_paths)} frames from {args.frames}")

    import torch

    device = args.device or ("cuda" if torch.cuda.is_available() else "cpu")
    if args.model == "both":
        # Each upstream repo ships top-level model/utils packages that
        # clash in one process; run TwinLiteNet first, then UFLDv2,
        # each in its own subprocess with identical settings.
        for model in ("twinlite", "ufldv2"):
            cmd = [sys.executable, os.path.abspath(__file__),
                   "--frames", args.frames, "--out", args.out,
                   "--model", model, "--device", device]
            if args.ufld_weights:
                cmd += ["--ufld-weights", args.ufld_weights]
            subprocess.run(cmd, check=True)
        return
    if args.model == "twinlite":
        run_model(TwinLiteRunner(device), frame_paths, args.out)
    if args.model == "ufldv2":
        run_model(UFLDv2Runner(device, args.ufld_weights),
                  frame_paths, args.out)


if __name__ == "__main__":
    main()
