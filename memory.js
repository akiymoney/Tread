/* Trae remembers the roads you drive. All of it lives on this phone, in its own storage, and goes nowhere. "Forget my roads" under About wipes it.
   YOUR TIMES  every 233 m of a trip: how long it really took against what the route said, by direction, kind of road, and time of the week. The next trip over the same road counts with it, a little more each time.
   YOUR WAY    left the suggested route at the same place three trips in a row? Then your way is the route.
   YOUR HOURS  from the same place, around the same time, to the same goal, on three different days: then Trae asks about it before you do.
   YOUR DOOR   where the car really stood at the end, two of the last three times at the same spot: that is where the next route leads. */
(function(root){
'use strict';
var KEY='tread-memory',PIECE=233,CELLS=8000,TRIPS=233,RAD=Math.PI/180;
function km(a,b){return 6371000*Math.hypot((b[0]-a[0])*RAD,(b[1]-a[1])*RAD*Math.cos(a[0]*RAD))}
function fresh(){return{v:1,c:{},t:{},d:{}}}
/* the week in six parts, because eight on a Tuesday is another road than eight on a Sunday */
function part(now){var d=new Date(now),h=d.getHours(),w=d.getDay();if(w===0||w===6)return h>=8&&h<20?5:4;return h<6||h>=20?0:h<10?1:h<15?2:3}
function night(now){var h=new Date(now).getHours();return h<6||h>=20}
function day(now){return Math.floor(now/864e5)}
function at(rt,s){var lo=0,hi=rt.cum.length-2;while(lo<hi){var m=(lo+hi+1)>>1;if(rt.cum[m]<=s)lo=m;else hi=m-1}var d=rt.cum[lo+1]-rt.cum[lo],u=d?Math.max(0,Math.min(1,(s-rt.cum[lo])/d)):0,p=rt.pts[lo],q=rt.pts[lo+1];return[p[0]+(q[0]-p[0])*u,p[1]+(q[1]-p[1])*u]}
/* this piece of road, driven this way. A freeway and the street next to it are two roads: the speed tells them apart */
function cell(rt,a,b,due){var p=at(rt,a),q=at(rt,b),m=at(rt,(a+b)/2),w=Math.atan2((q[1]-p[1])*Math.cos(p[0]*RAD),q[0]-p[0])/RAD;return Math.round(m[0]*500)+','+Math.round(m[1]*500)+','+((Math.round(w/45)+8)%8)+((b-a)/Math.max(1,due)>21?'f':'s')}
/* one piece driven: ratio = real time / expected time. A cell: [day, for each of the six parts: 0 or [drives, ratio, trip]] */
function learn(M,key,ratio,pt,trip,now){
  if(!(ratio>0))return;ratio=Math.max(.5,Math.min(8,ratio));var c=M.c[key]=M.c[key]||[0,0,0,0,0,0,0],x=c[pt+1];c[0]=day(now);
  if(!x)c[pt+1]=[1,+ratio.toFixed(2),trip];
  else if(x[2]===trip)x[1]=+((x[1]+ratio)/2).toFixed(2);
  else{x[0]=Math.min(99,x[0]+1);x[1]=+(x[1]+(ratio-x[1])/Math.min(x[0],8)).toFixed(2);x[2]=trip}}
/* what the memory says about a whole route: seconds to add (or take off) from every point on, how much of it we know, and where it usually crawls */
function recall(M,rt,should,now){
  var pt=part(now),S=[],sum=0,known=0,all=0,least=99,slow=null,run=null;
  for(var a=0;a<rt.total-1;a+=PIECE){var b=Math.min(rt.total,a+PIECE);if(b-a<34)break;var due=should(rt,a,b),x=look(M,rt,a,b,due,pt),n=x?x[0]:0,add=x?due*(x[1]-1)*n/(n+1):0;all+=due;if(x){known+=due;least=Math.min(least,n)}sum+=add;S.push([a,add,b]);
    if(x&&n>=3&&x[1]>=1.8){run=run||{at:a,lost:0};run.end=b;run.lost+=due*(x[1]-1)}else if(run&&a-run.end>PIECE){if(!slow&&run.lost>=180)slow=run;run=null}}
  if(run&&!slow&&run.lost>=180)slow=run;
  return{S:S,sum:sum,known:all?known/all:0,drives:known?least:0,slow:slow}}
function late(m,along){if(!m)return 0;var s=0;for(var i=0;i<m.S.length;i++){var p=m.S[i];if(p[2]<=along)continue;s+=p[0]>=along?p[1]:p[1]*(p[2]-along)/(p[2]-p[0])}return s}
/* a jam that is reported now and the slowness we know from before are mostly the same minutes: they count once */
function both(jam,mem){return jam>0&&mem>0?Math.max(jam,mem):jam+mem}
function sure(m){return !!m&&m.known>=.6&&m.drives>=2}
/* cuts the drive at every 233 m of the route, always at the same places, so tomorrow's pieces are today's. A look per second; gives back the pieces just finished. Parked for 13 minutes, or no position for a while: that piece says nothing */
function step(p,rt,along,now){var done=[];
  if(!p||p.rt!==rt||along<p.last-55||now-p.seen>21000)return{p:{rt:rt,last:along,seen:now,t:null,move:now,at:along,wait:0},done:done};
  if(along-p.at>=13){p.at=along;p.move=now}else p.wait=Math.max(p.wait,now-p.move);
  for(var k=Math.floor(p.last/PIECE)+1;k*PIECE<=along;k++){var s=k*PIECE,t=p.seen+(now-p.seen)*(s-p.last)/Math.max(.1,along-p.last);if(p.t!==null&&p.wait<780000)done.push({a:s-PIECE,b:s,sec:(t-p.t)/1000});p.t=t;p.wait=0}
  if(along>p.last)p.last=along;p.seen=now;return{p:p,done:done}}
function look(M,rt,a,b,due,pt){for(var i=0,o=[0,-55,55,-110,110];i<o.length;i++){var c=M.c[cell(rt,Math.max(0,a+o[i]),Math.min(rt.total,b+o[i]),due)];if(c&&c[pt+1])return c[pt+1]}return 0}
function where(p,n){return Math.round(p[0]*n)+','+Math.round(p[1]*n)}
function trip(a,b){return where(a,89)+'>'+where(b,500)}
/* where the drive left the route it was given: the middle of the longest stretch away from it, or null */
function apart(trace,rt){var best=null,run=null;function off(p){var k=Math.cos(p[0]*RAD)*111195,P=rt.pts,b=1e9;for(var i=0;i<P.length-1;i++){var ax=(P[i][1]-p[1])*k,ay=(P[i][0]-p[0])*111195,bx=(P[i+1][1]-p[1])*k,by=(P[i+1][0]-p[0])*111195,dx=bx-ax,dy=by-ay,q=dx*dx+dy*dy,t=q?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/q)):0;b=Math.min(b,Math.hypot(ax+t*dx,ay+t*dy));if(b<144)return false}return true}
  trace.forEach(function(p,i){if(off(p)){run=run||{a:i,len:0};if(i>run.a)run.len+=km(trace[i-1],p);run.b=i}else{if(run&&(!best||run.len>best.len))best=run;run=null}});if(run&&(!best||run.len>best.len))best=run;
  return best&&best.len>=610?trace[Math.round((best.a+best.b)/2)]:null}
/* the end of a trip. way = null (drove what was shown) or the point his own way goes through and how long it was */
function finish(M,k,sec,way,now){var t=M.t[k]=M.t[k]||{w:[]};t.d=day(now);t.n=(t.n||0)+1;t.w=t.w.concat([way]).slice(-3)}
/* the same way every time: past the same place, and about as long. Three different detours are three detours, not a habit */
var SAME=987;
function alike(p,q){return km(p,q)<=SAME&&(!(p[2]&&q[2])||Math.abs(p[2]-q[2])<=.13*Math.max(p[2],q[2]))}
function way(M,a,b){var t=M.t[trip(a,b)],w=t&&t.w;return w&&w.length===3&&w.every(Boolean)&&alike(w[0],w[1])&&alike(w[1],w[2])&&alike(w[0],w[2])?w[2]:null}
function park(M,b,p){var d=km(b,p);if(d>610)return;var k=where(b,2000);M.d[k]=(M.d[k]||[]).concat([[+p[0].toFixed(5),+p[1].toFixed(5)]]).slice(-3)}
function door(M,b){var L=(M.d[where(b,2000)]||[]).slice().reverse();for(var i=0;i<L.length;i++)for(var k=i+1;k<L.length;k++)if(km(L[i],L[k])<=55){var p=[(L[i][0]+L[k][0])/2,(L[i][1]+L[k][1])/2];return km(p,b)>=34?p:null}return null}
/* where do you usually go from here, at this hour? L: [day, minutes since midnight, weekend, from lat, lon, to lat, lon, name]. One clear answer or null */
function clockOf(now){var d=new Date(now);return[day(now-d.getTimezoneOffset()*6e4),d.getHours()*60+d.getMinutes(),d.getDay()%6===0?1:0]}
function went(M,a,b,name,now){var c=clockOf(now);M.h=(M.h||[]).concat([[c[0],c[1],c[2],+a[0].toFixed(3),+a[1].toFixed(3),+b[0].toFixed(5),+b[1].toFixed(5),String(name||'').slice(0,89)]]).slice(-144)}
function usual(M,pos,now){
  var c=clockOf(now),G=[],all=0;(M.h||[]).forEach(function(x){var d=Math.abs(x[1]-c[1]);if(c[0]-x[0]>34||x[2]!==c[2]||Math.min(d,1440-d)>55||km([x[3],x[4]],pos)>610||km([x[5],x[6]],pos)<=610)return;all++;
    var g=G.filter(function(q){return km(q.p,[x[5],x[6]])<=233})[0];if(!g){g={p:[x[5],x[6]],days:{},n:0};G.push(g)}g.days[x[0]]=1;g.n++;g.p=[x[5],x[6]];g.name=x[7]});
  var best=G.sort(function(a,b){return b.n-a.n})[0];return best&&Object.keys(best.days).length>=3&&best.n>=.6*all&&best.name?{lat:best.p[0],lon:best.p[1],label:best.name}:null}
function trim(M){var k=Object.keys(M.c);if(k.length>CELLS)k.sort(function(a,b){return M.c[a][0]-M.c[b][0]}).slice(0,k.length-CELLS+610).forEach(function(x){delete M.c[x]});k=Object.keys(M.t);if(k.length>TRIPS)k.sort(function(a,b){return M.t[a].d-M.t[b].d}).slice(0,k.length-TRIPS+21).forEach(function(x){delete M.t[x]});k=Object.keys(M.d);if(k.length>TRIPS)k.slice(0,k.length-TRIPS+21).forEach(function(x){delete M.d[x]});return M}
var api={went:went,usual:usual,part:part,night:night,cell:cell,learn:learn,recall:recall,late:late,both:both,sure:sure,trip:trip,apart:apart,finish:finish,way:way,park:park,door:door,trim:trim,step:step,fresh:fresh,at:at,PIECE:PIECE};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
if(root.TREAD_CARDS||!root.TreadNav||!root.TreadDrivers)return;

var M=null,dirty=false,wrote=0,over=null,T=null,p=null,N=TreadNav;
function read(){if(M)return M;try{var j=JSON.parse(localStorage.getItem(KEY)||'null');M=j&&j.v===1&&j.c&&j.t&&j.d?j:fresh()}catch(e){M=fresh()}return M}
function write(){if(!dirty)return;dirty=false;wrote=Date.now();try{localStorage.setItem(KEY,JSON.stringify(trim(read())))}catch(e){M.c={};try{localStorage.setItem(KEY,JSON.stringify(M))}catch(x){}}}
root.TreadMemory={night:function(){return night(Date.now())},both:both,sure:sure,
  of:function(rt){if(!rt.mem){try{rt.mem=recall(read(),rt,TreadDrivers.should,Date.now())}catch(e){rt.mem={S:[],sum:0,known:0,drives:0,slow:null}}}return rt.mem},
  late:function(rt,along){return late(this.of(rt),along)},
  door:function(b){var d=door(read(),[b.lat,b.lon]);return d?Object.assign({},b,{lat:d[0],lon:d[1]}):b},
  way:function(a,b){return way(read(),[a.lat,a.lon],[b.lat,b.lon])},
  usual:function(){var g=N.gps();return g.pos&&Date.now()-g.ts<30000?usual(read(),g.pos,Date.now()):null},
  forget:function(){M=fresh();dirty=false;T=p=null;try{localStorage.removeItem(KEY)}catch(e){}}};
/* the car stands near the goal: this may be the door. The last such place counts, once the trip is over */
function close(){if(T&&T.stood&&T.done){park(read(),T.b,T.stood);dirty=true}T=null;p=null;write()}
function tick(){
  var r=N.road(),g=N.gps(),b=N.goal&&N.goal(),now=Date.now();
  if(!r||r.way!=='car'||!b){if(T)close();return}
  if(T&&(T.b[0]!==b.lat||T.b[1]!==b.lon))close();
  if(!g.pos||now-g.ts>5000||(g.acc||0)>55||over===r.rt)return;
  if(T&&T.done&&km(g.pos,T.b)>610){over=r.rt;close();return}                 // long gone from there
  if(!T)T={b:[b.lat,b.lon],a:g.pos.slice(),rt:r.rt,id:now,line:[g.pos.slice()],len:0,pos:g.pos.slice(),still:now};
  var moved=km(T.pos,g.pos);if(moved>=21){T.pos=g.pos.slice();T.still=now}
  if(now-T.still>21000&&km(g.pos,T.b)<=610&&km(g.pos,T.a)>610){T.stood=g.pos.slice();if(km(g.pos,T.b)<=233)T.done=true}
  var last=T.line[T.line.length-1],d=km(last,g.pos);if(d>=144&&T.line.length<2584){T.line.push(g.pos.slice());T.len+=d}
  if(r.arrived){T.done=true;if(!T.told&&T.len>987){T.told=true;went(read(),T.a,T.b,b.label,T.id);var v=apart(T.line,T.rt),old=way(read(),T.a,T.b);finish(M,trip(T.a,T.b),0,v?[+v[0].toFixed(5),+v[1].toFixed(5),Math.round(T.len)]:T.rt.mine&&old||null,now);dirty=true;write()}return}
  if(!r.live||r.off){p=null;return}
  var got=step(p,r.rt,r.along,now);p=got.p;
  got.done.forEach(function(d){var due=TreadDrivers.should(r.rt,d.a,d.b);if(due>0){learn(read(),cell(r.rt,d.a,d.b,due),d.sec/due,part(now),T.id%1e6,now);dirty=true}});if(dirty&&now-wrote>89000)write()}
setInterval(tick,1000);
document.addEventListener('visibilitychange',function(){if(document.hidden){if(T&&T.stood&&T.done){park(read(),T.b,T.stood);T.stood=null;dirty=true}write()}});
var fb=document.getElementById('nvforget');if(fb)fb.onclick=function(){if(fb.dataset.sure){root.TreadMemory.forget();fb.textContent='Forgotten';delete fb.dataset.sure}else{fb.dataset.sure=1;fb.textContent='Tap again to forget';setTimeout(function(){if(fb.dataset.sure){delete fb.dataset.sure;fb.textContent='Forget my roads'}},5000)}};
})(typeof window!=='undefined'?window:globalThis);
