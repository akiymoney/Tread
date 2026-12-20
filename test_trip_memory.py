"""Stage 2 PR1: no-op without DATABASE_URL, UUID validation, expiry/dedupe constants."""
import os, uuid
os.environ.pop("DATABASE_URL", None)
import trip_memory as tm

def test_noop_without_url():
    jid = str(uuid.uuid4())
    assert tm.start_journey(jid) is False
    assert tm.end_journey(jid) is False
    assert tm.record(jid, "event", "markings became intermittent") is False
    assert tm.journey_context(jid) is None

def test_bad_inputs_rejected():
    assert tm.start_journey("not-a-uuid") is False
    assert tm.record(str(uuid.uuid4()), "nonsense", "x") is False
    assert tm.record(str(uuid.uuid4()), "event", "  ") is False

def test_expiry_ordering():
    assert tm.EXPIRY["observation"] < tm.EXPIRY["event"] < tm.EXPIRY["summary"]
    assert tm.MAX_CONTEXT_EVENTS <= 5

if __name__ == "__main__":
    test_noop_without_url(); test_bad_inputs_rejected(); test_expiry_ordering()
    print("test_trip_memory: all passed")
