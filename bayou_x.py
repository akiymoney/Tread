"""BaYou-X: Tread's self-driving department. A toy car on a toy freeway, driven only by what Tread sees. Page: /admin.

Nothing here touches the live camera, the clips or Trae. The world, the driver and the drawing run on the phone (folder x/).
The server hands the page over, hands the owner the BaYou files, and can look at a toy picture for a phone that can't.
"""
import threading
import time
from pathlib import Path
import cv2
import numpy as np
import bayou_cx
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
    """(path, name) of a BaYou file: lx or cx."""
    return {"lx": lambda: bayou_lx.find(bayou_lx.VERSIONS, bayou_lx.os.environ.get("LX_MODEL_PATH")), "cx": bayou_cx.file}[which]()


def look(picture):
    img = cv2.imdecode(np.frombuffer(picture, np.uint8), cv2.IMREAD_COLOR)
    if img is None or img.shape[:2] != (bayou_cx.H, bayou_cx.W):
        raise ValueError("A 640x360 picture is needed")
    t0 = time.monotonic()
    with _one:
        lanes = bayou_lx.detect_lanes(img)["lanes"]
        try:
            boxes, why = bayou_cx.detect(img), None
        except ModelError as e:
            boxes, why = None, e.code
    return {"lanes": [{"color": l["color"], "points": l["points"]} for l in lanes], "boxes": boxes, "cx_error": why, "ms": round((time.monotonic() - t0) * 1000)}
