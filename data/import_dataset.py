#!/usr/bin/env python3
"""Import a YOLO-seg dataset zip into Neon (metadata only; the zip lives in R2).
Format: images/<split>/*.png, labels/<split>/*.txt (class + normalized
polygon points), notes.txt (classes/status/source/split).
Credentials: DATABASE_URL env only. --version and --r2-key are required:
nothing about a specific dataset is hardcoded. r2_path records the zip's
real R2 key; zip_member_path records each image's path inside the zip.
Idempotent: upserts by dataset name, drive external_id, image sha256, and
label slot (image + label_index in its label file). Re-importing a corrected
zip updates class/geometry/status in place and removes imported labels that
no longer exist in the file. Labels are reviewed only when notes say so.
--dry-run needs no database and writes nothing."""
import argparse, hashlib, json, os, re, struct, sys, zipfile

def png_size(b):
    return struct.unpack('>II', b[16:24]) if b[:8]==b'\x89PNG\r\n\x1a\n' else (None,None)

def label_status(notes, classes, cname, stem):
    """Reviewed only if the notes say so. Draft classes/files are read from
    the notes text, never hardcoded; no status in notes -> unknown."""
    low=notes.lower()
    draft_classes=set(); draft_files=set()
    for clause in re.split(r'[;\n]', low):
        if 'draft' in clause:
            draft_classes |= {n for n in classes.values() if n.lower() in clause}
            draft_files |= set(re.findall(r'\b[a-z0-9_]+\b', clause.split('draft',1)[1]))
    if cname in draft_classes and (not draft_files or stem.lower() in draft_files):
        return 'draft', False
    if 'approved' in low and cname not in draft_classes:
        return 'approved', True
    return 'unknown', False

def parse(path, version, bucket, r2_key):
    z=zipfile.ZipFile(path); names=z.namelist()
    notes=z.read('notes.txt').decode() if 'notes.txt' in names else ''
    classes={}
    m=re.search(r'classes:\s*(.+)',notes)
    if m:
        for part in m.group(1).split(','):
            i,n=part.strip().split(None,1); classes[int(i)]=n.strip()
    classes.setdefault(max(classes,default=-1)+1,'uncertain')  # allowed even if unused
    images=[]
    for name in sorted(n for n in names if n.startswith('images/') and not n.endswith('/')):
        split=name.split('/')[1]; fn=os.path.basename(name); data=z.read(name)
        stem=os.path.splitext(fn)[0]
        w,h=png_size(data); labels=[]
        lp=f"labels/{split}/{stem}.txt"
        if lp in names:
            for idx,line in enumerate(z.read(lp).decode().splitlines()):
                p=line.split()
                if len(p)<7 or len(p)%2==0: continue
                cid=int(p[0]); pts=[[float(p[i]),float(p[i+1])] for i in range(1,len(p),2)]
                cname=classes.get(cid,'uncertain')
                status,reviewed=label_status(notes,classes,cname,stem)
                labels.append({'label_index':idx,'class_id':cname,
                    'geometry':{'type':'polygon','points':pts},
                    'origin':'unknown','labeler':None,'reviewed':reviewed,
                    'attributes':{'status':status,'source_class_index':cid}})
        images.append({'filename':fn,'split':split,'sha256':hashlib.sha256(data).hexdigest(),
            'width':w,'height':h,'r2_bucket':bucket,'r2_path':r2_key,
            'r2_zip_key':r2_key,'zip_member_path':name,
            'source':'screenshots from third-party video, experiment only' if 'third-party' in notes else None,
            'license':None,'review_status':'unreviewed','labels':labels})
    return {'dataset_version':version,'r2_zip_key':r2_key,'notes':notes.strip(),
            'classes':classes,'images':images}

def label_key(image_sha, label_index):
    """Stable slot identity: same image, same line position in its label
    file. Class/geometry/status are payload, so corrections update."""
    return hashlib.sha256(json.dumps([image_sha,label_index]).encode()).hexdigest()

def main():
    a=argparse.ArgumentParser(); a.add_argument('zip')
    a.add_argument('--version',required=True,help='dataset version name, e.g. tread_first5_v2')
    a.add_argument('--r2-key',required=True,help="zip's real R2 key, e.g. datasets/tread_first5_v2.zip")
    a.add_argument('--bucket',default=os.environ.get('R2_BUCKET','tread-data'))
    a.add_argument('--dry-run',action='store_true')
    args=a.parse_args(); d=parse(args.zip,args.version,args.bucket,args.r2_key)
    summary={'dataset_version':d['dataset_version'],'r2_zip_key':d['r2_zip_key'],
      'classes':d['classes'],'images':len(d['images']),
      'labels':sum(len(i['labels']) for i in d['images']),
      'by_class':{},'by_status':{},
      'files':[{k:i[k] for k in ('filename','split','sha256','width','height','r2_bucket','r2_path','zip_member_path','review_status')} | {'labels':len(i['labels'])} for i in d['images']]}
    for i in d['images']:
        for l in i['labels']:
            summary['by_class'][l['class_id']]=summary['by_class'].get(l['class_id'],0)+1
            summary['by_status'][l['attributes']['status']]=summary['by_status'].get(l['attributes']['status'],0)+1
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
            cur.execute("""INSERT INTO images(drive_id,filename,r2_bucket,r2_path,r2_zip_key,zip_member_path,file_hash,width,height,source,license,review_status)
              VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
              ON CONFLICT(file_hash) DO UPDATE SET drive_id=EXCLUDED.drive_id,filename=EXCLUDED.filename,
                r2_bucket=EXCLUDED.r2_bucket,r2_path=EXCLUDED.r2_path,r2_zip_key=EXCLUDED.r2_zip_key,
                zip_member_path=EXCLUDED.zip_member_path,width=EXCLUDED.width,height=EXCLUDED.height,
                source=EXCLUDED.source,license=EXCLUDED.license,review_status=EXCLUDED.review_status
              RETURNING id""",
              (drive,i['filename'],i['r2_bucket'],i['r2_path'],i['r2_zip_key'],i['zip_member_path'],i['sha256'],i['width'],i['height'],i['source'],i['license'],i['review_status']))
            iid=cur.fetchone()[0]
            cur.execute("INSERT INTO dataset_version_images VALUES(%s,%s,%s) ON CONFLICT(dataset_version_id,image_id) DO UPDATE SET split=EXCLUDED.split",(vid,iid,i['split']))
            keys=[]
            for l in i['labels']:
                key=label_key(i['sha256'],l['label_index']); keys.append(key)
                cur.execute("""INSERT INTO labels(image_id,class_id,geometry,attributes,origin,labeler,reviewed,dedupe_key)
                  VALUES(%s,%s,%s,%s,%s,%s,%s,%s)
                  ON CONFLICT(dedupe_key) WHERE dedupe_key IS NOT NULL DO UPDATE SET
                    image_id=EXCLUDED.image_id,class_id=EXCLUDED.class_id,geometry=EXCLUDED.geometry,
                    attributes=EXCLUDED.attributes,origin=EXCLUDED.origin,labeler=EXCLUDED.labeler,
                    reviewed=EXCLUDED.reviewed""",
                  (iid,l['class_id'],json.dumps(l['geometry']),json.dumps(l['attributes']),l['origin'],l['labeler'],l['reviewed'],key))
            # Corrected zip is authoritative for its imported labels: drop
            # slots that no longer exist in the label file.
            cur.execute("DELETE FROM labels WHERE image_id=%s AND dedupe_key IS NOT NULL AND dedupe_key <> ALL(%s)",(iid,keys))
    print(json.dumps(summary,indent=2))
if __name__=='__main__': main()
