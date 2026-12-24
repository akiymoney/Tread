#!/usr/bin/env python3
"""Extract original sent frames from a Tread recording ZIP / .frames.json.

Usage:
  python3 extract_frames.py recording.zip --out frames/
  python3 extract_frames.py recording.frames.json --out frames/

Writes frame_<seq>.jpg exactly as sent to the detector (no re-encode
beyond decoding the stored base64 JPEG bytes).
"""
import argparse
import base64
import json
import os
import zipfile


def frames_doc_from_zip(path):
    with zipfile.ZipFile(path) as z:
        names = [n for n in z.namelist() if n.endswith(".frames.json")]
        if not names:
            raise SystemExit(f"no .frames.json inside {path}: {z.namelist()}")
        return json.loads(z.read(names[0]))


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("input", help="recording .zip or .frames.json")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    if args.input.endswith(".zip"):
        doc = frames_doc_from_zip(args.input)
    else:
        with open(args.input) as f:
            doc = json.load(f)
    frames = doc.get("frames", doc if isinstance(doc, list) else [])
    os.makedirs(args.out, exist_ok=True)
    n = 0
    for fr in frames:
        b64 = fr.get("jpeg_b64") or fr.get("jpeg_base64") or fr.get("jpeg")
        if not b64:
            continue
        seq = fr.get("seq", n)
        with open(os.path.join(args.out, f"frame_{int(seq):05d}.jpg"), "wb") as f:
            f.write(base64.b64decode(b64))
        n += 1
    print(f"wrote {n} frames to {args.out}")


if __name__ == "__main__":
    main()
