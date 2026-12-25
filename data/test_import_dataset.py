import subprocess,json,sys
out=subprocess.check_output([sys.executable,'data/import_dataset.py',sys.argv[1],'--dry-run'])
d=json.loads(out); assert d['images']==5 and d['labels']==32, d
assert d['by_class']=={'yellow_solid':6,'white_solid':5,'white_broken':18,'stop_line':1,'crosswalk':2}, d['by_class']
print('ok import dry-run')
