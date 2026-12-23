// Runs real alertRec code extracted from index.html with a fake DOM.
const fs=require('fs'),assert=require('assert');
const s=fs.readFileSync('index.html','utf8');
assert(s.includes('maplibre-gl@4.7.1/'),'maplibre pinned');
assert(!s.includes('maplibre-gl@4/'),'no floating maplibre');
const m=s.match(/function alertRec\(t\)\{.*?\}\}/s);assert(m,'alertRec found');
let els={};global.document={getElementById:id=>els[id]||null,createElement:()=>({style:{}}),body:{appendChild:e=>{els['rec-alert']=e}}};
let diag={textContent:''},saveError=false;
eval(m[0]);
alertRec('Camera lost');
assert(els['rec-alert'].textContent.includes('Camera lost'));
assert.strictEqual(saveError,true);
els['rec-alert'].onclick();
assert.strictEqual(els['rec-alert'].hidden,true);
assert.strictEqual(saveError,false);
// reconnect + segment invariants in source
assert(s.includes('wsOpenedAt=Date.now();lastResultAt=0'),'badge waits for result on current connection');assert(s.includes('Math.max(wsOpenedAt,lastResultAt)>15000'),'silent connection still reconnects');
assert(s.includes('clearTimeout(segTimer);if(final)'),'segTimer cleared on every stop');
assert(s.includes('if(cont)segment++'),'segment increments on restart');
console.log('test_drive_log: ok');

assert(s.includes("o.k==='vehicle'"),"aiRel vehicle");
assert(!s.includes("center-crop to 16:9"),'no crop');
assert(s.includes("640/Math.max(vw,vh)"),'long side 640 whole frame');
assert(s.includes("'image/jpeg',q")&&s.includes("})(0.8)"),'jpeg 0.8');
assert(s.includes("box_space:'full_frame'"),'sidecar box_space');
assert(s.includes('sent_w:sm.sw'),'sidecar sent w/h');
assert(s.includes('/api/version')&&!s.includes("detectorCommit='ff27471'"),'commit from server');
assert(!s.includes('amber = assumed'),'stale road note gone');
assert(s.includes('function setDims'),'clip viewer dims');
assert(s.includes('aspectBad'),'aspect mismatch not drawn');

assert(s.includes('autoRotation')&&s.includes('devicemotion'),'auto rotation from gravity');assert(s.includes('object-fit:contain'),'contain preview');assert(s.includes('nv-rot'),'fullscreen rotate fallback');

assert(s.includes('camSource===\'nav\')stop()'),'MAP stops camera');assert(s.includes('toolsClosed'),'Tools close stops');assert(s.includes('camera-cancelled'),'pending start cancelled');assert(s.includes('resumeSource'),'background resume');
