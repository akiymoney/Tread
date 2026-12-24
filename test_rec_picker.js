// Behavioral test of last-3 picker + keep-12 prune helpers extracted from index.html.
const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('mapui.css','utf8');
function extract(name){const m=html.match(new RegExp(' function '+name+'\\([\\s\\S]*?\\n'));assert(m,name+' present');return m[0]}
const src=['recSorted','recPick','recPruneIds','recMeta'].map(extract).join('');
const {recPick:pick,recPruneIds:pruneIds,recMeta:meta}=eval(src+';({recPick,recPruneIds,recMeta})');
const all=Array.from({length:15},(_,i)=>({id:i+1,started:(i+1)*1000,duration_ms:125000,size:1048576,frames:[{blob:{size:524288}}]}));
assert.deepStrictEqual(pick(all).map(r=>r.id),[15,14,13],'card shows newest 3');
assert.deepStrictEqual(pruneIds(all),[3,2,1],'keep newest 12, delete older');
assert.deepStrictEqual(pruneIds(all.slice(0,12)),[],'12 kept, none deleted');
assert.deepStrictEqual(pick([]),[],'empty pick');
assert(meta(all[0]).includes('2:05'),'duration m:ss');
assert(meta(all[0]).includes('1.5MB'),'size includes frames');
const dl=html.match(/ function downloadLatest\(\)\{[\s\S]*?\n/)[0];
assert(dl.includes("if(rec){alertRec('Stop recording first"),'refuses while recording');
assert(dl.includes("getElementById('rec-pick')"),'picker card');
assert(dl.includes("document.getElementById('driver')"),'card inside #driver sheet');
assert(dl.includes('downloadRec(r)'),'pick downloads one zip bundle');
const pr=html.match(/ function pruneRecs\(\)\{[\s\S]*?\n/)[0];
assert(pr.includes('if(rec)return Promise.resolve(0)'),'never prune while recording');
assert(pr.includes('if(!rec)ids.forEach'),'recheck before delete');
assert(css.includes('#driver #rec-pick'),'card takes touches in sheet');
console.log('test_rec_picker: all passed');
