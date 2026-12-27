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
const h=r('index.html');assert(/if\(VOICE\.chat\)\{VOICE\.chat=0;VOICE\.free=0;VOICE\.cut\(\)\}/.test(h),'a turn or a warning cuts small talk off');
assert(r('main.py').includes('_read("chat.js")'));console.log('chat: ok');
