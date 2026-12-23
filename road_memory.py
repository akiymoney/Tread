"""Shared road memory collector (Neon/Postgres), best-effort only.

Stores permanent road features only (traffic_light, stop_sign). People and
vehicles are NEVER stored. No video, names, or faces. Without DATABASE_URL
every function is a no-op. DB failure never breaks live detection.
UNTESTED detection: yolov8n stock classes 9/11; accuracy unmeasured.
"""
import math, os, threading

FEATURE_TYPES = {"traffic_light", "stop_sign"}
MIN_CONF = 0.50
MAX_ACC_M = 25
MERGE_RADIUS_M = 40
MERGE_HEADING_DEG = 45

SCHEMA = """
CREATE TABLE IF NOT EXISTS road_sites (
 id BIGSERIAL PRIMARY KEY, category TEXT NOT NULL,
 lat DOUBLE PRECISION NOT NULL, lon DOUBLE PRECISION NOT NULL,
 heading DOUBLE PRECISION, first_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
 last_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
 drive_count INTEGER NOT NULL DEFAULT 1, expires_at TIMESTAMPTZ);
CREATE TABLE IF NOT EXISTS road_sightings (
 id BIGSERIAL PRIMARY KEY, site_id BIGINT NOT NULL REFERENCES road_sites(id),
 drive_id TEXT NOT NULL, t TIMESTAMPTZ NOT NULL DEFAULT now(),
 lat DOUBLE PRECISION, lon DOUBLE PRECISION, acc_m DOUBLE PRECISION,
 heading DOUBLE PRECISION, speed_mps DOUBLE PRECISION,
 confidence DOUBLE PRECISION, source TEXT, app_version TEXT,
 UNIQUE(site_id, drive_id));
"""

def _dist_m(a,b,c,d):
    r=6371000; p1,p2=math.radians(a),math.radians(c)
    dp=math.radians(c-a); dl=math.radians(d-b)
    h=math.sin(dp/2)**2+math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2
    return 2*r*math.asin(math.sqrt(h))

def _heading_ok(a,b):
    if a is None or b is None: return True
    d=abs((a-b)%360); return min(d,360-d)<=MERGE_HEADING_DEG

def valid(obs):
    return (obs.get("type") in FEATURE_TYPES
        and (obs.get("confidence") or 0)>=MIN_CONF
        and obs.get("lat") is not None and obs.get("lon") is not None
        and (obs.get("acc_m") is None or obs["acc_m"]<=MAX_ACC_M)
        and bool(obs.get("drive_id")))

def merge_site(sites, obs):
    """Pure merge logic (testable with fake DB): return matching site or None."""
    for s in sites:
        if s["category"]==obs["type"] and _dist_m(s["lat"],s["lon"],obs["lat"],obs["lon"])<=MERGE_RADIUS_M and _heading_ok(s.get("heading"),obs.get("heading")):
            return s
    return None

_shared_conn=None
_schema_done=False
_db_lock=threading.Lock()  # one reused connection, serialized writers

def _get_conn():
    global _shared_conn
    if _shared_conn is None or _shared_conn.closed:
        url=os.environ.get("DATABASE_URL","")
        if not url: return None
        import psycopg
        _shared_conn=psycopg.connect(url, connect_timeout=5)
    return _shared_conn

def record(obs, conn=None):
    """Record one observation. Returns site id or None. Never raises.
    Shared connection reused under a lock; advisory xact lock per category
    serializes merge-check+insert so concurrent saves can't duplicate a site."""
    if not valid(obs): return None
    if conn is None:
        with _db_lock:
            return _record_locked(obs)
    return _record_with(obs, conn)

def _record_locked(obs):
    global _shared_conn, _schema_done
    try:
        conn=_get_conn()
        if conn is None: return None
        return _record_with(obs, conn, shared=True)
    except Exception:
        try:
            if _shared_conn is not None: _shared_conn.close()
        except Exception: pass
        _shared_conn=None; _schema_done=False
        return None

def _record_with(obs, conn, shared=False):
    global _schema_done
    try:
        with conn.cursor() as cur:
            if not (shared and _schema_done):
                cur.execute(SCHEMA)
                if shared: _schema_done=True
            # serialize same-category merge+insert across processes too
            cur.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", ("road_sites:"+obs["type"],))
            cur.execute("SELECT id,category,lat,lon,heading FROM road_sites WHERE category=%s", (obs["type"],))
            sites=[{"id":r[0],"category":r[1],"lat":r[2],"lon":r[3],"heading":r[4]} for r in cur.fetchall()]
            site=merge_site(sites, obs)
            if site:
                site_id=site["id"]
                cur.execute("UPDATE road_sites SET last_seen=now() WHERE id=%s",(site_id,))
            else:
                cur.execute("INSERT INTO road_sites(category,lat,lon,heading) VALUES(%s,%s,%s,%s) RETURNING id",
                    (obs["type"],obs["lat"],obs["lon"],obs.get("heading")))
                site_id=cur.fetchone()[0]
            cur.execute("""INSERT INTO road_sightings(site_id,drive_id,lat,lon,acc_m,heading,speed_mps,confidence,source,app_version)
                VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT(site_id,drive_id) DO NOTHING RETURNING id""",
                (site_id,obs["drive_id"],obs["lat"],obs["lon"],obs.get("acc_m"),obs.get("heading"),
                 obs.get("speed_mps"),obs.get("confidence"),obs.get("source","yolov8n"),obs.get("app_version")))
            if cur.fetchone():
                cur.execute("UPDATE road_sites SET drive_count=(SELECT COUNT(DISTINCT drive_id) FROM road_sightings WHERE site_id=%s) WHERE id=%s",(site_id,site_id))
        conn.commit()
        return site_id
    except Exception as e:
        print(f"road_memory: record failed (ignored): {e}")
        try: conn.rollback()
        except Exception: pass
        if shared: raise
        return None

def record_async(obs):
    threading.Thread(target=record, args=(obs,), daemon=True).start()

def observations_from_frame(frame, header, drive_id, app_version=None):
    """Road features only; people/vehicles excluded by construction."""
    gps=header.get("gps") or {}
    out=[]
    for b in frame.get("boxes",[]):
        if b.get("kind")!="road_feature": continue
        out.append({"type":b.get("feature"),"lat":gps.get("lat"),"lon":gps.get("lon"),
            "acc_m":gps.get("acc_m"),"heading":gps.get("heading"),"speed_mps":gps.get("speed_mps"),
            "confidence":b.get("conf"),"drive_id":drive_id,"app_version":app_version,"source":"yolov8n"})
    return [o for o in out if valid(o)]
