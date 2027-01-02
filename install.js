/* The banner that offers the app, and the two pills in the info card. What they do is in getapp.js.
   Never while driving, never with a route, never over another card. The x sends it away for 13 days, for good only once Treadrive is on the phone. Nothing is counted and nothing is sent. */
(function(root){
var DAY=86400000,LATER=13,SOON=1,IDLE=13000,STILL=13000,FAST=2.5;   // days until it asks again after the x, after it was only looked at; ms the map must be free and the phone at rest
/* may it ask? k = what this phone remembers, o = how things are now */
function may(k,o){return !o.inside&&!k.has&&!o.busy&&!o.route&&o.now-o.free>=IDLE&&o.now-o.moved>=STILL&&(!!k.arrived||(k.visits||0)>=2)&&o.now>=(k.next||0)}
function later(k,now,days){return Object.assign({},k,{next:now+days*DAY})}
if(typeof module!=='undefined'){module.exports={may:may,later:later};return}
var $=function(q){return document.querySelector(q)},A=root.TreadApp,drv=document.getElementById('driver'),add=$('#nvadd');if(!A||!add||!drv)return;
function get(){try{return JSON.parse(localStorage.getItem('tread-install'))||{}}catch(e){return {}}}
function set(k){try{localStorage.setItem('tread-install',JSON.stringify(k))}catch(e){k0=k}}
var k0=null,K=function(){return k0||get()};
/* the info card: Download is always there. On the phone already: it says so. Opened as the app: only Share */
A.change(function(){var i=A.has();add.hidden=A.inside();add.disabled=i;add.textContent=i?'Downloaded \u2713':'Download';if(i)$('#nvhint').hidden=true});
add.onclick=function(){A.download(add,$('#nvhint'))};$('#nvshare').onclick=function(){A.share(this)};
/* the banner */
var c=document.createElement('section');c.id='install';c.hidden=true;c.setAttribute('aria-label','Treadrive App');
c.innerHTML='<img src="/app/icon-192.png?v=2" width="44" height="44" alt=""><div><b>Treadrive App</b><small id="ins-hint" hidden></small></div><button type="button" id="ins-x" aria-label="Not now"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><button type="button" id="ins-go">Download</button>';
drv.appendChild(c);var up=false,free=Date.now(),moved=0,at=null;
function show(on){up=on;c.hidden=false;c.inert=!on;c.classList.toggle('up',on)}
A.change(function(){if(A.has())show(false)});
$('#ins-x').onclick=function(){show(false);set(later(K(),Date.now(),LATER))};
$('#ins-go').onclick=function(){set(later(K(),Date.now(),LATER));A.download(this,$('#ins-hint')).then(function(asked){if(asked)show(false)})};
var k=K();k.visits=(k.visits||0)+1;set(k);show(false);c.hidden=true;
function seen(q){var e=$(q);return !!(e&&!e.hidden&&e.getClientRects().length)}
setInterval(function(){var now=Date.now(),nav=root.TreadNav,g=nav&&nav.gps(),t=nav&&nav.trip(),k=K();
 if(g&&g.pos){var r=Math.PI/180,far=at?6371000*Math.hypot((g.pos[0]-at[0])*r,(g.pos[1]-at[1])*r*Math.cos(at[0]*r)):0;if(!at||far>Math.max(55,2*(g.acc||0))){if(at)moved=now;at=g.pos.slice()}if(g.speed>FAST)moved=now}
 if(t&&t.arrived&&!k.arrived){k.arrived=1;set(k)}
 var route=!!document.body.dataset.route,busy=document.hidden||$('#nvstage').classList.contains('road')||!!$('#dock.open')||!$('#nvpanel.collapsed')||['#nvsheet','#nvpl','#shop','#tell','#teach','#login-sheet','#rec-pick','#turn-note','#seeing'].some(seen);
 if(busy||route)free=now;
 if(up){if(busy||route||now-moved<1000)show(false);return}
 if(may(k,{inside:A.inside(),busy:busy,route:route,now:now,free:free,moved:moved})){set(later(k,now,SOON));$('#ins-hint').hidden=true;show(true)}},1000);
})(typeof window!=='undefined'?window:globalThis);
