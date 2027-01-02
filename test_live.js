// Traffic on the open map: only the squares on the screen, what matters first, and never during somebody else's trip.
const assert=require('assert'),fs=require('fs'),V=require('./live.js'),K=require('./know.js'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const b={n:29.80,s:29.72,w:-95.42,e:-95.36},C=V.screen(b);assert(C.length>=1&&C.length<=4&&C.every(c=>/^12\/\d+\/\d+$/.test(c)));assert.deepStrictEqual(V.screen({n:31,s:28,w:-97,e:-94}),[],'the whole of Texas: nothing is asked');
const at=(what,la,lo,o)=>Object.assign({what,min:0,line:[[la,lo],[la+.001,lo],[la+.002,lo]]},o);
let P=V.pieces([at('works',29.73,-95.41),at('crash',29.76,-95.39),at('closed',29.79,-95.37),at('jam',29.75,-95.40),at('crash',29.761,-95.391),at('crash',30.5,-95.39)],b);
assert.deepStrictEqual(P.map(x=>x.k),['closed','crash','works'],'the worst first, no twins, nothing off the screen');
P=V.pieces(Array.from({length:30},(_,i)=>at('works',29.721+(i%6)*.0125,-95.419+Math.floor(i/6)*.0125)),b);assert.strictEqual(P.length,5);
global.TreadTraffic=require('./traffic.js');const g=V.lines([at('jam',29.7,-95.4),at('closed',29.7,-95.4),at('works',29.7,-95.4),at('jam',29.7,-95.4,{min:2})]);assert.deepStrictEqual(g.features.map(f=>f.properties.red),[false,true,true],'slow is amber, very slow and closed are red');assert.deepStrictEqual(g.features[0].geometry.coordinates[0],[-95.4,29.7]);
for(const[s,p]of[["how's traffic to work",'work'],["How's the traffic to work right now?",'work'],['traffic on my way to the airport','airport'],['is there traffic',''],['how is the traffic',''],['traffic to home','home']])assert.deepStrictEqual(K.parse(s),{know:'traffic',place:p},s);
assert.strictEqual(K.ahead(37.2,{late:13.1},true,' to work'),'About 37 minutes to work. Traffic adds about 13 minutes of that.');assert.strictEqual(K.ahead(24,{late:0,shut:true},true,' to work'),'About 24 minutes to work. I see no jam reported on the way. A road on the way is reported closed.');assert.strictEqual(K.ahead(24,null,false,' to work'),'I can’t see the traffic on that way. Without any, it’s about 24 minutes to work.');assert(!/clear|safe/i.test(K.ahead.toString()));
const m=r('main.py'),x=r('maps.js');assert(m.includes('payload.get("trip") is not False and not _mine(request)')&&x.includes("return trip?tt==='owner':!!tt")&&r('traffic.js').includes('M.tomtom(!plan)')&&r('jams.js').includes('TreadMaps.tomtom(true)'),'TomTom leaves navigation out: on a trip only the owner tests it');

// One name, one owner. On January 1 live.js took the camera's name, and the camera view stayed dark.
{const own={},G='index.html '+r('main.py').match(/_read\("([\w/]+\.js)"\)/g).map(x=>x.slice(7,-2)).join(' ');for(const f of new Set(G.split(' ')))for(const m of new Set([...r(f).matchAll(/(?:window|root)\.(Tread\w+|BXEyes)\s*=(?!=)/g)].map(x=>x[1])))(own[m]=own[m]||[]).push(f);
const two=Object.entries(own).filter(([n,f])=>f.length>1);assert.deepStrictEqual(two,[],'two files write the same name');assert(Object.keys(own).length>21&&own.TreadLive[0]==='index.html')}
assert(r('live.js').includes('||TreadNav.road()||'));console.log('live: ok');
