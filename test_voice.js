// Trae's recordings: every turn and warning the app can say in English has one, distances land on recorded steps, pauses hold.
const fs=require('fs'),assert=require('assert'),V=require('./voice.js'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8'),h=r('index.html'),py=r('directions.py');
assert(r('main.py').includes('_read("voice.js")')&&r('main.py').includes('/api/voice/en'));
for(const [m,k] of [[5,'ft:50'],[30,'ft:100'],[152,'ft:500'],[295,'ft:950'],[303,'mi:0.2'],[800,'mi:0.5'],[1540,'mi:1'],[2414,'mi:1.5'],[5150,'mi:3'],[16100,'mi:10'],[17000,'mi:11'],[36000,'mi:20'],[37500,'mi:25'],[80000,'mi:50']])assert.strictEqual(V.far(m,true),'d:'+k,m+' m');
assert.strictEqual(V.far(200000,true),null);assert.strictEqual(V.far(100,false),null,'metres are not recorded: the phone says them');
assert.deepStrictEqual(V.callout({st:{maneuver:{type:'turn',modifier:'right'}},d:152,imp:true}),[['d:ft:500','t:turn:right']],'one flowing sentence');
assert.deepStrictEqual(V.callout({st:{maneuver:{type:'turn',modifier:'left'}},d:20,imp:true,now:true,fresh:true}),[['s:route'],['t:turn:left']]);
assert.deepStrictEqual(V.callout({st:{maneuver:{type:'arrive'}},d:20,imp:true,now:true,arrive:true}),[['a:now']]);
// every pause is 1.3 to 2.1 seconds
const vPause=eval('('+h.match(/function vPause\(\)\{[^}]*\}/)[0]+')');for(let i=0;i<5000;i++){const p=vPause();assert(p>=1.3&&p<=2.1)}
const F=__dirname+'/voice/en.bin';
if(fs.existsSync(F)){
  const b=fs.readFileSync(F),box=V.open(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)),L=box.lines,has=k=>assert(L[k],'not recorded: '+k);
  let end=0;for(const [k,[o,n]] of Object.entries(L)){assert(o===end&&n>1000,k);end=o+n;const at=box.at+o;assert(b[at]===0xff&&(b[at+1]&0xe0)===0xe0,'starts on a sound frame: '+k)}
  assert.strictEqual(box.at+end,b.length);
  for(const m of py.match(/TURNS = \{[\s\S]*?\n\}/)[0].matchAll(/\("([\w ]+)", (?:"([\w ]+)"|None)\)/g)){if(m[1]==='depart'){for(let d=0;d<360;d+=15)has(V.turn({maneuver:{type:'depart',bearing_after:d}}))}else has(V.turn({maneuver:{type:m[1],modifier:m[2]}}))}
  for(let e=1;e<7;e++)has(V.turn({maneuver:{type:'roundabout',exit:e}}));
  for(let m=1;m<88000;m+=37)has(V.far(m,true));
  for(const k of ['s:hello','s:on','s:ready','s:route','a:now','a:in'])has(k);
  var AI={},LIVE={},VOICE={q:[]},speechSynthesis={cancel(){}};eval(h.match(/\/\/ live-narration-begin[\s\S]*?\/\/ live-narration-end/)[0]);let n=0;
  for(const where of ['own','next','beside','far',null])for(const zone of where==='own'?['ahead']:where?['left','right']:['ahead','left','right'])for(const type of ['single','group','very_close','group_very_close']){
    if(where==='far'&&/very/.test(type))continue;
    for(const count of /group/.test(type)?[2,3,4,9]:[1])for(const s of [0,1,2]){has('r:'+livePhrase({where,zone,type,count,label:'vehicle',vcLabel:'vehicle',kind:'vehicle',groupLabel:'vehicles'},s));n++}}
  console.log('voice: ok,',Object.keys(L).length,'recordings,',n,'warnings looked up')}
else console.log('voice: ok, no recordings here');
