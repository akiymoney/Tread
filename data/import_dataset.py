#!/usr/bin/env python3
"""Import a YOLO-seg dataset zip into Neon (metadata only; images live in R2).
Real format found in tread_first5_v2.zip: images/<split>/*.png,
labels/<split>/*.txt (class + normalized polygon points), notes.txt
(classes/status/source/split). Credentials: DATABASE_URL env only.
Idempotent: upserts by dataset name, drive external_id, image sha256,
label dedupe_key. --dry-run needs no database and writes nothing."""
import argparse, hashlib, json, os, re, struct, sys, zipfile

def png_size(b):
    return struct.unpack('>II', b[16:24]) if b[:8]==b'\x89PNG\r\n\x1a\n' else (None,None)

def parse(path, version, bucket):
    z=zipfile.ZipFile(path); names=z.namelist()
    notes=z.read('notes.txt').decode() if 'notes.txt' in names else ''
    classes={}
    m=re.search(r'classes:\s*(.+)',notes)
    if m:
        for part in m.group(1).split(','):
            i,n=part.strip().split(None,1); classes[int(i)]=n.strip()
    classes.setdefault(6,'uncertain')  # allowed even if unused
    images=[]
    for name in sorted(n for n in names if n.startswith('images/') and not n.endswith('/')):
        split=name.split('/')[1]; fn=os.path.basename(name); data=z.read(name)
        w,h=png_size(data); labels=[]
        lp=f"labels/{split}/{os.path.splitext(fn)[0]}.txt"
        if lp in names:
            for line in z.read(lp).decode().splitlines():
                p=line.split()
                if len(p)<7 or len(p)%2==0: continue
                cid=int(p[0]); pts=[[float(p[i]),float(p[i+1])] for i in range(1,len(p),2)]
                cname=classes.get(cid,'uncertain')
                draft=cname in ('stop_line','crosswalk')  # notes: DRAFT on slc_02/04
                labels.append({'class_id':cname,'geometry':{'type':'polygon','points':pts},
                    'origin':'unknown','labeler':None,'reviewed':not draft,
                    'attributes':{'status':'draft' if draft else 'approved','source_class_index':cid}})
        images.append({'filename':fn,'split':split,'sha256':hashlib.sha256(data).hexdigest(),
            'width':w,'height':h,'r2_bucket':bucket,
            'r2_path':f"{version}/images/{split}/{fn}",
            'source':'screenshots from third-party video, experiment only' if 'third-party' in notes else None,
            'license':None,'review_status':'in_review','labels':labels})
    return {'dataset_version':version,'notes':notes.strip(),'classes':classes,'images':images}

def main():
    a=argparse.ArgumentParser(); a.add_argument('zip'); a.add_argument('--version',default='tread_first5_v2')
    a.add_argument('--bucket',default=os.environ.get('R2_BUCKET','tread-data')); a.add_argument('--dry-run',action='store_true')
    args=a.parse_args(); d=parse(args.zip,args.version,args.bucket)
    summary={'dataset_version':d['dataset_version'],'classes':d['classes'],'images':len(d['images']),
      'labels':sum(len(i['labels']) for i in d['images']),
      'by_class':{},'files':[{k:i[k] for k in ('filename','split','sha256','width','height','r2_bucket','r2_path','review_status')} | {'labels':len(i['labels'])} for i in d['images']]}
    for i in d['images']:
        for l in i['labels']: summary['by_class'][l['class_id']]=summary['by_class'].get(l['class_id'],0)+1
    if args.dry_run:
        print(json.dumps(summary,indent=2)); return
    url=os.environ.get('DATABASE_URL')
    if not url: sys.exit('DATABASE_URL env var required (never commit it)')
    import psycopg  # pip install "psycopg[binary]"
    with psycopg.connect(url) as conn, conn.cursor() as cur:
        cur.execute("INSERT INTO dataset_versions(name,image_count) VALUES(%s,%s) ON CONFLICT(name) DO UPDATE SET image_count=EXCLUDED.image_count RETURNING id",(d['dataset_version'],len(d['images'])))
        vid=cur.fetchone()[0]
        cur.execute("INSERT INTO drives(started_at,source,split,external_id,notes) VALUES(now(),'upload','train',%s,%s) ON CONFLICT(external_id) WHERE external_id IS NOT NULL DO UPDATE SET split='train' RETURNING id",(d['dataset_version']+':drive',d['notes']))
        drive=cur.fetchone()[0]
        for cid,cname in d['classes'].items():
            cur.execute("INSERT INTO classes(id,name,label_type,department,source) VALUES(%s,%s,'line','lanes','dataset notes (not MUTCD)') ON CONFLICT(id) DO NOTHING",(cname,cname))
        for i in d['images']:
            cur.execute("""INSERT INTO images(drive_id,filename,r2_bucket,r2_path,file_hash,width,height,source,license,review_status)
              VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT(file_hash) DO UPDATE SET r2_path=EXCLUDED.r2_path RETURNING id""",
              (drive,i['filename'],i['r2_bucket'],i['r2_path'],i['sha256'],i['width'],i['height'],i['source'],i['license'],i['review_status']))
            iid=cur.fetchone()[0]
            cur.execute("INSERT INTO dataset_version_images VALUES(%s,%s,%s) ON CONFLICT DO NOTHING",(vid,iid,i['split']))
            for l in i['labels']:
                key=hashlib.sha256(json.dumps([i['sha256'],l],sort_keys=True).encode()).hexdigest()
                cur.execute("""INSERT INTO labels(image_id,class_id,geometry,attributes,origin,labeler,reviewed,dedupe_key)
                  VALUES(%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT(dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING""",
                  (iid,l['class_id'],json.dumps(l['geometry']),json.dumps(l['attributes']),l['origin'],l['labeler'],l['reviewed'],key))
    print(json.dumps(summary,indent=2))
if __name__=='__main__': main()
