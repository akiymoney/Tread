/* Tread map-first layer: info button and sheet, collapsible trip card, "route active" flag. Runs after the page's own scripts. */
(function(){
try{
var $=function(s){return document.querySelector(s)},stage=$('#nvstage'),inp=$('#nvto');
if(!stage)return;
if(inp)inp.placeholder='Where to?';
/* information sheet: the explanations that used to sit under the map */
var b=document.createElement('button');b.type='button';b.className='nvinfo';b.id='nvinfo';
b.setAttribute('aria-label','About this map');b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls','nvsheet');
b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/></svg>';
var s=document.createElement('section');s.className='nvsheet';s.id='nvsheet';s.hidden=true;s.setAttribute('role','dialog');s.setAttribute('aria-label','About this map');
s.innerHTML='<h2>About this map</h2><p><b>NAVIGATION</b>Trae reads out your turns as you drive. Navigation does not steer the car.</p><p><b>MAP SOURCES</b>Map data © OpenStreetMap contributors. Search by Photon, routes by OSRM.</p><p><b>ROAD VIEW</b>Road view shows the loaded clip with detections, not a live camera. The route is not projected onto it yet.</p>';
stage.appendChild(b);stage.appendChild(s);
function sheet(on){s.hidden=!on;b.setAttribute('aria-expanded',String(on))}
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
 if(man&&document.body.dataset.route)document.documentElement.style.setProperty('--nvmsg-top',(man.getBoundingClientRect().bottom+8)+'px')}
function sync(){var f=window.TreadNav&&window.TreadNav.facts&&window.TreadNav.facts();if(f&&f.active)document.body.dataset.route='1';else delete document.body.dataset.route;place()}
var m=$('#nvman');if(m&&window.MutationObserver)new MutationObserver(sync).observe(m,{childList:true,characterData:true,subtree:true});
sync();window.addEventListener('resize',place);
/* collapsing search */
var panel=$('#nvpanel');
if(panel&&inp){panel.classList.add('collapsed');var sb=document.createElement('button');sb.type='button';sb.id='nv-search-btn';sb.setAttribute('aria-label','Search destination');sb.innerHTML='<svg viewBox="0.5 0.5 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';panel.appendChild(sb);
var navLock=false;
document.addEventListener('tread:nav',function(e){navLock=e.detail.on;if(navLock){panel.classList.remove('collapsed');inp.blur();return}if(panel.contains(document.activeElement))document.activeElement.blur();panel.classList.add('collapsed')});
function openSearch(){panel.classList.remove('collapsed');inp.focus()}
sb.onclick=openSearch;
inp.addEventListener('focus',function(){panel.classList.remove('collapsed')});
inp.addEventListener('blur',function(e){if(e.relatedTarget&&panel.contains(e.relatedTarget))return;setTimeout(function(){if(!navLock&&!panel.contains(document.activeElement))panel.classList.add('collapsed')},150)});
document.addEventListener('pointerdown',function(e){if(!panel.classList.contains('collapsed')&&!panel.contains(e.target)&&document.activeElement===inp)inp.blur()},true);}
setInterval(function(){var nav=document.getElementById('m-nav');if(nav)nav.classList.toggle('live-on',!!(stage.classList.contains('road')&&window.TreadLive&&TreadLive.active()))},500);}catch(e){console.error('Tread map enhancement failed:',e)}
})();
