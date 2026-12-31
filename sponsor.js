/* The sponsor's card. Who is on it comes from /api/sponsors, which the owner fills on /admin/sponsors: a name, a link, up to three pictures
   (4:1, they take turns while the card stands there) and a last day. With nobody on it, it advertises itself, like an empty billboard.
   Two buckets with the same rhythm, each with its own campaigns and its own pause (the owner's, on /admin/sponsors): on a trip, and on the open map while there is no trip.
   On a trip it comes 5 seconds after the trip card, on the open map 5 seconds after the map. Up from the bottom edge, it stands 24 seconds, is away for a while, and comes again.
   A trip starts or ends: the card goes, and the other bucket takes over. The trip card moves up to make room and is otherwise left alone.
   Each picture has its own tap: it opens a link, leads to the shop, or calls it.
   Never while driving: the moment the car rolls it goes, and it stays away until the car has stood for a while, so not at a red light either. Never in Trae's voice, never over the camera.
   A campaign may be meant for the surroundings of one place: this phone checks that itself, its position goes nowhere. What is sent is that a card was seen or tapped, and nothing about the driver. */
(function(root){
'use strict';
var BOARD=[['Your business here','Advertise with us'],['Own a business?','Put it on the map'],['This spot is open','Right here on the map']].map(function(b){return{name:b[0],tag:b[1],link:'/campaigns',text:true}});
/* several campaigns share the place: see draw */
var STAY=24000,AFTER=5000,AWAY={trip:13000,map:13000};                                 // in sight (ms); behind the trip card or the open map; away until the next one, unless the owner set another pause for that bucket
var SEEN=5000;                                                         // it counts as seen after this long
var ROLLS=2.5,PARKED=144000;                                           // m/s: this is driving; and this long after it (ms) it is still a drive
var EACH=8000;                                                         // several pictures take turns, this long each. One alone stays the whole time
var safe=function(l){return !l||/^https:\/\//.test(l)};
/* a tap that is more than a link: {act:'go',to:{lat,lon,name}} or {act:'call',phone} */
function does(p){var t=p&&p.tap;return !!t&&(t.act==='go'?!!t.to&&!!t.to.name&&isFinite(t.to.lat)&&isFinite(t.to.lon):t.act==='call'&&/^\+?[0-9]{7,15}$/.test(t.phone))}
function running(list,day){return (Array.isArray(list)?list:[]).filter(function(s){return s&&s.name&&s.pics&&s.pics.length&&s.pics.length<4&&safe(s.link)&&s.pics.every(function(p){return p&&safe(p.link)&&(!p.tap||does(p))&&/^\/api\/sponsors\/[0-9a-f]+\.webp$/.test(p.src)})&&(!s.until||day<=s.until)})}
/* rolled = when the car last rolled. Before the first time it stands where the trip begins */
function driving(rolled,now){return rolled>0&&now-rolled<PARKED}
/* which turn it is after ms */
function turn(n,ms){return n>1?Math.min(Math.floor(ms/EACH),Math.ceil(STAY/EACH)-1):0}
/* chance, at two levels. Which campaign: drawn anew every time the card comes up, each with the same chance, however many one sponsor has.
   And its pictures: shuffled every time, so any of them can open. Two take turns, three are all seen */
function draw(n,rnd){return Math.min(n-1,Math.floor((rnd||Math.random)()*n))}
function shuffle(n,rnd){var o=[],i,k,t;for(i=0;i<n;i++)o.push(i);for(i=n-1;i>0;i--){k=draw(i+1,rnd);t=o[i];o[i]=o[k];o[k]=t}return o}
/* the campaigns of one bucket. 'both' is in both, 'pin' is only a logo on the map (pins.js) and in neither. One without a bucket belongs to the trip, as they all did */
function bucket(list,place){return list.filter(function(s){var w=s.spot||'trip';return w==='both'||w===place})}
/* the campaigns meant for where this phone is now: those for everywhere, and those whose place is near enough */
function local(list,pos){return list.filter(function(s){var z=s.area;if(!z)return true;if(!pos)return false;var r=Math.PI/180,x=Math.sin((z.lat-pos[0])*r/2),y=Math.sin((z.lon-pos[1])*r/2);
 return 2*6371*Math.asin(Math.min(1,Math.sqrt(x*x+Math.cos(pos[0]*r)*Math.cos(z.lat*r)*y*y)))<=z.miles*1.609344})}
if(typeof module!=='undefined'){module.exports={driving:driving,does:does,running:running,turn:turn,draw:draw,shuffle:shuffle,local:local,bucket:bucket};return}
var d=new Date(),day=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
var all=[],next=null,heard=false,home=document.getElementById('driver');
if(!home||root.TREAD_CARDS)return;
var a=document.createElement('a'),name=document.createElement('b'),tag=document.createElement('small'),cur=BOARD[0],told=true,order=[0],shown=-1,shots=[],since=0,due=0,till=0,at=null,$=function(s){return document.querySelector(s)};
a.id='sponsor';a.target='_blank';a.rel='noopener noreferrer sponsored';
var words=document.createElement('span');words.className='words';words.append(name,tag);var label=document.createElement('i');label.textContent='Ad';a.append(words,label);home.appendChild(a);
/* the next one always enters from the right, also when it left to the left a moment ago: it is put back there first, unseen */
function face(k){var s=cur;if(k===shown||!shots.length)return;var old=shown,e=shots[k];shown=k;
 e.style.transition='none';e.classList.remove('gone');void e.offsetWidth;e.style.transition='';
 shots.forEach(function(x,q){x.classList.toggle('on',q===k);x.classList.toggle('gone',q===old)});
 var p=s.pics[k],t=does(p)?p.tap:null,l=t?(t.act==='go'?'#':'tel:'+t.phone):p.link||s.link;if(l)a.href=l;else a.removeAttribute('href');
 if(t)a.removeAttribute('target');else a.target='_blank';
 a.setAttribute('aria-label','Sponsored: '+s.name+(t?t.act==='go'?'. Get directions':'. Call':''))}
function put(){var s=cur;shots.forEach(function(e){e.remove()});shots=[];shown=-1;words.hidden=!!s.pics;label.hidden=!s.pics;a.classList.toggle('pic',!!s.pics);a.removeAttribute('href');
 a.setAttribute('aria-label',s.pics?'Sponsored: '+s.name:s.tag+': '+s.name);if(!s.pics){name.textContent=s.name;tag.textContent=s.tag;a.href=s.link;return}
 s.pics.forEach(function(p){var e=document.createElement('span'),b=document.createElement('span'),i=document.createElement('img');e.className='shot';b.className='back';b.style.backgroundImage='url("'+p.src+'")';i.alt='';i.src=p.src;e.append(b,i);a.insertBefore(e,label);shots.push(e)});
 order=shuffle(shots.length);face(order[0])}
/* the list and the pause: asked for when the app opens, at every new trip and at its end, used from the next card on. Pictures that do not arrive never leave an empty card behind */
function ready(s){return Promise.all(s.pics.map(function(p){return new Promise(function(ok){var i=new Image();i.onload=function(){ok(true)};i.onerror=function(){ok(false)};i.src=p.src})})).then(function(r){s.pics=s.pics.filter(function(p,q){return r[q]});return s})}
var asked=0;
function ask(){asked=Date.now();var p=fetch('/api/sponsors').then(function(r){return r.ok?r.json():{}}).then(function(j){[['trip',j.away],['map',j.away_map]].forEach(function(q){if(q[1]>=1&&q[1]<=610)AWAY[q[0]]=q[1]*1000});return j.sponsors||[]});
 p.then(function(l){return Promise.all(running(l,day).map(ready))}).then(function(l){next=l.filter(function(s){return s.pics.length})}).catch(function(){}).then(function(){heard=true});return p}
root.TreadBoard=ask().catch(function(){return[]});   // pins.js reads the same list
/* drawn at the very moment the card comes up, so it knows where the phone is. Nobody for this place: it advertises itself */
function pick(pos,place){if(next){all=next;next=null}var l=local(bucket(all,place),pos);if(!l.length)l=BOARD;cur=l[draw(l.length)];told=!cur.id;put()}
/* one more seen, or tapped. The owner can leave his own phone out, on /admin/results */
function tell(what){if(!cur.id)return;try{if(localStorage.getItem('tread-nocount'))return}catch(e){}
 fetch('/api/sponsors/count',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({id:cur.id,what:what,place:at==='map'?'map':'trip'})}).catch(function(){})}
a.addEventListener('click',function(e){if(!a.hasAttribute('href'))return;tell('tap');var on=cur.pics&&cur.pics[shown];if(!does(on)||on.tap.act!=='go')return;
 e.preventDefault();tell('go');var t=on.tap.to,p={lat:t.lat,lon:t.lon,label:t.name.toLowerCase().indexOf(cur.name.toLowerCase())===0?t.name:cur.name+', '+t.name};if(root.TreadTalk&&TreadTalk.stop)TreadTalk.stop(p);else TreadNav.to(p)});   // a picture without a link opens nothing, so it is no tap
function up(s){var e=$(s);return !!e&&!e.hidden&&e.getClientRects().length>0}
function show(on){a.classList.toggle('up',on);document.body.classList.toggle('sponsored',on);a.tabIndex=on?0:-1;a.setAttribute('aria-hidden',String(!on))}
var rolled=0,mark=null;
/* some phones tell no speed: then 34 m in 8 seconds do */
function rolling(g,now){if(!g||!g.pos||now-g.ts>30000)return false;if(g.speed>ROLLS)return true;if(g.acc>34||mark&&now-mark.t<8000)return false;var r=Math.PI/180,m=mark,p=g.pos;mark={t:now,p:p.slice()};
 return !!m&&now-m.t<13000&&6371000*Math.hypot((p[0]-m.p[0])*r,(p[1]-m.p[1])*r*Math.cos(p[0]*r))>34}
function look(){var nav=root.TreadNav,g=nav&&nav.gps(),t=nav&&nav.trip(),now=Date.now(),on=till>0,place=document.body.dataset.route?'trip':'map',is=place==='map'?'map':t&&up('.nvsum')?t.id:null;
 function away(ms){if(on)show(false);on=false;till=0;due=now+ms}
 if(rolling(g,now))rolled=now;
 if(driving(rolled,now)){away(AFTER);return}                                                       // eyes on the road
 if(is===null){away(AFTER);at=null;return}                                                          // the trip card comes first
 if(is!==at){if(now-asked>21000)ask();at=is;away(AFTER)}                                            // the map opens, a new route, or the end of one
 var ok=!!nav&&heard&&!$('#nvstage').classList.contains('road')&&!$('#nvpanel:not(.collapsed):focus-within')&&!$('#install.up')&&!['#nvsheet','#nvpl','#shop','#tell'].some(up);
 if(on&&!ok)away(AFTER);                                                                            // cut short: again a little later, drawn anew
 else if(on&&now>=till)away(AWAY[place]);
 else if(!on&&ok&&now>=due){till=now+STAY;since=now;pick(g&&g.pos,place);show(true)}
 else if(on){if(!told&&now-since>=SEEN&&!document.hidden){told=true;tell('seen')}if(shots.length)face(order[turn(shots.length,now-since)%shots.length])}}
put();show(false);setInterval(look,250);
})(typeof window!=='undefined'?window:globalThis);
