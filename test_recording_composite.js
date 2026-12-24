const fs=require('fs'),assert=require('assert');
const s=fs.readFileSync('index.html','utf8');
assert(s.includes('comp.captureStream(30)'),'composite canvas stream recorded');
assert(s.includes('cctx.rotate(recRot*Math.PI/180)'),'camera frame composited at display rotation');
assert(/cctx\.drawImage\(cv,/.test(s),'overlay canvas composited');
assert(!s.includes('new MediaRecorder(stream'),'raw camera stream must not be recorded');
assert(s.includes('composited live view (camera + detection overlay burned in)'),'sidecar describes composite honestly');
assert(s.includes('_compCleanup'),'composite loop/tracks cleaned up on stop');
console.log('test_recording_composite: ok');
