// The parked car: noted when a drive ends, wiped when it drives on, and never by somebody walking.
const assert=require('assert'),fs=require('fs'),C=require('./parked.js'),P=require('./trae.js').parse,r=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const far=(a,b)=>Math.hypot((a.lat-b[0])*111195,(a.lon-b[1])*96500);let t=0,s;const new0=()=>({car:false,good:null,spot:null});
const go=(s,L)=>{for(const[lat,speed,acc,way]of L){const pos=[lat,-95];t+=1000;s=C.step(s,{pos,speed,acc:acc||5,ts:t,way:way||'car',far:s.spot?far(s.spot,pos):null})}return s};
s=go(new0(),[[29,0],[29.0001,1.4],[29.001,1.4]]);assert.strictEqual(s.spot,null,'walking leaves no car behind');
s=go(new0(),[[29,12],[29.001,12],[29.002,3],[29.0021,0]]);assert.strictEqual(s.spot.lat,29.0021);
let w=go(s,[[29.0022,1.4],[29.0024,1.4],[29.0026,1.4],[29.003,1.4]]);assert.strictEqual(w.spot.lat,29.0021,'he walks off, the car stays');assert.strictEqual(w.car,false);
assert.strictEqual(go(w,[[29.0032,3],[29.0033,0]]).spot.lat,29.0021,'running for the bus moves no car');assert.strictEqual(go(w,[[29.01,9]]).spot,null,'the next drive wipes it');
assert.strictEqual(go(s,[[29.003,8],[29.004,0]]).spot.lat,29.004,'a red light is not the end: the last place counts');assert.strictEqual(go(s,[[29.0023,3]]).spot,null,'rolling on through the parking lot');
assert.strictEqual(go(new0(),[[29,12],[29.001,6,8],[29.0013,0,120]]).spot.lat,29.001,'in the garage: the last good position');
assert.strictEqual(go(new0(),[[29,12,5,'bike'],[29.001,0,5,'bike']]).spot,null,'a bike is no car');
assert.strictEqual(C.ago(3e4),'just now');assert.strictEqual(C.ago(12*6e4),'12 min ago');assert.strictEqual(C.ago(2*36e5),'2 hr ago');assert.strictEqual(C.ago(26*36e5),'yesterday');assert.strictEqual(C.ago(72*36e5),'3 days ago');
for(const x of['where did I park','Where did I park my car?','where’s my car','where is my car','take me to my car','walk me back to my car','find my car','I can’t find my car','back to my car','where is the car parked'])assert.deepStrictEqual(P(x),{do:'car'},x);
for(const x of['I parked here','I’m parked here','remember where I parked','save my parking spot','I just parked'])assert.deepStrictEqual(P(x),{do:'park'},x);assert.deepStrictEqual(P('forget where I parked'),{do:'unpark'});
for(const x of['parking near me','car wash','I parked at the mall yesterday'])assert(!/car|park/.test((P(x)||{}).do||''),x);
assert(!/fetch\(|TreadMaps/.test(r('parked.js')),'the place of the car goes nowhere');assert(r('main.py').includes('_read("parked.js")'));console.log('parked: ok');
