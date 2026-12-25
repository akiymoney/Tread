// The corridor: whole lane from broken marks, memory, honest fading, Fibonacci sizes, and its wiring into the page.
const fs=require('fs'),assert=require('assert'),C=require('./corridor.js');
const A=16/9,VX=.5*A,VY=.55;
// a made-up straight road: every line aims at one far point; at() gives the point of a line at height y
const at=(xb,y)=>[(VX+(xb*A-VX)*(y-VY)/(1-VY))/A,y,1];
const dash=(xb,y0,y1)=>({color:'white',points:[at(xb,y0),at(xb,(y0+y1)/2),at(xb,y1)]});
const L=[dash(.2,.62,.66),dash(.2,.75,.84)],R=[dash(.8,.6,.95)],near=(a,b,t,m)=>assert(Math.abs(a-b)<t,m+': '+a+' vs '+b);
// 1. broken dashes on the left, one line on the right: one full lane, both sides at the right place
let m=C.create();m.look(L.concat(R),0);let v=m.view(0);
assert(v,'lane found');near(v.l,.2*A,.02,'left side');near(v.r,.8*A,.02,'right side');assert.deepStrictEqual(v.how,['seen','seen']);assert(v.ql===1&&v.qr===1);
// 2. one side goes missing: it stays, is not called seen, and is dimmer
m.look(R,.2);v=m.view(.2);assert(v,'lane kept');near(v.l,.2*A,.03,'left side from memory');assert(v.how[0]!=='seen'&&v.ql<1,'not shown as seen');
// 3. nothing seen: fades, then goes
m=C.create({hold:2,gone:3});m.look(L.concat(R),0);assert(m.view(1.9).ql===1,'holds');assert(m.view(2.5).ql<1,'fades');assert(m.view(3).ql===0,'gone at 3 s');
// 4. one side only, never both: no made-up lane
m=C.create();m.look(R,0);assert(m.view(0)===null,'no lane from one side alone');
// 4b. a line in the middle means two lanes: take ours, never both. This rule was once lost inside a comment
m=C.create();m.look([dash(.02,.6,.95),dash(.32,.62,.95),dash(.74,.6,.95)],0);v=m.view(0);assert(v);near(v.l,.32*A,.03,'nearest left line, not the far one');near(v.r,.74*A,.03,'right side');
// 5. an empty or odd answer does not break it
m=C.create();m.look([],0);m.look(null,1);m.look([{points:[[.5,.5,1]]}],2);assert(m.view(2)===null);
// 6. every size is a Fibonacci number, and rounding picks the nearest
Object.keys(C.sizes).forEach(k=>assert(C.fib(C.sizes[k])===C.sizes[k],k+' is Fibonacci'));assert(C.fib(6)===5&&C.fib(28)===34&&C.fib(1)===1);
// 7. drawing works on a plain canvas stand-in, and labels stay inside the picture
const said=[],ctx=new Proxy({},{get:(t,k)=>k in t?t[k]:k==='measureText'?()=>({width:60}):k==='createLinearGradient'?()=>({addColorStop(){}}):k==='fillText'?(s,x,y)=>said.push([s,x,y]):()=>{},set:(t,k,x)=>{t[k]=x;return true}});
const map=(u,w)=>[u*1280,w*720];m=C.create();m.look(L.concat(R),0);v=m.view(0);
C.drawCorridor(ctx,map,v,[{kind:'vehicle',x:.47,y:.55,w:.06,h:.08}],1);
C.drawBox(ctx,map,{x:0,y:0,w:.02,h:.1},v,1,'Car',1280);C.drawBox(ctx,map,{x:.98,y:.4,w:.02,h:.1},v,1,'Car',1280);
assert(said[0][1]>=30&&said[0][2]>=21,'top left label inside');assert(said[1][1]<=1250,'right label inside');
// 8. wiring
const h=fs.readFileSync(__dirname+'/index.html','utf8'),py=fs.readFileSync(__dirname+'/main.py','utf8');
assert(py.includes('_read("corridor.js")'),'page gets corridor.js');
assert(h.includes('laneLook(m);laneShow={seq:m.seq'),'memory is fed before the newest answer is stored');
assert(h.includes('if(!m.engine||m.lane_error'),'only BaYou lanes, never a failed look');
assert(h.includes('a.rot!==b.rot'),'turning the phone starts a new memory');
const js=fs.readFileSync(__dirname+'/corridor.js','utf8');assert(!/^.*\/\/ .*C\.forEach/m.test(js),'no code hidden in a comment');assert(!/<\/script|fetch\(|localStorage|TreadAI/.test(js),'draws only: no network, storage or Trae');
console.log('test_corridor: ok');
