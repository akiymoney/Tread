#!/usr/bin/env python3
"""Tiny made-up fixture zip, generated in the runner, never committed."""
import base64, sys, zipfile
PNG=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=")
with zipfile.ZipFile(sys.argv[1],"w") as z:
    z.writestr("notes.txt","classes: 0 yellow_solid, 1 white_broken, 2 stop_line, 3 crosswalk\nlane classes approved; stop_line, crosswalk draft\n")
    for i in (1,2):
        z.writestr(f"images/train/fixture_{i}.png",PNG+bytes([i]))
        z.writestr(f"labels/train/fixture_{i}.txt","0 0.30 0.60 0.32 0.60 0.34 1.00 0.28 1.00\n1 0.66 0.60 0.68 0.60 0.72 1.00 0.70 1.00\n")
print("fixture written")
