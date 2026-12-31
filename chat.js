/* When Trae may make small talk. The server writes and voices the line (chatter.py), and without a voice from there the phone's own says it; this only picks quiet moments.
   Turns and warnings always win: they cut him off mid-word. At most a hello and three lines a trip. */
(function(root){
var HELLO=5*3600e3,OFF=false,busy=false,lastTry=0,trip=null,said={};
function due(t,s,first){   // t: the trip now, s: what was said on it, first: its minutes at the start
  if(!t||!t.live)return null;
  if(t.arrived)return s.arrived||first<5?null:'arrived';
  if(!s.start&&first>=5&&t.age>=13)return'start';
  if(!s.middle&&first>=13&&t.min<=first/2&&t.min>=3)return'middle';
  return null}
function roomy(t,secs){return!t||t.arrived||t.next==null||t.next/Math.max(13,t.speed||0)>=secs}   // seconds before the next turn
// ---- what this trip has been like so far. Counts only, on this phone only, gone when the trip is
function memo(){return{looks:0,seen:0,close:0,turns:0,last:0}}
function saw(m,n,close,now){if(now-m.last>=800){m.last=now;m.looks++;m.seen+=n}if(close)m.close++}
function sofar(m,trips,min0,secs,arrived){   // small whole numbers for the server, never a place or a time of day
  var o={};if(m.looks>=180&&m.seen/m.looks>=3)o.busy=1;if(m.close)o.close=Math.min(9,m.close);if(m.turns)o.turns=Math.min(9,m.turns);if(trips>1)o.trips=Math.min(9,trips);
  if(arrived&&min0>=13){var d=secs/60-min0;if(d<=-5)o.pace=-1;else if(d>=5)o.pace=1}
  return o}
/* a trip counts once the car is really on its way: 233 m from where it began. Looking at routes on the couch is no trip */
function gone(a,b){if(!a||!b)return false;var r=Math.PI/180;return 6371000*Math.hypot((b[0]-a[0])*r,(b[1]-a[1])*r*Math.cos(a[0]*r))>=233}
var api={gone:gone,due:due,roomy:roomy,memo:memo,saw:saw,sofar:sofar};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
if(root.TREAD_CARDS)return;

var mem=memo();
root.TreadTrip={saw:function(n,close,now){saw(mem,n,close,now)},detour:function(){mem.turns++}};
try{localStorage.removeItem('trae-trips')}catch(e){}   // the old count, which counted the couch too
function trips(add){try{var d=new Date().toDateString(),v=JSON.parse(localStorage.getItem('trae-drives')||'{}');if(v.d!==d)v={d:d,n:0};if(add){v.n++;localStorage.setItem('trae-drives',JSON.stringify(v))}return v.n}catch(e){return 0}}
function ask(kind,t){
  if(OFF||busy||Date.now()-lastTry<8000)return;busy=true;lastTry=Date.now();
  var d=new Date(),b={kind:kind,hour:d.getHours(),day:(d.getDay()+6)%7};if(t){b.minutes=Math.round(t.min);b.to=t.to;b.sofar=sofar(mem,trips()+(trip.counted?0:1),trip.first,t.age,t.arrived)}
  TreadMaps.trae(b).then(function(r){if(r.status===503)OFF=true;if(r.status!==200)throw 0;return r.json()}).then(function(j){
    var s=atob(j.sound||''),u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);
    var until=Date.now()+13000;(function wait(){   // a turn or a warning came first: hold it a moment, then let it go
      var n=TreadNav.trip();if(Date.now()>until||(t&&(n?n.id!==t.id:!t.arrived)))return;   // there: the trip ends 3 seconds later, his word still counts
      if(TreadAI.quiet()&&roomy(n,8))TreadAI.chat(j.text,s?u.buffer:null);else setTimeout(wait,500)})();
  }).catch(function(){}).then(function(){busy=false})}

setInterval(function(){
  if(OFF)return;
  var t=TreadNav.trip();if(!t||t.way!=='car')return;   // no route, or finding a new one
  if(!trip||trip.id!==t.id||Date.now()-trip.seen>89000){trip={id:t.id,at:Date.now(),first:t.min,counted:false};said={};mem=memo()}
  trip.seen=Date.now();t.age=(Date.now()-trip.at)/1000;var g=TreadNav.gps();if(t.live&&g&&g.pos&&!(g.acc>89)){trip.from=trip.from||g.pos.slice();if(!trip.counted&&gone(trip.from,g.pos)){trip.counted=true;trips(true)}}var k=due(t,said,trip.first);
  if(k&&!busy&&!document.hidden&&(k==='arrived'?TreadAI.heard()&&!(root.TreadTongue&&TreadTongue.other()):TreadAI.quiet())&&roomy(t,13)){said[k]=1;if(k==='middle')said.start=1;ask(k,t)}
},1000);

document.addEventListener('pointerup',function hi(){   // hello: after the first tap, because a phone lets no page speak before one
  document.removeEventListener('pointerup',hi);
  setTimeout(function(){
    var at=0;try{at=+localStorage.getItem('trae-hello')||0}catch(e){}
    if(Date.now()-at<HELLO||TreadNav.trip()||!TreadAI.quiet())return;
    try{localStorage.setItem('trae-hello',Date.now())}catch(e){}ask('hello',null)},1300)});
})(typeof window!=='undefined'?window:globalThis);
