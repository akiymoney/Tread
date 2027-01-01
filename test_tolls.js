// Toll roads: said truthfully, asked once, and only while there is still a choice.
const assert=require('assert'),fs=require('fs'),T=require('./tolls.js'),P=require('./trae.js').parse,r=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
assert.strictEqual(T.say(6,'en'),'Toll road ahead. The free way is 6 minutes longer. ');assert.strictEqual(T.say(1,'en'),'Toll road ahead. The free way is 1 minute longer. ');
assert.strictEqual(T.say(-2,'en'),'Toll road ahead. The free way takes about as long. ');assert.strictEqual(T.say(null,'en'),'Toll road ahead.');assert(T.say(75,'en').includes('1 hr 15 min longer'));
for(const l in T.W)for(const m of[null,0,1,7,90]){const t=T.say(m,l);assert(t&&!/[{}]|undefined/.test(t),l+m);assert.deepStrictEqual(Object.keys(T.W[l]),Object.keys(T.W.en))}
const rt={total:20000,dur:1200,tolls:[{at:3000,m:5000},{at:12000,m:800}]};
assert.strictEqual(T.first(rt,0).at,3000);assert.strictEqual(T.first(rt,2800).at,12000,'too close to the first one to choose');assert.strictEqual(T.first(rt,13000),null);assert.strictEqual(T.first({tolls:[]},0),null);
assert.strictEqual(T.longer(rt,0,{dur:1560}),6);assert.strictEqual(T.longer(rt,10000,{dur:900}),5,'against what is left, not the whole trip');assert.strictEqual(T.longer(rt,0,{dur:1560,tolls:[[3,500]]}),null,'a way with another toll is no free way');
const N=(along,way,on)=>({road:()=>({rt,along,way:way||'car'}),dest:()=>on===false?null:{},dist:m=>Math.round(m)+' m'});
assert(/begins in 3000 m/.test(T.tell(N(0))));assert(/on a toll road now/.test(T.tell(N(4000))));assert(/begins in 3000 m/.test(T.tell(N(9000))));assert(/I know of no toll/.test(T.tell(N(15000))),'never: there is none');assert(/No tolls for you/.test(T.tell(N(0,'bike'))));assert(/No trip/.test(T.tell(N(0,'car',false))));
for(const s of['avoid tolls','No tolls','take the free way','Trae, avoid toll roads please','toll free route','without tolls','find a route without tolls'])assert.deepStrictEqual(P(s),{do:'free'},s);
for(const s of['any tolls?','are there any tolls on this route','is there a toll ahead','do we have to pay tolls','will we pay a toll'])assert.deepStrictEqual(P(s),{do:'tolls'},s);
for(const[s,w]of[['take me home without tolls',{place:'home'}],['go to Starbucks and avoid toll roads',{place:'Starbucks'}],['take me to the airport, no tolls',{kind:'airport'}],['1200 Main St without tolls',{place:'1200 Main St'}]]){const p=P(s);assert(p&&p.free&&p.do==='go',s);for(const k in w)assert.strictEqual(p[k],w[k],s)}
assert(!P('take me home').free&&!P('gas').free);
const h=r('index.html'),j=r('tolls.js');assert(h.includes('how=how||old.how;')&&/say:'New route. ',how:how/.test(h),'a new route of that trip stays without tolls');assert(r('main.py').includes('_read("tolls.js")'));assert(!/fetch\(|localStorage/.test(j),'nothing is sent or kept here');
console.log('tolls: ok');
