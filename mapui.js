/* Tread map-first layer: menu button and its card, collapsible trip card, "route active" flag. Runs after the page's own scripts. */
(function(){
try{
var $=function(s){return document.querySelector(s)},stage=$('#nvstage'),inp=$('#nvto');
if(!stage)return;
if(inp)inp.placeholder='Where to?';
/* the menu, across from the GPS circle */
var b=document.createElement('button');b.type='button';b.id='nvmenu';
b.setAttribute('aria-label','Menu');b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls','nvsheet');
b.innerHTML='<svg viewBox="0 0 21 21" aria-hidden="true" focusable="false"><path d="M4 5.5h13M4 10.5h13M4 15.5h13"/></svg>';
var s=document.createElement('section');s.className='nvsheet';s.id='nvsheet';s.hidden=true;s.setAttribute('role','dialog');s.setAttribute('aria-label','Menu');
/* what people use comes first and works by itself. What there is to read is behind the i in the corner */
s.innerHTML='<div id="nvhome"><b>Treadrive App</b><span class="duo"><button type="button" id="nvadd">Download</button><button type="button" id="nvshare">Share</button></span><span id="nvhint" role="status" hidden></span></div>'
 +'<p class="set"><b>Trae</b><button type="button" id="nvvoice"></button><button type="button" id="nvtongue"></button></p><p class="set"><b>Live traffic</b><button type="button" id="nvtell"></button></p><p class="set"><b>Screen</b><button type="button" id="nvstill"></button></p><p class="set"><b>Camera view</b><button type="button" id="nvsee">What it does</button></p><p class="set"><b>Saved places</b><button type="button" id="nvspots"></button></p><div id="nvspotl" hidden></div><p class="set" hidden><b>Teach BaYou</b><button type="button" id="nvteach"></button></p>'
 +'<details id="nvmore"><summary aria-label="About Treadrive"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 11v5.5M12 7.6v.1"/></svg></summary><p>Trae and the road view can miss things. Your eyes stay on the road.</p><p><b>Traffic</b>Treadrive phones tell each other where the road is slow. Never who, and never close to where a trip starts or ends.</p><p><b>Reports</b>Tell Trae what you see, like “there’s a crash here”. With sharing on, the drivers behind you hear it right away, and a “no” takes it back. With sharing off he asks first. They hear it as something a driver reported: what, where and which way. Never who. Most are gone within hours, potholes after some weeks.</p><p><b>Your roads</b>Trae remembers how long your roads really take, the way you like to go, where you park, where you were last and where you usually go at this hour. Only on this phone. <button type="button" id="nvforget">Forget my roads</button></p><p><b>Talking to Trae</b>He listens only after you press him, and only until you stop. Your phone’s own speech service, usually Google’s or Apple’s, turns it into words. The sound never comes to Treadrive.</p><p><b>Asking Trae</b>Common requests and addresses are understood on this phone. Anything else you type or say to him goes to OpenAI to be understood, without where you are or who you are. What he tells you about the world comes from live public sources, never from an AI. When he answers out loud, that sentence goes to ElevenLabs for his voice, without who you are and never with a house number. For the weather this server gets squares of map, never your exact place.</p><p><b>Ads</b>Cards and shop logos marked Ad are paid for. Cards come up on the map and during a trip. We count views and taps, never by whom. This phone checks by itself which ones are for its area. <a href="/advertise" target="_blank" rel="noopener">Advertise with us</a></p><p><b>Road view runs on</b><span id="mdl" aria-live="polite">Checking…</span></p><p><b>Map</b>© OpenStreetMap contributors, drawn by OpenFreeMap and MapLibre. Search by Photon, routes by <span class="rtby">OSRM</span>. German motorway traffic by Die Autobahn GmbH des Bundes. Warnings: US National Weather Service. Airports: FAA. Clouds, rain and snow: <a href="https://www.met.no/en" target="_blank" rel="noopener">MET Norway</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Parks: National Park Service. World Heritage sites: UNESCO, <a href="https://data.unesco.org/explore/dataset/whc001/" target="_blank" rel="noopener">World Heritage List</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>. Photos and descriptions of places: Wikipedia and Wikimedia Commons, each photo with its maker and licence.</p><p>aakiymoLabs</p></details>';
/* the pills are small, so the whole line is the switch: a tap on its words presses its first pill */
s.addEventListener('click',function(e){var r=e.target.closest('.set');if(r&&!e.target.closest('button'))r.querySelector('button').click()});
var drv=document.getElementById('driver')||stage;drv.appendChild(b);drv.appendChild(s);
/* the screen stays the way it is now, or turns with the phone. A computer has nothing to turn */
var st=$('#nvstill'),still=function(){var on=TreadUp.locked();st.textContent=on?'Locked':'Turns';st.setAttribute('aria-pressed',on);st.setAttribute('aria-label',on?'Screen is locked. Let it turn with the phone':'Screen turns with the phone. Lock it as it is now')};
st.parentNode.hidden=!matchMedia('(pointer:coarse)').matches;st.onclick=function(){TreadUp.lock(!TreadUp.locked());still()};still();
/* Trae's voice: the switch in Trae's panel does the work, this one shows it and presses it */
var vb=$('#vb'),vc=$('#nvvoice'),vt=$('#nvtongue');
if(vb&&vc){var vsame=function(){vc.textContent=vb.textContent;vc.disabled=vt.disabled=vb.disabled;['aria-pressed','aria-label'].forEach(function(k){vc.setAttribute(k,vb.getAttribute(k)||'')})};
 vc.onclick=function(){vb.click()};new MutationObserver(vsame).observe(vb,{childList:true,characterData:true,subtree:true,attributes:true});vsame();
 /* the language beside it: one tap, the next one. Languages this phone has no voice for are passed over */
 var vlang=function(){var T=window.TreadTongue;vt.hidden=!T;if(!T)return;var a=T.about;vt.textContent=a[T.lang()].code;vt.setAttribute('aria-label','Trae speaks '+a[T.lang()].name+'. Change to '+a[T.after()].name)};
 vt.onclick=function(){TreadAI.speak();vlang()};vlang();b.addEventListener('click',vlang)}
/* Running now: which BaYou model is really looking, and where. The phone knows about itself, the server answers for itself.
   No names are written here, so nothing to update when a new model ships. */
var mdT=0,mdAsk=0;
function md(t){var e=$('#mdl');if(e&&e.textContent!==t)e.textContent=t}
var more=s.querySelector('#nvmore');more.addEventListener('toggle',function(){if(more.open){models();more.scrollIntoView({block:'nearest'})}});
function models(){clearTimeout(mdT);if(s.hidden||!more.open)return;var me=++mdAsk,here=window.TreadLight&&TreadLight.running(),set=!here&&window.TreadLight&&TreadLight.name();
 function again(){if(me===mdAsk)mdT=setTimeout(models,5000)}
 if(here||set){var f=here&&window.TreadFollowing&&TreadFollowing();md((here||set)+(here?', on this phone.':', ready on this phone.')+' Camera pictures stay here.'+(f?' Boxes move with the cars ('+f+').':''));again();return}   // camera off again: the model is still here, so the server is not named
 var c=new AbortController(),t=setTimeout(function(){c.abort()},8000);
 fetch('/api/models',{cache:'no-store',signal:c.signal}).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(d){if(!Array.isArray(d.running))throw 0;if(me===mdAsk)md(d.running.length?d.running.join(', ')+', on the server':'No model is running yet.')})
 .catch(function(){if(me===mdAsk)md('Can\u2019t reach the server, so nothing is listed.')}).then(function(){clearTimeout(t);again()})}
function sheet(on){s.hidden=!on;b.setAttribute('aria-expanded',String(on));if(!on){more.open=false;mdAsk++;clearTimeout(mdT)}}
b.onclick=function(){sheet(s.hidden)};
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!s.hidden){sheet(false);b.focus()}});
document.addEventListener('pointerdown',function(e){if(!s.hidden&&!e.target.closest('#nvsheet,#nvmenu'))sheet(false)},true);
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
