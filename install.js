/* Treadrive as an app. The info card always says how; a small banner slides up now and then and asks. It is the same website: installed, it has an icon and the whole screen.
   Never while driving, never with a route, never over another card. The x sends it away for 13 days, for good only once Treadrive is installed. Nothing is counted and nothing is sent. */
(function(root){
var DAY=86400000,LATER=13,SOON=1,HOWTO=34,IDLE=13000,STILL=13000,FAST=2.5;   // days until it asks again after the x, after it was only looked at, after the steps were shown; ms the map must be free and the phone at rest
/* may it ask? k = what this phone remembers, o = how things are now */
function may(k,o){return !o.inside&&!k.has&&!o.busy&&!o.route&&o.now-o.free>=IDLE&&o.now-o.moved>=STILL&&(!!k.arrived||(k.visits||0)>=2)&&o.now>=(k.next||0)}
function later(k,now,days){return Object.assign({},k,{next:now+days*DAY})}
if(typeof module!=='undefined'){module.exports={may:may,later:later};return}
var $=function(q){return document.querySelector(q)},h=$('#nvhome'),drv=document.getElementById('driver');if(!h||!drv)return;
var text=h.querySelector('span'),add=$('#nvadd'),ask=null,ip=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
function get(){try{return JSON.parse(localStorage.getItem('tread-install'))||{}}catch(e){return {}}}
function set(k){try{localStorage.setItem('tread-install',JSON.stringify(k))}catch(e){k0=k}}
var k0=null,K=function(){return k0||get()};
function inside(){return navigator.standalone===true||['standalone','fullscreen'].some(function(d){return root.matchMedia&&root.matchMedia('(display-mode: '+d+')').matches})}
/* the banner */
var c=document.createElement('section');c.id='install';c.hidden=true;c.setAttribute('aria-label','Install Treadrive');
c.innerHTML='<img src="/app/icon-192.png?v=2" width="44" height="44" alt=""><div><b>Install the app</b><small>Free, and the map gets the whole screen</small></div><button type="button" id="ins-x" aria-label="Not now"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><button type="button" id="ins-go"></button>';
drv.appendChild(c);var up=false,free=Date.now(),moved=0,at=null;
function show(on){up=on;c.hidden=false;c.inert=!on;c.classList.toggle('up',on)}
function paint(done){var i=inside();h.hidden=!done&&i;add.hidden=!ask;$('#ins-go').textContent=ask?'Install':'Show me how';
 text.textContent=done?'Done. Look for Treadrive beside your other apps.':ask?'One tap, and the map has the whole screen. ':ip?'Tap Share in your browser, then Add to Home Screen. Treadrive then opens like any other app.':'Open your browser\u2019s menu and choose Install or Add to Home screen. Treadrive then opens like any other app.'}
function install(){var q=ask;if(!q)return;ask=null;paint();q.prompt();q.userChoice.then(function(r){if(r.outcome==='accepted')return;set(later(K(),Date.now(),LATER));paint()},function(){paint()})}
root.addEventListener('beforeinstallprompt',function(e){e.preventDefault();ask=e;var k=K();if(k.has){delete k.has;set(k)}paint()});   // the browser offers it, so it is not installed (any more)
root.addEventListener('appinstalled',function(){ask=null;var k=K();k.has=1;set(k);show(false);paint(true)});
add.onclick=install;
/* the link for a friend: /get, a page with one button. The phone's own share window, or the link copied where there is none */
var send=$('#nvsend');if(send)send.onclick=function(){var u='https://www.treadrive.com/get',say=function(t){send.textContent=t;setTimeout(function(){send.textContent='Send the link'},5000)};
 if(navigator.share){navigator.share({title:'Treadrive',text:'Maps that see the road.',url:u}).catch(function(){});return}
 (navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(function(){say('Link copied')},function(){say('treadrive.com/get')})};
$('#ins-x').onclick=function(){show(false);set(later(K(),Date.now(),LATER))};
$('#ins-go').onclick=function(){show(false);if(ask){install();return}set(later(K(),Date.now(),HOWTO));var i=$('#nvinfo');if(i&&$('#nvsheet').hidden)i.click();$('#nvsheet').scrollTop=0};
var k=K();k.visits=(k.visits||0)+1;set(k);paint();show(false);c.hidden=true;
function seen(q){var e=$(q);return !!(e&&!e.hidden&&e.getClientRects().length)}
setInterval(function(){var now=Date.now(),nav=root.TreadNav,g=nav&&nav.gps(),t=nav&&nav.trip(),k=K();
 if(g&&g.pos){var r=Math.PI/180,far=at?6371000*Math.hypot((g.pos[0]-at[0])*r,(g.pos[1]-at[1])*r*Math.cos(at[0]*r)):0;if(!at||far>Math.max(55,2*(g.acc||0))){if(at)moved=now;at=g.pos.slice()}if(g.speed>FAST)moved=now}
 if(t&&t.arrived&&!k.arrived){k.arrived=1;set(k)}
 var route=!!document.body.dataset.route,busy=document.hidden||$('#nvstage').classList.contains('road')||!!$('#dock.open')||!$('#nvpanel.collapsed')||['#nvsheet','#nvpl','#shop','#tell','#teach','#login-sheet','#rec-pick','#turn-note'].some(seen);
 if(busy||route)free=now;
 if(up){if(busy||route||now-moved<1000)show(false);return}
 if(may(k,{inside:inside(),busy:busy,route:route,now:now,free:free,moved:moved})){set(later(k,now,SOON));paint();show(true)}},1000);
})(typeof window!=='undefined'?window:globalThis);
