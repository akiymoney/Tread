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
// only squares leave the phone
(async()=>{let sent;globalThis.TreadDrivers=require('./drivers.js');globalThis.TreadMaps={feeds:(q,s)=>{sent=[q,s];return Promise.resolve([flood,air,{id:'sun',soon:3400,short:'Low sun',say:{}}])}};
  let L=await F.look(west,0,'Hobby Airport',t);assert.deepStrictEqual(L.map(x=>x.id),['f1','a','sun']);assert(L[2].n>=15&&L[2].soon===3400);assert(sent[0].concat(sent[1]).every(q=>/^-?\d+\.\d,-?\d+\.\d$/.test(q)),JSON.stringify(sent));
  L=await F.look(east,0,'x',t);assert.strictEqual(sent[1],null,'no sun in front: nobody is asked about the sky');assert.deepStrictEqual(L.map(x=>x.id),['f1']);
  const h=r('index.html'),m=r('maps.js');assert(/post\('\/api\/feeds',\{tiles:tiles,sky:sky\}\)/.test(m));assert(h.includes('news(along,live);var sec='));assert(/filter\(function\(w\)\{var d=w\.at-along/.test(h));assert(r('mapui.js').includes('MET Norway')&&r('mapui.js').includes('National Weather Service'),'their names are on it');
  assert(!/all clear/i.test(r('index.html').match(/function newsLook[\s\S]*?function news\(.*\n/)[0]));console.log('feeds: ok')})().catch(e=>{console.error(e);process.exit(1)});
