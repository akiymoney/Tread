const fs=require('fs'),assert=require('assert');
const s=fs.readFileSync('index.html','utf8');
assert(s.includes('comp.captureStream(30)'),'composite canvas stream recorded');
assert(s.includes('cctx.drawImage(v,0,0,comp.width,comp.height)'),'camera frame composited');
assert(/cctx\.drawImage\(cv,/.test(s),'overlay canvas composited');
assert(!s.includes('new MediaRecorder(stream'),'raw camera stream must not be recorded');
assert(s.includes('composited live view (camera + detection overlay burned in)'),'sidecar describes composite honestly');
assert(s.includes('_compCleanup'),'composite loop/tracks cleaned up on stop');
console.log('test_recording_composite: ok');
