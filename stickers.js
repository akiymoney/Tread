/* Stickers: the big public places on the map, free of charge for everybody, in the same board-piece style as Home and Work. Never an ad, so never the word Ad.
   Two sources. The famous ones are the list below. Airports, hospitals, parks, forests, universities and stadiums come out of the map that is already on the phone, so they are there in every country and nobody is asked for them.
   A shop, Home and Work always go first; there are few at a time, none touches another; a tap opens its card: a photo, what it is, how far, and the way there.
   ADD A PLACE: one line in LAND. ADD A LOOK: one drawing in ART (64 x 64, light from the left, base at y 50). */
(function(root){
'use strict';
var DISC='<circle cx="32" cy="38" r="22" fill="#f4f8fb"/><circle cx="32" cy="38" r="21.2" fill="none" stroke="#0a1726" stroke-opacity=".13" stroke-width="1.6"/><ellipse cx="33" cy="50.500" rx="16" ry="5" fill="#0a1726" opacity=".16"/>';
var W='#fff',C='#3fe0ff',M='#94d7c3',B='#cfe2f2',R='#ff8f7d',Y='#ffd166',N='#0a1726',G='#4fb58f';
function p(d,f){return'<path d="'+d+'" fill="'+(f||'none')+'"/>'}
var ART={
 capitol:p('M12 50V38h34l6-3v12l-6 3z',M)+p('M12 50V38h34v12z',W)+p('M22 38v-7h16v7z',W)+p('M21 31c0-9 5-14 9-14s9 5 9 14z',C)+p('M28 17.500v-4h4v4M30 13.500V9')+p('M17 42v8M23 42v8M29 42v8M35 42v8M41 42v8'),
 hospital:p('M14 50V20h24v30z',W)+p('M38 50V20l10-5v30z',C)+p('M14 20l10-5h24l-10 5z',B)+p('M23.500 24h5v4.500H33v5h-4.500V38h-5v-4.500H19v-5h4.500z',R)+p('M22.500 50v-7h7v7',N),
 airport:p('M32 8c2.600 0 4 4 4 9v7l17 11v5l-17-5v9l6 4.500V53l-10-2.500L22 53v-4.500l6-4.500v-9l-17 5v-5l17-11v-7c0-5 1.400-9 4-9z',C)+p('M32 8c-2.600 0-4 4-4 9v7L11 35v5l17-5v9l-6 4.500V53l10-2.500z',W)+p('M30 15.500h4'),
 peaks:p('M9 50L24 20l9 15 7-11 15 26z',M)+p('M24 20l9 15 3 15h12z',G)+p('M24 20l-6.500 13 4-2 3 3.500 3-3 3 .5z',W)+p('M40 24l-4 6.300 3.500 1.200 2.500-1.500 3 2z',W),
 forest:p('M20 50v-6M44 50v-6',N)+p('M20 16l-9 15h4.500L9 44h22l-6.500-13H29z',M)+p('M44 19l-8 13.500h4L34 44h20l-6-11.500h4z',G)+p('M32 53v-6',N)+p('M32 23l-8.500 14h4L21 48h22l-6.500-11h4z',C),
 monument:p('M22 50v-5h16l5-2.500v5L38 50z',B)+p('M27 45l2-29 3-6v35z',W)+p('M32 10l4 5.500L38.500 43 32 45z',C),
 tower:p('M18 50c7-6 11-18 12-36h4c1 18 5 30 12 36h-7c-1-5-3.500-8-7-8s-6 3-7 8z',C)+p('M18 50c7-6 11-18 12-36h2v28c-3.500 0-6 3-7 8z',W)+p('M26 33h12M28.500 23h7M32 14V7'),
 castle:p('M13 50V27h8v23zM21 50V34h16v16z',W)+p('M37 50V22h9v28z',W)+p('M46 50V22l5-2.500v28z',M)+p('M11.500 27L17 16l5.500 11z',C)+p('M35.500 22l6-13 11 10.500L46 22z',C)+p('M26 50v-6c0-4 6-4 6 0v6z',N)+p('M17 33v4M41.500 28v4'),
 church:p('M15 50V28h9v22zM34 50V28h9v22z',W)+p('M24 50V33h10v17z',B)+p('M43 50V28l5-2.500v22z',M)+p('M14 28l5.500-20L25 28zM33 28l5.500-20L44 28z',C)+p('M26 50v-6c0-4 6-4 6 0v6z',N)+p('M29 37.500h.1M19.500 34v5M38.500 34v5'),
 mission:p('M13 50V29h7v-4h4c0-7 14-7 14 0h4v4h4v21z',W)+p('M46 50V29l6-2.500v21z',M)+p('M26 50v-9c0-5 8-5 8 0v9z',N)+p('M17 35h3.500v5H17zM39 35h3.500v5H39z',C)+p('M31 14v-6M28.500 10.500h5'),
 rocket:p('M25 40l-8 6v6l9-4zM39 40l8 6v6l-9-4z',R)+p('M32 7c6 5 8 11 8 19 0 9-1.500 15-3 21H27c-1.500-6-3-12-3-21 0-8 2-14 8-19z',C)+p('M32 7c-6 5-8 11-8 19 0 9 1.500 15 3 21h5z',W)+'<circle cx="32" cy="24" r="4" fill="'+N+'"/>'+p('M29 47l3 6 3-6z',Y),
 columns:p('M12 50v-4h36l5-2.500v4L48 50z',B)+p('M15 46V28h30v18z',W)+p('M45 46V28l5-2.500v18z',M)+p('M11 28l19-11 19 11z',C)+p('M20.500 31v12M27 31v12M33.500 31v12M40 31v12'),
 bridge:p('M8 44h48v4H8z',R)+p('M17 52V14h5v38zM42 52V14h5v38z',R)+p('M8 34c5-2 9-9 11.500-18C24 33 40 33 44.500 16 47 25 51 32 56 34M26 30v14M32 31.500V44M38 30v14'),
 pyramid:p('M9 50L30 15l8 35z',Y)+p('M30 15l25 31-17 4z','#e8a83a')+p('M20 32h14M15 41h21'),
 dome:p('M15 50V34h28v16z',W)+p('M43 50V34l5-2.500v16z',M)+p('M18 34c-3-10 6-13 11-20 5 7 14 10 11 20z',W)+p('M29 14c5 7 14 10 11 20H31c4-9 0-14-2-20z',C)+p('M25 50v-8c0-5 8-5 8 0v8z',N)+p('M11 50V24M52 48V24M29 14V9'),
 beach:p('M10 48c7-5 15 3 22-1s15-1 22 0v4c-7 3-37 3-44 0z',C)+p('M33 47L27 21')+p('M10 29c2-12 12-17 20-14 8 2 14 9 14 18l-11.500-3-6 1.500-6-2z',W)+p('M19 29.500c0-7 3-12 8-15 5 4 7 9 5.500 16l-6 1.500z',R),
 arch:p('M13 50C13 0 51 0 51 50h-7C44 14 20 14 20 50z',C)+p('M13 50C13 13 25 11 32 12v7c-6 0-12 8-12 31z',W),
 gate:p('M14 50V20h29v30h-8V38c0-8-13-8-13 0v12z',W)+p('M43 50V20l6-3v30z',M)+p('M14 20l6-3h29l-6 3z',B)+p('M14 26h29'),
 torch:p('M27 29h11l-3.500 22h-4.500z',M)+p('M23 24h19l-4 6H27z',C)+p('M32.500 5c6 6 8 9 7 13-1 4-4 6-7 6s-6-2-7-6c0-4 5-6 7-13z',Y),
 stadium:p('M9 32c0-14 46-14 46 0v10c0 12-46 12-46 0z',C)+p('M9 32c0-14 46-14 46 0s-46 14-46 0z',W)+p('M18 32c0-7 28-7 28 0s-28 7-28 0z',G)+p('M17 40v8M27 42.500V51M37 42.500V51M47 40v8'),
 downtown:p('M9 50V32h9v18z',M)+p('M46 50V29h9v21z',M)+p('M38 50V17l9-4v37z',C)+p('M36 50V19h-9l-9 5v26z',W)+p('M27 50V11h11v39z',B)+p('M27 50V11l5.500-4.500V50z',W)+p('M32.500 50V6.500L38 11v39z',C)+p('M32.500 6.500V3M22 29v2.500M22 35.500V38M22 42v2.500M42.500 22v3M42.500 29v3M42.500 36v3M13.500 37v2M13.500 43v2M50.500 35v2M50.500 41v2M30 18v3M30 25v3M30 32v3M30 39v3'),
 town:p('M8 51V31l9-9 9 9v20z',M)+p('M24 51V26l10-11 10 11v25z',W)+p('M42 51V32l7.500-8 7.500 8v19z',C)+p('M31 51v-9h6v9M34 24v4M31 34h6M15 34v4M19 34v4M49.500 35v4M49.500 43v3'),
 works:p('M8 51V34l12-7v7l12-7v7l12-7v24z',C)+p('M44 51V34h13v17z',M)+p('M46 34l1.500-21h6L55 34z',W)+p('M46.900 21h7.200M15 41v4M24 41v4M33 41v4M50.500 51v-8')+p('M44 10c3-4 7-1 9-4'),
 relic:p('M24 14h16l-2 6c12 6 13 20 2 30H24c-11-10-10-24 2-30z',W)+p('M18.700 30h26.600c.700 4 0 8-2 12H20.700c-2-4-2.700-8-2-12z',C)+p('M26 20c-9-3-13 2-8 9M38 20c9-3 13 2 8 9')+p('M22 50h20v4H22z',M)+p('M22 38l4-4 4 4 4-4 4 4 4-4'),
 university:p('M19 34v10c0 6 26 6 26 0V34z',M)+p('M32 18L7 30l25 12 25-12z',C)+p('M32 18L7 30l25 12z',W)+p('M51 33v11')+'<circle cx="51" cy="46.500" r="2.600" fill="'+Y+'"/>'};
function svg(k){var a=ART[k],halo=a.replace(/ fill="(?!none)[^"]*"/g,'');return'<svg viewBox="0 0 64 64" aria-hidden="true">'+DISC+'<g fill="#f4f8fb" stroke="#f4f8fb" stroke-width="6.500" stroke-linejoin="round" stroke-linecap="round">'+halo+'</g><g stroke="'+N+'" stroke-width="2.200" stroke-linejoin="round" stroke-linecap="round">'+a+'</g></svg>'}
/* the famous ones: look, name, where */
var LAND=[
 ['capitol','Texas Capitol',30.27472,-97.74056],['mission','The Alamo',29.42583,-98.48611],['monument','San Jacinto Monument',29.7499,-95.0807],['rocket','Johnson Space Center',29.55833,-95.08889],['hospital','Texas Medical Center',29.70951,-95.39818],
 ['peaks','Big Bend National Park',29.25,-103.25],['peaks','Guadalupe Mountains National Park',31.91667,-104.86667],['forest','Sam Houston National Forest',30.58444,-95.1325],['forest','Davy Crockett National Forest',31.33333,-95.08333],['forest','Angelina National Forest',31.26861,-94.41194],['forest','Sabine National Forest',31.34083,-93.84222],['forest','Big Thicket',30.5475,-94.34],['beach','Padre Island National Seashore',26.98444,-97.38056],['beach','Galveston Island State Park',29.19889,-94.95611],
 ['capitol','United States Capitol',38.88972,-77.00889],['columns','White House',38.89778,-77.03639],['monument','Washington Monument',38.88944,-77.03528],['columns','Lincoln Memorial',38.88928,-77.05014],['torch','Statue of Liberty',40.68917,-74.04444],['bridge','Golden Gate Bridge',37.81972,-122.47861],['peaks','Mount Rushmore',43.87889,-103.45917],['rocket','Kennedy Space Center',28.52472,-80.64861],['arch','Gateway Arch',38.6246,-90.185],['tower','Space Needle',47.6204,-122.3491],
 ['capitol','California State Capitol',38.57667,-121.49361],['capitol','Louisiana State Capitol',30.45704,-91.18736],['capitol','Oklahoma State Capitol',35.49222,-97.50306],['capitol','Colorado State Capitol',39.73923,-104.98487],['capitol','Georgia State Capitol',33.74905,-84.38813],['capitol','Florida State Capitol',30.43811,-84.2816],['capitol','New York State Capitol',42.65255,-73.75732],
 ['peaks','Yellowstone National Park',44.6,-110.5],['peaks','Yosemite National Park',37.85,-119.51667],['peaks','Grand Canyon National Park',36.05526,-112.12184],['peaks','Zion National Park',37.3,-113],['peaks','Rocky Mountain National Park',40.3466,-105.7364],['peaks','Great Smoky Mountains National Park',35.61111,-83.425],['forest','Everglades National Park',25.3125,-80.6875],
 ['gate','Brandenburger Tor',52.5163,13.3777],['capitol','Reichstag',52.51861,13.37611],['church','Kölner Dom',50.94139,6.95833],['castle','Schloss Neuschwanstein',47.5575,10.74944],['forest','Schwarzwald',48.25,8.05],['forest','Nationalpark Bayerischer Wald',48.96667,13.38333],
 ['tower','Eiffel Tower',48.85822,2.2945],['gate','Arc de Triomphe',48.87378,2.29503],['church','Notre-Dame de Paris',48.85306,2.35],['tower','Big Ben',51.5007,-.1245],['bridge','Tower Bridge',51.5056,-.0753],['stadium','Colosseum',41.8903,12.4922],['tower','Leaning Tower of Pisa',43.72306,10.39639],['church','Sagrada Família',41.40369,2.17433],['columns','Acropolis',37.97167,23.72611],
 ['pyramid','Great Pyramid of Giza',29.97917,31.13417],['peaks','Table Mountain',-33.96218,18.40988],['monument','African Renaissance Monument',14.72222,-17.495],['monument','Christ the Redeemer',-22.95194,-43.21056],['dome','Sydney Opera House',-33.85681,151.21514],['tower','Tokyo Tower',35.65861,139.74556],['tower','Burj Khalifa',25.1972,55.2742],['tower','CN Tower',43.64256,-79.38708],['castle','Parliament Hill',45.42472,-75.69944],['dome','Taj Mahal',27.175,78.0419]
].map(function(a){return{k:a[0],name:a[1],lat:a[2],lon:a[3],w:0,from:5}});
/* what the map itself knows. Each: the layer, and a feature -> look, how important (smaller goes first) and from which zoom on. null = no sticker */
var FROM={
 place:function(q){var r=q.rank;return q.class==='city'&&r>0?{k:'downtown',w:r<=4?1.5:2.5,from:r<=3?5:r<=5?6:r<=7?7.5:r<=10?9:11}:null},
 aerodrome_label:function(q){return q.iata&&(q.class==='international'||q.class==='public'||q.class==='regional')?{k:'airport',w:q.class==='international'?1:2,from:q.class==='regional'?10:8}:null},
 park:function(q){var c=String(q.class||'');if(!(q.rank<=2))return null;return/^national_park/.test(c)?{k:'peaks',w:2,from:7}:/national_(seashore|lakeshore)/.test(c)?{k:'beach',w:2,from:7}:/national_forest/.test(c)?{k:'forest',w:2,from:7}:/state_(park|forest)/.test(c)?{k:'forest',w:4,from:10}:null},
 poi:function(q){if(q.class==='hospital'&&q.subclass==='hospital')return{k:'hospital',w:3,from:12};if(q.class==='stadium'&&q.rank<=13)return{k:'stadium',w:5,from:13};if(q.class==='college'&&q.subclass==='university')return{k:'university',w:5,from:13};return null}};
function read(layer,features){var out=[];(features||[]).forEach(function(f){var q=f.properties||{},g=f.geometry||{},n=q['name:latin']||q.name;if(!n||n.length>55||g.type!=='Point')return;var s=FROM[layer](q),c=g.coordinates;if(s)out.push({k:s.k,w:s.w,from:s.from,name:s.k!=='downtown'?n:c[0]<-52&&c[1]>24.5?'Downtown '+n:n+' city center',lat:c[1],lon:c[0]})});return out}
function words(s){return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').replace(/^the /,'').trim()}
/* the same place out of two sources, or twice out of two tiles, counts once: the first stays */
function once(L){var out=[];L.forEach(function(s){var n=words(s.name);if(!out.some(function(o){return o.k===s.k&&Math.abs(o.lat-s.lat)<(o.n===n?1:.01)&&Math.abs(o.lon-s.lon)<(o.n===n?1.3:.01)}))out.push(Object.assign({n:n},s))});return out}
var MOST=13,TRIP=5,UP=26,ROOM=55,EDGE=29;
/* how many at once: 13 on a phone, 21 on a tablet. On a trip 5 and 8 */
function many(w,h,trip){var a=w*h/3e5;return trip?a>=1.6?8:TRIP:Math.max(MOST,Math.min(21,Math.round(MOST*a)))}
/* the World Heritage sites next to the famous places. One that is there already is only marked */
function join(L,H){var T=L.map(function(p){return Object.assign({n:plain(p.name)},p)}),out=[];(H||[]).forEach(function(a){var n=plain(a[1]),o=T.filter(function(p){return Math.abs(p.lat-a[2])<(p.n===n?2:.013)&&Math.abs(p.lon-a[3])<(p.n===n?2:.013)})[0];if(o)o.heritage=true;else if(ART[a[0]])out.push({k:a[0],name:a[1],lat:a[2],lon:a[3],w:1.7,from:5,heritage:true,n:n})});return T.concat(out)}
/* which ones show: the important ones first, always in the same order, so nothing blinks. held = what stands there already: shops, Home, Work */
function choose(L,w,h,held,most){var out=[];L.filter(function(s){return s.x>=EDGE&&s.y>=EDGE&&s.x<=w-EDGE&&s.y<=h-EDGE}).sort(function(a,b){return a.w-b.w||(a.name<b.name?-1:1)}).forEach(function(s){
  if(out.length<most&&out.every(function(o){return Math.hypot(s.x-o.x,s.y-o.y)>=ROOM})&&(held||[]).every(function(o){return Math.hypot(s.x-o.x,s.y-o.y)>=55}))out.push(s)});return out}
var api={ART:ART,svg:svg,LAND:LAND,read:read,once:once,choose:choose,many:many,join:join,MOST:MOST,TRIP:TRIP};
/* a famous place by the name people really use: "Big Bend" is the national park, not the river bend in South Dakota. The whole name, or a national park without those two words */
function plain(t){return String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’.]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/^the /,'')}
function famous(q){var w=plain(q),p=w&&famous.all.filter(function(p){var n=plain(p.name);return n===w||n.replace(/ national (park|seashore)$/,'')===w})[0];return p?{label:p.name,lat:p.lat,lon:p.lon,k:p.k}:null}
famous.all=LAND;api.famous=famous;
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
root.TreadFamous=famous;
if(root.TREAD_CARDS||!root.TreadNav||!document.getElementById('driver'))return;
var GO='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M12.500 6l6 6-6 6"/></svg>',BUTTONS=['#nvtg','#nvrc','#dock-fab','#traepill','#nvinfo'],on={},all=LAND,seen='',when=0,hush=0;
function quiet(){clearTimeout(hush);for(var n in on)if(on[n].e.classList.contains('ask')){on[n].e.classList.remove('ask');on[n].e.firstChild.setAttribute('aria-expanded','false')}}
/* the piece and its card: a photo (233 x 144), what it is, how far, and one button. The photo comes when it comes, the card does not wait for it */
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x)e.textContent=x;return e}
function make(s){var e=el('div','piece sticker'),t=el('button','st'),w=el('div','card'),b=el('b','',s.name),what=el('p'),m=el('small'),go=el('button','go'),f=el('figure','wait'),asked=false;t.type=go.type='button';t.innerHTML=svg(s.k);t.setAttribute('aria-label',s.name);t.setAttribute('aria-expanded','false');e.dataset.name=s.name;go.innerHTML='Take me there'+GO;w.setAttribute('role','dialog');w.setAttribute('aria-label',s.name);w.append(f,b,what,m,go);e.append(t,w);what.hidden=true;
 function fit(){if(!e.classList.contains('ask'))return;w.style.marginLeft=w.style.marginTop='';w.classList.remove('up');if(root.TreadUp&&TreadUp.get())return;var h=document.getElementById('nvmap').getBoundingClientRect(),r=w.getBoundingClientRect(),end=h.right-8;if(r.bottom>h.bottom-8&&t.getBoundingClientRect().top-r.height>h.top+8){w.classList.add('up');r=w.getBoundingClientRect()}
  ['#traepill','#dock-fab','#nvrc'].forEach(function(q){var b=document.querySelector(q);b=b&&b.getBoundingClientRect();if(b&&b.width&&b.left<h.right&&b.left>h.left+h.width/2&&b.top<r.bottom&&b.bottom>r.top)end=Math.min(end,b.left-8)});       // never under a button
  var o=r.right>end?Math.max(end-r.right,h.left+8-r.left):Math.max(0,h.left+8-r.left);if(o)w.style.marginLeft=o+'px'}
 function none(){f.remove();fit()}
 function show(d){what.textContent=d&&d.what||'';what.hidden=!what.textContent;var q=d&&d.photo;if(!q||!/^\/api\/place\/[0-9a-f]+$/.test(q.src))return none();var i=new Image();i.alt='';i.onerror=none;i.onload=function(){var c=el('a');c.append(el('i','',q.by),' · '+q.licence);c.target='_blank';c.rel='noopener noreferrer';if(/^https:\/\/commons\.wikimedia\.org\//.test(q.link))c.href=q.link;f.className='';f.append(i,c)};i.src=q.src;fit()}
 t.addEventListener('click',function(v){v.stopPropagation();var open=e.classList.contains('ask');quiet();if(open)return;m.textContent=[s.heritage?'World Heritage':'',TreadNav.far(s)].filter(Boolean).join(' · ');e.classList.add('ask');t.setAttribute('aria-expanded','true');fit();stay();if(!asked){asked=true;TreadMaps.place(s).then(show,function(){show(null)})}});
 w.addEventListener('click',function(v){v.stopPropagation();stay()});
 go.addEventListener('click',function(){quiet();TreadNav.to({lat:s.lat,lon:s.lon,label:s.name})});
 return e}
function stay(){clearTimeout(hush);hush=setTimeout(quiet,21000)}
document.addEventListener('pointerdown',function(e){if(!(e.target.closest&&e.target.closest('.sticker')))quiet()},true);
function look(){var g=root.__treadGL,m=g&&g.map;if(!m||!root.maplibregl||document.hidden||document.getElementById('nvstage').classList.contains('road'))return;
 var z=m.getZoom(),c=m.getCenter(),at=[z.toFixed(1),c.lat.toFixed(z>11?3:1),c.lng.toFixed(z>11?3:1)].join(),now=Date.now();
 if(at!==seen&&now-when>2100||now-when>21000){seen=at;when=now;var R=1.5*Math.max(m.getContainer().clientWidth,m.getContainer().clientHeight)/512*360/Math.pow(2,z),L=famous.all.filter(function(s){return Math.abs(s.lat-c.lat)<R&&Math.abs(((s.lon-c.lng)%360+540)%360-180)<R});Object.keys(FROM).forEach(function(k){try{L=L.concat(read(k,m.querySourceFeatures('ofm',{sourceLayer:k})))}catch(e){}});all=once(L)}
 var b=m.getBounds(),k=m.getContainer(),P=TreadNav.places(),held=[P.home,P.work].filter(Boolean).map(function(q){return m.project([q.lon,q.lat])}).concat(root.TreadShops||[],BUTTONS.map(function(q){var e=document.querySelector(q),r=e&&e.getBoundingClientRect(),h=k.getBoundingClientRect();return r&&r.width?{x:r.left+r.width/2-h.left,y:r.top+r.height/2-h.top}:null}).filter(Boolean)),
     want=choose(all.filter(function(s){return z>=s.from&&b.contains([s.lon,s.lat])}).map(function(s){var q=m.project([s.lon,s.lat]);return Object.assign({x:q.x,y:q.y-UP},s)}),k.clientWidth,k.clientHeight,held,many(k.clientWidth,k.clientHeight,!!(TreadNav.dest&&TreadNav.dest()))),
     up=root.TreadUp?TreadUp.get():0,keep={};
 want.forEach(function(s){var n=s.k+'|'+s.name;keep[n]=1;if(!on[n]){var e=make(s);on[n]={e:e,m:new maplibregl.Marker({element:e,anchor:'center',offset:[0,-UP]}).setLngLat([s.lon,s.lat]).addTo(m)}}on[n].m.setRotation(up)});
 for(var n in on)if(!keep[n]&&!on[n].e.classList.contains('ask')){on[n].m.remove();delete on[n]}}
setInterval(look,610);
(function ask(n){setTimeout(function(){TreadMaps.heritage().then(function(H){famous.all=join(LAND,H);seen='';when=0}).catch(function(){if(n<5)ask(n+1)})},n*n*21000+3400)})(0);
})(typeof window!=='undefined'?window:globalThis);
