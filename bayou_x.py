"""BaYou-X: Tread's self-driving department. A toy car on a toy freeway, driven by the real corridor on the real BaYou Lx. Page: /admin.

Nothing here touches the live camera, the clips or Trae. The world, the driver and the drawing run on the phone (folder x/).
The server hands the page over, hands the owner the BaYou Lx file, and can look at a toy picture for a phone that can't.
"""
import threading
import time
from pathlib import Path
import cv2
import numpy as np
import bayou_lx
from bayou_lx import ModelError

BASE = Path(__file__).parent
PARTS = ["corridor.js", "x/world.js", "x/driver.js", "x/pretend.js", "x/eyes.js", "x/draw.js", "x/app.js"]
_one = threading.Lock()          # one toy look at a time: live drives come first


def page(server=True):
    """admin.html with its scripts inside, corridor.js being the very same file the live view uses."""
    code = "".join("<script>\n" + (BASE / p).read_text(encoding="utf-8") + "\n</script>\n" for p in PARTS)
    flag = "<script>window.BX_SERVER=%s</script>\n" % ("true" if server else "false")
    return (BASE / "x/admin.html").read_text(encoding="utf-8").replace("<!--SCRIPTS-->", flag + code)


def model(which):
    """(path, name) of the BaYou file the toy runs on the phone. Only Lx: the toy knows its own obstacles."""
    return {"lx": bayou_lx._get}[which]()


def look(picture):
    img = cv2.imdecode(np.frombuffer(picture, np.uint8), cv2.IMREAD_COLOR)
    if img is None or img.shape[:2] != (bayou_lx.H, bayou_lx.W):
        raise ValueError("A 640x360 picture is needed")
    t0 = time.monotonic()
    with _one:
        lanes = bayou_lx.detect_lanes(img)["lanes"]
    return {"lanes": [{"color": l["color"], "points": l["points"]} for l in lanes], "ms": round((time.monotonic() - t0) * 1000)}
