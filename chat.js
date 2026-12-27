/* When Trae may make small talk. The server writes and voices the line (chatter.py); this only picks quiet moments.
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
var api={due:due,roomy:roomy};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
if(root.TREAD_CARDS)return;

function ask(kind,t){
  if(OFF||busy||Date.now()-lastTry<8000)return;busy=true;lastTry=Date.now();
  var d=new Date(),b={kind:kind,hour:d.getHours(),day:(d.getDay()+6)%7};if(t){b.minutes=Math.round(t.min);b.to=t.to}
  TreadMaps.trae(b).then(function(r){if(r.status===503)OFF=true;if(r.status!==200)throw 0;return r.json()}).then(function(j){
    var s=atob(j.sound),u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);
    var until=Date.now()+13000;(function wait(){   // a turn or a warning came first: hold it a moment, then let it go
      var n=TreadNav.trip();if(Date.now()>until||(t&&(!n||n.id!==t.id)))return;
      if(TreadAI.quiet()&&roomy(n,8))TreadAI.chat(j.text,u.buffer);else setTimeout(wait,500)})();
  }).catch(function(){}).then(function(){busy=false})}

setInterval(function(){
  if(OFF)return;
  var t=TreadNav.trip();if(!t)return;   // no route, or finding a new one
  if(!trip||trip.id!==t.id||Date.now()-trip.seen>89000){trip={id:t.id,at:Date.now(),first:t.min};said={}}
  trip.seen=Date.now();t.age=(Date.now()-trip.at)/1000;var k=due(t,said,trip.first);
  if(k&&!busy&&!document.hidden&&TreadAI.quiet()&&roomy(t,13)){said[k]=1;if(k==='middle')said.start=1;ask(k,t)}
},1000);

document.addEventListener('pointerup',function hi(){   // hello: after the first tap, because a phone lets no page speak before one
  document.removeEventListener('pointerup',hi);
  setTimeout(function(){
    var at=0;try{at=+localStorage.getItem('trae-hello')||0}catch(e){}
    if(Date.now()-at<HELLO||TreadNav.trip()||!TreadAI.quiet())return;
    try{localStorage.setItem('trae-hello',Date.now())}catch(e){}ask('hello',null)},1300)});
})(typeof window!=='undefined'?window:globalThis);
