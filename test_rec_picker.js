// Behavioral test of recordings list: every recording is offered, and none is deleted by itself; helpers extracted from index.html.
const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('mapui.css','utf8');
function extract(name){const m=html.match(new RegExp(' function '+name+'\\([\\s\\S]*?\\n'));assert(m,name+' present');return m[0]}
const src=['recModeOf','recSorted','recPick','recSize','recMeta','recRow'].map(extract).join('');
const {recPick:pick,recRow:row,recMeta:meta}=eval(src+';({recPick,recRow,recMeta})');
const all=Array.from({length:15},(_,i)=>({id:i+1,started:(i+1)*1000,duration_ms:125000,size:1048576,frames:[{blob:{size:524288}}]}));
assert.deepStrictEqual(pick(all).map(r=>r.id),all.map(r=>r.id).reverse().slice(0,13),'the newest 13, newest first');assert.strictEqual(all.length,15,'the others stay on the phone');
assert(!row(all[3])[0].includes('✓'));all[3].downloaded=1;assert(row(all[3])[0].startsWith('✓ ')&&/^2:05$/.test(row(all[3])[1]),'a downloaded one says so');assert(meta(all[3]).includes('downloaded'));
assert.deepStrictEqual(pick([]),[],'empty pick');
assert(meta(all[0]).includes('2:05'),'duration m:ss');
assert(meta(all[0]).includes('1.5MB'),'size includes frames');
const dl=html.slice(html.indexOf(' function downloadLatest(){'),html.indexOf(' function alertRec('));
assert(dl.includes("if(rec){tipRec('Stop recording first"),'refuses while recording');
assert(dl.includes("recCard.className='nvlist'"),'picker card');
assert(dl.includes("document.getElementById('driver')"),'card inside #driver sheet');
assert(dl.includes('downloadRec(r)'),'pick downloads one zip bundle');
assert(!/pruneRecs|recPruneIds/.test(html),'nothing deletes recordings on its own');assert(dl.includes('if(!sure){ask(true)'),'deleting takes a second tap');
assert(!html.includes('lv-rec-t'),'the recording clock needs no page label');assert(/\n  recTimer=setInterval/.test(html)&&html.includes('recGps.push('),'GPS and the no-video alarm run whenever it records');
assert(css.includes('#driver #rec-pick'),'card takes touches in sheet');
console.log('test_rec_picker: all passed');
assert(!html.includes("alertRec('No recording saved yet')")&&html.includes("none.textContent='No recordings yet'")&&html.includes('recBye=setTimeout(recClose,5000)'),'an empty list is not an alarm and leaves by itself');
