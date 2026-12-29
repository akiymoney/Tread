/* Trae's own recorded voice. One file holds every line he recorded; each sentence is looked up by name and played on the phone.
   Anything that is not recorded, and any phone where a recording cannot play, goes to the phone's own voice in index.html. */
(function(root){
var URL_='/api/voice/en',BOX=null,CTX=null,loading=null,triedAt=0,LIVE=[],token=0,KEPT={},ORDER=[];

function round(v,s){return +(Math.round(v/s)*s).toFixed(2)}
function far(m,imp){   // metres to the name of the nearest recorded distance; null = nothing close enough was recorded
  if(!imp||!(m>=0))return null;
  var ft=round(m*3.28084,50);if(ft<1000)return'd:ft:'+Math.max(50,ft);
  var mi=m/1609.344,v=mi<.95?Math.max(.2,round(mi,.1)):mi<10.25?round(mi,.5):mi<20.5?Math.round(mi):null;
  if(v===null){if(mi>55)return null;v=[20,25,30,40,50].reduce(function(a,b){return Math.abs(b-mi)<Math.abs(a-mi)?b:a})}
  return'd:mi:'+v}
function turn(st){
  var m=(st&&st.maneuver)||{},t=m.type==='rotary'?'roundabout':m.type;
  if(t==='arrive')return'a:in';
  if(t==='roundabout')return't:roundabout:'+(m.exit||'');
  if(t==='depart')return m.bearing_after==null?null:'t:depart:'+Math.round(m.bearing_after/45)%8;
  return't:'+t+':'+(m.modifier||'')}
function callout(o){   // {st,d,imp,now,arrive,fresh}: sentences, each a list of recordings that run together
  var s=o.arrive&&o.now?['a:now']:o.now?[turn(o.st)]:[far(o.d,o.imp),turn(o.st)];
  return o.fresh?[['s:route'],s]:[s]}

function open(buf){
  var n=new DataView(buf).getUint32(0),j=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n)));
  return{at:4+n,lines:j.lines,buf:buf}}
function load(){
  if(BOX)return Promise.resolve(true);if(loading)return loading;
  if(Date.now()-triedAt<60000)return Promise.resolve(false);triedAt=Date.now();
  loading=fetch(URL_).then(function(r){if(!r.ok)throw 0;return r.arrayBuffer()}).then(function(b){BOX=open(b);return true}).catch(function(){return false}).then(function(ok){loading=null;return ok});
  return loading}
function wake(){   // must run inside a tap: phones only let a page make sound after one
  var A=root.AudioContext||root.webkitAudioContext;if(!A)return;
  try{if(!CTX){if(root.navigator&&navigator.audioSession)navigator.audioSession.type='playback';CTX=new A()}   // iPhone: heard with the ring switch on silent too
    if(CTX.state!=='running'&&CTX.resume){var p=CTX.resume();if(p&&p.catch)p.catch(function(){})}}catch(e){}}

function find(rec,text){   // what to play, or null when a piece of it was never recorded
  if(!CTX)return null;rec=rec||[['r:'+text]];
  for(var i=0;i<rec.length;i++)for(var k=0;k<rec[i].length;k++)if(!rec[i][k]||!KEPT[rec[i][k]]&&(!BOX||!Object.prototype.hasOwnProperty.call(BOX.lines,rec[i][k])))return null;
  return rec}
function clip(key){
  if(KEPT[key])return Promise.resolve(KEPT[key]);
  var l=BOX.lines[key],from=BOX.at+l[0];
  return new Promise(function(ok,no){var p=CTX.decodeAudioData(BOX.buf.slice(from,from+l[1]),ok,no);if(p&&p.catch)p.catch(no)}).then(function(b){
    KEPT[key]=b;ORDER.push(key);if(ORDER.length>40)delete KEPT[ORDER.shift()];return b})}
/* a sound from the server, kept under a name so it can run together with the recordings, and as loud as they are */
function keep(key,buf){
  if(KEPT[key])return Promise.resolve(key);if(!CTX)return Promise.reject();
  return new Promise(function(ok,no){var p=CTX.decodeAudioData(buf,ok,no);if(p&&p.catch)p.catch(no)}).then(function(b){
    var x=b.getChannelData(0),s=0,n=0,i;for(i=0;i<x.length;i+=7)if(Math.abs(x[i])>.02){s+=x[i]*x[i];n++}
    var g=n?Math.min(2,Math.max(.5,.17/Math.sqrt(s/n))):1;for(i=0;i<x.length;i++)x[i]*=g;
    KEPT[key]=b;ORDER.push(key);if(ORDER.length>40)delete KEPT[ORDER.shift()];return key})}
function has(key){return !!KEPT[key]||!!BOX&&Object.prototype.hasOwnProperty.call(BOX.lines,key)}
function cut(){token++;LIVE.forEach(function(s){try{s.onended=null;s.stop()}catch(e){}});LIVE=[]}
function play(rec,pause,done,fail){   // pause(): seconds between two sentences
  cut();var my=token,flat=[].concat.apply([],rec);
  var awake=CTX.state==='running'?Promise.resolve():Promise.race([Promise.resolve(CTX.resume()),new Promise(function(r){setTimeout(r,610)})]);
  Promise.all([awake].concat(flat.map(clip))).then(function(b){
    if(my!==token)return;if(CTX.state!=='running')throw 0;
    var at=CTX.currentTime+.02,n=1,last;
    rec.forEach(function(s,i){if(i)at+=pause();s.forEach(function(){var q=CTX.createBufferSource();q.buffer=b[n++];q.connect(CTX.destination);q.start(at);at+=q.buffer.duration;LIVE.push(q);last=q})});
    last.onended=function(){if(my!==token)return;LIVE=[];done()};
  }).catch(function(){if(my===token){cut();fail()}})}

function raw(buf,begin,done,fail){   // one sound that is not in the box, as loud as the recordings
  cut();if(!CTX)return fail();var my=token;
  Promise.all([new Promise(function(ok,no){var p=CTX.decodeAudioData(buf,ok,no);if(p&&p.catch)p.catch(no)}),CTX.state==='running'?0:Promise.race([CTX.resume(),new Promise(function(r){setTimeout(r,610)})])]).then(function(r){
    if(my!==token)return;if(CTX.state!=='running')throw 0;
    var b=r[0],x=b.getChannelData(0),s=0,n=0;for(var i=0;i<x.length;i+=7)if(Math.abs(x[i])>.02){s+=x[i]*x[i];n++}
    var g=CTX.createGain(),q=CTX.createBufferSource();g.gain.value=n?Math.min(2,Math.max(.5,.19/Math.sqrt(s/n))):1;
    q.buffer=b;q.connect(g);g.connect(CTX.destination);LIVE.push(q);q.onended=function(){if(my===token){LIVE=[];done()}};q.start();begin()
  }).catch(function(){if(my===token)fail()})}

root.TreadVoice={keep:keep,has:has,raw:raw,load:load,wake:wake,find:find,play:play,cut:cut,callout:callout,far:far,turn:turn,open:open,ready:function(){return!!BOX}};
if(typeof module!=='undefined'&&module.exports)module.exports=root.TreadVoice;
})(typeof window!=='undefined'?window:globalThis);
