/* Toll roads on the way: a little toll gate on the map where each one begins, and one question at the start of the trip, when there is a choice: "Toll road ahead. The free way is 6 minutes longer. Want it?"
   Which roads cost money comes with the route (directions.py), in every country where the map knows it. A yes takes the way without tolls, and every new route of that trip stays without them.
   Nobody is asked twice on a trip, and never on his own usual way (memory.js): he chose that one long ago. */
(function(root){
'use strict';
var ROOM=377,WAIT=34000;                                                  // meters to the toll road: closer, and the choice is gone; ms the question may wait for a quiet moment
var W={
 en:{has:'Toll road ahead.',more:'The free way is {m} longer.',same:'The free way takes about as long.',ask:'Want it?',yes:'Yes',no:'No',done:'Okay. No tolls.',stay:'Okay.',fail:'I can’t find a free way right now.',m:['1 minute','{n} minutes'],h:'{h} hr {n} min',sign:'Toll road'},
 de:{has:'Dieser Weg ist mautpflichtig.',more:'Der Weg ohne Maut dauert {m} länger.',same:'Der Weg ohne Maut dauert etwa gleich lang.',ask:'Lieber ohne Maut?',yes:'Ja',no:'Nein',done:'Gut. Ohne Maut.',stay:'In Ordnung.',fail:'Ich finde gerade keinen Weg ohne Maut.',m:['eine Minute','{n} Minuten'],h:'{h} Std. {n} Min.',sign:'Maut'},
 fr:{has:'Ce trajet comporte un péage.',more:'Le trajet sans péage prend {m} de plus.',same:'Le trajet sans péage prend à peu près le même temps.',ask:'Sans péage ?',yes:'Oui',no:'Non',done:'D’accord. Sans péage.',stay:'D’accord.',fail:'Je ne trouve pas de trajet sans péage pour le moment.',m:['1 minute','{n} minutes'],h:'{h} h {n} min',sign:'Péage'},
 es:{has:'Esta ruta tiene peaje.',more:'La ruta sin peaje tarda {m} más.',same:'La ruta sin peaje tarda más o menos lo mismo.',ask:'¿Sin peaje?',yes:'Sí',no:'No',done:'De acuerdo. Sin peajes.',stay:'De acuerdo.',fail:'Ahora no encuentro una ruta sin peaje.',m:['1 minuto','{n} minutos'],h:'{h} h {n} min',sign:'Peaje'},
 zh:{has:'这条路线有收费路段。',more:'不收费的路线大约多{m}。',same:'不收费的路线时间差不多。',ask:'走不收费的路线吗？',yes:'好',no:'不用',done:'好的，不走收费路。',stay:'好的。',fail:'现在找不到不收费的路线。',m:['1分钟','{n}分钟'],h:'{h}小时{n}分钟',sign:'收费道路'}};
function words(l){return W[l]||W.en}
function span(n,T){return n<60?T.m[n===1?0:1].replace('{n}',n):T.h.replace('{h}',Math.floor(n/60)).replace('{n}',n%60)}
/* min: how much longer the free way takes. null = there is none */
function say(min,l){var T=words(l),s=l==='zh'?'':' ';return T.has+(min===null?'':s+(min<1?T.same:T.more.replace('{m}',span(min,T)))+s)}
/* the first toll road still far enough ahead to choose */
function first(rt,along){return(rt.tolls||[]).filter(function(t){return t.at-along>ROOM})[0]||null}
function longer(rt,along,free){return free.tolls&&free.tolls.length?null:Math.round((free.duration-rt.dur*(1-along/Math.max(1,rt.total)))/60)}
/* "are there tolls?" */
function tell(N){var r=N.road();if(!N.dest()||!r)return'No trip is running. Tell me where to, and I’ll say if there’s a toll.';if(r.way!=='car')return'No tolls for you.';
  var L=(r.rt.tolls||[]).filter(function(t){return t.at+t.m>r.along}),t=L[0];if(!t)return'I know of no toll road ahead on this way.';
  return t.at>r.along?'Yes, a toll road begins in '+N.dist(t.at-r.along)+'. Say “no tolls” and I’ll look for a free way.':'Yes, we’re on a toll road now.'}
var api={say:say,first:first,longer:longer,tell:tell,W:W};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
root.TreadTolls=api;api.spots=[];if(root.TREAD_CARDS||!root.TreadNav||!document.getElementById('driver'))return;
var N=TreadNav,asked=null,now=null,mic=false,pins=[],drawn=null;
if(navigator.permissions&&navigator.permissions.query)navigator.permissions.query({name:'microphone'}).then(function(p){var f=function(){mic=p.state==='granted'};p.onchange=f;f()}).catch(function(){});
function lang(){return root.TreadTongue&&TreadTongue.other()||'en'}
api.take=function(){return N.freeLook().then(function(r){if(r.tolls&&r.tolls.length)throw 0;return N.freeWay()}).then(function(ok){if(!ok)throw 0;asked=N.goal();return words(lang()).done},function(){return words(lang()).fail}).catch(function(){return words(lang()).fail})};
function answer(yes){if(!yes)return words(lang()).stay;return N.freeWay().then(function(ok){return words(lang())[ok?'done':'fail']})}
function ask(q){
  var l=lang(),T=words(l),t=say(q.min,l),A=root.TreadAI,K=root.TreadTalk,view=document.getElementById('nvstage').classList.contains('road');
  function voice(s){if(l==='en')A.answer(s,function(){});else A.say('info',s,{now:true})}
  if(q.min===null||!K||view||document.getElementById('trae').classList.contains('away'))return voice(t.trim());          // nothing to choose, or the camera is on: he only says it. "No tolls" still works
  t+=T.ask;if(l==='en'&&mic&&K.free()&&A.heard())return K.ask(t,answer);
  K.card(t,answer,[T.yes,T.no]);voice(t)}
function look(){
  var r=N.road(),g=N.goal(),A=root.TreadAI;draw(r);
  if(!r||!r.live||r.off||r.arrived||r.way!=='car'||!g){if(!r)now=null;return}
  if(asked===g)return;if(r.free||r.rt.mine){asked=g;return}
  var t=first(r.rt,r.along);if(!t){now=null;return}
  if(!now||now.g!==g||now.rt!==r.rt){var q=now={g:g,rt:r.rt,at:Date.now(),min:undefined};N.freeLook().then(function(f){var x=N.road();q.min=x&&x.rt===q.rt?longer(q.rt,x.along,f):null},function(){q.min=null});return}
  if(root.TreadHours&&TreadHours.first(g)){now.at=Date.now();return}       // is it open at all? That question comes first
  if(now.min===undefined)return;if(Date.now()-now.at>WAIT){asked=g;return}
  var box=document.getElementById('trae');if(Date.now()-now.at<3400||A.speaking()||!A.idle()||box&&box.classList.contains('open'))return;      // first where we go and when we get there
  asked=g;ask(now)}
/* the toll gates on the map, only on a trip */
function draw(r){
  var G=root.__treadGL,m=G&&G.map,F=root.TreadFamous,rt=r&&r.way==='car'?r.rt:null;if(!m||!root.maplibregl||!F)return;
  if(rt!==drawn){pins.forEach(function(p){p.remove()});pins=[];drawn=rt;api.spots=[];
    (rt&&rt.tolls||[]).slice(0,13).forEach(function(t){var e=document.createElement('div'),b=document.createElement('button'),s=document.createElement('span');e.className='piece sticker toll';b.type='button';b.className='st';b.innerHTML=F.svg('toll');b.setAttribute('aria-label',words(lang()).sign);s.textContent=words(lang()).sign+(t.m>=300?' · '+N.dist(t.m):'');
      b.addEventListener('click',function(v){v.stopPropagation();e.classList.toggle('ask');clearTimeout(e._t);e._t=setTimeout(function(){e.classList.remove('ask')},5000)});e.append(b,s);
      pins.push(new maplibregl.Marker({element:e,anchor:'center',offset:[0,-26]}).setLngLat([t.p[1],t.p[0]]).addTo(m));api.spots.push(t.p)})}
  var up=root.TreadUp?TreadUp.get():0;pins.forEach(function(p){p.setRotation(up)})}
setInterval(function(){if(!document.hidden)look()},987);
})(typeof window!=='undefined'?window:globalThis);
