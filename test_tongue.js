// Trae's five languages: every sentence of the road exists in every one, and nothing English slips in.
const fs=require('fs'),assert=require('assert');let kept={};global.localStorage={getItem:k=>kept[k]||null,setItem:(k,v)=>{kept[k]=v}};
const T=require('./tongue.js'),OTHER=['fr','de','zh','es'],r=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
assert.deepStrictEqual(T.cycle.map(l=>T.about[l].name),['English','French','German','Mandarin','Spanish'],'alphabetical');
// all kinds of turn, with and without a street, both sides, all angles
const kinds=['depart','arrive','turn','new name','continue','merge','on ramp','off ramp','ferry','ferry end','fork','end of road','roundabout','rotary','roundabout turn','exit roundabout','exit rotary','something new'],
 mods=[undefined,'right','left','slight right','slight left','sharp right','sharp left','straight','uturn'];
const english=/\b(turn|take|keep|exit|onto|the|right|left|miles? |feet|ahead|your|continue)\b/i;let n=0;
for(const l of OTHER)for(const type of kinds)for(const modifier of mods)for(const name of ['','Q7'])for(const x of [{},{exit_no:'33B',toward:'Q8'}]){
 const s=T.turn(l,{name,maneuver:{type,modifier,bearing_after:type==='depart'?90:undefined,exit:2},...x});n++;
 assert(s&&!/undefined|null|NaN| {2}/.test(s)&&!english.test(s),l+' '+type+' '+modifier+': '+s);
 if(l==='zh')assert(/[\u4e00-\u9fff]/.test(s)&&!/ /.test(s),s)}
// left is left and right is right
const W={fr:['droite','gauche'],de:['rechts','links'],zh:['右','左'],es:['derecha','izquierda']};
for(const l of OTHER)for(const type of ['turn','fork','merge','on ramp','off ramp','end of road','roundabout turn','continue','arrive'])for(const [k,side] of ['right','left'].entries())for(const how of ['','slight ','sharp ']){
 const s=T.turn(l,{maneuver:{type,modifier:how+side}});assert(s.includes(W[l][k])&&!s.includes(W[l][1-k]),l+' '+type+' '+how+side+': '+s)}
// distances and callouts
assert.strictEqual(T.dist('de',1609,true,true),'einer Meile');assert.strictEqual(T.dist('de',300,false,true),'300 Metern');assert.strictEqual(T.dist('fr',800,false),'800 mètres');assert.strictEqual(T.dist('zh',2414,true),'1.5英里');assert.strictEqual(T.dist('es',1609,true),'una milla');
const st={name:'Main Street',maneuver:{type:'turn',modifier:'left'}};
assert.strictEqual(T.callout('de',{st,d:300,imp:false}),'In 300 Metern biegen Sie links ab auf Main Street.');assert.strictEqual(T.callout('fr',{st,d:20,now:true}),'Tournez à gauche sur Main Street.');
const at=new Date(2026,11,26,23,30).getTime();for(const l of OTHER){const s=T.trip(l,{to:'Q9',sec:7200,m:9000,live:true,imp:true,at});assert(s.includes('Q9')&&s.includes({fr:'demain',de:'morgen',zh:'明天',es:'mañana'}[l]),s);assert(!/\.\./.test(s),s)}
// what the camera sees: the right side, and a warning word whenever something is very close
const Z={fr:{ahead:'devant',left:'gauche',right:'droite'},de:{ahead:'voraus',left:'links',right:'rechts'},es:{ahead:'adelante',left:'izquierda',right:'derecha'},zh:{ahead:'前方',left:'左侧',right:'右侧'}},A={fr:'Attention',de:'Achtung',es:'Cuidado',zh:'注意'};
for(const l of OTHER)for(const label of ['car','truck','bus','vehicle','person'])for(const count of [1,2,3,9])for(const zone of ['ahead','left','right','both']){const pl={person:'people',bus:'buses'}[label]||label+'s';
 for(const type of zone==='both'?['both','both_very_close']:count>1?['group','group_very_close']:['single','very_close']){const s=T.road(l,{type,zone,label,vcLabel:label,groupLabel:pl,count});
  assert(s&&!/undefined|null/.test(s)&&!english.test(s),s);if(zone!=='both')assert(s.toLowerCase().includes(Z[l][zone]),s);assert.strictEqual(s.includes(A[l]),/very_close/.test(type),s)}}
// the corridor's names, in every language
for(const l of OTHER)for(const where of ['own','next','beside','far'])for(const zone of where==='own'?['ahead']:['left','right'])for(const [type,count] of [['single',1],['group',3],['very_close',1],['group_very_close',2]]){const s=T.road(l,{type,zone,where,label:'vehicle',vcLabel:'vehicle',groupLabel:'vehicles',count}),plain=T.road(l,{type,zone,label:'vehicle',vcLabel:'vehicle',groupLabel:'vehicles',count});assert(s!==plain&&!/undefined/.test(s)&&!english.test(s),s);if(zone!=='ahead')assert(s.includes({fr:{left:'gauche',right:'droit'},de:{left:'links',right:'rechts'},es:{left:'izquierda',right:'derecha'},zh:{left:'左',right:'右'}}[l][zone]),s)}
// voices: a language that the phone cannot speak is passed over. Cantonese is not Mandarin. No list at all: offer everything
const V=(...a)=>a.map(lang=>({lang,name:'x'}));
assert.strictEqual(T.after([]),'fr');assert.strictEqual(T.after(V('en-US','es-MX')),'es');assert.strictEqual(T.pick('zh',V('zh-HK','zh-TW')),null);assert(T.pick('zh',V('zh-HK','zh_CN')));assert.strictEqual(T.after(V('en-US')),'en');
T.set('fr');assert.strictEqual(kept['trae-lang'],'fr');assert.strictEqual(T.other(),'fr');T.set('klingon');assert.strictEqual(T.lang(),'fr');T.set('en');assert.strictEqual(T.other(),null);
// the page
const h=r('index.html'),css=r('mapui.css');assert(r('main.py').includes('_read("tongue.js")')&&r('mapui.js').includes('id="nvtongue"'));assert(h.includes("urgent:lv==='critical',road:true,lang:'en'"),'sentences that the server writes are English, and are read by an English voice');
assert(h.includes("$('#nvtg').onclick=function(){msg('')"),'a message does not follow into the other view');
// the camera button says what the pill said
{const w=h.match(/function camWord\(txt,s\)\{.*\}/)[0],f=(stream,t,s)=>eval('('+w.replace('function camWord','function')+')')(t,s);
 assert.strictEqual(f(1,'LIVE · 0.1s old','live'),'');assert.strictEqual(f(1,'STALE · 7s old','sim'),'7s late');assert.strictEqual(f(1,'DETECTION UNAVAILABLE','sim'),'can’t see');assert.strictEqual(f(null,'UNAVAILABLE','sim'),'no camera');
 for(const s of ['off','wait','live','sim'])assert(css.includes('#nv-cam[data-s="'+s+'"]'),s)}
console.log('tongue: ok, '+n+' turns');
