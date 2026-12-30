// One tap records, one tap stops. The video has the overlay in it.
const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('mapui.css','utf8');
function extract(name){const m=html.match(new RegExp(' function '+name+'\\([\\s\\S]*?\\n'));assert(m,name+' present');return m[0]}
const modeOf=eval(extract('recModeOf')+';recModeOf');
// 1. No choice left: overlay and banner are always burned in
assert(!/rec-menu|rec-dk|RecMenu|recMenuOpen|recMode\b|recPaintsOverlay/.test(html+css),'the Raw/Burned circles are gone, code and all');
assert(html.includes('if(cv.width&&cv.height&&v.videoWidth')&&html.includes('var btxt=recBanner()'),'overlay and banner burned in');
assert(html.includes('comp.captureStream(30)')&&!html.includes('new MediaRecorder(stream'),'the canvas is recorded, never the camera stream directly');
assert(html.includes("if(rec)stopRec();else if(window.TreadStills&&TreadStills.asking())TreadStills.close();else{closeDock();startRec()}"),'tap records, tap stops');
// 2. Ten minutes a piece, all of one drive
assert(html.includes('if(rec){stopRec(false);startRec(true)}},600000)'));assert((html.match(/startRec\(true\)/g)||[]).length>=3,'rotation and restarts go on with the same drive');
assert(html.includes('r._last=final')&&html.includes('if(myRec._last&&nr'),'done is said at the end of the drive, not in the middle');
const ask=html.slice(html.indexOf(' function askRec()'),html.indexOf(' function recWatch()'));
assert(ask.indexOf('if(!a.ok)')<ask.indexOf('TreadStills.ask()')&&ask.indexOf('TreadStills.ask()')<ask.indexOf('startRec()'),'the country rule first, then the question, then the recording');
assert.strictEqual(modeOf({mode:'raw'}),'raw');assert.strictEqual(modeOf({sidecar:{mode:'raw'}}),'raw');assert.strictEqual(modeOf({}),'burned');
console.log('test_rec_mode: ok');
