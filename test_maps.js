// Addresses near to far, saved places on this phone only, and where a drive may be recorded.
const fs=require('fs'),assert=require('assert'),M=require('./maps.js');
const far=(a,b)=>Math.hypot((a[0]-b[0])*111195,(a[1]-b[1])*96500);
(async()=>{
// near to far, no distance limit, at most 13, and the search's best match is never pushed out
const me=[29.76,-95.37],P=(label,lat,lon)=>({label,lat,lon}),d=it=>far(me,[it.lat,it.lon]);
const got=M.near([P('Dallas, Texas',32.78,-96.8),P('B',29.9,-95.6),P('A',29.76,-95.36),P('A',29.76,-95.36),P('C',30.2,-95.5),P('D',30.5,-95.5),P('E',30.9,-95.5),P('Far',45,-90)],d);
assert.deepStrictEqual(got.map(x=>x.label),['A','B','C','D','Dallas, Texas']);
{const st=n=>Array.from({length:n},(_,i)=>P('S'+i,29.77+i/100,-95.37)),D=P('Dallas, Texas',32.78,-96.8),far1=P('Waco',31.5,-97.1),names=l=>M.near(l,d).map(x=>x.label);
 let r=names([D].concat(st(20)));assert(r.length===13&&r[4]==='Dallas, Texas'&&r[0]==='S0'&&r[5]==='S4','the best match is always among the 5 in sight');
 assert.deepStrictEqual(names([P('S9',29.78,-95.37),far1].concat(st(5))),names([P('S9',29.78,-95.37)].concat(st(5))),'5 or more within 30 miles: nothing farther');assert(!names([P('S9',29.78,-95.37),far1].concat(st(5))).includes('Waco'));
 assert.deepStrictEqual(names([P('S0',29.77,-95.37),far1,D]),['S0','Waco','Dallas, Texas'],'too few close by: farther ones fill the card')}
assert.deepStrictEqual(M.near([P('x',1,1),P('y',2,2)],null).map(x=>x.label),['x','y'],'no location: the order it came in');
// "Austin", typed in Houston: the city first, not the street around the corner
{const Q=(label,lat,lon,o)=>Object.assign(P(label,lat,lon),{country:'United States'},o),T={town:true,land:true},L={land:true};
 const here=[Q('Austin Street, Houston, Texas',29.74,-95.36,L),Q('Austin High School, 1700 Dumble Street, Houston, Texas',29.72,-95.32),Q('Austin, Pasadena, Texas',29.66,-95.2,L),Q('Austin, Texas',29.9,-96.25,T)],wide=[Q('Austin, Texas',30.27,-97.74,T),Q('Austin County, Texas',29.89,-96.27,L),Q('Austin, Minnesota',43.67,-92.97,T)];
 const go=(q,h,w)=>{const t=M.town(q,h,w,d);return M.first(t,M.near(h,d))};
 for(const q of ['Austin','austin','Austin, TX','austin tx','Austin Texas','Austin, Texas, USA']){const r=go(q,here,wide);assert(r[0].label==='Austin, Texas'&&r[0].lat===30.27&&r[0].sure,q);assert.strictEqual(r.filter(x=>x.label==='Austin, Texas').length,1,'not twice');assert(r[1].label.startsWith('Austin Street'),'then the closest ones')}
 for(const q of ['Austin Street','austin st','Aust','Austin High School','Austin, MI'])assert.strictEqual(M.town(q,here,wide,d),null,q);
 const pas=[Q('Pasadena, Texas',29.69,-95.2,T),Q('Pasadena Boulevard, Pasadena, Texas',29.7,-95.2,L)],cal=[Q('Pasadena, California',34.15,-118.14,Object.assign({},T))];
 assert.strictEqual(M.town('Pasadena',pas,cal,d).label,'Pasadena, Texas','the one close by');assert.strictEqual(M.town('Pasadena, CA',pas,cal,d).label,'Pasadena, California','unless he says which');
 assert.strictEqual(M.town('Chase',[Q('Chase, 1 Main Street, Houston, Texas',29.75,-95.36),Q('Chase, 9 Elm Street, Houston, Texas',29.77,-95.4)],[Q('Chase, Kansas',38.35,-98.35,T)],d),null,'a chain with two doors here is the shop');
 assert.strictEqual(M.town('Paris, France',[],[Q('Paris, Ile-de-France',48.86,2.35,Object.assign({country:'France'},T))],d).label,'Paris, Ile-de-France');assert.strictEqual(M.town('St Louis',[],[Q('Saint Louis, Missouri',38.63,-90.2,T)],d).label,'Saint Louis, Missouri');
 assert.strictEqual(M.town('Austin',here,[],d),null,'no answer: as before')}
// coordinates, as people copy them
for(const q of ['29.69042, -95.39268','29.69042,-95.39268','29.69042 -95.39268','(29.69042, -95.39268)','29.69042° N, 95.39268° W','N29.69042 W95.39268','95.39268W 29.69042N','29°41\'25.5"N 95°23\'33.6"W']){const c=M.coords(q);assert(c&&Math.abs(c.lat-29.69042)<5e-5&&Math.abs(c.lon+95.39268)<5e-5,q+' '+JSON.stringify(c))}
for(const q of ['1065 South Channel','3210 Bingle Road, Houston','77054','12 34','Austin','91.5, 20.1','29.5','I-10, 45.5','29.5N 30.1','29.5N 30.1S','',null])assert.strictEqual(M.coords(q),null,String(q));
// saved places
const box={};const store=()=>({getItem:k=>k in box?box[k]:null,setItem:(k,v)=>{box[k]=v},removeItem:k=>{delete box[k]}});
const S=M.places(store,far);for(let i=1;i<=15;i++)S.add(P('p'+i,i,i));
assert.deepStrictEqual(S.all().recent.map(x=>x.label),[15,14,13,12,11,10,9,8,7,6,5,4,3].map(i=>'p'+i),'last 13, newest first');
S.add(P('p5',5,5));assert.deepStrictEqual(S.all().recent.map(x=>x.label),['p5','p15','p14','p13','p12','p11','p10','p9','p8','p7','p6','p4','p3'],'again: moves to the top, not twice');
S.set('home',P('p5',5,5));assert.strictEqual(S.all().home.label,'p5');assert(!S.all().recent.some(x=>x.label==='p5'));S.add(P('p5',5,5));assert.strictEqual(S.all().recent.length,12,'home is not listed twice');
S.drop(0);assert(!box['tread.places'].includes('p15'),'delete really deletes');S.drop('home');assert.strictEqual(S.all().home,null);
assert(!S.clear&&!/Clear all/.test(fs.readFileSync(__dirname+'/index.html','utf8')),'no one-tap way to lose every place');
box['tread.places']='{"recent":[{"label":5},null],"home":{"label":"x"}}';assert.deepStrictEqual(S.all(),{home:null,work:null,recent:[],spots:[]},'damaged storage is not a crash');
assert.deepStrictEqual(M.places(()=>{throw new Error('blocked')},far).all().recent,[]);
// recording rule
let t=0,asked=0,ans={recording:'full',why:'',room_m:400000},fail=false,stops=[];
const mk=()=>M.recRule(()=>{asked++;return fail?Promise.reject(new Error('x')):Promise.resolve(ans)},far,()=>t),g=(la,ts)=>({pos:[la,-99.5],ts:ts==null?t:ts,acc:8}),stop=w=>stops.push(w);
let R=mk();assert.deepStrictEqual(await R.start(null),{ok:false,why:'Turn on location to record.'});assert.strictEqual(asked,0);
assert((await R.start([29.7,-99.5],8)).ok);assert.strictEqual(asked,1);
t=100e3;await R.watch(g(29.72),stop);assert.strictEqual(asked,1,'nothing to ask yet');
await R.watch(g(29.7+8100/111195),stop);assert.strictEqual(asked,2,'asked again after 5 miles');
t+=301e3;await R.watch(g(29.78),stop);assert.strictEqual(asked,3,'and after 5 minutes');
fail=true;t+=301e3;await R.watch(g(29.78),stop);assert.deepStrictEqual(stops,[],'no signal far from any border: keeps recording');
await R.watch(g(29.78),stop);assert.strictEqual(asked,4,'does not ask all the time without a signal');
fail=false;ans={recording:'full',why:'',room_m:1000};t+=30e3;await R.watch(g(29.78),stop);ans={recording:'off',why:'Recording is off this close to the Mexico border.',room_m:0};
t+=1e3;await R.watch(g(29.78+900/111195),stop);assert.strictEqual(stops.length,0);await R.watch(g(29.78-1100/111195),stop);assert.deepStrictEqual(stops,[ans.why],'asks the moment the free distance is used up, and stops');
stops=[];ans={recording:'full',why:'',room_m:1000};R=mk();await R.start([29,-99.5],8);fail=true;t+=1e3;await R.watch(g(29.02),stop);assert.strictEqual(stops.length,1,'near a border without a signal: stops');
stops=[];fail=false;R=mk();await R.start([29,-99.5],8);fail=true;const old=t;t+=60e3;await R.watch(g(29,old),stop);assert.strictEqual(stops.length,1,'near a border and GPS is gone for a minute: stops');
fail=true;R=mk();assert.strictEqual((await R.start([29,-99.5],8)).ok,false,'cannot check: does not start');
// page wiring
const h=fs.readFileSync(__dirname+'/index.html','utf8'),py=fs.readFileSync(__dirname+'/main.py','utf8'),js=fs.readFileSync(__dirname+'/maps.js','utf8');
assert(py.includes('_read("maps.js")'),'page gets maps.js');
assert(!/apiKey|GEOAPIFY_KEY|api\.geoapify/.test(h+js),'the key never reaches the page');
assert(!/Tap stop, then play to reroute/.test(h),'old reroute message is gone');
assert(h.includes('if(!cont&&!recAsked){askRec();return}'),'no recording starts without asking the rule');
assert(h.includes('var OFF_MS=5000,AGAIN_MS=21000;'));
// sentences: today's directions read exactly as before; Geoapify's exit signs are used when they are there
const f=h.slice(h.indexOf('function compass('),h.indexOf('function label('));const mtxt=new Function(f+';return mtxt')();
assert.strictEqual(mtxt({name:'I 10',exits:'5A',maneuver:{type:'off ramp',modifier:'right'}}),'Take the exit on the right onto I 10');
assert.strictEqual(mtxt({name:'',exit_no:'763',toward:'Galveston',maneuver:{type:'off ramp',modifier:'right'}}),'Take exit 763 on the right toward Galveston');
assert.strictEqual(mtxt({name:'',maneuver:{type:'ferry'}}),'Take the ferry');
{const css=fs.readFileSync(__dirname+'/mapui.css','utf8'),dock=h.slice(h.indexOf('id="dock"'),h.indexOf('</nav>',h.indexOf('id="dock"')));for(const k of ['gas','food','parking'])assert(dock.includes('data-near="'+k+'"'),k+' is behind the +');
 assert(css.includes('#dock .dk[data-panel]{display:none}')&&css.includes('body:not([data-near]) #dock,'),'the old four are not shown, and no + without our own service');assert(fs.readFileSync(__dirname+'/mapui.js','utf8').includes('id="nvvoice"'),'the voice switch is in the info card')}
// a house number and the start of a street: streets close by, with the number on them
{const f=it=>far(me,[it.lat,it.lon]),h=M.house('901 ba');assert.deepStrictEqual(h,{n:'901',street:'ba'});assert.strictEqual(M.house('ba 901'),null);assert.strictEqual(M.house('901'),null);
 const junk=[P('Barn Road 901, Lee, Texas',31.3,-96.9),P('Bay 901, Sapporo',43,141),P('County Road 901',35,-90)],streets=[P('Bastrop Street, Houston, Texas',29.8,-95.3),P('Bagby Street, Houston, Texas',29.761,-95.369),P('Main Street, Houston, Texas',29.76,-95.37)],onMap=[P('Bagby Street',29.7605,-95.3695),P('Baker Street',29.763,-95.368),P('Smith Street',29.76,-95.37)];
 let r=M.numbered(h,streets,onMap,junk,f);assert.deepStrictEqual(r.map(x=>x.label).slice(0,3),['901 Bagby Street, Houston, Texas','901 Baker Street','901 Bastrop Street, Houston, Texas'],'closest first');
 assert(r.slice(0,3).every(x=>x.want==='901')&&!r.some(x=>/Main|Smith|County/.test(x.label)),'only what fits the letters');assert.strictEqual(r.length,5,'far ones only fill the card');
 const many=Array.from({length:7},(_,i)=>P('Bay'+i+' Street',29.77+i/100,-95.37));assert(!M.numbered(h,many,[],junk,f).some(x=>/Sapporo|Lee/.test(x.label)),'enough close by: nothing from far away');
 const exact={...P('City Hall, 901 Bagby Street, Houston, Texas',29.7604,-95.3694),num:'901'};r=M.numbered(h,streets,[],[exact],f);assert(r[0]===exact||r.includes(exact));assert(!r.find(x=>x===exact).want&&r.filter(x=>/Bagby/.test(x.label)).length===1,'the real house beats its street');
 const b=M.box([29.76,-95.37]).split(',').map(Number);assert(Math.abs(far([29.76,-95.37],[b[3],-95.37])-48280)<900&&b[0]<-95.37&&b[2]>-95.37,'30 miles each way')}
console.log('maps: ok');
})().catch(e=>{console.error(e);process.exit(1)});
{ // the search button: nothing unseen on top of it, and the hint only for a press on Play
  const h=require('fs').readFileSync(__dirname+'/index.html','utf8'),c=require('fs').readFileSync(__dirname+'/mapui.css','utf8'),a=require('assert');
  a(/#nvpanel\.collapsed \.nvr\{visibility:hidden\}/.test(c),'a closed search has no hidden play button');
  a(h.includes('if(!toTxt){if(!played)return;')&&h.includes('stopNav():go(true)')&&(h.match(/go\(true\)/g)||[]).length===1,'only the play button asks for a destination');
}
