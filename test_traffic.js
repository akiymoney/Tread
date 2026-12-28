// What lies ahead on our own side of the road, said once and truthfully. The shape is a real one from the A3.
const assert=require('assert'),fs=require('fs'),T=require('./traffic.js'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const W=JSON.parse(r('testdata/autobahn_a3.json')),L=W.geometry.coordinates.map(c=>[c[1],c[0]]);
const hav=(a,b)=>{const k=Math.PI/180;return 6371000*Math.hypot((b[0]-a[0])*k,(b[1]-a[1])*k*Math.cos(a[0]*k))};
const mk=P=>{const cum=[0];for(let i=1;i<P.length;i++)cum.push(cum[i-1]+hav(P[i-1],P[i]));return{pts:P,cum,total:cum[cum.length-1]}};
// our route: comes from the west, drives the same motorway from another map (12 m off, other corner points), and goes on
const off=(P,m)=>P.map(p=>[p[0]+m/111195,p[1]]),us=mk([[50.0600,8.3600],[50.0480,8.3950],...off(L,12).filter((_,i)=>i%2===0),[50.0200,8.5000]]),them=mk([...us.pts].reverse());
const jam=(o)=>Object.assign({road:'A3',id:'1',what:'jam',min:7,line:L},o);
let p=T.place(us,jam());assert(p&&Math.abs(p.at-us.cum[2])<30&&p.end-p.at>3300&&p.end-p.at<3700,JSON.stringify(p));
assert.strictEqual(T.place(them,jam()),null,'the jam on the other side is not ours');
assert.strictEqual(T.place(mk(off(us.pts,300)),jam()),null,'nor one on a road next to it');
assert.strictEqual(T.place(mk([[50.05,8.44],[50.0341,8.4437],[50.02,8.447]]),jam()),null,'nor one we only cross');
let S=T.sort(us,[jam(),jam({id:'2',min:9,line:L.slice(8)}),jam({id:'3',what:'object',min:0,line:L.slice(20,24)})]);assert.strictEqual(S.length,2);assert.strictEqual(S[0].min,9,'reported twice, counted once');
assert.strictEqual(T.late(S,0),9);assert(Math.abs(T.late(S,(S[0].at+S[0].end)/2)-4.5)<.01,'half way through, half the delay');assert.strictEqual(T.late(S,S[0].end),0);assert.strictEqual(T.late(null,0),0);
assert.strictEqual(T.next(S,0).what,'jam');assert.strictEqual(T.next(S.concat({what:'wrongway',at:5000,end:6000,min:0}),0).what,'wrongway','the dangerous one first');assert.strictEqual(T.next(S,1e6),null);
assert.strictEqual(T.say({road:'A3',what:'jam',min:7},6437,'en','4 miles'),'Traffic on the A 3, 4 miles ahead. It adds about 7 minutes.');
assert.strictEqual(T.say({road:'A3',what:'jam',min:1},0,'de',''),'Stau auf der A 3. Das kostet etwa eine Minute.');
assert.strictEqual(T.say({road:'A67',what:'jam',min:7},6000,'de','6 Kilometern'),'Stau auf der A 67 in 6 Kilometern. Das kostet etwa 7 Minuten.');
for(const l of['en','de','fr','es','zh'])for(const w of['jam','wrongway','closed','crash','people','object','breakdown']){const t=T.say({road:'A3',what:w,min:5},3000,l,'X');assert(t&&!/[{}]|undefined/.test(t)&&t.includes('A 3')&&t.includes('X'),l+w)}
assert.strictEqual(T.brief({road:'A3',what:'jam',min:7},6437,'4.0 mi'),'+7 min traffic · A3 in 4.0 mi');
for(const l of[null,'de','fr','es','zh'])assert(T.maybe(l,6).includes('6')&&!T.maybe(l,6).includes('{'));assert.strictEqual(T.maybe(null,6),'Maybe 6 minutes more if it’s busy.');
const h=r('index.html'),m=r('main.py');assert(/function setWay\(w\)\{if\(!WAYS\[w\]\|\|navOn\(\)\)return/.test(h)&&h.includes("if(WAY!=='car'&&mode==='map'){msg('The camera is for driving"),'bike and foot lock the camera');assert(r('chat.js').includes("t.way!=='car'"));assert(r('sponsor.js').includes('n=Math.floor(Math.random()*all.length)'),'sponsors share the first place');
assert(m.includes('_read("traffic.js")')&&m.includes('@app.post("/api/traffic")'));assert(r('mapui.js').includes('Die Autobahn GmbH des Bundes'),'their name is on it');
assert(/TreadTraffic\.late\(ROUTE\.jams,along\)\*60/.test(h),'the arrival time counts it');assert(!/clear/i.test(T.say.toString()+r('traffic.js').split("'use strict'")[1]),'he never says that the road is clear');
console.log('traffic: ok');
