import subprocess,json,sys,zipfile,io,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import import_dataset as imp

zip_path=sys.argv[1]
out=subprocess.check_output([sys.executable,'data/import_dataset.py',zip_path,
  '--version','tread_first5_v2','--r2-key','datasets/tread_first5_v2.zip','--dry-run'])
d=json.loads(out); assert d['images']==5 and d['labels']==32, d
assert d['by_class']=={'yellow_solid':6,'white_solid':5,'white_broken':18,'stop_line':1,'crosswalk':2}, d['by_class']
assert d['r2_zip_key']=='datasets/tread_first5_v2.zip'
assert all(f['r2_path']=='datasets/tread_first5_v2.zip' for f in d['files'])
assert {f['zip_member_path'] for f in d['files']}=={
  f'images/train/slc_0{n}.png' for n in (1,2,3,4,5)}, d['files']
# Status comes from notes.txt, not hardcoded class names.
assert d['by_status']=={'approved':29,'draft':3}, d['by_status']

# Corrected re-import: same slot key, so the row updates instead of duplicating.
base=imp.parse(zip_path,'v','tread-data','datasets/tread_first5_v2.zip')
img=next(i for i in base['images'] if i['labels'])
lab=img['labels'][0]
key_before=imp.label_key(img['sha256'],lab['label_index'])
corrected=dict(lab,class_id='crosswalk',reviewed=True,
  geometry={'type':'polygon','points':[[0.1,0.1],[0.2,0.1],[0.2,0.2]]},
  attributes={'status':'approved','source_class_index':5})
assert imp.label_key(img['sha256'],corrected['label_index'])==key_before

# No status in notes -> not reviewed, status unknown (nothing assumed).
status,reviewed=imp.label_status('classes: 0 stop_line',{0:'stop_line'},'stop_line','slc_02')
assert (status,reviewed)==('unknown',False)
print('ok import dry-run + corrected-label slot + status-from-notes')
