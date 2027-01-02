/* Live traffic on the open map (tomtom.py): slow roads in amber, very slow and closed ones in red, and a small piece for a crash, a closed road, water, a broken-down car or roadworks. Only while no trip is running and the map is close enough to read it.
   The phone names the squares of map on its screen. What leaves the screen is forgotten. */
(function(root){
'use strict';
var NEAR=11,MOST=12,PIECES=5,FRESH=300000,REST=1200,N=4096;               // zoom from which it shows; squares on one screen; pieces at once; ms until a square is asked again; ms the map must stand still first
var ORDER=['closed','crash','water','breakdown','works','lane'];
function square(lat,lon){var s=Math.sin(Math.max(-85,Math.min(85,lat))*Math.PI/180);return[Math.floor((lon+180)/360*N),Math.floor((.5-Math.log((1+s)/(1-s))/(4*Math.PI))*N)]}
/* the squares on the screen, or none when it shows too much */
function screen(b){var a=square(b.n,b.w),z=square(b.s,b.e),out=[],x,y;if((z[0]-a[0]+1)*(z[1]-a[1]+1)>MOST||z[0]<a[0])return[];for(x=a[0];x<=z[0];x++)for(y=a[1];y<=z[1];y++)out.push('12/'+x+'/'+y);return out}
/* the pieces worth a place: what matters most first, and never two of a kind side by side */
function pieces(L,b){var out=[];L.filter(function(w){return ORDER.indexOf(w.what)>=0||w.works}).map(function(w){return{k:ORDER.indexOf(w.what)>=0?w.what:'works',p:w.line[Math.floor(w.line.length/2)]}})
  .filter(function(q){return q.p[0]<b.n&&q.p[0]>b.s&&q.p[1]>b.w&&q.p[1]<b.e}).sort(function(x,y){return ORDER.indexOf(x.k)-ORDER.indexOf(y.k)})
  .forEach(function(q){var near=(b.n-b.s)/8;if(out.length<PIECES&&!out.some(function(o){return Math.abs(o.p[0]-q.p[0])<near&&Math.abs(o.p[1]-q.p[1])<near}))out.push(q)});return out}
function lines(L){return{type:'FeatureCollection',features:L.filter(function(w){return w.what==='jam'||w.what==='closed'}).map(function(w){return{type:'Feature',properties:{red:root.TreadTraffic.red(w)},geometry:{type:'LineString',coordinates:w.line.map(function(p){return[p[1],p[0]]})}}})}}
var api={screen:screen,pieces:pieces,lines:lines,spots:[]};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
root.TreadOpen=api;if(root.TREAD_CARDS||!root.TreadNav||!root.TreadMaps||!root.TreadJams||!document.getElementById('driver'))return;
var has={},asked=0,pins=[],shown='',moved=0,view='',ID='live-traffic';   // has: square -> {t, L}, only what is on the screen
function bounds(m){var b=m.getBounds();return{n:b.getNorth(),s:b.getSouth(),w:b.getWest(),e:b.getEast()}}
function clear(m){if(!shown)return;shown='';pins.forEach(function(p){p.remove()});pins=[];api.spots=[];if(m.getLayer(ID))m.removeLayer(ID);if(m.getSource(ID))m.removeSource(ID)}
function draw(m,b,C){
  var L=[],l=root.TreadTongue&&TreadTongue.other()||'en',X=TreadJams.W[l]||TreadJams.W.en;C.forEach(function(c){if(has[c])L=L.concat(has[c].L)});
  var P=pieces(L,b),key=JSON.stringify([C.map(function(c){return has[c]?has[c].t:0}),P,l]);if(key===shown)return;
  var src=m.getSource(ID);if(src)src.setData(lines(L));else{m.addSource(ID,{type:'geojson',data:lines(L)});var under=m.getStyle().layers.filter(function(y){return y.type==='symbol'})[0];
    m.addLayer({id:ID,type:'line',source:ID,paint:{'line-color':['case',['get','red'],'#e5484d','#ffb25a'],'line-width':['interpolate',['linear'],['zoom'],11,3,17,8],'line-opacity':.89},layout:{'line-cap':'round','line-join':'round'}},under&&under.id)}
  pins.forEach(function(p){p.remove()});pins=P.map(function(q){return TreadFamous.mark(m,TreadJams.LOOK[q.k],q.p,X[q.k])});api.spots=P.map(function(q){return q.p});shown=key}
function look(){
  var G=root.__treadGL,m=G&&G.map,now=Date.now();if(!m||!root.TreadFamous||!m.isStyleLoaded()&&!shown)return;
  if(!TreadMaps.tomtom()||TreadNav.road()||document.getElementById('nvstage').classList.contains('road')||m.getZoom()<NEAR){clear(m);has={};return}
  var b=bounds(m),C=screen(b),v=[b.n,b.w,b.s,b.e].map(function(x){return x.toFixed(4)}).join();if(v!==view){view=v;moved=now}
  Object.keys(has).forEach(function(c){if(C.indexOf(c)<0||now-has[c].t>2*FRESH)delete has[c]});
  var want=C.filter(function(c){return!has[c]||now-has[c].t>FRESH});
  if(want.length&&!asked&&now-moved>REST){asked=now;TreadMaps.jams(want,false).then(function(L){var t=Date.now();if(!L)return;var by={};want.forEach(function(c){by[c]=[]});L.forEach(function(w){var q=w.line[Math.floor(w.line.length/2)],s=square(q[0],q[1]),c='12/'+s[0]+'/'+s[1];(by[c]||by[want[0]]).push(w)});want.forEach(function(c){has[c]={t:t,L:by[c]}})}).catch(function(){}).then(function(){setTimeout(function(){asked=0},L0())})}
  draw(m,b,C);var up=root.TreadUp?TreadUp.get():0;pins.forEach(function(p){p.setRotation(up)})}
/* after no answer: a moment of quiet */
function L0(){return Object.keys(has).length?0:13000}
setInterval(function(){if(!document.hidden)look()},987);
})(typeof window!=='undefined'?window:globalThis);
