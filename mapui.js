/* Tread map-first layer: info button and sheet, collapsible trip card, "route active" flag. Runs after the page's own scripts. */
(function(){
try{
var $=function(s){return document.querySelector(s)},stage=$('#nvstage'),inp=$('#nvto');
if(!stage)return;
if(inp)inp.placeholder='Where to?';
/* information sheet: the explanations that used to sit under the map */
var b=document.createElement('button');b.type='button';b.className='nvinfo';b.id='nvinfo';
b.setAttribute('aria-label','About Treadrive');b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls','nvsheet');
b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/></svg>';
var s=document.createElement('section');s.className='nvsheet';s.id='nvsheet';s.hidden=true;s.setAttribute('role','dialog');s.setAttribute('aria-label','About Treadrive');
s.innerHTML='<h2>About Treadrive</h2><p id="nvhome" hidden><b>ON YOUR HOME SCREEN</b><span></span><button type="button" id="nvadd" hidden>Add Treadrive</button></p><p><b>NAVIGATION</b>Trae reads out your turns as you drive. Navigation does not steer the car.</p><p><b>TRAE\'S VOICE</b><button type="button" id="nvvoice"></button><button type="button" id="nvtongue"></button></p><p><b>MAP SOURCES</b>Map data © OpenStreetMap contributors, drawn by OpenFreeMap and MapLibre. Search by Photon, routes by <span class="rtby">OSRM</span>. Live traffic on German motorways: Die Autobahn GmbH des Bundes.</p><p><b>ROAD VIEW</b>Live view finds lanes and vehicles in the camera picture, and Trae can tell you about the vehicles. It can miss things, so your eyes stay on the road.</p><p><b>TRAFFIC FROM DRIVERS</b>Treadrive phones tell each other where the road is slow. Never who, and never close to where a trip starts or ends.<br><button type="button" id="nvtell"></button></p><p hidden><b>TEACHING BAYOU</b>Still pictures of the road from your recorded drives.<br><button type="button" id="nvteach"></button></p><p><b>RUNNING NOW</b><span id="mdl" aria-live="polite">Checking…</span></p><p><b>SPONSORS</b>Cards marked Ad are paid for. We count how often one was seen or tapped, never by whom. Some are meant for one area: this phone checks that itself. <a href="/advertise" target="_blank" rel="noopener">Advertise with us</a></p><p><b>MADE BY</b>AakiymoLabs</p>';
var drv=document.getElementById('driver')||stage;drv.appendChild(b);drv.appendChild(s);
/* Trae's voice: the switch in Trae's panel does the work, this one shows it and presses it */
var vb=$('#vb'),vc=$('#nvvoice'),vt=$('#nvtongue');
if(vb&&vc){var vsame=function(){vc.textContent=vb.textContent;vc.disabled=vt.disabled=vb.disabled;['aria-pressed','aria-label'].forEach(function(k){vc.setAttribute(k,vb.getAttribute(k)||'')})};
 vc.onclick=function(){vb.click()};new MutationObserver(vsame).observe(vb,{childList:true,characterData:true,subtree:true,attributes:true});vsame();
 /* the language beside it: one tap, the next one. Languages this phone has no voice for are passed over */
 var vlang=function(){var T=window.TreadTongue;vt.hidden=!T;if(!T)return;var a=T.about;vt.textContent=a[T.lang()].code;vt.setAttribute('aria-label','Trae speaks '+a[T.lang()].name+'. Change to '+a[T.after()].name)};
 vt.onclick=function(){TreadAI.speak();vlang()};vlang();b.addEventListener('click',vlang)}
/* on the home screen: opened from there it has the whole screen, and there is nothing to offer. Android and computers hand over their own question (one tap); an iPhone has none, so it is told the way */
(function(){var h=$('#nvhome'),t=h.querySelector('span'),a=$('#nvadd'),ask=null,m=window.matchMedia,ip=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
 function inside(){return navigator.standalone===true||['standalone','fullscreen'].some(function(d){return m&&m('(display-mode: '+d+')').matches})}
 function paint(done){h.hidden=!done&&inside();a.hidden=!ask;t.textContent=done?'Done. Look for Treadrive beside your other apps.':ask?'One tap, and Treadrive opens like an app, with the whole screen for the map. ':ip?'Tap Share in your browser, then Add to Home Screen. Treadrive then opens like an app.':'Open your browser\u2019s menu and choose Add to Home screen. Treadrive then opens like an app.'}
 window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();ask=e;paint()});
 window.addEventListener('appinstalled',function(){ask=null;paint(true)});
 a.onclick=function(){var q=ask;if(!q)return;ask=null;q.prompt();q.userChoice.then(function(r){if(r.outcome!=='accepted')paint()},function(){paint()})};paint()})();
/* Running now: which BaYou model is really looking, and where. The phone knows about itself, the server answers for itself.
   No names are written here, so nothing to update when a new model ships. */
var mdT=0,mdAsk=0;
function md(t){var e=$('#mdl');if(e&&e.textContent!==t)e.textContent=t}
function models(){clearTimeout(mdT);if(s.hidden)return;var me=++mdAsk,here=window.TreadLight&&TreadLight.running(),set=!here&&window.TreadLight&&TreadLight.name();
 function again(){if(me===mdAsk)mdT=setTimeout(models,5000)}
 if(here||set){var f=here&&window.TreadFollowing&&TreadFollowing();md((here||set)+(here?', on this phone.':', ready on this phone.')+' Camera pictures stay here.'+(f?' Boxes move with the cars ('+f+').':''));again();return}   // camera off again: the model is still here, so the server is not named
 var c=new AbortController(),t=setTimeout(function(){c.abort()},8000);
 fetch('/api/models',{cache:'no-store',signal:c.signal}).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(d){if(!Array.isArray(d.running))throw 0;if(me===mdAsk)md(d.running.length?d.running.join(', ')+', on the server':'No model is running yet.')})
 .catch(function(){if(me===mdAsk)md('Can\u2019t reach the server, so nothing is listed.')}).then(function(){clearTimeout(t);again()})}
function sheet(on){s.hidden=!on;b.setAttribute('aria-expanded',String(on));if(on)models();else{mdAsk++;clearTimeout(mdT)}}
b.onclick=function(){sheet(s.hidden)};
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!s.hidden){sheet(false);b.focus()}});
document.addEventListener('pointerdown',function(e){if(!s.hidden&&!e.target.closest('#nvsheet,#nvinfo'))sheet(false)},true);
/* trip card: compact by default, tap to expand */
var t=document.querySelector('.nvsum>.tile:last-child');
if(t){t.id=t.id||'nvtrip';
 var x=document.createElement('button');x.type='button';x.className='nvexpand';x.textContent='Trip details';
 x.setAttribute('aria-expanded','false');t.appendChild(x);
 x.onclick=function(){var o=!t.classList.contains('open');t.classList.toggle('open',o);x.setAttribute('aria-expanded',String(o))}}
/* the maneuver and trip cards only exist while a route is active */
function place(){var man=document.querySelector('.nvsum>.tile:first-child');
 if(man&&document.body.dataset.route){var y=0,e=man;while(e&&e.id!=='driver'){y+=e.offsetTop;e=e.offsetParent}document.documentElement.style.setProperty('--nvmsg-top',(y+man.offsetHeight+8)+'px')}}   /* sheet coordinates, not the rotated rect */
/* on the way, and with the camera on, the screen never sleeps: a sleeping phone stops the map and the voice with it. The browser lets go by itself when the page is out of sight, so it is asked again */
var awake=null,asking=false;
function stayAwake(){var want=!document.hidden&&(!!document.body.dataset.route||!!document.querySelector('#nvstage.road'));
 if(want&&!awake&&!asking&&navigator.wakeLock){asking=true;navigator.wakeLock.request('screen').then(function(w){awake=w;w.addEventListener('release',function(){if(awake===w)awake=null})}).catch(function(){}).then(function(){asking=false})}
 else if(!want&&awake){var w=awake;awake=null;w.release().catch(function(){})}}
setInterval(stayAwake,1000);document.addEventListener('visibilitychange',stayAwake);
function sync(){var f=window.TreadNav&&window.TreadNav.facts&&window.TreadNav.facts();if(f&&f.active)document.body.dataset.route='1';else delete document.body.dataset.route;place()}
var m=$('#nvman');if(m&&window.MutationObserver)new MutationObserver(sync).observe(m,{childList:true,characterData:true,subtree:true});
sync();window.addEventListener('resize',place);document.addEventListener('tread:up',place);
/* collapsing search */
var panel=$('#nvpanel');
if(panel&&inp){var sb=$('#nv-search-btn');
var navLock=false;
document.addEventListener('tread:nav',function(e){navLock=e.detail.on;if(navLock){panel.classList.remove('collapsed');inp.blur();return}if(panel.contains(document.activeElement))document.activeElement.blur();panel.classList.add('collapsed')});
function openSearch(){panel.classList.remove('collapsed');inp.focus()}
sb.onclick=openSearch;
inp.addEventListener('focus',function(){panel.classList.remove('collapsed')});
inp.addEventListener('blur',function(e){if(e.relatedTarget&&panel.contains(e.relatedTarget))return;setTimeout(function(){if(!navLock&&!panel.contains(document.activeElement))panel.classList.add('collapsed')},150)});
document.addEventListener('pointerdown',function(e){if(!panel.classList.contains('collapsed')&&!panel.contains(e.target)&&document.activeElement===inp)inp.blur()},true);}
setInterval(function(){var nav=document.getElementById('m-nav');if(nav)nav.classList.toggle('live-on',!!(stage.classList.contains('road')&&window.TreadLive&&TreadLive.active()))},500);}catch(e){console.error('Tread map enhancement failed:',e)}
/* the button for places nearby wears its own icons, one after the other, 13 seconds each. Open, it wears the x (mapui.css) */
(function(){var f=document.getElementById('dock-fab'),n=0,all;if(!f)return;
  document.querySelectorAll('#dock [data-near] svg').forEach(function(s){f.appendChild(s.cloneNode(true))});all=f.querySelectorAll('svg');if(!all.length)return;
  function show(){all.forEach(function(s,i){s.classList.toggle('on',i===n)})}
  show();setInterval(function(){n=(n+1)%all.length;show()},13000)})();
})();
