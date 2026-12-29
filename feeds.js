/* What Trae could know (feeds/ on the server): dangerous weather, late airports, the low sun, and whatever file is added there next. Nothing here needs to change for a new feed.
   He speaks only when it changes the drive. Nothing found, or no answer: silence, and never "all clear".
   The phone sends squares of map, never the route. Where the sun stands and which way the road runs is worked out here. */
(function(root){
'use strict';
var EVERY=170000,SOON=2000,RAD=Math.PI/180;
function km(a,b){return 6371000*Math.hypot((b[0]-a[0])*RAD,(b[1]-a[1])*RAD*Math.cos(a[0]*RAD))}
/* where the sun stands: height and compass direction in degrees. Good to a fifth of a degree, everywhere on earth */
function sun(t,lat,lon){
  var d=t/864e5-10957.5,g=(357.529+.98560028*d)*RAD,q=280.459+.98564736*d,L=(q+1.915*Math.sin(g)+.02*Math.sin(2*g))*RAD,e=(23.439-.00000036*d)*RAD,
      dec=Math.asin(Math.sin(e)*Math.sin(L)),ra=Math.atan2(Math.cos(e)*Math.sin(L),Math.cos(L)),h=((18.697374558+24.06570982441908*d)*15+lon)*RAD-ra,la=lat*RAD,
      alt=Math.asin(Math.sin(la)*Math.sin(dec)+Math.cos(la)*Math.cos(dec)*Math.cos(h)),az=Math.atan2(-Math.sin(h),Math.tan(dec)*Math.cos(la)-Math.sin(la)*Math.cos(h));
  return{alt:alt/RAD,az:(az/RAD+360)%360}}
/* the route as a row of short pieces: [meters, lat, lon] */
function walk(rt,from,step,f){for(var i=0;i<rt.pts.length-1;i++){var a=rt.cum[i],b=rt.cum[i+1];if(b<=from||b<=a)continue;var n=Math.ceil((b-a)/step),p=rt.pts[i],q=rt.pts[i+1];
    for(var k=0;k<n;k++){var u=(k+.5)/n,s=a+(b-a)*u;if(s<from)continue;if(f(s,p[0]+(q[0]-p[0])*u,p[1]+(q[1]-p[1])*u,(b-a)/n,p,q)===false)return}}}
/* the first stretch, long enough to matter, where the sun stands low right in front. 34 minutes ahead at most: after that nobody knows the clouds or the hour */
var LOW=1,HIGH=17,FRONT=21,LEAST=55,AHEAD=2040,GAP=21;
function glare(rt,from,now){
  var pace=(rt.busy||rt.dur)/Math.max(1,rt.total),run=null,got=null;if(!(pace>0))return null;
  walk(rt,from,144,function(s,la,lo,len,p,q){
    var t=(s-from)*pace;if(t>AHEAD&&!run)return false;
    var o=sun(now+t*1000,la,lo),way=Math.atan2((q[1]-p[1])*Math.cos(la*RAD),q[0]-p[0])/RAD,off=Math.abs(((o.az-way)%360+540)%360-180),bad=o.alt>=LOW&&o.alt<=HIGH&&off<=FRONT;
    if(bad){if(!run)run={at:s-len/2,sec:0,lat:la,lon:lo};run.end=s+len/2;run.sec+=len*pace;run.last=t}
    else if(run&&t-run.last>GAP){if(run.sec>=LEAST){got=run;return false}run=null}});
  if(!got&&run&&run.sec>=LEAST)got=run;
  return got&&{at:Math.max(from,got.at),end:got.end,n:Math.max(1,Math.round(got.sec/60)),lat:got.lat,lon:got.lon}}
function inside(A,la,lo){var c=false;for(var i=0,j=A.length-1;i<A.length;j=i++){var a=A[i],b=A[j];if((a[0]>la)!==(b[0]>la)&&lo<(b[1]-a[1])*(la-a[0])/(b[0]-a[0])+a[1])c=!c}return c}
var NOT=/\b(blvd|boulevard|rd|road|dr|drive|ave|avenue|st|street|hwy|highway|fwy|freeway|pkwy|parkway|hotel|inn|suites|motel|lodge|parking|rentals?|storage)\b/i;
/* is this where the trip goes? By its place and by its name, so a hotel next to the airport is not the airport */
function called(name,words){var s=String(name||'').split(',')[0];
  return !NOT.test(s)&&words.some(function(w){return new RegExp('(^|[^\\w])'+w.replace(/[^\w ]/g,'\\$&')+'($|[^\\w])',w===w.toUpperCase()?'':'i').test(s)})}
/* where an item lies on the route, or null when it is none of our business */
function place(rt,i,from,dest,now){
  var P={id:i.id,key:i.key||i.id,say:i.say||{},short:i.short,risk:!!i.risk,once:i.once||0,soon:i.soon||0,n:0};
  if(i.at){var e=rt.pts[rt.pts.length-1];if(km(e,i.at)>i.near||!called(dest,i.names||[]))return null;P.at=0;P.end=rt.total;P.there=true;return P}
  if(!i.area)return null;
  var a=null,b=0;walk(rt,from,89,function(s,la,lo,len){if(inside(i.area,la,lo)){if(a===null)a=s-len/2;b=s+len/2}else if(a!==null&&s-b>5000)return false});
  if(a===null||b-a<89)return null;
  P.at=Math.max(from,a);P.end=b;
  if(i.until&&now&&now+(P.at-from)*(rt.busy||rt.dur||0)/Math.max(1,rt.total)*1000>i.until*1000)return null;   // over before we get there
  return P}
/* what is still in front of us, a danger first, then the nearest */
function ahead(L,a){return(L||[]).filter(function(w){return w.end>a}).sort(function(x,y){return(y.risk-x.risk)||x.at-y.at})}
var D={en:', {x} ahead',de:' in {x}',fr:' dans {x}',es:' a {x}',zh:'前方{x}'},M={en:['1 minute','{n} minutes'],de:['eine Minute','{n} Minuten'],fr:['1 minute','{n} minutes'],es:['1 minuto','{n} minutos'],zh:['1分钟','{n}分钟']};
/* one sentence. Nothing when this language is missing: then it is only shown */
function say(w,d,l,far){var t=w.say[l];if(!t)return'';return t.replace('{d}',d>89&&!w.there?D[l].replace('{x}',far):'').replace('{n}',M[l][w.n<=1?0:1].replace('{n}',w.n))}
function brief(w,d,far){return w.short+(d>89&&!w.there?' in '+far:'')}
/* said on another trip not long ago, and still the same: a river can stand high for weeks */
function known(w,now){if(!w.once)return false;try{return now-(JSON.parse(root.localStorage.getItem('tread-news')||'{}')[w.key]||0)<w.once*36e5}catch(e){return false}}
function told(w,now){if(!w.once)return;try{var m=JSON.parse(root.localStorage.getItem('tread-news')||'{}'),o={};Object.keys(m).forEach(function(k){if(now-m[k]<864e5)o[k]=m[k]});o[w.key]=now;root.localStorage.setItem('tread-news',JSON.stringify(o))}catch(e){}}
var api={sun:sun,glare:glare,place:place,called:called,ahead:ahead,say:say,brief:brief,known:known,told:told,EVERY:EVERY,SOON:SOON,
  look:function(rt,from,dest,now){
    var g=glare(rt,from,now),sq=function(v){return(Math.floor(v*10+1e-9)/10).toFixed(1)};
    return root.TreadMaps.feeds(root.TreadDrivers.tiles(rt,from),g?sq(g.lat)+','+sq(g.lon):null).then(function(L){
      return L.map(function(i){return i.id==='sun'?g&&{id:'sun',key:'sun',say:i.say,short:i.short,risk:false,once:0,soon:i.soon,n:g.n,at:g.at,end:g.end}:place(rt,i,from,dest,now)}).filter(Boolean)})}};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
root.TreadFeeds=api;
})(typeof window!=='undefined'?window:globalThis);
