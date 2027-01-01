/* Where the car is parked: a little car on the map, by itself. The phone notes the last place the car stood still after a drive; driving on wipes it. One tap, or "where did I park?", and it leads back there on foot.
   It lives on this phone only and is never sent anywhere. Without the open map there is nothing to note, and he says so. In a garage without a sky it is the last good position, mostly the entrance. */
(function(root){
'use strict';
var DRIVES=5,ROLLS=2.5,STANDS=1,SURE=34,AWAY=55,WALK=3000;                 // m/s: surely a car; still the car once it drove; it stands. m: how exact a position must be; from here on the sticker shows; farther than this nobody walks
/* one look at the GPS. s: {car: he drove, good: last exact place, spot: where it is parked or null}. Returns the next s */
function step(s,g){
  var v=g.speed||0,n={car:s.car,good:s.good,spot:s.spot};if(!g.pos||g.way&&g.way!=='car')return n;
  if(v>=DRIVES&&!(g.acc>89))n.car=true;if(!n.car)return n;
  if(!(g.acc>SURE))n.good={lat:g.pos[0],lon:g.pos[1]};
  if(v>=ROLLS){n.spot=null;return n}
  if(v<STANDS&&!n.spot&&n.good)n.spot={lat:n.good.lat,lon:n.good.lon,at:g.ts};
  else if(n.spot&&g.far!=null&&g.far>AWAY)n.car=false;                      // he walked off: from now on only a real drive counts
  return n}
function ago(ms){var m=Math.round(ms/60000);return m<2?'just now':m<55?m+' min ago':m<1440?Math.max(1,Math.round(m/60))+' hr ago':Math.round(m/1440)===1?'yesterday':Math.round(m/1440)+' days ago'}
var NONE='I don’t know where the car is. I note it when the map is open while you park, or when you say “I parked here”.';
var api={step:step,ago:ago,NONE:NONE,spot:[]};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
root.TreadCar=api;if(root.TREAD_CARDS||!root.TreadNav||!document.getElementById('driver'))return;
var N=TreadNav,KEY='tread-car',S={car:false,good:null,spot:null},pin=null,back=0,last=null,hush=0;
try{var k=JSON.parse(localStorage.getItem(KEY));if(k&&isFinite(k.lat)&&isFinite(k.lon)&&isFinite(k.at))S.spot={lat:k.lat,lon:k.lon,at:k.at}}catch(e){}
function keep(){try{if(S.spot)localStorage.setItem(KEY,JSON.stringify(S.spot));else localStorage.removeItem(KEY)}catch(e){}}
function put(n){var new1=n.spot!==S.spot;S=n;if(new1)keep()}
function gone(){return S.spot?N.meters(S.spot):null}
function home(){var h=N.places().home;return !!h&&!!S.spot&&Math.hypot((h.lat-S.spot.lat)*111195,(h.lon-S.spot.lon)*111195*Math.cos(h.lat*Math.PI/180))<89}
/* some phones tell no speed: then two positions do */
function speed(g){if(g.speed!=null&&isFinite(g.speed)){last=null;return g.speed}var v=last?last.v:0;if(last&&g.ts>last.t){var r=Math.PI/180;v=6371000*Math.hypot((g.pos[0]-last.p[0])*r,(g.pos[1]-last.p[1])*r*Math.cos(g.pos[0]*r))/Math.max(1,(g.ts-last.t)/1000)}if(!last||g.ts>last.t)last={t:g.ts,p:g.pos.slice(),v:v};return v}
api.forget=function(){put({car:false,good:null,spot:null});draw()};
api.here=function(){var g=N.gps();if(!g.pos||Date.now()-g.ts>13000||g.acc>SURE)return'I don’t have a good position right now. Try again in the open.';put({car:false,good:null,spot:{lat:g.pos[0],lon:g.pos[1],at:Date.now()}});draw();return'Got it. I’ll remember this spot.'};
api.tell=function(){if(!S.spot)return{text:NONE};var d=gone(),t=ago(Date.now()-S.spot.at);if(d!==null&&d<21)return{text:'It should be right here.'};return{go:true,text:'Your car is '+(d===null?'':N.dist(d)+' away, ')+'parked '+t+'.'}};
api.go=function(){var d=gone();if(!S.spot)return Promise.resolve(false);if(d!==null&&d<WALK){N.way('foot');back=Date.now()}return N.begin({lat:S.spot.lat,lon:S.spot.lon,label:'My car'})};
function make(){
  var e=document.createElement('div'),t=document.createElement('button'),w=document.createElement('span'),b=document.createElement('button');e.className='piece mycar';t.type=b.type='button';t.className='st';t.innerHTML=TreadFamous.svg('car');t.setAttribute('aria-label','My car');e.append(t,w);w.appendChild(b);
  function quiet(){clearTimeout(hush);e.classList.remove('ask')}
  t.addEventListener('click',function(v){v.stopPropagation();if(e.classList.contains('ask'))return quiet();b.textContent=e.classList.contains('on')?'Parked '+ago(Date.now()-S.spot.at):'Take me to my car · '+(N.far(S.spot)||ago(Date.now()-S.spot.at));e.classList.add('ask');clearTimeout(hush);hush=setTimeout(quiet,8000)});
  b.addEventListener('click',function(v){v.stopPropagation();quiet();if(!e.classList.contains('on'))api.go()});
  document.addEventListener('pointerdown',function(v){if(!e.contains(v.target))quiet()},true);return e}
/* not while he sits in it, and not at home: there the house stands already */
function draw(){
  var q=root.__treadGL,m=q&&q.map,d=gone(),g=N.goal(),to=!!g&&g.label==='My car'&&!!S.spot&&Math.abs(g.lat-S.spot.lat)<1e-5&&Math.abs(g.lon-S.spot.lon)<1e-5,show=!!S.spot&&(to||!home()&&!(d!==null&&d<AWAY)&&!(S.car&&d===null));
  if(!m||!root.maplibregl||!root.TreadFamous)return;document.body.classList.toggle('to-car',to);api.spot=show?[S.spot]:[];
  if(!show){if(pin){pin.m.remove();pin=null}return}
  if(!pin){pin={e:make()};pin.m=new maplibregl.Marker({element:pin.e,anchor:'center'}).setLngLat([S.spot.lon,S.spot.lat]).addTo(m)}
  pin.m.setLngLat([S.spot.lon,S.spot.lat]);pin.m.setRotation(root.TreadUp?TreadUp.get():0);pin.e.classList.toggle('on',to)}
setInterval(function(){
  var g=N.gps(),r=N.road();
  if(back&&!r&&Date.now()-back>34000){back=0;N.way('car')}                  // walked there and the walk is over: the next trip is by car again
  if(g.pos&&Date.now()-g.ts<5000)put(step(S,{pos:g.pos,acc:g.acc,ts:g.ts,speed:speed(g),way:r?r.way:'car',far:gone()}));
  if(!document.hidden)draw()},987);
})(typeof window!=='undefined'?window:globalThis);
