// Raw vs Burned recording: menu, paintComp gating, mode persistence, naming.
const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('mapui.css','utf8');
function extract(name){const m=html.match(new RegExp(' function '+name+'\\([\\s\\S]*?\\n'));assert(m,name+' present');return m[0]}
const {recModeOf:modeOf,recPaintsOverlay:paints,recMeta:meta}=eval(['recModeOf','recPaintsOverlay','recSize','recMeta'].map(extract).join('')+';({recModeOf,recPaintsOverlay,recMeta})');
// 1. Raw never paints overlay/banner; Burned paints both (paintComp gates on this)
assert.strictEqual(paints('raw'),false);assert.strictEqual(paints('burned'),true);
assert(html.includes('if(recPaintsOverlay(myMode)&&cv.width'),'overlay canvas gated by mode');
assert(html.includes('var btxt=recPaintsOverlay(myMode)?recBanner():null'),'banner gated by mode');
assert(html.includes('comp.captureStream(30)'),'both modes record the canvas');
assert(!html.includes('new MediaRecorder(stream'),'never the camera stream directly');
// 2. Live view drawn the same in both modes: draw() never reads the mode
const draw=html.slice(html.indexOf('function draw()'),html.indexOf('function draw()')+4000);
assert(!draw.includes('recMode'),'live draw ignores recording mode');
// 3. Mode survives segment/rotation/camera restart: only the menu pick assigns it
assert.deepStrictEqual([...html.matchAll(/recMode=([a-z']+)/g)].map(m=>m[1]),["'burned'",'mode'],'recMode assigned at init and on pick only');
assert(html.includes('var myMode=recMode'),'segment captures drive mode');
assert((html.match(/startRec\(true\)/g)||[]).length>=3,'continuations reuse startRec(true)');
// 4. File name, list, sidecar; old recordings count as burned
assert.strictEqual(modeOf({mode:'raw'}),'raw');
assert.strictEqual(modeOf({sidecar:{mode:'raw'}}),'raw');
assert.strictEqual(modeOf({mode:'burned'}),'burned');
assert.strictEqual(modeOf({}),'burned','old recording = burned');
assert(html.includes("+'-'+myMode2,started:started"),'mode in file name');
assert(html.includes('mode:myMode2,detector_commit'),'mode in sidecar');
assert(html.includes("raw camera view (clean road, no overlay burned in)"),'sidecar text true for raw');
assert(html.includes("composited live view (camera + detection overlay burned in)"),'sidecar text true for burned');
const base={started:1000,duration_ms:60000,size:1048576,frames:[]};
assert(meta({...base,mode:'raw'}).includes('· raw'),'list shows raw');
assert(meta(base).includes('· burned'),'list shows old as burned');
assert(html.includes("recNote=(recMode==='raw'?'RAW ':'REC ')"),'badge RAW vs REC');
// 5. Menu: labels, mirrored transforms, open/close/pick/stop, mutual exclusion
assert(html.includes('id="rec-raw">Raw</button>')&&html.includes('id="rec-burned">Burned</button>'),'exact labels');
assert(css.includes('#rec-menu.open #rec-raw{transform:translate(-131px,0)}'),'Raw mirrored');
assert(css.includes('#rec-menu.open #rec-burned{transform:translate(-114px,-66px)}'),'Burned mirrored');
const drv=html.slice(html.indexOf('id="driver"'),html.indexOf('id="dock"'));
assert(drv.includes('id="rec-menu"'),'circles inside #driver');
assert(html.includes("if(rec)stopRec();else if(recMenuOpen)closeRecMenu();else openRecMenu()"),'tap opens, x closes, square stops in one tap');
assert(html.includes('recMode=mode;closeRecMenu();startRec()'),'pick closes and starts');
assert(!/nr\.onclick=function\(\)\{rec\?stopRec\(\):startRec\(\)\}/.test(html),'menu never starts without a choice');
assert(html.includes("t.closest('#rec-menu')||t.closest('#nv-rec')"),'outside tap closes');
assert(html.includes('function openRecMenu(){closeDock();'),'opening record closes +');
assert(html.includes('window.TreadRecMenuClose')&&html.includes('TreadRecMenuClose();d.classList.toggle'),'opening + closes record');
assert(html.includes('function stop(){closeRecMenu();'),'camera stop closes menu');
assert(html.includes('detachNav:function(){closeRecMenu();'),'leaving live closes menu');
assert(html.includes("setTimeout(function(){if(!rec&&!recMenuOpen)nr.textContent='●'},2000)"),'delayed reset cannot overwrite x');
console.log('test_rec_mode: ok');
