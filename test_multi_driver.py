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
