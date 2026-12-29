// What a driver tells Trae for the others: a statement, never a question, and an emergency always comes first.
const assert=require('assert'),fs=require('fs'),R=require('./reports.js'),K=require('./know.js'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const L=r('voice/lines.txt').trim().split('\n'),C=r('chatter.py');
for(const [s,k,back] of [['There’s a crash here','crash'],['big pothole','pothole'],['accident on the other side','crash',true],['I just passed a stalled car','stalled'],['the traffic light is out','light'],['the road is flooded here','water'],['there’s a tree down in the road','object'],['a dog on the road','animal'],['road closed','closed'],['report construction','works'],['there’s a cop ahead','police'],['police on the right','police'],['speed trap','police'],['I see a state trooper','police']]){const p=R.said(s);assert(p&&p.kind===k&&p.back===!!back,s+' '+JSON.stringify(p))}
for(const s of ['is there a crash ahead','any accidents?','where is the accident','what is a pothole','take me to the dog park','hot dog','deer park','how’s the traffic','water park','find a tire shop','any gas around','yes','police','police station','call the police','I need the police','find a police station','nearest police station'])assert.strictEqual(R.said(s),null,s);
for(const s of ['I had an accident','I was in a crash','there was an accident and he is bleeding'])assert.strictEqual(K.parse(s).know,'danger',s);
for(const k in R.LABEL){assert(R.ASK[k]&&R.STILL[k]&&C.includes('"'+k+'": "'+R.W.en[k]+'"'),k);for(const l in R.W)assert(R.W[l][k],l+k);for(const t of [R.ASK[k],R.STILL[k]])assert(L.includes(t),t)}
for(const t of [R.USA,R.ASKS,R.SENT,R.KEPT,R.GONE])assert(L.includes(t.replace(/’/g,"'")),t);
assert.strictEqual(R.say({kind:'crash',n:1},805,'en','0.5 miles'),'A driver reported a crash, 0.5 miles ahead.');assert.strictEqual(R.say({kind:'pothole',n:3},20,'en',''),'Drivers reported a pothole.');assert.strictEqual(R.say({kind:'crash',n:1},805,'de','800 Metern'),'Ein Fahrer meldet in 800 Metern einen Unfall.');
// where: on our road and our side, or in front of the car when there is no route
const T=require('./traffic.js'),rt={pts:[],cum:[]};for(let i=0;i<40;i++){rt.pts.push([29.7+i/1000,-95.4]);rt.cum.push(i*111.2)}
const at=(la,lo,way)=>R.on(rt,{lat:la,lon:lo,way},T.along);assert(Math.abs(at(29.71,-95.4,0)-1112)<3);assert(at(29.71,-95.4,null)!==null);assert.strictEqual(at(29.71,-95.4,180),null,'the other side');assert.strictEqual(at(29.71,-95.41,0),null,'another road');
const g={pos:[29.7,-95.4],heading:0},f=(la,lo,way)=>R.free({lat:la,lon:lo,way},g);assert(f(29.705,-95.4,0)>500);assert(f(29.698,-95.4,0)<0,'behind');assert.strictEqual(f(29.705,-95.4,180),null);assert.strictEqual(f(29.7,-95.39,0),null,'beside');assert.strictEqual(f(29.8,-95.4,0),null,'far');
assert(R.lead(30)>1000&&R.lead(5)===377&&R.lead(99)===1600);assert(R.tiles([29.76,-95.36]).length<=4&&R.tiles([29.76,-95.36]).includes('29.7,-95.4'));
const j=r('reports.js'),t=r('trae.js');assert(!/sendBeacon|getUserMedia/.test(j)&&/if\(yes!=='yes'\|\|!mic/.test(j),'asked only when he shares');assert(/return yes\?V\.tell/.test(t),'only a yes sends it')
console.log('reports: ok');
