"""A small server: one worker thread per model, a missing model file is not asked for on every frame, and warm-up never breaks startup."""
import os
import bayou_cx as C
import bayou_lx as L


def test_missing_file_is_asked_for_once_a_minute():
    calls = []
    def find(versions, fixed=None): calls.append(1); raise L.ModelError("model_not_found", "nope")
    keep, L.find = L.find, find; C._session = C._failed = None
    try:
        for _ in range(3):
            try: C.warm(); assert False
            except L.ModelError as e: assert e.code == "model_not_found"
        assert len(calls) == 1, calls
        C._failed = (C._failed[0] - C.RETRY_S - 1, C._failed[1])
        try: C.warm()
        except L.ModelError: pass
        assert len(calls) == 2, calls
    finally:
        L.find = keep; C._failed = None


def test_one_thread_each():
    here = os.path.dirname(os.path.abspath(__file__))
    assert "intra_op_num_threads = 1" in open(os.path.join(here, "bayou_lx.py")).read() and "OMP_NUM_THREADS=1" in open(os.path.join(here, "Dockerfile")).read()


for n, f in list(globals().items()):
    if n.startswith("test_"): f(); print("ok", n)
