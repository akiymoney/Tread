// What the free public feeds mean for this drive: is it on our road, is it in time, and is it worth a word.
const assert=require('assert'),fs=require('fs'),F=require('./feeds.js'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const hav=(a,b)=>{const k=Math.PI/180;return 6371000*Math.hypot((b[0]-a[0])*k,(b[1]-a[1])*k*Math.cos(a[0]*k))};
const mk=(P,v)=>{const cum=[0];for(let i=1;i<P.length;i++)cum.push(cum[i-1]+hav(P[i-1],P[i]));const total=cum[cum.length-1];return{pts:P,cum,total,dur:total/(v||25)}};
// the sun, against the almanac: noon and sunset in Houston, sunrise in Berlin, summer in Cape Town
const near=(o,alt,az)=>assert(Math.abs(o.alt-alt)<.7&&(az==null||Math.abs(o.az-az)<1.5),JSON.stringify(o));
near(F.sun(Date.parse('2026-06-21T18:23:00Z'),29.76,-95.37),83.7);near(F.sun(Date.parse('2026-12-29T23:31:00Z'),29.76,-95.37),-.8,243);near(F.sun(Date.parse('2026-12-29T07:17:00Z'),52.52,13.4),-.8,129);near(F.sun(Date.parse('2026-12-29T10:50:00Z'),-33.9,18.4),79.3,358);
const t=Date.parse('2026-12-29T22:40:00Z'),west=mk([[29.76,-95.30],[29.70,-95.45],[29.64,-95.60]]),east=mk([...west.pts].reverse());   // Houston, 4:40 in the afternoon, driving southwest
let g=F.glare(west,0,t);assert(g&&g.at===0&&g.n>=15&&g.end>30000,JSON.stringify(g));
assert.strictEqual(F.glare(east,0,t),null,'it is behind us');assert.strictEqual(F.glare(west,0,t+36e5*2),null,'it is night');assert.strictEqual(F.glare(west,0,t-36e5*4),null,'it is high');
const bend=mk([[29.76,-95.30],[29.86,-95.30],[29.80,-95.45]]);g=F.glare(bend,0,t);assert(g&&Math.abs(g.at-bend.cum[1])<200,'only after the bend');assert(F.glare(bend,bend.cum[1]+5000,t).at>=bend.cum[1]+5000);
assert.strictEqual(F.glare(mk([[29.76,-95.30],[29.86,-95.30],[29.858,-95.305],[29.96,-95.305]]),0,t),null,'half a minute is not worth a word');
assert.strictEqual(F.glare(mk([[29.0,-95.3],[29.76,-95.3],[29.70,-95.45]]),0,t),null,'too far ahead to know');assert.strictEqual(F.glare(Object.assign({},west,{dur:0}),0,t),null);
// a warning is ours only when the road goes through it
const box=(a,b,c,d)=>[[a,b],[a,d],[c,d],[c,b]],flood={id:'f1',key:'K1',short:'Flood warning',risk:true,area:box(29.66,-95.58,29.72,-95.44),say:{en:'Flood warning{d}. If water covers the road, turn around.',de:'Hochwasserwarnung{d}.'}};
let p=F.place(west,flood,0,'x',t);assert(p&&Math.abs(p.at-hav(west.pts[0],[29.704,-95.44]))<700&&p.end>p.at+8000,JSON.stringify(p));
assert.strictEqual(F.place(west,Object.assign({},flood,{area:box(29.80,-95.58,29.90,-95.44)}),0,'x',t),null,'next to the road');
assert.strictEqual(F.place(west,flood,p.end+99,'x',t),null,'behind us');assert.strictEqual(F.place(west,flood,p.at+999,'x',t).at,p.at+999,'we are in it');
assert.strictEqual(F.place(west,Object.assign({},flood,{until:t/1000+60}),0,'x',t),null,'over before we get there');assert(F.place(west,Object.assign({},flood,{until:t/1000+3600}),0,'x',t));
// an airport only when the trip ends there
const air={id:'a',key:'a',short:'Houston Bush: flights +45 min',at:[29.64,-95.60],near:3400,names:['airport','IAH'],say:{en:'Flights are late.'}};
for(const n of['George Bush Intercontinental Airport, Houston','IAH Terminal C','William P. Hobby Airport'])assert(F.place(west,air,0,n,t).there,n);
for(const n of['Airport Marriott Hotel, Houston','1200 Airport Blvd, Houston','Home','iah','Fairport'])assert.strictEqual(F.place(west,air,0,n,t),null,n);
assert.strictEqual(F.place(east,air,0,'Hobby Airport',t),null,'the trip only starts there');
// what comes first, and how it is said
const a=F.place(west,air,0,'Hobby Airport',t);assert.strictEqual(F.ahead([a,p],0)[0],p,'a danger first');assert.strictEqual(F.ahead([a,p],p.end+1)[0],a);assert.deepStrictEqual(F.ahead(null,0),[]);
assert.strictEqual(F.say(p,6437,'en','4 miles'),'Flood warning, 4 miles ahead. If water covers the road, turn around.');assert.strictEqual(F.say(p,0,'de',''),'Hochwasserwarnung.');assert.strictEqual(F.say(p,0,'fr',''),'','a language that is missing is only shown');
assert.strictEqual(F.brief(p,6437,'4.0 mi'),'Flood warning in 4.0 mi');assert.strictEqual(F.brief(a,0,''),air.short);
assert.strictEqual(F.say({say:{en:'Low sun in your eyes{d}, for about {n}.'},n:6},3000,'en','3 kilometers'),'Low sun in your eyes, 3 kilometers ahead, for about 6 minutes.');
const S={};globalThis.localStorage={getItem:k=>S[k]||null,setItem:(k,v)=>{S[k]=v}};const riv=Object.assign({},p,{once:21});assert(!F.known(riv,t));F.told(riv,t);assert(F.known(riv,t+36e5)&&!F.known(riv,t+36e5*22)&&!F.known(p,t),'a river is told once a day');
// where we are when: a handful of squares, and our own places on the way
let W=F.stops(west,0);assert.deepStrictEqual(W.map(x=>x.m),[0,13,Math.round(west.dur/60)]);assert(hav([W[1].lat,W[1].lon],west.pts[0])>19000&&Math.abs(hav([W[2].lat,W[2].lon],west.pts[2]))<1500);assert.deepStrictEqual(F.stops(Object.assign({},west,{dur:0}),0),[]);
assert(F.stops(mk([[29,-95],[45,-95]]),0).length<=8);
const own=[{label:'Crumbville Bakery, Houston, Texas',lat:29.7005,lon:-95.4495},{label:'1200 Main Street, Houston',lat:29.70,lon:-95.45},{label:'Far Cafe, Houston',lat:29.9,lon:-95.45},{label:'Hobby Airport',lat:29.64,lon:-95.60},{label:'Start Diner',lat:29.7601,lon:-95.3005}];
let me=F.mine(west,0,own,'Hobby Airport');assert(me&&me.label==='Crumbville Bakery'&&Math.abs(me.at-west.cum[1])<300,JSON.stringify(me));assert.strictEqual(F.mine(west,0,own.slice(1),'Hobby Airport'),null,'no house numbers, nothing far, not the start, not the goal');assert.strictEqual(F.mine(west,0,null,'x'),null);
assert.strictEqual(F.ahead([{low:true,at:5,end:9},{at:500,end:900}],0)[0].at,500,'our own places come last');
// only squares leave the phone
(async()=>{let sent;globalThis.TreadDrivers=require('./drivers.js');globalThis.TreadMaps={feeds:(q,s,w)=>{sent=[q,s,w];return Promise.resolve([flood,air,{id:'wx-rain',key:'wx-rain',short:'Rain',say:{},stop:1,n:15},{id:'mine',key:'mine',soon:3400,say:{}},{id:'sun',soon:3400,short:'Low sun',say:{}}])}};
  let L=await F.look(west,0,'Hobby Airport',t,own);assert.deepStrictEqual(L.map(x=>x.id),['f1','a','wx-rain','mine','sun']);assert(L[4].n>=15&&L[4].soon===3400&&L[2].n===15&&L[2].at>19000&&L[3].short==='Crumbville Bakery'&&L[3].low);assert(!/Crumb|Bakery/.test(JSON.stringify(sent))&&sent[2].every(w=>/^-?\d+\.\d,-?\d+\.\d$/.test(w[0])&&Number.isInteger(w[1])),'the bakery stays on the phone');assert(sent[0].concat(sent[1]).every(q=>/^-?\d+\.\d,-?\d+\.\d$/.test(q)),JSON.stringify(sent));
  const kn=[{id:'known',key:'known',once:144,say:{}},{id:'slow',key:'slow',soon:3400,short:'Usually slow',say:{}}],was=globalThis.TreadMaps;globalThis.TreadMaps={feeds:()=>Promise.resolve(kn)};const ids=async m=>(await F.look(west,0,'x',t,[],m)).map(x=>x.id).join();
  assert.strictEqual(await ids(null),'');assert.strictEqual(await ids({known:.9,drives:3,slow:null}),'known');assert.strictEqual(await ids({known:.9,drives:2,slow:{at:5000,end:9000}}),'slow');globalThis.TreadMaps=was;
  L=await F.look(east,0,'x',t);assert.strictEqual(sent[1],null,'no sun in front: nobody is asked about the sky');assert.deepStrictEqual(L.map(x=>x.id),['f1','wx-rain']);
  const h=r('index.html'),m=r('maps.js');assert(/post\('\/api\/feeds',\{tiles:tiles,sky:sky,stops:stops\}\)/.test(m));assert(/K\['#'\]\|\|0\)>=3/.test(h),'he says little');assert(h.includes('news(along,live);var sec='));assert(/filter\(function\(w\)\{var d=w\.at-along/.test(h));assert(r('mapui.js').includes('MET Norway')&&r('mapui.js').includes('National Weather Service'),'their names are on it');
  assert(!/all clear/i.test(r('index.html').match(/function newsLook[\s\S]*?function news\(.*\n/)[0]));console.log('feeds: ok')})().catch(e=>{console.error(e);process.exit(1)});
