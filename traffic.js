/* Live traffic for the road ahead. Today: German motorways (autobahn.py). The phone sends only the names of the motorways on its route and works out here what lies ahead of it.
   Silence means "nothing reported", never "the road is clear", and Trae never says otherwise. */
(function(root){
'use strict';
var NEAR=44,EVERY=180000,SOON=2000;                                   // meters between our line and theirs; a fresh look every 3 minutes; and once more this close to it
function km(a,b){var r=Math.PI/180;return 6371000*Math.hypot((b[0]-a[0])*r,(b[1]-a[1])*r*Math.cos(a[0]*r))}
/* how far along the route a point lies, or null when it is not on it */
function along(rt,p){
  var best=1e9,at=0,k=Math.cos(p[0]*Math.PI/180)*111195,P=rt.pts;
  for(var i=0;i<P.length-1;i++){
    var ax=(P[i][1]-p[1])*k,ay=(P[i][0]-p[0])*111195,bx=(P[i+1][1]-p[1])*k,by=(P[i+1][0]-p[0])*111195,dx=bx-ax,dy=by-ay,q=dx*dx+dy*dy,t=q?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/q)):0,d=Math.hypot(ax+t*dx,ay+t*dy);
    if(d<best){best=d;at=rt.cum[i]+t*(rt.cum[i+1]-rt.cum[i])}}
  return best<=NEAR?at:null}
/* where a report lies on the route. It must run our way: the other side of the motorway is 30 meters off and none of our business */
function place(rt,w){
  var on=[],fwd=0,back=0;w.line.forEach(function(p){var a=along(rt,p);if(a!=null)on.push(a)});
  if(on.length<2||on.length<w.line.length*.21)return null;
  for(var i=1;i<on.length;i++){if(on[i]>on[i-1]+1)fwd++;else if(on[i]<on[i-1]-1)back++}
  if(!fwd||back>=fwd*.34)return null;
  return{road:w.road,what:w.what,id:w.id,at:Math.min.apply(null,on),end:Math.max.apply(null,on),min:w.min||0}}
/* the same jam is often reported twice: overlapping ones count once, with the longer delay */
function sort(rt,list){
  var L=list.map(function(w){return place(rt,w)}).filter(Boolean).sort(function(a,b){return a.at-b.at}),out=[];
  L.forEach(function(w){var o=out.filter(function(x){return x.what===w.what&&x.road===w.road&&w.at<=x.end+500})[0];
    if(o){o.end=Math.max(o.end,w.end);o.min=Math.max(o.min,w.min)}else out.push(w)});
  return out}
function late(L,a){return(L||[]).reduce(function(s,w){return s+(w.end<=a?0:w.min*(a<=w.at?1:(w.end-a)/Math.max(1,w.end-w.at)))},0)}   // minutes still in front of us
var RANK={wrongway:0,closed:1,crash:2,people:3,object:4,jam:5,breakdown:6};
function next(L,a){var F=(L||[]).filter(function(w){return w.end>a});return F.filter(function(w){return RANK[w.what]<2})[0]||F.filter(function(w){return w.what==='jam'})[0]||F[0]||null}
/* one sentence. d = meters until it begins, 0 = we are in it */
var W={
  en:{jam:'Traffic on the {r}{d}. It adds about {m}.',wrongway:'Careful. A wrong-way driver is reported on the {r}{d}. Keep right and do not pass anyone.',closed:'The {r} is reported closed{d}.',crash:'An accident is reported on the {r}{d}.',people:'People or animals are reported on the {r}{d}.',object:'Something is reported lying on the {r}{d}.',breakdown:'A broken-down vehicle is reported on the {r}{d}.',d:', {x} ahead',m:['1 minute','{n} minutes']},
  de:{jam:'Stau auf der {r}{d}. Das kostet etwa {m}.',wrongway:'Vorsicht. Auf der {r}{d} wird ein Falschfahrer gemeldet. Rechts fahren und nicht überholen.',closed:'Die {r} ist{d} als gesperrt gemeldet.',crash:'Auf der {r}{d} wird ein Unfall gemeldet.',people:'Auf der {r}{d} werden Personen oder Tiere gemeldet.',object:'Auf der {r}{d} werden Gegenstände gemeldet.',breakdown:'Auf der {r}{d} wird ein Pannenfahrzeug gemeldet.',d:' in {x}',m:['eine Minute','{n} Minuten']},
  fr:{jam:'Bouchon sur l’{r}{d}. Il ajoute environ {m}.',wrongway:'Attention. Un véhicule à contresens est signalé sur l’{r}{d}. Restez à droite et ne doublez pas.',closed:'L’{r} est signalée fermée{d}.',crash:'Un accident est signalé sur l’{r}{d}.',people:'Des personnes ou des animaux sont signalés sur l’{r}{d}.',object:'Un objet est signalé sur l’{r}{d}.',breakdown:'Un véhicule en panne est signalé sur l’{r}{d}.',d:' dans {x}',m:['1 minute','{n} minutes']},
  es:{jam:'Tráfico lento en la {r}{d}. Añade unos {m}.',wrongway:'Cuidado. Se informa de un conductor en sentido contrario en la {r}{d}. Manténgase a la derecha y no adelante.',closed:'La {r} aparece cerrada{d}.',crash:'Se informa de un accidente en la {r}{d}.',people:'Se informa de personas o animales en la {r}{d}.',object:'Se informa de un objeto en la {r}{d}.',breakdown:'Se informa de un vehículo averiado en la {r}{d}.',d:' a {x}',m:['1 minuto','{n} minutos']},
  zh:{jam:'{d}{r}高速拥堵，大约多花{m}。',wrongway:'小心，{d}{r}高速有车辆逆行。请靠右行驶，不要超车。',closed:'{d}{r}高速显示封闭。',crash:'{d}{r}高速有事故。',people:'{d}{r}高速上有人或动物。',object:'{d}{r}高速上有障碍物。',breakdown:'{d}{r}高速有故障车辆。',d:'前方{x}，',m:['1分钟','{n}分钟']}};
function say(w,d,l,far){var T=W[l]||W.en,n=Math.max(1,Math.round(w.min));
  return T[w.what].replace('{r}',w.road.replace(/^A/,'A ')).replace('{d}',d>89?T.d.replace('{x}',far):'').replace('{m}',T.m[n===1?0:1].replace('{n}',n))}
/* the line on the trip card */
function brief(w,d,far){var n={jam:'+'+Math.max(1,Math.round(w.min))+' min traffic',wrongway:'Wrong-way driver',closed:'Reported closed',crash:'Accident',people:'People on the road',object:'Object on the road',breakdown:'Broken-down vehicle'}[w.what];
  return n+' · '+w.road+(d>89?' in '+far:'')}
var api={along:along,place:place,sort:sort,late:late,next:next,say:say,brief:brief,EVERY:EVERY,SOON:SOON,
  look:function(rt,wait){if(!rt.roads||!rt.roads.length)return Promise.resolve([]);
    return Promise.race([root.TreadMaps.traffic(rt.roads).then(function(L){return sort(rt,L)}),new Promise(function(_,no){setTimeout(no,wait||8000)})])}};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
root.TreadTraffic=api;
})(typeof window!=='undefined'?window:globalThis);
