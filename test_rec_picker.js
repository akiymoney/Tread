// The recordings: first the video he just made, then, only when he taps Download, the finished video on his phone. Helpers taken from index.html.
const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('mapui.css','utf8');
function extract(name){const m=html.match(new RegExp(' function '+name+'\\([\\s\\S]*?\\n'));assert(m,name+' present');return m[0]}
const {drives,row}=eval(['recSorted','recDrives','recRow'].map(extract).join('')+';({drives:recDrives,row:recRow})');
const R=(id,d,o)=>Object.assign({id,started:id*1000,duration_ms:65000,video:{},sidecar:{drive_id:d}},o),L=drives([R(1,'a'),R(5,'b'),R(4,'b',{downloaded:1}),R(9,'c',{downloaded:1}),{id:7,started:7000,duration_ms:1000,video:{}}]);
assert.deepStrictEqual(L.map(o=>o.parts.map(r=>r.id)),[[9],[7],[4,5],[1]],'the newest first; the pieces of one drive together, in order');
assert.deepStrictEqual(L.map(o=>o.saved),[true,false,false,false]);assert.strictEqual(row(L[2])[1],'2:10');assert(row(L[0])[0].startsWith('✓ ')&&!row(L[2])[0].includes('✓'));assert.deepStrictEqual(drives([]),[]);
const card=html.slice(html.indexOf(' function recShow(){'),html.indexOf(' /* two kinds of message.')),stop=html.slice(html.indexOf('  rec.onstop=function(){'),html.indexOf('  try{rec.start(1000)}'));
assert(card.includes("if(rec){tipRec('Stop recording first"),'not while recording');assert(card.includes('recFilm=film(now)')&&card.includes("go.textContent='Download'"),'the video first, with one button');
assert.strictEqual((html.match(/save\(o\)\.then/g)||[]).length,1,'only that button saves');assert(!/\.click\(\)|download=|save\(/.test(stop),'nothing is saved to the phone by itself when a recording stops');
assert(!/\.zip'|\.json'/.test(card),'the finished video and nothing else');assert(card.includes('nodownload'),'one way to save it');
assert(card.includes('if(!sure){')&&card.includes('recGone[r.id]=1')&&html.includes('if(recGone[recObj.id])return'),'deleting takes a second tap, and a deleted one does not come back');
assert(!/pruneRecs|recPruneIds|downloadRec|zipStore|toPhone/.test(html),'nothing deletes or saves recordings on its own');
assert(html.includes("ph.onclick=recShow")&&/#rec-pick video\{/.test(css)&&css.includes('#driver #rec-pick'));
assert(html.includes("none.textContent='No recordings yet'")&&html.includes('recBye=setTimeout(recClose,5000)'),'an empty list is not an alarm and leaves by itself');
// a camera is alive when its picture moves on. The recorder may keep an mp4 back for longer than ten seconds
assert(html.includes('totalVideoFrames')&&html.includes('Date.now()-picAt>13000')&&!html.includes('No video data for 10s')&&html.includes('videoKeyFrameIntervalDuration:2000'));
assert(!html.includes('lv-rec-t'),'the recording clock needs no page label');assert(/\n  recTimer=setInterval/.test(html)&&html.includes('recGps.push('),'GPS and the camera alarm run whenever it records');
// saved in order, once each, under a name he understands
(async()=>{const out=[],kept=[],a={click(){out.push(this.download)}},save=Function('document','URL','idbTx','listRecs','setTimeout','var onPhone={};'+card.slice(card.indexOf(' function save(o){'))+';return save')({createElement:()=>Object.assign({},a)},{createObjectURL:()=>'blob:',revokeObjectURL(){}},(m,f)=>Promise.resolve(f({put:r=>kept.push(r.id)})),()=>{},(f,t)=>t<1000&&f());
 const at=new Date(2026,11,30,16,47).getTime();await save({started:at,parts:[{id:1,video:{type:'video/mp4'}}]});await save({started:at,parts:[{id:2,video:{type:'video/webm'}},{id:3,video:{type:'video/webm'}}]});
 assert.deepStrictEqual(out,['Treadrive 2026-12-30 16-47.mp4','Treadrive 2026-12-30 16-47 part 1.webm','Treadrive 2026-12-30 16-47 part 2.webm']);assert.deepStrictEqual(kept,[1,2,3]);console.log('test_rec_picker: all passed')})().catch(e=>{console.error(e);process.exit(1)});
