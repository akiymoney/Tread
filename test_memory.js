// Trae remembers the roads: better every time, on this phone only.
const assert=require('assert'),fs=require('fs'),M=require('./memory.js'),D=require('./drivers.js'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const hav=(a,b)=>{const k=Math.PI/180;return 6371000*Math.hypot((b[0]-a[0])*k,(b[1]-a[1])*k*Math.cos(a[0]*k))};
const mk=(P,v)=>{const cum=[0];for(let i=1;i<P.length;i++)cum.push(cum[i-1]+hav(P[i-1],P[i]));const total=cum[cum.length-1];return{pts:P,cum,total,dur:total/v,steps:[]}};
const T=Date.parse('2026-12-29T08:30:00'),DAY=864e5;                   // a Tuesday morning
assert.deepStrictEqual([T,T+4*36e5,T+8*36e5,T-6*36e5,T+4*DAY,T+4*DAY+14*36e5].map(M.part),[1,2,3,0,5,4]);assert(M.night(T-7*36e5)&&!M.night(T));
const way=()=>mk([[29.70,-95.40],[29.75,-95.40],[29.80,-95.33]],15);let m=M.fresh(),rt=way();
// one drive: real = how much slower than the route says, at every meter
function drive(rt,real,now,id,from){let p=null,t=now;for(let s=from||0;s<rt.total;s+=15){const g=M.step(p,rt,s,t);p=g.p;g.done.forEach(d=>{const due=D.should(rt,d.a,d.b);M.learn(m,M.cell(rt,d.a,d.b,due),d.sec/due,M.part(now),id,now)});t+=1000*(typeof real==='function'?real(s):real)}}
const say=(rt,now)=>M.recall(m,rt,D.should,now),err=[];
let e=say(rt,T);assert(e.sum===0&&e.known===0&&!M.sure(e));
for(let k=1;k<=5;k++){drive(way(),1.4,T+k*DAY%(3*DAY),k,k*37);e=say(rt,T);err.push(Math.abs(e.sum-rt.dur*.4))}
assert(err.every((x,i)=>!i||x<err[i-1]),'closer after every drive '+err.map(Math.round));assert(err[4]<rt.dur*.4*.21,'and close after five: '+err.map(Math.round)+' of '+Math.round(rt.dur*.4));assert(M.sure(e)&&e.known>.9&&e.drives>=4);
assert.strictEqual(say(rt,T+8*36e5).sum,0,'the evening is another road');assert.strictEqual(say(mk([...rt.pts].reverse(),15),T).sum,0,'and so is the way back');assert(say(mk(rt.pts,33),T).sum===0,'and the freeway next to it');
assert(Math.abs(M.late(e,0)-e.sum)<.01&&M.late(e,rt.total)===0&&Math.abs(M.late(e,rt.total/2)-e.sum/2)<e.sum*.1,'only what is still ahead counts');assert.strictEqual(M.late(null,0),0);
const near=mk([[29.7012,-95.4001],...rt.pts.slice(1)],15);assert(M.recall(m,near,D.should,T).known>.8,'also when the trip starts a little farther on');
assert.strictEqual(M.both(300,200),300);assert.strictEqual(M.both(0,200),200);assert.strictEqual(M.both(300,-60),240);
m=M.fresh();for(let k=1;k<=3;k++)drive(way(),s=>s>3000&&s<5000?4:1,T,k);e=say(rt,T);assert(e.slow&&Math.abs(e.slow.at-3000)<300&&Math.abs(e.slow.end-5000)<300,JSON.stringify(e.slow));
// a stop for lunch says nothing about the road, a lost position neither
let g=M.step(null,rt,0,0);g=M.step(g.p,rt,240,16000);g=M.step(g.p,rt,300,20000);for(let i=1;i<=900;i++)g=M.step(g.p,rt,300,20000+i*1000);assert.deepStrictEqual(M.step(g.p,rt,480,930000).done,[]);
g=M.step(M.step(null,rt,0,0).p,rt,240,16000);assert.deepStrictEqual(M.step(g.p,rt,480,99000).done,[]);
// his way: three times in a row, not once
const A=[29.70,-95.40],B=[29.80,-95.33],line=[];for(let i=0;i<=40;i++)line.push([29.70+i*.0025,-95.40+(i<20?i*.0035:.07)]);const v=M.apart(line,rt);assert(v&&hav(v,[29.75,-95.36])<5000,JSON.stringify(v));
const on=[];for(let s=0;s<rt.total;s+=150)on.push(M.at(rt,s));assert.strictEqual(M.apart(on,rt),null);on.splice(9,1,[on[9][0],on[9][1]+.002]);assert.strictEqual(M.apart(on,rt),null,'the gas station is no other way');
m=M.fresh();const k=M.trip(A,B);M.finish(m,k,0,v,T);M.finish(m,k,0,v,T);assert.strictEqual(M.way(m,A,B),null);M.finish(m,k,0,v,T);assert.deepStrictEqual(M.way(m,A,B),v);M.finish(m,k,0,null,T);assert.strictEqual(M.way(m,A,B),null,'took the shown one again');assert.strictEqual(M.way(m,B,A),null);
const three=(...L)=>{const q=M.fresh();L.forEach(w=>M.finish(q,k,0,w,T));return M.way(q,A,B)},p1=[29.74,-95.37,15000],p2=[29.76,-95.42,15200],p3=[29.72,-95.33,15100],near1=[29.7445,-95.373,15300],near2=[29.7385,-95.368,14800];
assert.strictEqual(three(p1,p2,p3),null,'three different detours are no habit');assert.strictEqual(three(p1,p2,p1),null,'nor two of three');assert.strictEqual(three(p1,p1,p3),null);assert.deepStrictEqual(three(p1,near1,near2),near2,'the same way, a little off each time');assert.deepStrictEqual(three(p2,p1,near1,near2),near2,'an old detour is forgotten once the habit is there');assert.strictEqual(three(p1,p1,[p1[0],p1[1],19000]),null,'the same corner, but another trip altogether');
// his door: twice at the same spot
M.park(m,B,[29.8010,-95.3300]);assert.strictEqual(M.door(m,B),null);M.park(m,B,[29.8011,-95.3301]);let d=M.door(m,B);assert(d&&hav(d,[29.80105,-95.33005])<9);M.park(m,B,[29.7970,-95.3300]);assert.deepStrictEqual(M.door(m,B),d,'one other corner changes nothing');M.park(m,B,[29.7970,-95.3301]);assert(hav(M.door(m,B),[29.7970,-95.33005])<9,'two do');
M.park(m,A,[29.7001,-95.40]);M.park(m,A,[29.7001,-95.40]);assert.strictEqual(M.door(m,A),null,'the pin was right');M.park(m,A,[29.75,-95.40]);assert.strictEqual(m.d[Object.keys(m.d).find(x=>x.startsWith('59400'))].length,2,'too far away to be the door');
for(let i=0;i<9000;i++)m.c['x'+i]=[i,0,0,0,0,0,0];M.trim(m);assert(Object.keys(m.c).length<=8000&&m.c.x8999&&!m.c.x0,'old roads fade');assert(JSON.stringify(m).length<9e5);
const j=r('memory.js'),h=r('index.html');assert(!/fetch\(|sendBeacon|post\(/.test(j),'it goes nowhere');assert(r('mapui.js').includes('id=\\"nvforget\\"')||r('mapui.js').includes('id="nvforget"'));assert(/fetchRoute\(a,d,true,v\)/.test(h)&&h.includes('TreadMemory.night()')&&r('main.py').includes('_read("memory.js")'));
// your hours: three different days, around the same time, from the same place
{const m=require('./memory.js'),M=m.fresh(),H=[29.7,-95.4],W=[29.8,-95.5],S=[29.75,-95.3],at=(d,h,q)=>new Date(2026,10,d,h,q||0).getTime();              // November 2026: the 2nd is a Monday
 m.went(M,H,W,'Work Street 5, Houston',at(2,7,40));m.went(M,H,W,'Work Street 5, Houston',at(3,7,55));assert.strictEqual(m.usual(M,H,at(4,7,50)),null,'two days are no habit');
 m.went(M,H,W,'Work Street 5, Houston',at(3,8,10));assert.strictEqual(m.usual(M,H,at(4,7,50)),null,'twice in one day is one day');m.went(M,H,W,'Work Street 5, Houston',at(4,7,30));
 const u=m.usual(M,H,at(5,7,45));assert(u&&u.lat===29.8&&/^Work/.test(u.label));assert.strictEqual(m.usual(M,H,at(5,12)),null,'another hour');assert.strictEqual(m.usual(M,H,at(7,7,45)),null,'Saturday');assert.strictEqual(m.usual(M,S,at(5,7,45)),null,'from somewhere else');assert.strictEqual(m.usual(M,W,at(5,7,45)),null,'already there');assert.strictEqual(m.usual(M,H,at(28,7,45)+15*864e5),null,'long ago');
 for(const d of [2,3,4])m.went(M,H,S,'Gym',at(d,7,45));assert.strictEqual(m.usual(M,H,at(5,7,45)),null,'no clear answer: he does not guess');assert(!/fetch\(|sendBeacon/.test(require('fs').readFileSync(__dirname+'/memory.js','utf8')),'stays on the phone')}
console.log('memory: ok');
