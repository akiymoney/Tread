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



def test_start_does_not_insert():
    # Fake DB: asserts start_journey issues INSERT ... ON CONFLICT
    import uuid as _u
    calls=[]
    class Cur:
        def __enter__(self): return self
        def __exit__(self,*a): return False
        def execute(self,q,params=None): calls.append(q)
        def fetchone(self): return ("active",)
    class Conn:
        def __enter__(self): return self
        def __exit__(self,*a): return False
        def cursor(self): return Cur()
    orig=tm._connect; tm._connect=lambda: Conn()
    try:
        assert tm.start_journey(str(_u.uuid4())) is True
    finally:
        tm._connect=orig
    assert not any("INSERT INTO trip_sessions" in q for q in calls), calls  # only heartbeat creates

def test_idle_limit():
    from datetime import timedelta
    assert tm.IDLE_LIMIT == timedelta(minutes=15)

if __name__ == "__main__":
    for _n,_f in sorted(list(globals().items())):
        if _n.startswith("test_"): _f(); print(_n,"ok")
    print("test_trip_memory: all passed")
