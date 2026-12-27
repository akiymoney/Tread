// BaYou-X without a screen: the world, the pretend eyes and the driver, plus the reading of raw model answers.
const fs=require('fs'),assert=require('assert');
globalThis.TreadCorridor=require('./corridor.js');const B=require('./x/world.js');require('./x/driver.js');require('./x/pretend.js');require('./x/eyes.js');
function go(o){const w=B.World(o),e=BXPretend(9),d=BXDriver(),r=B.Referee(w),Q=[];let next=0,beeps=0;
 for(let i=0;i<o.secs*60;i++){const t=w.t;if(t>=next){next=t+.1;Q.push([t+.1,e.look(w),t])}while(Q.length&&Q[0][0]<=t){const q=Q.shift();d.see(q[1].lanes,q[1].boxes,q[2])}
  if(i===600&&o.event)w[o.event]();w.step(1/60,d.drive(t,1/60,w.me.v,w.me.yaw,w.me.dp));r.step(1/60,d.mode)}return {w,d,r}}
let g=go({seed:11,paint:'good',secs:60,traffic:0});assert(g.r.miles>1&&g.r.out===0&&g.r.worst<.6&&g.d.handovers===0,'holds the lane on good paint');
g=go({seed:22,paint:'good',secs:40,event:'brakeCheck'});assert(g.r.crash===0,'stops for a brake check');
g=go({seed:33,paint:'good',secs:15.5,traffic:0,event:'fadePaint'});assert(g.d.handovers===1&&g.d.mode!=='auto','no paint: beeps and hands over');
{const h=go({seed:33,paint:'good',secs:10.1,traffic:0}),v0=h.w.me.v;g=go({seed:33,paint:'good',secs:13.4,traffic:0,event:'fadePaint'});assert(g.d.blind>0&&g.d.free===0&&g.w.me.v<v0-3,'no fresh paint: no chevrons and already slowing, long before the memory is gone')}
g=go({seed:33,paint:'good',secs:40,traffic:0,event:'fadePaint'});assert(g.w.me.v<1||g.d.mode==='auto','nobody takes the wheel: it stops, or finds the lane again');
g=go({seed:44,paint:'good',secs:26,traffic:0,event:'block'});assert(g.r.crash===0&&g.w.me.v<1&&g.d.why==='blocked'&&g.d.handovers===1,'something in the lane: stops short of it and asks for a person');
{const a=go({seed:9,secs:30}),b=go({seed:9,secs:30});assert(a.w.me.s===b.w.me.s&&a.w.cars.length===b.w.cars.length,'same seed, same road and same traffic')}
// the driver is blind to the world: its file never mentions it
const src=fs.readFileSync('x/driver.js','utf8');assert(!/World|\.cars|wear|Referee|\.lat\b/.test(src),'the driver only gets pictures, speed and turning');
// others never drive through each other for long
{const w=B.World({seed:5});let bad=0;for(let i=0;i<60*90;i++){w.step(1/60,{wheel:0,gas:0,brake:1});if(i%30===0)for(const a of w.cars)for(const b of w.cars)if(a.id<b.id&&a.s-a.len<b.s&&b.s-b.len<a.s&&Math.abs(a.lat-b.lat)<1)bad++}assert(bad<4,'traffic keeps apart '+bad)}
// a mask -> lines: one yellow on the left, one white on the right
{const h=192,m=new Uint8Array(640*h);for(let y=60;y<h;y++){const a=300-(y-60),b=340+(y-60);for(let k=-2;k<3;k++){m[y*640+a+k]=2;m[y*640+b+k]=1}}
 const L=BXEyes.trace(m,h,168);assert.deepStrictEqual(L.map(l=>l.color).sort(),['white','yellow']);const y=L.find(l=>l.color==='yellow').points[0];assert(Math.abs(y[0]-169/640)<.01&&y[1]>.99,'line starts where the paint does')}
// raw vehicle answer -> one box, its double dropped
{const h=72,W=160,n=h*W,o=new Float32Array(6*n).fill(0);for(let i=0;i<n;i++)o[i]=-9;const put=(x,y,s)=>{const i=y*W+x;o[i]=s;for(let c=1;c<5;c++)o[c*n+i]=Math.log(5)};put(80,30,3);put(82,30,2);const b=BXEyes.vehicles(o,h,W,72,.5);assert(b.length===1&&Math.abs(b[0].w-40/640)<1e-6&&Math.abs(b[0].x-(80.5-5)*4/640)<1e-6)}
// bad paint: stretches where 70 to 90 percent of every line is gone. Good and mixed paint never have them
{let gone=0,have=0,n=0,road=0;for(let k=1;k<9;k++){const w=B.World({seed:k,paint:'bad'});for(let s=0;s<3000;s++){road++;if(!w.faded(s))continue;assert(s>=250,'the first stretch of road is always whole');gone++;for(let l=0;l<=B.LANES;l++){n++;if(w.wear(l,s)>0)have++}}}
 assert(gone/road>.2&&gone/road<.5,'part of the road, not all of it '+gone/road);assert(have/n>.1&&have/n<.3,'10 to 30 percent of the paint is left there: '+have/n);
 for(const paint of ['good','mixed']){const w=B.World({seed:3,paint});for(let s=0;s<4000;s+=5)assert(!w.faded(s),paint)}}
// the page: erase is part of bad paint now, sound moved up, the menu sits last and its four buttons open the live view's panels
{const h=fs.readFileSync('x/admin.html','utf8'),i=fs.readFileSync('index.html','utf8'),at=q=>h.indexOf('id="'+q+'"');assert(at('fade')<0);const o=['cut','brk','block','snd','fps','paint','road','fab'].map(at);assert(o.every((v,k)=>v>0&&(!k||v>o[k-1])),'buttons in order');
 for(const k of ['play','trae','perc','tools'])assert(h.includes('data-card="'+k+'"')&&i.includes('id="dk-'+k+'"')&&i.includes('id="pn-'+k+'"'),k);assert(!/href="\/#/.test(h),'the instruments open here, not in the live view');assert(i.includes("location.search==='?cards'")&&fs.readFileSync('x/app.js','utf8').includes("'/?cards'"),'as cards in a frame')}
// leaving the road is a crash on the scoreboard
{const w=B.World({seed:3,traffic:0}),r=B.Referee(w);w.me.lat=B.LANES*B.W/2;r.step(1/60,'auto');assert(r.crash===0);w.me.lat=-3;r.step(1/60,'stop');r.step(1/60,'stop');assert(r.crash===1,'off the road counts once')}
// two looks asked at once take turns, and one that fails does not block the next
(async()=>{let on=0,most=0;const f=BXEyes.inLine(async x=>{most=Math.max(most,++on);await new Promise(r=>setTimeout(r,5));on--;if(x===1)throw Error('x');return x});
 const a=await Promise.allSettled([f(0),f(1),f(2)]);assert(most===1&&a[0].value===0&&a[1].status==='rejected'&&a[2].value===2);console.log('test_x: ok')})().catch(e=>{console.error(e);process.exit(1)});
