/* Live traffic for the road ahead. Everywhere TomTom knows it (tomtom.py, entries with t): the phone names the squares of map ahead. And German motorways (autobahn.py). The phone sends only the names of the motorways on its route and works out here what lies ahead of it.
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
  var q={road:w.road||'',what:w.what,id:w.id,n:w.n||0,at:Math.min.apply(null,on),end:Math.max.apply(null,on),min:w.min||0};if(w.t){q.t=1;q.min*=on.length/w.line.length;if(w.works)q.works=1;if(w.what==='works'||w.what==='lane')q.mute=1}return q}
/* red or amber: a jam that costs a minute or more for each kilometer is a bad one. Closed roads and accidents are red too */
function red(w){var m=0,i;if(w.what!=='jam'&&w.what!=='drivers')return!/breakdown|one/.test(w.what);for(i=1;i<w.line.length;i++)m+=km(w.line[i-1],w.line[i]);return w.min>=Math.max(.3,m/1000)}
/* the line of the route between these two points */
function cut(rt,a,b){function at(x){var i=0;while(i<rt.cum.length-2&&rt.cum[i+1]<x)i++;var d=rt.cum[i+1]-rt.cum[i],t=d?Math.max(0,Math.min(1,(x-rt.cum[i])/d)):0,p=rt.pts[i],q=rt.pts[i+1];return[p[1]+t*(q[1]-p[1]),p[0]+t*(q[0]-p[0])]}
  return[at(a)].concat(rt.pts.filter(function(p,i){return rt.cum[i]>a&&rt.cum[i]<b}).map(function(p){return[p[1],p[0]]}),[at(b)])}
/* the same jam is often reported twice: overlapping ones count once, with the longer delay */
function sort(rt,list){
  var P=list.map(function(w){var q=place(rt,w);if(q)q.red=red(w);if(q&&w.small)q.small=1;return q}).filter(Boolean).sort(function(a,b){return a.at-b.at}),L=P.filter(function(w){return!w.small}),out=[];
  if(L.some(function(w){return w.t}))L=L.filter(function(w){return w.t||w.road&&w.what!=='jam'||!w.road&&!L.some(function(x){return x.t&&x.what==='jam'&&x.at<w.end&&x.end>w.at})});      // the same jam from two sides: TomTom measured it
  L.forEach(function(w){var o=out.filter(function(x){return x.what===w.what&&x.road===w.road&&!x.t===!w.t&&w.at<=x.end+500})[0];
    if(o){var next=w.t||!w.road&&w.at>o.end-144;if(w.works)o.works=1;o.min=next?o.min+w.min:Math.max(o.min,w.min);o.end=Math.max(o.end,w.end);o.n=Math.max(o.n,w.n)}else out.push(w)});   // drivers tell it a kilometer at a time: one after the other adds up
  out=out.filter(function(w){return w.road||w.min>=2||w.t&&w.what!=='jam'});return Object.defineProperty(out,'paint',{value:P.filter(function(w){return!w.mute})})}      // paint: every slow piece by itself, also those too small to talk about
function late(L,a){return(L||[]).reduce(function(s,w){return s+(w.end<=a||w.what==='one'?0:w.min*(a<=w.at?1:(w.end-a)/Math.max(1,w.end-w.at)))},0)}   // minutes still in front of us
var RANK={wrongway:0,closed:1,crash:2,water:2,people:3,object:4,jam:5,drivers:5,breakdown:6,one:7};
function next(L,a){var F=(L||[]).filter(function(w){return w.end>a&&!w.mute});return F.filter(function(w){return RANK[w.what]<2})[0]||F.filter(function(w){return w.what==='jam'||w.what==='drivers'})[0]||F.filter(function(w){return w.what!=='one'})[0]||F[0]||null}
/* one sentence. d = meters until it begins, 0 = we are in it */
var W={
  en:{drivers:'Other drivers report traffic{d}. It adds about {m}.',one:'A driver was slowed down{d}, by about {m}.',jam:'Traffic on the {r}{d}. It adds about {m}.',wrongway:'Careful. A wrong-way driver is reported on the {r}{d}. Keep right and do not pass anyone.',closed:'The {r} is reported closed{d}.',crash:'An accident is reported on the {r}{d}.',people:'People or animals are reported on the {r}{d}.',object:'Something is reported lying on the {r}{d}.',breakdown:'A broken-down vehicle is reported on the {r}{d}.',d:', {x} ahead',m:['1 minute','{n} minutes']},
  de:{drivers:'Andere Fahrer melden Stau{d}. Das kostet etwa {m}.',one:'Ein Fahrer vor uns kam{d} nur langsam voran, etwa {m} Verzögerung.',jam:'Stau auf der {r}{d}. Das kostet etwa {m}.',wrongway:'Vorsicht. Auf der {r}{d} wird ein Falschfahrer gemeldet. Rechts fahren und nicht überholen.',closed:'Die {r} ist{d} als gesperrt gemeldet.',crash:'Auf der {r}{d} wird ein Unfall gemeldet.',people:'Auf der {r}{d} werden Personen oder Tiere gemeldet.',object:'Auf der {r}{d} werden Gegenstände gemeldet.',breakdown:'Auf der {r}{d} wird ein Pannenfahrzeug gemeldet.',d:' in {x}',m:['eine Minute','{n} Minuten']},
  fr:{drivers:'Des conducteurs signalent un bouchon{d}. Il ajoute environ {m}.',one:'Un conducteur a été ralenti{d}, d’environ {m}.',jam:'Bouchon sur l’{r}{d}. Il ajoute environ {m}.',wrongway:'Attention. Un véhicule à contresens est signalé sur l’{r}{d}. Restez à droite et ne doublez pas.',closed:'L’{r} est signalée fermée{d}.',crash:'Un accident est signalé sur l’{r}{d}.',people:'Des personnes ou des animaux sont signalés sur l’{r}{d}.',object:'Un objet est signalé sur l’{r}{d}.',breakdown:'Un véhicule en panne est signalé sur l’{r}{d}.',d:' dans {x}',m:['1 minute','{n} minutes']},
  es:{drivers:'Otros conductores avisan de tráfico lento{d}. Añade unos {m}.',one:'Un conductor avanzó despacio{d}, unos {m} de retraso.',jam:'Tráfico lento en la {r}{d}. Añade unos {m}.',wrongway:'Cuidado. Se informa de un conductor en sentido contrario en la {r}{d}. Manténgase a la derecha y no adelante.',closed:'La {r} aparece cerrada{d}.',crash:'Se informa de un accidente en la {r}{d}.',people:'Se informa de personas o animales en la {r}{d}.',object:'Se informa de un objeto en la {r}{d}.',breakdown:'Se informa de un vehículo averiado en la {r}{d}.',d:' a {x}',m:['1 minuto','{n} minutos']},
  zh:{drivers:'{d}其他司机报告拥堵，大约多花{m}。',one:'{d}有一位司机行驶缓慢，大约慢了{m}。',jam:'{d}{r}高速拥堵，大约多花{m}。',wrongway:'小心，{d}{r}高速有车辆逆行。请靠右行驶，不要超车。',closed:'{d}{r}高速显示封闭。',crash:'{d}{r}高速有事故。',people:'{d}{r}高速上有人或动物。',object:'{d}{r}高速上有障碍物。',breakdown:'{d}{r}高速有故障车辆。',d:'前方{x}，',m:['1分钟','{n}分钟']}};
/* from TomTom: every kind of road, and sometimes without a name. o = on which one */
var X={
  en:{jam:'Traffic{o}{d}. It adds about {m}.',closed:'The road is reported closed{o}{d}.',crash:'An accident is reported{o}{d}.',breakdown:'A broken-down vehicle is reported{o}{d}.',water:'Flooding is reported{o}{d}.',o:' on {r}'},
  de:{jam:'Stau{o}{d}. Das kostet etwa {m}.',closed:'Die Straße ist{o}{d} als gesperrt gemeldet.',crash:'Unfall{o}{d} gemeldet.',breakdown:'Pannenfahrzeug{o}{d} gemeldet.',water:'Überschwemmung{o}{d} gemeldet.',o:' auf {r}'},
  fr:{jam:'Bouchon{o}{d}. Il ajoute environ {m}.',closed:'Route signalée fermée{o}{d}.',crash:'Accident signalé{o}{d}.',breakdown:'Véhicule en panne signalé{o}{d}.',water:'Inondation signalée{o}{d}.',o:' sur {r}'},
  es:{jam:'Tráfico lento{o}{d}. Añade unos {m}.',closed:'Se informa de vía cerrada{o}{d}.',crash:'Se informa de un accidente{o}{d}.',breakdown:'Se informa de un vehículo averiado{o}{d}.',water:'Se informa de una inundación{o}{d}.',o:' en {r}'},
  zh:{jam:'{d}{o}拥堵，大约多花{m}。',closed:'{d}{o}显示封闭。',crash:'{d}{o}有事故。',breakdown:'{d}{o}有故障车辆。',water:'{d}{o}有积水。',o:'{r}'}};
function say(w,d,l,far){var T=W[l]||W.en,n=Math.max(1,Math.round(w.min));
  if(w.t){var x=X[l]||X.en;return(x[w.what]||x.jam).replace('{o}',function(){return w.road?x.o.replace('{r}',function(){return w.road}):''}).replace('{d}',d>89?T.d.replace('{x}',far):'').replace('{m}',T.m[n===1?0:1].replace('{n}',n))}
  return T[w.what].replace('{r}',(w.road||'').replace(/^A/,'A ')).replace('{d}',d>89?T.d.replace('{x}',far):'').replace('{m}',T.m[n===1?0:1].replace('{n}',n))}
/* the line on the trip card */
function brief(w,d,far){var n={drivers:'+'+Math.max(1,Math.round(w.min))+' min traffic',one:'A driver was slowed, '+Math.max(1,Math.round(w.min))+' min',jam:'+'+Math.max(1,Math.round(w.min))+' min traffic',wrongway:'Wrong-way driver',closed:'Reported closed',crash:'Accident',people:'People on the road',object:'Object on the road',breakdown:'Broken-down vehicle',water:'Flooding'}[w.what];
  return n+(w.road?' · '+w.road+(d>89?' in '+far:''):d>89?' · in '+far:'')}
/* the squares of map still ahead, 8 km each, in order: that is all the server hears */
function cells(rt,from,most){
  var out=[],seen={},N=4096,i,k;function one(p){var s=Math.sin(p[0]*Math.PI/180),c='12/'+Math.floor((p[1]+180)/360*N)+'/'+Math.floor((.5-Math.log((1+s)/(1-s))/(4*Math.PI))*N);if(!seen[c]){seen[c]=1;out.push(c)}}
  for(i=0;i<rt.pts.length-1&&out.length<most;i++){if(rt.cum[i+1]<from)continue;var a=rt.pts[i],b=rt.pts[i+1],L=rt.cum[i+1]-rt.cum[i],n=Math.max(1,Math.ceil(L/987)),k0=Math.max(0,Math.floor((from-rt.cum[i])/Math.max(1,L)*n));for(k=k0;k<=n&&out.length<most;k++)one([a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n])}
  return out}
var api={red:red,cut:cut,cells:cells,along:along,place:place,sort:sort,late:late,next:next,say:say,brief:brief,EVERY:EVERY,SOON:SOON,
  look:function(rt,wait,from,plan){                                       // plan: nobody drives yet, he only asks (know.js). What the road authority says and what other drivers say. One of them silent: the other still counts. Both: what we knew stays
    var M=root.TreadMaps,none=0,t=new Promise(function(f){setTimeout(function(){f(null)},wait||8000)}),part=function(p){return Promise.race([p.catch(function(){return null}),t]).then(function(L){if(!L)none++;return L||[]})},
        A=rt.roads&&rt.roads.length?part(M.traffic(rt.roads)):Promise.resolve([]),B=root.TreadDrivers?part(M.drivers(root.TreadDrivers.tiles(rt,from))):Promise.resolve([]),C=M.tomtom(!plan)?part(M.jams(cells(rt,from||0,21),!plan)):Promise.resolve([]);
    return Promise.all([A,B,C]).then(function(L){var all=L[0].concat(L[1],L[2]);if(none&&!all.length)throw 0;return sort(rt,all)})}};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
root.TreadTraffic=api;
})(typeof window!=='undefined'?window:globalThis);
