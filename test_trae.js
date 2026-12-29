// Trae's box: what he understands by himself, and which place he takes.
const assert=require('assert'),fs=require('fs'),T=require('./trae.js'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const is=(s,w)=>{const p=T.parse(s);assert(p,s+' -> null');for(const k in w)assert.strictEqual(p[k]||'',w[k]||'',s+' '+JSON.stringify(p))};
is('find me the fast current route to the airport.and start it',{do:'go',kind:'airport',nearest:false});is('Hey Trae, take me home please!',{do:'go',place:'home'});is('navigate to work',{do:'go',place:'work'});is('nach Hause',{do:'go',place:'home'});
is('gas',{do:'list',kind:'gas'});is('any coffee near me?',{do:'list',kind:'coffee'});is('take me to the nearest gas station',{do:'go',kind:'gas',nearest:true});is('where is the nearest hospital',{do:'go',kind:'hospital',nearest:true});is('coffee on the way',{do:'go',kind:'coffee',stop:true});
is('Go to Starbucks',{do:'go',place:'Starbucks'});is('directions to Miller Outdoor Theatre',{do:'go',place:'Miller Outdoor Theatre'});is('take me to 1200 Main Street, Houston please',{do:'go',place:'1200 Main Street, Houston'});is('1200 Main St',{do:'go',place:'1200 Main St'});
is('stop',{do:'cancel'});is('cancel the trip',{do:'cancel'});is('stop talking',{do:'quiet'});is('shut up',{do:'quiet'});is('when do we get there?',{do:'eta'});is('how long',{do:'eta'});
for(const s of['what’s the weather','take me somewhere fun','take me to the park with the big lake','Bring mich zum Flughafen','10 minutes','','   ','take me to a bakery and then home'])assert.strictEqual(T.parse(s),null,s);
const D=r('directions.py');for(const k in T.KIND)assert(D.includes('"'+k+'": "')&&T.SAY[k],k+' is known on both sides');
const P={recent:[{label:'Crumbville Bakery, Houston, Texas'},{label:'1200 Main Street, Houston'}]};assert.strictEqual(T.mine('crumbville',P),P.recent[0]);assert.strictEqual(T.mine('the moon',P),null);assert.strictEqual(T.mine('houston',P),null,'only by its name');
const p=(label,m,lat)=>({label,m,lat:lat||m/1e5,lon:0}),far=x=>x.m,go=(L,q,n)=>T.pick(L,q,n,far).map(x=>x.m);
assert.deepStrictEqual(go([p('Memorial Park, Houston',5000),p('Memorial Park Golf, Houston',4000)],'memorial park'),[5000],'called exactly that');
assert.deepStrictEqual(go([p('Starbucks, A',900),p('Starbucks, B',300),p('Starbucks, C',2000),p('Starbucks, D',9000)],'starbucks'),[300,900,2000],'he asks, closest first');
assert.deepStrictEqual(go([p('Starbucks, A',900),p('Starbucks, B',300)],'starbucks',true),[300]);assert.deepStrictEqual(go([p('Starbucks, A',200),p('Starbucks, B',3000)],'starbucks'),[200],'one is right here');
assert.deepStrictEqual(go([p('Dallas, Texas',380000),p('Dallas Street, Houston',2000)],'dallas'),[380000],'the city, not the street around the corner');assert.deepStrictEqual(go([p('X, A',500),p('X, A',510)],'y'),[500],'the same place twice');
const rt={pts:[],cum:[]};for(let i=0;i<50;i++){rt.pts.push([29+i/1000,-95]);rt.cum.push(i*111.2)}
const g=(m,la,lo)=>({m,lat:la,lon:lo}),b=g(100,28.99,-95),w=g(3000,29.03,-95.001);assert.strictEqual(T.onWay([b,w],rt,500,far)[0],w,'ahead, not behind');assert.strictEqual(T.onWay([b],rt,500,far)[0],b,'none on the way: the closest');
const j=r('trae.js'),h=r('index.html');assert(!/fetch\(|sendBeacon|localStorage/.test(j.replace(/function kept\(v\)\{[^\n]*\n/,''))&&/kept\('voice'\)/.test(j)&&(j.match(/kept\([^)]*\)/g).every(x=>/^kept\((v|'voice'|'type')?\)$/.test(x))),'what somebody asks is never kept, only whether he talked or typed');assert(/api\.ask=function\(text,trip\)\{return post\('\/api\/ask',\{text:text,trip:trip\}\)/.test(r('maps.js')),'words only');assert(h.includes('function begin(p)')&&r('mapui.css').includes('#trae.away'));assert(r('mapui.js').includes('OpenAI'),'people are told');
console.log('trae: ok');
