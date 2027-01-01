// Which lane: the right ones lit, the right words, and silence when it is unclear.
const fs=require('fs'),assert=require('assert'),T=require('./turnlanes.js');
const st=(type,modifier)=>({maneuver:{type,modifier}}),go=(text,s)=>{const v=T.ours(text.split('|'),s);return v&&v.map(x=>x?1:0).join('')},words=(text,s,l)=>T.say(T.ours(text.split('|'),s),l);
const exit=st('off ramp','right');
// real ones from Houston
assert.strictEqual(go('||||slight_right',exit),'00001');assert.strictEqual(words('||||slight_right',exit),'Use the right lane.');
assert.strictEqual(go('||through;right|right',exit),'0011');assert.strictEqual(words('||through;right|right',exit),'Use the right two lanes.');
assert.strictEqual(go('|||through;slight_right',exit),'0001');
// forks: the side without arrows of its own goes straight on
assert.strictEqual(go('through|through|slight_right',st('fork','left')),'110');assert.strictEqual(words('through|through|slight_right',st('fork','left')),'Use the left two lanes.');
assert.strictEqual(go('slight_left|slight_left;slight_right|slight_right',st('fork','right')),'011');
// turns in town
assert.strictEqual(go('left|through|through|right',st('turn','left')),'1000');assert.strictEqual(go('left|left|through|right',st('turn','left')),'1100');assert.strictEqual(go('reverse|left|through',st('turn','uturn')),'100');
assert.strictEqual(go('left|slight_left|through',st('turn','slight left')),'010');assert.strictEqual(words('left|left|left|through|right',st('turn','left')),'Use the left three lanes.');
assert.strictEqual(words('left|right|through',st('turn','right')),'Use the middle lane.');assert.strictEqual(words('left|through|right|bus|',st('turn','right')),'Use the middle lane.');assert.strictEqual(words('left|through|through|right|through',st('turn','right')),'Use the second lane from the right.');
// unclear, or no help: nothing
for(const [t,s] of [['left|through|through',st('turn','right')],['right|right',st('turn','right')],['right|through|right',st('turn','right')],['left|through',st('continue','straight')],['left|through',st('arrive','left')],['through|merge_to_left',st('fork','left')],['left|through',st('roundabout')],['||',exit]])assert.strictEqual(go(t,s),null,t);
assert.strictEqual(T.ours(null,exit),null);assert.strictEqual(T.say([true,true,true,true,false],'en'),'','four lanes: the picture says it');
// five languages, and every English one is recorded
const L=fs.readFileSync(__dirname+'/voice/lines.txt','utf8').trim().split('\n'),all=w=>[...w.r,...w.l,...w.m,w.r2,w.l2];
for(const l in T.W)assert(all(T.W[l]).length===10&&all(T.W[l]).every(x=>x),l);for(const s of all(T.W.en))assert(L.includes(s),s);
// the picture
const s=exit,v=T.ours(['','through;slight_right'],s),h=T.draw(['','through;slight_right'],v,s);assert.strictEqual((h.match(/<svg/g)||[]).length,2);assert.strictEqual((h.match(/class="on"/g)||[]).length,1);assert(/class="dim"/.test(h));assert(!/<script|undefined/.test(h));
// the way the car comes
const rt={pts:[[29.7,-95.4],[29.701,-95.4],[29.701,-95.39]],cum:[0,111.2,1078]};assert(Math.abs(T.toward(rt,111).b)<1);assert(Math.abs(T.toward(rt,500).b-90)<1);
// wiring
const i=fs.readFileSync(__dirname+'/index.html','utf8'),py=fs.readFileSync(__dirname+'/main.py','utf8');
assert(/id="nvlanes"/.test(i)&&/TreadLanes\.show\(/.test(i)&&/Ln\.add\(/.test(i)&&/_read\("turnlanes\.js"\)/.test(py)&&/api\/turnlanes/.test(py));
console.log('turnlanes: ok');
