#!/usr/bin/env python3
"""Build-time only: download official UFLDv2 CULane Res18 checkpoint and
strip it to a weights_only-loadable state_dict at the target path.

The upstream checkpoint (~825 MB) carries optimizer state; the stripped
state_dict is what the server loads. Unpickling the official checkpoint
happens here, once, at image build -- never at request time.
Usage: fetch_lane_weights.py <output.pth>
"""
import os
import sys
import tempfile


def main():
    out = sys.argv[1]
    os.makedirs(os.path.dirname(out), exist_ok=True)
    import gdown
    import torch
    with tempfile.TemporaryDirectory() as td:
        raw = os.path.join(td, "culane_res18.pth")
        gdown.download(id="1oEjJraFr-3lxhX_OXduAGFWalWa6Xh3W",
                       output=raw, quiet=False)
        state = torch.load(raw, map_location="cpu", weights_only=False)
        if isinstance(state, dict) and "model" in state:
            state = state["model"]
        state = {(k[7:] if k.startswith("module.") else k): v
                 for k, v in state.items()}
        torch.save(state, out)
    print(f"lane weights stripped -> {out} ({os.path.getsize(out)} bytes)")


if __name__ == "__main__":
    main()
