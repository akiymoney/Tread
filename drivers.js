/* Phones tell each other where the road is slow (drivers.py). Only after a yes, only by car on a route, and never within a kilometer of where a trip begins or ends.
   What is said: this stretch, so many minutes late. Or: it flows again, and that only where somebody said it did not. */
(function(root){
'use strict';
var PIECE=987,HIDE=987,TICK=1000;
/* seconds the stretch a..b of the route should take, from the route's own steps */
function should(rt,a,b){
  var S=rt.steps||[],sum=0,got=0;
  for(var i=0;i<S.length;i++){var from=S[i].at,to=i+1<S.length?S[i+1].at:rt.total,s=S[i].s||{},x=Math.max(a,from),y=Math.min(b,to);
    if(y>x&&to>from&&s.duration>0){sum+=s.duration*(y-x)/(to-from);got+=y-x}}
  var rest=b-a-got;return sum+(rest>1?rt.dur*rest/Math.max(1,rt.total):0)}
/* was it really slow? A red light or two is not traffic, and neither is a stop for gas */
function verdict(len,took,due,still){
  var fast=len/Math.max(1,due)>19.4,late=(took-due)/60;                // 70 km/h
  if(still>(fast?780:233))return null;
  if(fast?took>=2*due&&late>=.5:took>=2.5*due&&late>=2)return Math.min(34,late);
  return took<=1.6*due?0:null}                                       // flows / hard to say
function cut(rt,a,b){var L=[],n=8,i,j=0;for(i=0;i<=n;i++){var at=a+(b-a)*i/n;while(j<rt.cum.length-2&&rt.cum[j+1]<at)j++;
  var d=rt.cum[j+1]-rt.cum[j],t=d?Math.min(1,(at-rt.cum[j])/d):0,p=rt.pts[j],q=rt.pts[j+1];L.push([+(p[0]+t*(q[0]-p[0])).toFixed(4),+(p[1]+t*(q[1]-p[1])).toFixed(4)])}return L}
/* one look per second: r = the road we are on, now in ms. Gives back a finished stretch or null */
function step(m,r,now){
  if(!r||!r.live||r.off||r.arrived||r.way!=='car'||r.acc>50){m.id=null;return null}
  if(m.id!==r.rt||r.along<m.from-55||now-m.seen>89000){m.id=r.rt;m.from=r.along;m.t=m.seen=m.moved=now;m.last=r.along;m.still=0;return null}
  m.seen=now;if(r.along-m.last>=13){m.last=r.along;m.moved=now}else m.still=Math.max(m.still,(now-m.moved)/1000);
  var len=r.along-m.from;if(len<PIECE)return null;
  var a=m.from,b=r.along,took=(now-m.t)/1000,still=m.still;m.from=b;m.t=m.moved=now;m.last=b;m.still=0;
  if(len>2*PIECE||a<HIDE||r.rt.total-b<HIDE)return null;
  var v=verdict(len,took,should(r.rt,a,b),still);if(v===null)return null;
  if(v===0&&!(r.jams||[]).some(function(w){return(w.what==='one'||w.what==='drivers')&&w.at<b&&w.end>a}))return null;
  return{line:cut(r.rt,a,b),late:+v.toFixed(1)}}
/* the squares of map a route goes through, in order */
function tiles(rt,from){var out=[],seen={};for(var i=0;i<rt.pts.length;i++){if(rt.cum[i]<(from||0)-2000)continue;var p=rt.pts[i],q=rt.pts[Math.min(i+1,rt.pts.length-1)],n=Math.max(1,Math.ceil((rt.cum[Math.min(i+1,rt.cum.length-1)]-rt.cum[i])/5000));
    for(var k=0;k<n;k++){var t=(Math.floor((p[0]+(q[0]-p[0])*k/n)*10+1e-9)/10).toFixed(1)+','+(Math.floor((p[1]+(q[1]-p[1])*k/n)*10+1e-9)/10).toFixed(1);if(!seen[t]){seen[t]=1;out.push(t);if(out.length>=34)return out}}}
  return out}
var api={step:step,should:should,verdict:verdict,cut:cut,tiles:tiles};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
root.TreadDrivers=api;if(root.TREAD_CARDS)return;
var KEY='tread-tell',yes=null,m={},card=null,$=function(s){return document.querySelector(s)},later=0;
try{yes=localStorage.getItem(KEY)}catch(e){}
function set(v){yes=v;try{localStorage.setItem(KEY,v)}catch(e){}info()}
function info(){var b=$('#nvtell');if(b){b.textContent=yes==='yes'?'Sharing on':'Sharing off';b.setAttribute('aria-pressed',String(yes==='yes'))}}
var ib=$('#nvtell');if(ib)ib.onclick=function(){set(yes==='yes'?'no':'yes')};info();
/* asked once: on the map, no trip under way, after somebody has been somewhere with us */
function been(){try{return JSON.parse(localStorage.getItem('trae-drives')||'{}').n>0||TreadNav.been()}catch(e){return false}}
function ask(){
  if(card)return;card=document.createElement('div');card.id='tell';card.setAttribute('role','dialog');card.setAttribute('aria-label','Skip traffic together');
  card.innerHTML='<b>Skip traffic together?</b><p>When a road is slow, your phone tells other Treadrive phones where, and how slow. Never who you are, and never close to where you start or stop.</p><div><button type="button" data-a="yes">Yes</button><button type="button" data-a="no">No thanks</button></div><small>Change it any time under ⓘ.</small>';
  card.onclick=function(e){var a=e.target.dataset&&e.target.dataset.a;if(!a)return;set(a);card.remove();card=null};$('#driver').appendChild(card)}
setInterval(function(){
  var N=root.TreadNav,r=N&&N.road&&N.road(),now=Date.now();
  var idle=!r&&$('#nvstage')&&!$('#nvstage').classList.contains('road')&&!$('#nvpanel:not(.collapsed)')&&!$('#dock.open')&&$('#nvsheet').hidden;
  if(yes===null&&idle&&been()){later=later||now+3000;if(now>=later)ask()}else{later=0;if(card&&!idle){card.remove();card=null}}
  var got=step(m,r,now);if(got&&yes==='yes')root.TreadMaps.tell(got)},TICK);
})(typeof window!=='undefined'?window:globalThis);
