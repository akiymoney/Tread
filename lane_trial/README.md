# Offline lane-model trial

Question: can a pretrained lane model find the road boundaries in real
Tread frames well enough for trapezoid geometry (centered / drifting /
lane change) to work?

This folder is **offline only**. It does not change the live app:
`index.html`, `live.py`, `perception.py`, `main.py`, the root
`requirements.txt` and the `Dockerfile` are untouched, and nothing here is
deployed. Footage, weights, upstream clones and output are gitignored and
must never be committed (frames contain plates/faces).

Models, in order:

1. **TwinLiteNet** — drivable-area + lane-line segmentation.
2. **Ultra-Fast-Lane-Detection-v2 (UFLDv2)**, CULane ResNet18 —
   hybrid row/column anchor classification, up to 4 lanes.

Raw output only: no smoothing, no cross-frame filtering, no ego-lane
selection. Each lane observation stands on its own; frames with one line
or none are kept and recorded. (Upstream UFLDv2 `demo.py` drops lanes with
few valid anchors — this trial deliberately does not.)

## Run it

You need Python 3.10+ on a computer, or a free cloud notebook (below).
A phone alone cannot run this locally.

```bash
cd lane_trial
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# 1. Original frames out of a recording ZIP (or its .frames.json)
python3 extract_frames.py /path/to/tread-....zip --out frames/

# 2. Both models, TwinLiteNet first
python3 run_lane_trial.py --frames frames/ --out out/
```

First run clones the two upstream repos and downloads official weights
into `lane_trial/.cache/` (TwinLiteNet weights ship in its repo;
UFLDv2 CULane ResNet18 is an ~825 MB checkpoint from the Google Drive link
in its README — if that download fails, fetch it manually from the README
table and pass `--ufld-weights PATH`). CPU works; a GPU is faster.
`--model twinlite|ufldv2` runs one model. `--device cpu|cuda` overrides.

### Phone only?

Use a free cloud notebook from the phone browser: **Google Colab** or
**Kaggle Notebooks**. Upload the recording ZIP, clone this repo, run the
two commands above in notebook cells (`!pip install -r
lane_trial/requirements.txt`, etc.), then download `out/` as a zip.
GitHub Codespaces also works. Do not run it on Render — that is the live
app's host and this trial must stay separate from it.

## Output

Per model under `out/<model>/`:

- `raw/` — every frame with the raw lane output drawn on it
  (TwinLiteNet: lane mask green, drivable area tinted blue;
  UFLDv2: one colour per lane index, anchor points as dots).
- `guide/` — a second copy of each drawn frame with the guide trapezoid
  overlaid, for visual comparison only. The guide never influences model
  output. Starting shape, as fractions of the frame: bottom corners
  x 0.33 / 0.67 at y 1.0, tip x 0.5 at y 0.6. Change in `GUIDE` in
  `run_lane_trial.py` or with `--guide-bottom-left-x` etc.
- `frames.jsonl` — per-frame raw data (TwinLiteNet mask stats; UFLDv2
  lane points as frame fractions) plus inference ms.
- `summary.json` — frame counts, median and slowest inference time,
  machine/device, weights source, guide shape used.

Review frame by frame, not just counts: straight road, curve, lane
change, parked cars, night, no-line stretches.

## Licenses — read before any commercial use

| | Code | Weights | Training data |
|---|---|---|---|
| TwinLiteNet | MIT (chequanghuy/TwinLiteNet) | MIT, `pretrained/best.pth` in upstream repo | **BDD100K — restricted** |
| UFLDv2 | MIT (cfzd/Ultra-Fast-Lane-Detection-v2) | MIT repo; checkpoint via README Google Drive link | **CULane — non-commercial** |

- **BDD100K** (TwinLiteNet training data): free for educational,
  research and not-for-profit use; commercial use only for BDD/BAIR
  Commons members and affiliates, otherwise a UC Berkeley commercial
  license is required. ⚠️ Commercial restriction.
- **CULane** (UFLDv2 CULane checkpoint training data, SenseTime):
  non-commercial purposes only; derivative works (including trained
  models) may not be used for commercial purposes; no redistribution of
  the dataset. ⚠️ Commercial restriction.
- MIT code/weights licenses do not clear the training-data terms.
  Whether dataset terms reach trained weights is exactly the flagged
  question — treat both checkpoints as **trial/research only** until
  that is resolved (commercial license, or retrain on data Tread may
  use commercially, e.g. its own collected footage).

Sources: https://github.com/chequanghuy/TwinLiteNet ·
https://github.com/cfzd/Ultra-Fast-Lane-Detection-v2 ·
https://xingangpan.github.io/projects/CULane.html · BDD100K license via
https://bdd-data.berkeley.edu/

## Safety note on weights

Checkpoints are loaded with `torch.load(weights_only=True)` where
possible. If a checkpoint cannot load that way the script warns and
falls back to full unpickling, which executes code inside the file —
only ever do that with the official weights above.
