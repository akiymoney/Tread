// Trae's small talk only finds quiet moments, and never too many of them.
const assert=require('assert'),C=require('./chat.js'),fs=require('fs'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const t=(o)=>({live:true,min:30,age:20,arrived:false,...o});
assert.strictEqual(C.due(null,{},30),null);assert.strictEqual(C.due(t({live:false}),{},30),null,'a preview is not a trip');
assert.strictEqual(C.due(t({age:5}),{},30),null,'the first turn is said first');assert.strictEqual(C.due(t(),{},30),'start');
assert.strictEqual(C.due(t({min:4}),{},4),null,'a short trip has no talk');
assert.strictEqual(C.due(t({min:20}),{start:1},30),null);assert.strictEqual(C.due(t({min:14}),{start:1},30),'middle');assert.strictEqual(C.due(t({min:2}),{start:1},30),null,'too close to the end');
assert.strictEqual(C.due(t({min:5}),{start:1},10),null,'ten minutes: no middle');assert.strictEqual(C.due(t({min:0,arrived:true}),{start:1,middle:1},30),'arrived');
assert.strictEqual(C.due(t({arrived:true}),{arrived:1},30),null);
assert(!C.roomy({next:200,speed:30},13)&&C.roomy({next:800,speed:30},13)&&!C.roomy({next:100,speed:0},13),'not right before a turn');
let n=0;const s={};for(let m=60;m>=0;m-=.05){const k=C.due(t({min:m,age:(60-m)*60,arrived:m<.1}),s,60);if(k){s[k]=1;n++}}assert.strictEqual(n,3,'three lines a trip at most');
const h=r('index.html');assert(/if\(VOICE\.chat\)\{VOICE\.chat=0;VOICE\.free=0;VOICE\.cut\(\)\}/.test(h),'a turn or a warning cuts small talk off');assert(h.includes('if(!V||!sound||!TreadAI.quiet())return false;')&&h.includes('V.raw(sound,shown,end,end)')&&!/chatU/.test(h),'no sound: he says nothing, and never the phone for him');
assert(r('main.py').includes('_read("chat.js")'));// what the trip was like: counts only
{const m=C.memo();for(let i=0;i<200;i++)C.saw(m,4,i===50||i===90,1000+i*1000);C.saw(m,9,false,200100);assert.deepStrictEqual([m.looks,m.seen,m.close],[200,800,2],'one look a second at most');
 assert(!C.gone([29.7,-95.4],[29.7015,-95.4])&&C.gone([29.7,-95.4],[29.7022,-95.4])&&!C.gone(null,[29.7,-95.4]),'167 m is no trip, 245 m is');
 assert.deepStrictEqual(C.sofar(m,1,20,600,false),{busy:1,close:2});m.turns=1;assert.deepStrictEqual(C.sofar(m,3,20,1600,true),{busy:1,close:2,turns:1,trips:3,pace:1});
 assert.deepStrictEqual(C.sofar(C.memo(),1,20,800,true),{pace:-1});assert.deepStrictEqual(C.sofar(C.memo(),1,5,60,true),{},'a short hop has no story');
 const q=C.memo();for(let i=0;i<200;i++)C.saw(q,0,false,1000+i*1000);assert.deepStrictEqual(C.sofar(q,1,20,600,false),{},'an empty road is never called quiet: BaYou can miss things')}
assert(!/fetch\(|lat|lon/.test(r('chat.js').replace(/late\w*|latest/g,'')),'no place leaves this file');console.log('chat: ok');
