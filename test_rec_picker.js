// Behavioral test of recordings list: every recording is offered, and none is deleted by itself; helpers extracted from index.html.
const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('mapui.css','utf8');
function extract(name){const m=html.match(new RegExp(' function '+name+'\\([\\s\\S]*?\\n'));assert(m,name+' present');return m[0]}
const src=['recModeOf','recSorted','recPick','recSize','recDone','recMeta'].map(extract).join('');
const {recPick:pick,recDone:done,recMeta:meta}=eval(src+';({recPick,recDone,recMeta})');
const all=Array.from({length:15},(_,i)=>({id:i+1,started:(i+1)*1000,duration_ms:125000,size:1048576,frames:[{blob:{size:524288}}]}));
assert.deepStrictEqual(pick(all).map(r=>r.id),all.map(r=>r.id).reverse(),'every recording, newest first');
assert.deepStrictEqual(done(all),[],'nothing downloaded, nothing to delete');all[3].downloaded=1;assert.deepStrictEqual(done(all).map(r=>r.id),[4],'only downloaded ones');assert(meta(all[3]).includes('downloaded'));
assert.deepStrictEqual(pick([]),[],'empty pick');
assert(meta(all[0]).includes('2:05'),'duration m:ss');
assert(meta(all[0]).includes('1.5MB'),'size includes frames');
const dl=html.match(/ function downloadLatest\(\)\{[\s\S]*?\n/)[0];
assert(dl.includes("if(rec){alertRec('Stop recording first"),'refuses while recording');
assert(dl.includes("getElementById('rec-pick')"),'picker card');
assert(dl.includes("document.getElementById('driver')"),'card inside #driver sheet');
assert(dl.includes('downloadRec(r)'),'pick downloads one zip bundle');
assert(!/pruneRecs|recPruneIds/.test(html),'nothing deletes recordings on its own');assert(dl.includes('dataset.sure'),'deleting takes a second tap');
assert(!html.includes('lv-rec-t'),'the recording clock needs no page label');assert(/\n  recTimer=setInterval/.test(html)&&html.includes('recGps.push('),'GPS and the no-video alarm run whenever it records');
assert(css.includes('#driver #rec-pick'),'card takes touches in sheet');
console.log('test_rec_picker: all passed');
