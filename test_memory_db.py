"""Stage 1 memory: no-op without DATABASE_URL, fingerprint stability, summary math."""
import os, tempfile
from pathlib import Path
os.environ.pop("DATABASE_URL", None)
import memory_db

def test_noop_without_url():
    with tempfile.NamedTemporaryFile(delete=False) as f:
        f.write(b"x" * 2048); name = f.name
    assert memory_db.record_run(name, status="done", model="yolov8n", config={}) is False

def test_fingerprint_stable_and_content_sensitive():
    with tempfile.TemporaryDirectory() as d:
        a, b = Path(d)/"a.mp4", Path(d)/"b.mp4"
        a.write_bytes(b"hello" * 1000); b.write_bytes(b"hello" * 1000)
        assert memory_db.fingerprint(a) == memory_db.fingerprint(b)
        b.write_bytes(b"hellp" * 1000)
        assert memory_db.fingerprint(a) != memory_db.fingerprint(b)

def test_summarize_keeps_source_counts_separate():
    frames = [{"path": {"source": s}} for s in ("one-line", "one-line", "lanes", "fallback")]
    counts, pct = memory_db.summarize(frames)
    assert counts == {"one-line": 2, "lanes": 1, "fallback": 1} and pct == 25.0

if __name__ == "__main__":
    test_noop_without_url(); test_fingerprint_stable_and_content_sensitive()
    test_summarize_keeps_source_counts_separate()
    print("test_memory_db: all passed")
