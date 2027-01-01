/* What TomTom reports on the road ahead (tomtom.py, traffic.js), today on the owner's own phone only: a small piece on the map for a crash, a closed road, roadworks, a broken-down car, water. And when it costs real time, a look for another way: only if that one truly saves something, he asks.
   The other way is checked for its own traffic first. A yes leads around these spots, and every new route of that trip stays away from them. */
(function(root){
'use strict';
var WORTH=5,SAVES=3,ROOM=610,MOST=8,AGAIN=5;                              // minutes late before another way is looked for; minutes it must save; meters before it; pieces on the map; minutes worse until he looks again
var LOOK={crash:'crash',closed:'barrier',works:'cone',lane:'cone',breakdown:'stalled',water:'water'};
var W={
 en:{crash:'Accident',closed:'Road closed',works:'Roadworks',lane:'Lane closed',breakdown:'Broken-down vehicle',water:'Flooding',jam:'There’s another way that saves {m}.',shut:'There’s a way around the closed road. It adds {m}.',same:'There’s a way around the closed road.',ask:'Take it?',yes:'Yes',no:'No',done:'Okay, we go around.',stay:'Okay, we stay on this one.',fail:'I couldn’t get that route.',m:['1 minute','{n} minutes']},
 de:{crash:'Unfall',closed:'Straße gesperrt',works:'Baustelle',lane:'Fahrstreifen gesperrt',breakdown:'Pannenfahrzeug',water:'Überschwemmung',jam:'Ein anderer Weg spart {m}.',shut:'Es gibt einen Weg um die Sperrung. Er dauert {m} länger.',same:'Es gibt einen Weg um die Sperrung.',ask:'Nehmen wir ihn?',yes:'Ja',no:'Nein',done:'Gut, wir fahren außen herum.',stay:'Gut, wir bleiben hier.',fail:'Ich bekomme diese Route gerade nicht.',m:['eine Minute','{n} Minuten']},
 fr:{crash:'Accident',closed:'Route fermée',works:'Travaux',lane:'Voie fermée',breakdown:'Véhicule en panne',water:'Inondation',jam:'Un autre trajet fait gagner {m}.',shut:'On peut contourner la route fermée. Cela ajoute {m}.',same:'On peut contourner la route fermée.',ask:'On le prend ?',yes:'Oui',no:'Non',done:'D’accord, on contourne.',stay:'D’accord, on reste ici.',fail:'Je n’arrive pas à obtenir ce trajet.',m:['1 minute','{n} minutes']},
 es:{crash:'Accidente',closed:'Vía cerrada',works:'Obras',lane:'Carril cerrado',breakdown:'Vehículo averiado',water:'Inundación',jam:'Hay otra ruta que ahorra {m}.',shut:'Hay una ruta que evita el cierre. Añade {m}.',same:'Hay una ruta que evita el cierre.',ask:'¿La tomamos?',yes:'Sí',no:'No',done:'De acuerdo, vamos por ahí.',stay:'De acuerdo, seguimos por aquí.',fail:'No pude obtener esa ruta.',m:['1 minuto','{n} minutos']},
 zh:{crash:'事故',closed:'道路封闭',works:'道路施工',lane:'车道封闭',breakdown:'故障车辆',water:'道路积水',jam:'有另一条路，可以省{m}。',shut:'可以绕开封闭路段，多花{m}。',same:'可以绕开封闭路段。',ask:'走那条吗？',yes:'好',no:'不用',done:'好的，我们绕过去。',stay:'好的，继续走这条。',fail:'现在拿不到那条路线。',m:['1分钟','{n}分钟']}};
function words(l){return W[l]||W.en}
/* what is worth another way: {shut, late, L} or null. Only what still lies far enough ahead to turn off before it */
function trouble(jams,along,late){
  var L=(jams||[]).filter(function(w){return w.t&&!w.mute&&w.at-along>ROOM});var shut=L.some(function(w){return w.what==='closed'}),n=late(L,along);
  return shut||n>=WORTH?{shut:shut,late:n,L:L}:null}
/* the spots to stay away from: the closed stretch, or where the worst jams begin and their middle. Five at most */
function spots(rt,T){
  var out=[],L=T.L.filter(function(w){return T.shut?w.what==='closed':w.min>=1}).sort(function(a,b){return b.min-a.min}).slice(0,T.shut?5:3);
  function at(m){var i=0;while(i<rt.cum.length-2&&rt.cum[i+1]<m)i++;var d=rt.cum[i+1]-rt.cum[i],t=d?Math.max(0,Math.min(1,(m-rt.cum[i])/d)):0,p=rt.pts[i],q=rt.pts[i+1];return[+(p[0]+t*(q[0]-p[0])).toFixed(6),+(p[1]+t*(q[1]-p[1])).toFixed(6)]}
  L.forEach(function(w){out.push(at((w.at+w.end)/2))});if(!T.shut)L.forEach(function(w){if(w.end-w.at>987&&out.length<5)out.push(at(w.at+233))});return out.slice(0,5)}
/* a: minutes left on this road, with its traffic. b: on the other one, with its own. Worth asking? {k, n} */
function verdict(shut,a,b,bShut){if(bShut)return null;if(shut){var n=Math.round(b-a);return{k:n>=1?'shut':'same',n:n}}var s=Math.round(a-b);return s>=SAVES?{k:'jam',n:s}:null}
function say(v,l){var T=words(l);return T[v.k].replace('{m}',T.m[v.n===1?0:1].replace('{n}',v.n))}
var api={trouble:trouble,spots:spots,verdict:verdict,say:say,W:W,LOOK:LOOK};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
root.TreadJams=api;api.spots=[];if(root.TREAD_CARDS||!root.TreadNav||!root.TreadTraffic||!document.getElementById('driver'))return;
var N=TreadNav,T=TreadTraffic,pins=[],drawn=null,tried=null,busy=false,ready=null;
function lang(){return root.TreadTongue&&TreadTongue.other()||'en'}
function left(rt,along,jams){return rt.dur*(1-along/Math.max(1,rt.total))/60+T.late(jams,along)}
function look(){
  var r=N.road(),g=N.goal();draw(r);
  if(!r||!g){tried=ready=null;return}if(!r.live||r.off||r.arrived||r.way!=='car'||!TreadMaps.tomtom(true))return;
  if(!tried||tried.g!==g)tried={g:g,late:0,shut:false};
  if(ready){
    if(ready.rt!==r.rt||Date.now()-ready.t>89000||!trouble(r.jams,r.along,T.late)){ready=null;return}
    if(!TreadTalk.calm()||root.TreadHours&&TreadHours.first(g))return;var q=ready,l=lang(),X=words(l);ready=null;
    TreadTalk.offer(l,say(q.v,l),X.ask,[X.yes,X.no],function(yes){if(!yes)return X.stay;return N.otherWay({around:q.around}).then(function(ok){return X[ok?'done':'fail']})});return}
  if(busy)return;var t=trouble(r.jams,r.along,T.late);if(!t||t.shut&&tried.shut||!t.shut&&t.late<tried.late+(tried.late?AGAIN:0))return;
  tried.late=Math.max(t.late,tried.late,.1);tried.shut=tried.shut||t.shut;busy=true;
  var around=(r.how.around||[]).concat(spots(r.rt,t)).slice(-5),rt=r.rt;
  N.otherLook({around:around}).then(function(o){return T.look(o,5500,0).then(function(J){
    var x=N.road();if(!x||x.rt!==rt)return;var v=verdict(t.shut,left(rt,x.along,x.jams),left(o,0,J),J.some(function(w){return w.what==='closed'}));if(v)ready={v:v,around:around,rt:rt,t:Date.now()}})}).catch(function(){}).then(function(){busy=false})}
function draw(r){
  var G=root.__treadGL,m=G&&G.map,F=root.TreadFamous,L=r&&r.way==='car'&&r.jams||null;if(!m||!root.maplibregl||!F)return;
  if(L!==drawn){pins.forEach(function(p){p.remove()});pins=[];drawn=L;api.spots=[];var X=words(lang());
    (L||[]).filter(function(w){return w.t&&(LOOK[w.what]||w.works)}).slice(0,MOST).forEach(function(w){var i=0;while(i<r.rt.cum.length-1&&r.rt.cum[i]<w.at)i++;var k=LOOK[w.what]?w.what:'works',p=r.rt.pts[i];pins.push(F.mark(m,LOOK[k],p,X[k]));api.spots.push(p)})}
  var up=root.TreadUp?TreadUp.get():0;pins.forEach(function(p){p.setRotation(up)})}
setInterval(function(){if(!document.hidden)look()},987);
})(typeof window!=='undefined'?window:globalThis);
