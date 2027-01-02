/* A finger on the bare map. A tap slides our buttons out under the nearest edge, the next tap brings them back: only the map and what stands on it is left.
   Pressed for half a second, a card comes up for that very spot: the way there, its coordinates to copy, and a thumbtack to keep it. Saved spots stay on this phone. Nothing is asked from a server: the street name is read from the map that is already here. */
(function(root){
'use strict';
var PRESS=500,TWICE=300,STILL=8,STREET=89,STAY=21000,BACK=13000,FAR=9;          // ms: a press, and how long a second tap may take (that is a zoom); pixels a finger may slip; meters to a street that gives the spot its name; on a trip: how long the card stays, and the buttons stay away (ms); thumbtacks from this zoom on
/* the nearest street: lines = [{n, pts:[[lon,lat],..]}] */
function street(lines,p){var k=Math.cos(p.lat*Math.PI/180)*111195,best=null,d=STREET;lines.forEach(function(l){for(var i=1;i<l.pts.length;i++){
  var ax=(l.pts[i-1][0]-p.lon)*k,ay=(l.pts[i-1][1]-p.lat)*111195,bx=(l.pts[i][0]-p.lon)*k-ax,by=(l.pts[i][1]-p.lat)*111195-ay,q=bx*bx+by*by,t=q?Math.max(0,Math.min(1,-(ax*bx+ay*by)/q)):0,m=Math.hypot(ax+t*bx,ay+t*by);if(m<d){d=m;best=l.n}}});return best}
/* the way out: r = where it stands [left,top,right,bottom] on a sheet of w x h. Out over the nearest edge, and its glow with it */
function out(r,w,h){var a=[r[0],r[1],w-r[2],h-r[3]],i=a.indexOf(Math.min.apply(null,a));return[[-r[2]-21,0],[0,-r[3]-21],[w-r[0]+21,0],[0,h-r[1]+21]][i]}
function text(p){return p.lat.toFixed(5)+', '+p.lon.toFixed(5)}
if(typeof module!=='undefined'){module.exports={street:street,out:out,text:text};return}
var home=document.getElementById('driver'),box=document.getElementById('nvmap'),$=function(q){return document.querySelector(q)};if(!home||!box||root.TREAD_CARDS||!root.TreadNav)return;
var gl=function(){return root.__treadGL&&root.__treadGL.map},road=function(){return $('#nvstage').classList.contains('road')},el=function(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x)e.textContent=x;return e};

/* ---- one tap: bare map ---- */
var MINE='#driver>.hd,#nvpanel,#nvmenu,#trae,#dock,#nvrc,#nvtg,#install.up',gone=null,since=0,goal=null;   // the turn and trip card, the sponsor and the map's own credits stay
function stands(e){var D=home.getBoundingClientRect(),r=e.getBoundingClientRect(),U=root.TreadUp?TreadUp.get():0,x=r.left-D.left,y=r.top-D.top,X=D.right-r.right,Y=D.bottom-r.bottom,w=r.width,h=r.height;
 return U===90?[y,X,y+h,X+w]:U===180?[X,Y,X+w,Y+h]:U===270?[Y,x,Y+h,x+w]:[x,y,x+w,y+h]}
function away(){since=Date.now();goal=TreadNav.goal();gone=[].map.call(document.querySelectorAll(MINE),function(e){var s=e.id==='trae'?$('#traepill'):e;if(!s||!s.getClientRects().length)return null;
  var o=out(stands(s),home.offsetWidth,home.offsetHeight);e.inert=true;return{e:e,a:e.animate([{},{translate:o[0]+'px '+o[1]+'px'}],{duration:matchMedia('(prefers-reduced-motion:reduce)').matches?0:340,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'})}}).filter(Boolean);document.body.classList.add('bare')}
function back(now){if(!gone)return;var L=gone;gone=null;document.body.classList.remove('bare');L.forEach(function(o){o.e.inert=false;if(now){o.a.cancel();return}o.a.onfinish=function(){o.a.cancel()};o.a.reverse()})}

/* ---- the card of a spot ---- */
var TACK='<svg viewBox="0 0 55 55" aria-hidden="true"><ellipse cx="33" cy="52.500" rx="8" ry="2" fill="#0a1726" opacity=".21"/><path d="M25 33h5l-2.500 20z" fill="#f4f8fb" stroke="#f4f8fb" stroke-width="5" stroke-linejoin="round"/><path d="M17 5h21v5l-3.500 3v9c5 2 8 6 8 11h-30c0-5 3-9 8-11v-9L17 10z" fill="#f4f8fb" stroke="#f4f8fb" stroke-width="7" stroke-linejoin="round"/><path d="M25 33h5l-2.500 20.500z" fill="#0a1726"/><g stroke="#0a1726" stroke-width="2.300" stroke-linejoin="round"><path class="t1" d="M20.500 13h14v10h-14z"/><path class="t2" d="M17 5h21v5l-3.500 3h-14L17 10z"/><path class="t2" d="M12.500 33c0-5 3-9 8-11h14c5 2 8 6 8 11z"/></g><path d="M24 15v5M19 28q1-2 3-3" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".89"/></svg>';
var c=el('section'),x=el('button','x'),head=el('b'),pen=el('button','pen'),where=el('p'),copy=el('button','copy'),row=el('div','row'),go=el('button','go','Take me there'),keep=el('button','keep'),cur=null,till=0,note=0;
c.id='spot';c.hidden=true;c.setAttribute('role','dialog');c.setAttribute('aria-label','This spot');[x,pen,copy,go,keep].forEach(function(b){b.type='button'});x.setAttribute('aria-label','Close');x.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
row.append(go,keep);c.append(x,head,pen,where,copy,row);home.appendChild(c);
/* his own name for a saved spot: a tap on the name, then it is a line to write on. The card stands on top meanwhile, the keyboard takes the bottom */
var line=null;pen.onclick=function(){if(line||!cur)return;var p=cur;line=el('input');line.type='text';line.maxLength=55;line.value=p.label;line.enterKeyHint='done';line.setAttribute('aria-label','Name of this place');line.autocomplete='off';pen.hidden=true;head.hidden=true;c.insertBefore(line,where);c.classList.add('write');line.focus();line.select();
 line.onkeydown=function(e){e.stopPropagation();if(e.key==='Enter')written();else if(e.key==='Escape'){line.value=p.label;written()}};line.onblur=function(){written()}};
function written(){var l=line,p=cur;if(!l)return;line=null;var n=l.value.replace(/\s+/g,' ').trim(),was=p&&(p.real||p.label);l.onblur=null;l.remove();c.classList.remove('write');till=Date.now()+STAY;if(!p||!n||n===p.label){if(p)show(p);return}
 var q={lat:p.lat,lon:p.lon,label:n};if(n!==was)q.real=was;if(TreadNav.pin(q))show(q);else show(p);list()}

function meters(a,b){return Math.hypot(a.lat-b.lat,(a.lon-b.lon)*Math.cos(a.lat*Math.PI/180))*111195}
function spots(){return TreadNav.places().spots}
function mine(p){return spots().filter(function(q){return meters(p,q)<1})[0]}
function named(p){var L=[];try{gl().querySourceFeatures('ofm',{sourceLayer:'transportation_name'}).forEach(function(f){var n=f.properties['name:en']||f.properties.name,g=f.geometry;if(n&&f.properties.class!=='rail')(g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[]).forEach(function(l){L.push({n:n,pts:l})})})}catch(e){}return street(L,p)}
function plain(){clearTimeout(note);copy.textContent=text(cur);copy.setAttribute('aria-label','Copy the coordinates '+text(cur));copy.classList.remove('done')}
function show(p){if(line)written();var s=mine(p),d=TreadNav.far(p);cur=p=s||p;head.textContent=pen.textContent=(p.street&&!s?'Near ':'')+p.label;head.hidden=!!s;pen.hidden=!s;pen.setAttribute('aria-label','Name: '+p.label+'. Change it');where.textContent=d?d+' from you':'';where.hidden=!d;keep.textContent=s?'Remove':'Save';plain();c.hidden=false;void c.offsetWidth;c.classList.add('up');till=Date.now()+STAY;look();
 var q=gl().project([p.lon,p.lat]),m=box.getBoundingClientRect(),r=c.getBoundingClientRect(),X=q.x+m.left,Y=q.y+m.top;   // the card still slides in: where it will stand is the lower part of the sheet
 var S=stands({getBoundingClientRect:function(){return{left:X,right:X,top:Y,bottom:Y,width:0,height:0}}});if(S[1]>home.offsetHeight-c.offsetHeight-144||S[1]<89||S[0]<34||S[0]>home.offsetWidth-34)TreadNav.lookAt(p)}
function close(){if(c.hidden)return;written();c.hidden=true;c.classList.remove('up');cur=null;look()}
x.onclick=close;
function done(ok){clearTimeout(note);copy.textContent=ok?'Copied':'Could not copy';copy.classList.toggle('done',ok);note=setTimeout(function(){if(cur)plain()},1597)}
function old(t){var a=el('textarea');a.value=t;a.style.cssText='position:fixed;opacity:0';document.body.appendChild(a);a.select();var ok=false;try{ok=document.execCommand('copy')}catch(e){}a.remove();return ok}
copy.onclick=function(){var t=text(cur);if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(function(){done(true)},function(){done(old(t))});else done(old(t))};
go.onclick=function(){var p=cur;close();back();var w=p.real||p.label;TreadNav.to({lat:p.lat,lon:p.lon,label:p.label,real:w==='Pinned spot'?'your spot':w})};
keep.onclick=function(){var s=mine(cur);if(s){TreadNav.unpin(s);close();list();return}if(TreadNav.pin({lat:cur.lat,lon:cur.lon,label:cur.label}))show(cur);else where.textContent='This phone would not save that place.';list()};
function press(px,py){var m=gl(),r=box.getBoundingClientRect(),q=m.unproject([px-r.left,py-r.top]),p={lat:+q.lat.toFixed(6),lon:+q.wrap().lng.toFixed(6)};p.street=named(p);p.label=p.street||'Pinned spot';if(navigator.vibrate)navigator.vibrate(13);show(p)}

/* ---- the finger ---- */
var f=null,wait=0,last=0,OPEN='#nvsheet:not([hidden]),#shop.up,#spot.up,.piece.ask,.rep.ask,#nvpanel:focus-within,#dock.open,#nvpl:not([hidden]),#trae.open,#teach:not([hidden]),#seeing:not([hidden]),#rec-pick:not([hidden])';
function drop(){if(f)clearTimeout(f.t);f=null}
root.addEventListener('pointerdown',function(e){var t=e.target,m=gl(),open=!!$(OPEN);clearTimeout(wait);
 if(!c.hidden){if(!(t.closest&&t.closest('#spot,.tack')))close();else till=Date.now()+STAY}                                 // it closes what is open, and that is all this touch does
 if(f||!m||road()||e.button||!box.contains(t)||t.closest('.maplibregl-marker,.maplibregl-control-container')){drop();return}
 f={id:e.pointerId,x:e.clientX,y:e.clientY,open:open,twice:Date.now()-last<TWICE,t:setTimeout(function(){var g=f;if(!g)return;f=null;press(g.x,g.y)},PRESS)}},true);
root.addEventListener('pointermove',function(e){if(f&&e.pointerId===f.id&&Math.hypot(e.clientX-f.x,e.clientY-f.y)>STILL)drop()},true);
root.addEventListener('pointercancel',drop,true);
root.addEventListener('pointerup',function(e){if(!f||e.pointerId!==f.id)return;var g=f;drop();last=Date.now();if(g.open||g.twice)return;wait=setTimeout(function(){if(gone)back();else if(!road())away()},TWICE)},true);
box.addEventListener('wheel',drop,{capture:true,passive:true});
box.addEventListener('contextmenu',function(e){e.preventDefault();if(e.pointerType==='touch'||!gl()||road()||e.target.closest('.maplibregl-marker')||e.button!==2)return;drop();press(e.clientX,e.clientY)});   // a computer: the right button
document.addEventListener('keydown',function(e){if(e.key==='Escape'){close();back()}});

/* ---- thumbtacks ---- */
var on={};
function tack(p){var e=el('div','piece tack'),b=el('button','st');b.type='button';b.innerHTML=TACK;e.append(b);b.addEventListener('click',function(v){v.stopPropagation();if(e.p)show(e.p)});return e}
function look(){var m=gl();if(!m||!root.maplibregl||document.hidden)return;
 if(gone&&(road()||TreadNav.goal()!==goal))back(road());else if(gone&&document.body.dataset.route&&Date.now()-since>BACK&&(TreadNav.gps().speed||0)>2.5)back();
 if(!c.hidden&&(road()||!line&&document.body.dataset.route&&Date.now()>till)){close();return}
 var S=spots(),g=document.body.dataset.route&&TreadNav.goal(),to=g&&S.filter(function(p){return meters(p,g)<2})[0],L=m.getZoom()>=FAR?S.slice():to?[to]:[],seen={},up=root.TreadUp?TreadUp.get():0;if(cur&&!mine(cur))L.push(cur);
 root.TreadTap.spots=L;
 L.forEach(function(p){if(g&&p!==to&&meters(p,g)<21)return;var k=p.lat+','+p.lon,o=on[k],saved=S.indexOf(p)>=0;seen[k]=1;if(!o){o=on[k]={e:tack(p)};o.m=new maplibregl.Marker({element:o.e,anchor:'center'}).setLngLat([p.lon,p.lat]).addTo(m)}
  o.e.p=p;o.e.classList.toggle('new',!saved);o.e.classList.toggle('on',p===to||!!cur&&meters(cur,p)<1);o.e.firstChild.setAttribute('aria-label',(saved?'Saved place: ':'')+p.label);o.m.setRotation(up)});document.body.classList.toggle('to-tack',!!to);   // on the way to it, the thumbtack itself is the goal
 for(var k in on)if(!seen[k]){on[k].m.remove();delete on[k]}}

/* ---- and their list in the menu ---- */
var nb=$('#nvspots'),nl=$('#nvspotl'),sheet=$('#nvsheet');
function list(){var S=spots();nb.textContent=S.length||'None yet';nb.setAttribute('aria-label','Saved places: '+S.length);nb.setAttribute('aria-expanded',String(!nl.hidden));
 nl.replaceChildren.apply(nl,S.length?S.map(function(p){var b=el('button'),d=TreadNav.far(p);b.type='button';b.append(el('span','',p.label),el('small','',d||text(p)));b.onclick=function(){$('#nvmenu').click();TreadNav.lookAt(p,15);show(p)};return b}):[el('span','none','Press and hold the map anywhere to save that spot. It stays on this phone.')])}
if(nb){nb.onclick=function(){nl.hidden=!nl.hidden;list();if(!nl.hidden)nl.scrollIntoView({block:'nearest'})};new MutationObserver(function(){nl.hidden=true;list()}).observe(sheet,{attributes:true,attributeFilter:['hidden']});list()}
root.TreadTap={spots:[]};
setInterval(look,610);
})(typeof window!=='undefined'?window:globalThis);
