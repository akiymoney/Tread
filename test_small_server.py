"""One thread per model on a small server, set after YOLO's first run, and warm-up never breaks startup."""
import os, sys, types
calls = []
torch = types.ModuleType("torch"); torch.set_num_threads = lambda n: calls.append(("threads", n))
ul = types.ModuleType("ultralytics")


class YOLO:
    def __init__(self, name): calls.append(("load", name))
    def predict(self, *a, **k): calls.append(("predict", None)); return [None]


ul.YOLO = YOLO; real = {k: sys.modules.get(k) for k in ("torch", "ultralytics")}
sys.modules["torch"] = torch; sys.modules["ultralytics"] = ul
import perception as P


def test_limit_comes_after_first_run():
    P._model = None; calls.clear(); P.get_model(); P.get_model()
    assert calls == [("load", "yolov8n.pt"), ("predict", None), ("threads", 1)], calls


def test_bigger_server():
    os.environ["TREAD_THREADS"] = "2"; P._model = None; calls.clear(); P.get_model(); os.environ.pop("TREAD_THREADS")
    assert calls[-1] == ("threads", 2), calls


def test_docker_sets_one_thread():
    assert "OMP_NUM_THREADS=1" in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "Dockerfile")).read()


for n, f in list(globals().items()):
    if n.startswith("test_"): f(); print("ok", n)
P._model = None
