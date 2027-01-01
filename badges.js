/* Home and Work on the map: two little pieces standing on the board, there as soon as the address is saved. One tap goes there. Close to it, the tap asks: go there, or move the piece here.
   With another trip under way the first tap only asks, so a stray finger never changes the route. The two places are read from this phone and go nowhere. */
(function(root){
'use strict';
var FAR=9,NEAR=233,HERE=13,SURE=21,SAY=5000,ASK=8000;                            // from this zoom on; meters: the same place (a big yard or a warehouse has its address at the street), already there, how exact the position must be to move a piece; ms a word stays, and a question
/* drawn from the same corner of the street: a light front, a colored side, a roof. At home somebody is in: the lights are on */
var DISC='<circle cx="32" cy="38" r="22" fill="#f4f8fb"/><circle cx="32" cy="38" r="21.2" fill="none" stroke="#0a1726" stroke-opacity=".13" stroke-width="1.6"/>',
 ROOMS='<path d="M7.9 42.4L30.5 37.2L51.6 43.1L51.6 46.3L30.5 57.1L7.9 45.6z" fill="#4fb58f"/><path d="M30.5 51.2L11 42.2L11 28.2L20.8 20.7L30.5 37.2z" fill="#fff"/><path d="M30.5 51.2L48.5 42.9L48.5 28.9L30.5 37.2z" fill="#94d7c3"/><path d="M18.6 19.7L6.2 29.3L8.3 32.8L19.6 25.9z" fill="#3fe0ff"/><path d="M18.6 19.7L40.9 9.4L51.6 27.6L29.3 37.8z" fill="#3fe0ff"/><path d="M16.5 44.7L16.5 37.9C16.5 33.3 23.9 36.8 23.9 41.4L23.9 48.2z" fill="#ff8f7d"/><path d="M34.1 46.5L44.9 41.6L44.9 34.6L34.1 39.5z" fill="#ffd166"/><path d="M39.5 44.1L39.5 37.1" fill="none"/><path d="M29.4 15.2L29.4 10.2L34.1 12.3L34.1 23.1z" fill="#ff8f7d"/><path d="M34.1 23.1L34.1 12.3L39.5 9.8L39.5 20.6z" fill="#e0705f"/><path d="M29.4 10.2L34.1 12.3L39.5 9.8L34.8 7.7z" fill="#fff"/>',
 HOUSE='<g fill="#f4f8fb" stroke="#f4f8fb" stroke-width="6.5" stroke-linejoin="round" stroke-linecap="round">'+ROOMS.replace(/ fill="(?!none)[^"]*"/g,'')+'</g><ellipse cx="33" cy="51" rx="15" ry="5" fill="#0a1726" opacity=".16"/><g stroke="#0a1726" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round">'+ROOMS+'</g>',
 OFFICE='<path d="M29 53L16 46.500v-33L29 7.300l13 6.400v9.300l2-1 9 4.500v15.700l-11 5.300z" fill="#f4f8fb" stroke="#f4f8fb" stroke-width="6.500" stroke-linejoin="round"/><ellipse cx="35" cy="49" rx="15" ry="6" fill="#0a1726" opacity=".16"/><g stroke="#0a1726" stroke-width="2.400" stroke-linejoin="round" stroke-linecap="round"><path d="M42 47.500l11-5.300V26.500L42 31.800z" fill="#94d7c3"/><path d="M42 31.800l11-5.300-9-4.500-2 1z" fill="#fff"/><path d="M29 53L16 46.500V13.500L29 20z" fill="#fff"/><path d="M29 53l13-6.300v-33L29 20z" fill="#3fe0ff"/><path d="M29 20l-13-6.500L29 7.300l13 6.400z" fill="#cfe2f2"/><path d="M20 23.500l5 2.500M20 30.500l5 2.500M20 37.500l5 2.500M33.500 26l4-2M33.500 33l4-2M33.500 40l4-2M46 36.500l3-1.500" fill="none"/></g>';
var ART={home:'<svg viewBox="0 0 64 64" aria-hidden="true">'+DISC+HOUSE+'</svg>',work:'<svg viewBox="0 0 64 64" aria-hidden="true">'+DISC+OFFICE+'</svg>'};
var WORD={home:'Take me home',work:'Take me to work'},MOVE={home:'Move Home here',work:'Move Work here'};
/* what a tap does: far = meters from here or null, trip = '' | 'home' | 'work' | 'other', asked = the question is up.
   Address lists are often a few houses off. Close to it, a tap never starts a trip by itself: it offers both. Already on the way there, only the move is left. On the way to another place nothing is moved */
function tap(what,far,trip,asked){if(far!==null&&far<HERE)return'here';if(far!==null&&far<NEAR&&(!trip||trip===what))return asked?'shut':trip?'fix':'both';return trip===what?'':trip&&!asked?'ask':'go'}
if(typeof module!=='undefined'){module.exports={tap:tap,ART:ART};return}
if(root.TREAD_CARDS||!root.TreadNav||!document.getElementById('driver'))return;
var on={},hush=0;
function meters(a,b){var r=Math.PI/180;return 6371000*Math.hypot((b.lat-a[0])*r,(b.lon-a[1])*r*Math.cos(a[0]*r))}
function trip(){if(!document.body.dataset.route)return'';var t=TreadNav.trip();return t&&t.to||'other'}
function quiet(){clearTimeout(hush);for(var k in on)on[k].e.classList.remove('ask')}
function say(o){quiet();o.w.replaceChildren.apply(o.w,[].slice.call(arguments,1));o.e.classList.add('ask');hush=setTimeout(quiet,o.w.querySelector('button')?ASK:SAY)}
function choice(t,f){var b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=function(v){v.stopPropagation();f()};return b}
function make(k){var e=document.createElement('div'),t=document.createElement('button'),w=document.createElement('span'),o={e:e,w:w};t.type='button';t.className='st';e.className='piece';t.innerHTML=ART[k];t.setAttribute('aria-label',WORD[k]);e.append(t,w);
 function go(){quiet();TreadNav.to(o.p)}
 function move(){var g=TreadNav.gps();if(!g.pos||g.acc>SURE){say(o,'GPS not exact yet');return}TreadNav.movePlace(k,g.pos);look();say(o,'Moved')}
 t.addEventListener('click',function(v){v.stopPropagation();var g=TreadNav.gps(),d=tap(k,g.pos?meters(g.pos,o.p):null,trip(),e.classList.contains('ask')&&!!w.querySelector('button'));
  if(d==='go')go();else if(d==='shut')quiet();else if(d==='ask')say(o,choice(WORD[k],go));else if(d==='both')say(o,choice(WORD[k],go),choice(MOVE[k],move));else if(d==='fix')say(o,choice(MOVE[k],move));else if(d==='here')say(o,'You are here')});return o}
document.addEventListener('pointerdown',function(e){if(!(e.target.closest&&e.target.closest('.piece')))quiet()},true);
function look(){var g=root.__treadGL,m=g&&g.map;if(!m||!root.maplibregl||document.hidden)return;
 var P=TreadNav.places(),up=root.TreadUp?TreadUp.get():0,to=trip(),z=m.getZoom()>=FAR;
 ['home','work'].forEach(function(k){var p=P[k],o=on[k];
  if(!p||!z){if(o){o.m.remove();delete on[k]}return}
  if(!o){o=on[k]=make(k);o.m=new maplibregl.Marker({element:o.e,anchor:'center'}).setLngLat([p.lon,p.lat]).addTo(m)}
  if(!o.p||o.p.lat!==p.lat||o.p.lon!==p.lon)o.m.setLngLat([p.lon,p.lat]);o.p=p;
  o.m.setRotation(up);o.e.classList.toggle('on',to===k)});
 document.body.classList.toggle('to-piece',!!on[to])}
setInterval(look,610);
})(typeof window!=='undefined'?window:globalThis);
