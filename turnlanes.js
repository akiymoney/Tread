/* Which lane? Before an exit, a fork or a turn: the lanes of the road as they are painted, ours lit, on the trip card. And Trae says it once or twice, early enough to get over.
   The arrows come from OpenStreetMap (turnlanes.py). Where nobody marked them, or every lane is right, there is nothing to see and he says nothing. By car only. */
(function(root){
'use strict';
var FAR=55000,MOST=13,FAST=2584,SLOW=610;                                 // meters: how far ahead we ask; from where on the lanes are shown, on the highway and in town
var W={
 en:{r:['Use the right lane.','Use the right two lanes.','Use the right three lanes.'],l:['Use the left lane.','Use the left two lanes.','Use the left three lanes.'],m:['Use the middle lane.','Use the middle lanes.'],r2:'Use the second lane from the right.',l2:'Use the second lane from the left.'},
 de:{r:['Nehmen Sie die rechte Spur.','Nehmen Sie eine der zwei rechten Spuren.','Nehmen Sie eine der drei rechten Spuren.'],l:['Nehmen Sie die linke Spur.','Nehmen Sie eine der zwei linken Spuren.','Nehmen Sie eine der drei linken Spuren.'],m:['Nehmen Sie die mittlere Spur.','Nehmen Sie eine der mittleren Spuren.'],r2:'Nehmen Sie die zweite Spur von rechts.',l2:'Nehmen Sie die zweite Spur von links.'},
 fr:{r:['Prenez la voie de droite.','Prenez l’une des deux voies de droite.','Prenez l’une des trois voies de droite.'],l:['Prenez la voie de gauche.','Prenez l’une des deux voies de gauche.','Prenez l’une des trois voies de gauche.'],m:['Prenez la voie du milieu.','Prenez l’une des voies du milieu.'],r2:'Prenez la deuxième voie en partant de la droite.',l2:'Prenez la deuxième voie en partant de la gauche.'},
 es:{r:['Use el carril derecho.','Use uno de los dos carriles de la derecha.','Use uno de los tres carriles de la derecha.'],l:['Use el carril izquierdo.','Use uno de los dos carriles de la izquierda.','Use uno de los tres carriles de la izquierda.'],m:['Use el carril central.','Use uno de los carriles centrales.'],r2:'Use el segundo carril desde la derecha.',l2:'Use el segundo carril desde la izquierda.'},
 zh:{r:['请走最右侧车道。','请走右侧两条车道。','请走右侧三条车道。'],l:['请走最左侧车道。','请走左侧两条车道。','请走左侧三条车道。'],m:['请走中间车道。','请走中间的车道。'],r2:'请走右起第二条车道。',l2:'请走左起第二条车道。'}};
/* which of these lanes go where we go: [true, false, ...], or null when that is unclear or no help */
function ours(L,st){
  var m=st&&st.maneuver||{},mod=m.modifier||'',side=/right/.test(mod)?'right':/left/.test(mod)?'left':'';
  if(!L||L.length<2||!/^(?:turn|off ramp|on ramp|fork|end of road)$/.test(m.type))return null;
  var A=L.map(function(x){return x?x.split(';'):[]});
  function any(W){var v=A.map(function(a){return a.some(function(w){return W.indexOf(w)>=0})});return v.indexOf(true)<0?null:v}
  var v=null,other=side==='right'?'left':'right';
  if(mod==='uturn')v=any(['reverse']);
  else if(!side)return null;
  else if(m.type==='turn'||m.type==='end of road')v=/slight/.test(mod)?any(['slight_'+side])||any([side]):/sharp/.test(mod)?any(['sharp_'+side])||any([side]):any([side,'sharp_'+side])||any(['slight_'+side]);
  else{v=any([side,'slight_'+side,'sharp_'+side]);
    // a fork where only the other side has arrows of its own: ours is straight on
    if(!v&&m.type==='fork'&&any([other,'slight_'+other]))v=A.map(function(a){return !a.length||a.indexOf('through')>=0})}
  if(!v)return null;var a=v.indexOf(true),z=v.lastIndexOf(true);
  if(a<0||v.indexOf(false)<0||v.slice(a,z+1).indexOf(false)>=0)return null;      // none, all of them, or lanes that do not lie side by side
  return v}
/* the same in words, or '' when it takes too many */
function say(v,l){
  var T=W[l]||W.en,n=v.length,a=v.indexOf(true),k=v.lastIndexOf(true)-a+1,right=n-a-k;
  if(!right)return T.r[k-1]||'';if(!a)return T.l[k-1]||'';
  if(a===right)return T.m[k>1?1:0];return k>1?'':right===1?T.r2:a===1?T.l2:''}
/* the painted arrow of one lane. Two directions: both are drawn, ours is the bright one */
var D={through:'M8 21V5M4 9l4-4 4 4',right:'M5 21V12q0-3 3-3h5M10 5.500l3.500 3.500-3.500 3.500',slight_right:'M6 21v-6q0-2 1.500-3.500L12 7M7.500 6.500H12.500V11.500',sharp_right:'M4 21V8q0-3 3-3t3 3v7M6.500 12l3.500 3.500 3.500-3.500',reverse:'M12 21V9q0-4-4-4T4 9v6M.800 12L4 15.300 7.200 12'};
function arrow(k){var w=/left/.test(k)&&k.indexOf('merge')<0?k.replace('left','right'):k;return D[w]?'<path d="'+D[w]+'"'+(w!==k?' transform="matrix(-1 0 0 1 16 0)"':'')+'/>':''}
function draw(L,v,st){var mod=st.maneuver.modifier||'',side=mod==='uturn'?'reverse':/right/.test(mod)?'right':'left';
  return L.map(function(x,i){var K=x?x.split(';'):['through'],on=K.filter(function(k){return side==='reverse'?k==='reverse':k.indexOf(side)>=0&&k.indexOf('merge')<0});if(!on.length)on=K;
    return'<svg viewBox="0 0 16 26" aria-hidden="true"'+(v[i]?' class="on"':'')+'>'+K.filter(function(k){return v[i]&&on.indexOf(k)<0}).map(function(k){return'<g class="dim">'+arrow(k)+'</g>'}).join('')+(v[i]?on:K).map(arrow).join('')+'</svg>'}).join('')}
/* the way the car comes to a point of the route: the direction of the last 34 meters */
function toward(rt,at){function p(m){m=Math.max(0,m);var i=0;while(i<rt.cum.length-2&&rt.cum[i+1]<m)i++;var d=rt.cum[i+1]-rt.cum[i],t=d?Math.min(1,(m-rt.cum[i])/d):0;return[rt.pts[i][0]+t*(rt.pts[i+1][0]-rt.pts[i][0]),rt.pts[i][1]+t*(rt.pts[i+1][1]-rt.pts[i][1])]}
  var a=p(at-34),b=p(at);return{p:b,b:(Math.atan2((b[1]-a[1])*Math.cos(a[0]*Math.PI/180),b[0]-a[0])*180/Math.PI+360)%360}}
var api={ours:ours,say:say,draw:draw,toward:toward,W:W};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
root.TreadLanes=api;if(root.TREAD_CARDS||!root.TreadNav||!root.TreadMaps||!document.getElementById('driver'))return;
var N=TreadNav,row=document.getElementById('nvlanes'),busy=false,next=0,waits=0,seen=null;
function fast(st){return/ramp|fork/.test(st.s.maneuver.type)}
/* the turns ahead that we do not know the lanes of yet */
function look(){
  var r=N.road();if(!r||r.way!=='car'||r.off||r.arrived||!r.live||busy||document.hidden)return;
  if(seen!==r.rt){seen=r.rt;next=waits=0}if(Date.now()<next)return;
  var S=r.rt.steps.filter(function(s){return s.lane===undefined&&s.at>r.along&&s.at-r.along<FAR&&/^(?:turn|off ramp|on ramp|fork|end of road)$/.test((s.s.maneuver||{}).type)}).slice(0,MOST);if(!S.length)return;
  busy=true;TreadMaps.turnlanes(S.map(function(s){var t=toward(r.rt,s.at);return[+t.p[0].toFixed(6),+t.p[1].toFixed(6),Math.round(t.b)]})).then(function(A){
    var open=false;S.forEach(function(s,i){if(A[i]===null){open=true;return}var v=A[i]?ours(A[i],s.s):null;s.lane=v?{L:A[i],v:v}:null;if(v)ready(s)});
    waits=open?waits+1:0;next=open?Date.now()+[5000,8000,13000,21000,34000][Math.min(4,waits-1)]:0},function(){next=Date.now()+89000}).then(function(){busy=false})}
/* his own voice for it, fetched before it is needed */
function ready(s){var t=say(s.lane.v,'en');if(t&&!other())TreadAI.ready(t)}
function other(){return root.TreadTongue&&TreadTongue.other()||null}
/* the picture on the trip card (index.html calls it with every position) */
api.show=function(st,d){
  var on=!!(st&&st.lane&&d<=(fast(st)?FAST:SLOW)),k=on?st.lane.L.join('|')+st.lane.v+st.s.maneuver.modifier:'';if(row.dataset.k===k)return;row.dataset.k=k;
  row.hidden=!on;row.parentNode.classList.toggle('lanes',on);if(!on){row.textContent='';row.removeAttribute('aria-label');return}
  row.innerHTML=draw(st.lane.L,st.lane.v,st.s);row.setAttribute('aria-label',say(st.lane.v,other()||'en')||'Your lanes are marked')};
/* what he adds to a turn he announces, and its recording: {text, rec}. null: nothing, or his voice for it is not here */
api.add=function(st,l){if(!st.lane)return null;var t=say(st.lane.v,l||'en');if(!t)return null;if(l)return{text:t,rec:null};var k=TreadAI.ready(t);return k===false?null:{text:t,rec:k}};
/* on the highway he speaks up a mile before as well: five lanes take a while */
api.early=function(st,speed){return !!st.lane&&fast(st)&&speed>21};
setInterval(look,987);
})(typeof window!=='undefined'?window:globalThis);
