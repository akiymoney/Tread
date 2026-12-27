"""A small server: one worker thread per model, a missing model file is not asked for on every frame, and warm-up never breaks startup."""
import os
import bayou_light as L


def test_missing_file_is_asked_for_once_a_minute():
    calls = []
    def find(versions, fixed=None): calls.append(1); raise L.ModelError("model_not_found", "nope")
    keep, L.find = L.find, find; L._session = L._failed_at = None
    try:
        for _ in range(3):
            try: L.warm(); assert False
            except L.ModelError as e: assert e.code == "model_not_found"
        assert len(calls) == 1, calls
        L._failed_at -= L.RETRY_S + 1
        try: L.warm()
        except L.ModelError: pass
        assert len(calls) == 2, calls
    finally:
        L.find = keep; L._failed_at = None


def test_one_thread_each():
    here = os.path.dirname(os.path.abspath(__file__))
    assert "intra_op_num_threads = 1" in open(os.path.join(here, "bayou_light.py")).read() and "OMP_NUM_THREADS=1" in open(os.path.join(here, "Dockerfile")).read()


for n, f in list(globals().items()):
    if n.startswith("test_"): f(); print("ok", n)
