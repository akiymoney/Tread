const fs=require('fs');const s=fs.readFileSync('index.html','utf8');
const need=['alertRec','onended','No video data for 10s','Confirm delete?','bufferedAmount','TreadNav={gps','beforeunload','GPS OK'];
for(const n of need){if(!s.includes(n)){console.error('missing',n);process.exit(1)}}
console.log('test_drive_log: ok');
