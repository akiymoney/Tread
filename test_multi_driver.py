import asyncio, sys, types
# stub fastapi/cv2-free import of live scheduler
fa=types.ModuleType("fastapi")
class WS: pass
class WSD(Exception): pass
fa.WebSocket=WS; fa.WebSocketDisconnect=WSD
sys.modules["fastapi"]=fa
from live import Scheduler, _Conn
from perception import PerceptionSession

class FakeWS:
    def __init__(self): self.sent=[]
    async def send_json(self,m): self.sent.append(m)

async def main():
    delivered={}
    def process(session,data):
        delivered.setdefault(session,[]).append(data)
        return {"boxes":[],"session":session}
    sch=Scheduler(process)
    conns=[]
    for i in range(10):
        c=_Conn(FakeWS(), i); sch.add(c); conns.append(c)
        for seq in range(5):
            sch.submit(c,({"seq":seq,"t_capture":seq},bytes([i])))
    await asyncio.sleep(1)
    counts=[len(c.ws.sent) for c in conns]
    assert all(n>=1 for n in counts), counts  # fairness: nobody starved
    assert max(counts)-min(counts)<=1, counts
    # no mixing: each conn only got its own session frames
    for i,c in enumerate(conns):
        assert all(m["frame"]["session"]==i for m in c.ws.sent)
    for c in conns: sch.remove(c)
    print("multi-driver fairness ok",counts)

asyncio.run(main())

# tracker independence + grace
class FakeModel:
    def predict(self,img,**k):
        raise AssertionError
for sess in range(2):
    s=PerceptionSession.__new__(PerceptionSession); s._tracks=[]; s._next_id=1
    b=[{"kind":"vehicle","x":.1,"y":.1,"w":.2,"h":.2}]
    s._assign_ids(b); first=b[0]["id"]
    for _ in range(2):
        s._assign_ids([])  # missed frames
    b=[{"kind":"vehicle","x":.11,"y":.1,"w":.2,"h":.2}]
    s._assign_ids(b)
    assert b[0]["id"]==first, "ID survives missed frames"
print("tracker grace ok")

async def fairness_and_slow():
    # empty-turn: conn1 empty one round must not be skipped forever
    order=[]
    def proc(session,data):
        order.append(session); return {"boxes":[],"session":session}
    sch=Scheduler(proc); cs=[_Conn(FakeWS(),i) for i in range(3)]
    for c in cs: sch.add(c)
    for round_ in range(6):
        for i,c in enumerate(cs):
            if round_==0 and i==1: continue  # empty turn
            sch.submit(c,({"seq":round_},b"x"))
        await asyncio.sleep(0.2)
    counts=[len(c.ws.sent) for c in cs]
    assert counts[1]>=4, counts  # not starved after empty turn
    for c in cs: sch.remove(c)
    print("empty-turn fairness ok",counts)
    # slow phone: its send blocks, others still delivered
    class SlowWS(FakeWS):
        async def send_json(self,m): await asyncio.sleep(5)
    sch=Scheduler(proc); slow=_Conn(SlowWS(),99); fast=_Conn(FakeWS(),100)
    sch.add(slow); sch.add(fast)
    sch.submit(slow,({"seq":0},b"x")); await asyncio.sleep(0.1)
    sch.submit(fast,({"seq":0},b"x")); await asyncio.sleep(0.5)
    assert len(fast.ws.sent)==1, fast.ws.sent
    sch.remove(slow); sch.remove(fast)
    print("slow phone isolation ok")
    # cap
    from live import MAX_CONNECTIONS
    assert MAX_CONNECTIONS==8
    sch=Scheduler(proc); cs=[_Conn(FakeWS(),i) for i in range(8)]
    for c in cs: sch.add(c)
    assert sch.full
    for c in cs: sch.remove(c)
    print("cap 8 ok")
asyncio.run(fairness_and_slow())


async def lanes_survive_a_missing_vehicle_model():
    class Missing(RuntimeError): code="model_not_found"
    def proc(session,data): raise Missing()
    sch=Scheduler(proc,lambda data,boxes:{"lanes":[1],"engine":"x"}); c=_Conn(FakeWS(),0); sch.add(c)
    sch.submit(c,({"seq":1,"t_capture":1},b"x")); await asyncio.sleep(.5)
    a=[m for m in c.ws.sent if m.get("type")!="lanes"][0]; b=[m for m in c.ws.sent if m.get("type")=="lanes"]
    assert a["detection_error"] and a["frame"]["error"]=="model_not_found" and b and b[0]["lanes"]==[1], c.ws.sent
    sch.remove(c)
asyncio.run(lanes_survive_a_missing_vehicle_model())
print("lanes survive a missing vehicle model ok")

def test_nobody_takes_every_slot():
    import types, live
    ws = lambda h, host="10.0.0.1": types.SimpleNamespace(headers=h, client=types.SimpleNamespace(host=host))
    assert live._address(ws({"cf-connecting-ip": "1.1.1.1", "x-forwarded-for": "9.9.9.9, 1.1.1.1"})) == "1.1.1.1"
    assert live._address(ws({"x-forwarded-for": "2.2.2.2, 10.0.0.9"})) == "2.2.2.2" and live._address(ws({})) == "10.0.0.1" and live._address(object()) == ""
    assert live.MAX_EACH < live.MAX_CONNECTIONS
test_nobody_takes_every_slot()
