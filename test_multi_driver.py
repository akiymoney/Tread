import asyncio, time, resource, sys
sys.path.insert(0,'.')
# stub fastapi if missing
try:
    import fastapi
except ImportError:
    import types
    fa=types.ModuleType('fastapi')
    class WS: pass
    class WSD(Exception): pass
    fa.WebSocket=WS; fa.WebSocketDisconnect=WSD
    sys.modules['fastapi']=fa
from live import FairScheduler
import road_memory

async def sim(n=10, frames=6, infer_ms=500):
    """Realistic load: each phone sends 1 fps; server inference 500ms/frame
    (observed ~514-587ms on Render). Newest-frame-wins per driver."""
    delays=[]
    async def process(cid, header, data):
        await asyncio.sleep(infer_ms/1000)
        delays.append(time.monotonic()-header["t_mono"])
        return {"seq":header["seq"],"conn_id":cid,"t_capture":header["t_capture"]}
    sch=FairScheduler(process)
    queues={i:asyncio.Queue() for i in range(n)}
    start=time.monotonic(); sent={i:0 for i in range(n)}
    async def driver(i):
        for f in range(frames):
            sch.submit(i,{"seq":f,"t_capture":time.time(),"t_mono":time.monotonic()},b"x",queues[i]); sent[i]+=1
            await asyncio.sleep(1.0)  # 1 fps per phone, as the app sends
    await asyncio.gather(*[driver(i) for i in range(n)])
    # drain: wait until scheduler idle
    for _ in range(200):
        if not sch.order and not sch.pending and (sch._task is None or sch._task.done()): break
        await asyncio.sleep(0.1)
    got={i:queues[i].qsize() for i in range(n)}
    dropped=sum(sch.dropped.values())
    delays.sort()
    med=delays[len(delays)//2] if delays else 0
    print(f"drivers={n} infer_ms={infer_ms} send=1fps sent={sum(sent.values())} delivered={sum(got.values())} dropped={dropped} per_driver={list(got.values())} delay_med_s={med:.2f} delay_max_s={(delays[-1] if delays else 0):.2f} wall={time.monotonic()-start:.1f}s maxrss_mb={resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024:.0f}")
    assert all(v>0 for v in got.values()), "every driver got turns (fair)"
    assert max(got.values())-min(got.values())<=2, "fair share"
    return got

for _n in (1,2,10): asyncio.run(sim(_n))

# road memory: two drives, same record; people/vehicles never stored
sites=[]
obs1={"type":"stop_sign","lat":29.76,"lon":-95.36,"acc_m":5,"heading":90,"confidence":0.9,"drive_id":"d1"}
obs2=dict(obs1,lat=29.7601,drive_id="d2")
assert road_memory.merge_site(sites,obs1) is None
sites.append({"id":1,"category":"stop_sign","lat":29.76,"lon":-95.36,"heading":90})
assert road_memory.merge_site(sites,obs2)["id"]==1, "second drive merges into same site"
frame={"boxes":[{"kind":"person","conf":0.99},{"kind":"vehicle","conf":0.99},
                {"kind":"road_feature","feature":"traffic_light","conf":0.8}]}
hdr={"gps":{"lat":29.76,"lon":-95.36,"acc_m":5,"heading":90}}
out=road_memory.observations_from_frame(frame,hdr,"d1")
assert len(out)==1 and out[0]["type"]=="traffic_light"
assert road_memory.record({"type":"vehicle","lat":1,"lon":1,"confidence":1,"drive_id":"x"}) is None
print("test_multi_driver: ok")

# tracker: ID survives missed frames, expires after grace
from perception import PerceptionSession
sess=PerceptionSession.__new__(PerceptionSession); sess._tracks={}; sess._next_id=1
box=lambda:[{"kind":"vehicle","x":0.4,"y":0.4,"w":0.2,"h":0.2}]
id1=sess._track(box())[0]["id"]
sess._track([]); sess._track([])  # two missed frames
assert sess._track(box())[0]["id"]==id1, "ID kept through missed frames"
for _ in range(5): sess._track([])
assert sess._track(box())[0]["id"]!=id1, "ID expires after grace"
print("tracker grace: ok")
