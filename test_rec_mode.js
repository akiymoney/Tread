// One tap records, one tap stops. The video has the overlay in it, and every piece of the drive goes to the phone.
const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('mapui.css','utf8');
function extract(name){const m=html.match(new RegExp(' function '+name+'\\([\\s\\S]*?\\n'));assert(m,name+' present');return m[0]}
const {recModeOf:modeOf,recMeta:meta}=eval(['recModeOf','recSize','recMeta'].map(extract).join('')+';({recModeOf,recMeta})');
// 1. No choice left: overlay and banner are always burned in
assert(!/rec-menu|rec-dk|RecMenu|recMenuOpen|recMode\b|recPaintsOverlay/.test(html+css),'the Raw/Burned circles are gone, code and all');
assert(html.includes('if(cv.width&&cv.height&&v.videoWidth')&&html.includes('var btxt=recBanner()'),'overlay and banner burned in');
assert(html.includes('comp.captureStream(30)')&&!html.includes('new MediaRecorder(stream'),'the canvas is recorded, never the camera stream directly');
assert(html.includes("if(rec)stopRec();else if(window.TreadStills&&TreadStills.asking())TreadStills.close();else{closeDock();startRec()}"),'tap records, tap stops');
// 2. Ten minutes a piece; only the stop of the drive sends the pieces to the phone
assert(html.includes('if(rec){stopRec(false);startRec(true)}},600000)'));assert((html.match(/startRec\(true\)/g)||[]).length>=3,'rotation and restarts go on with the same drive');
assert(html.includes('r._last=final')&&html.includes('if(!myRec._last)return;')&&html.includes('return toPhone(myDrive).then(')&&html.includes('put().then(atStop)'),'not in the middle of a drive');
const ask=html.slice(html.indexOf(' function askRec()'),html.indexOf(' function recWatch()'));
assert(ask.indexOf('if(!a.ok)')<ask.indexOf('TreadStills.ask()')&&ask.indexOf('TreadStills.ask()')<ask.indexOf('startRec()'),'the country rule first, then the question, then the recording');
(async()=>{
 const saved=[],recs=[3,1,2].map(n=>({id:n,started:n,name:'p'+n,video:{type:n===2?'video/webm':'video/mp4'},sidecar:{drive_id:'d'}})).concat({id:9,started:9,name:'other',video:{type:''},sidecar:{drive_id:'x'}},{id:0,started:0,name:'had',video:{type:''},sidecar:{drive_id:'d'},downloaded:1},{id:8,started:8,name:'old',video:{type:''}});
 const document={hidden:false},src=html.slice(html.indexOf(' function toPhone(drive){'),html.indexOf(' function saveAs('));
 const toPhone=Function('document','idbTx','recSorted','saveAs','listRecs','setTimeout','var onPhone={};'+src+';return toPhone')(document,(m,f)=>Promise.resolve(f({getAll:()=>recs,put:()=>{}})),a=>a.slice().sort((x,y)=>y.started-x.started),(b,n)=>saved.push(n),()=>{},f=>f());
 await toPhone('d');assert.deepStrictEqual(saved,['p1.mp4','p2.webm','p3.mp4'],'this drive only, in order, once');await toPhone('d');assert.strictEqual(saved.length,3);
 // 3. Older recordings, and the ones with a raw road, are still named right
 assert.strictEqual(modeOf({mode:'raw'}),'raw');assert.strictEqual(modeOf({sidecar:{mode:'raw'}}),'raw');assert.strictEqual(modeOf({}),'burned');
 assert(meta({started:1000,duration_ms:60000,size:1048576,frames:[],mode:'raw'}).includes('· raw'));
 console.log('test_rec_mode: ok');
})().catch(e=>{console.error(e);process.exit(1)});
