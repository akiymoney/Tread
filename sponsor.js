/* The sponsor's card. Who is on it comes from /api/sponsors, which the owner fills on /admin/sponsors: a name, a link, up to three pictures
   (4:1, they take turns while the card stands there) and a last day. With nobody on it, it advertises itself, like an empty billboard.
   It takes its cues from the trip card and is never there without it. The trip card first, this one 5 seconds later, up from the bottom edge. It stands 24 seconds, is away for a while (the owner sets it on /admin/sponsors), and comes again, as long as the trip card is up.
   The route ends: both are gone together. The trip card moves up to make room and is otherwise left alone.
   Each picture has its own tap: it opens a link, leads to the shop, or calls it.
   While the car moves it is one still photo: they only take turns while it stands. Never in Trae's voice, never over the camera.
   A campaign may be meant for the surroundings of one place: this phone checks that itself, its position goes nowhere. What is sent is that a card was seen or tapped, and nothing about the driver. */
(function(root){
'use strict';
var BOARD=[['Your business here','Advertise with us'],['Own a business?','Put it on the map'],['This spot is open','Right here, every trip']].map(function(b){return{name:b[0],tag:b[1],link:'/campaigns',text:true}});
/* several campaigns share the place: see draw */
var STAY=24000,AFTER=5000,AWAY=13000,STILL=5000,FAST=2.5;              // in sight (ms); behind the trip card; away until the next one, unless the owner set another pause; standing that long is standing; moving (m/s)
var SEEN=5000;                                                         // it counts as seen after this long
var EACH=8000;                                                         // several pictures take turns, this long each. One alone stays the whole time
var safe=function(l){return !l||/^https:\/\//.test(l)};
/* a tap that is more than a link: {act:'go',to:{lat,lon,name}} or {act:'call',phone} */
function does(p){var t=p&&p.tap;return !!t&&(t.act==='go'?!!t.to&&!!t.to.name&&isFinite(t.to.lat)&&isFinite(t.to.lon):t.act==='call'&&/^\+?[0-9]{7,15}$/.test(t.phone))}
function running(list,day){return (Array.isArray(list)?list:[]).filter(function(s){return s&&s.name&&s.pics&&s.pics.length&&s.pics.length<4&&safe(s.link)&&s.pics.every(function(p){return p&&safe(p.link)&&(!p.tap||does(p))&&/^\/api\/sponsors\/[0-9a-f]+\.webp$/.test(p.src)})&&(!s.until||day<=s.until)})}
/* which turn it is after ms */
function turn(n,ms){return n>1?Math.min(Math.floor(ms/EACH),Math.ceil(STAY/EACH)-1):0}
/* chance, at two levels. Which campaign: drawn anew every time the card comes up, each with the same chance, however many one sponsor has.
   And its pictures: shuffled every time, so any of them can open. Two take turns, three are all seen */
function draw(n,rnd){return Math.min(n-1,Math.floor((rnd||Math.random)()*n))}
function shuffle(n,rnd){var o=[],i,k,t;for(i=0;i<n;i++)o.push(i);for(i=n-1;i>0;i--){k=draw(i+1,rnd);t=o[i];o[i]=o[k];o[k]=t}return o}
/* the campaigns meant for where this phone is now: those for everywhere, and those whose place is near enough */
function local(list,pos){return list.filter(function(s){var z=s.area;if(!z)return true;if(!pos)return false;var r=Math.PI/180,x=Math.sin((z.lat-pos[0])*r/2),y=Math.sin((z.lon-pos[1])*r/2);
 return 2*6371*Math.asin(Math.min(1,Math.sqrt(x*x+Math.cos(pos[0]*r)*Math.cos(z.lat*r)*y*y)))<=z.miles*1.609344})}
/* moving: the phone says so, or, where it gives no speed, the place itself has changed by more than the position can wobble */
function motion(m,g){if(!g||!g.pos)return false;var r=Math.PI/180,p=m.at,far=p?6371000*Math.hypot((g.pos[0]-p[0])*r,(g.pos[1]-p[1])*r*Math.cos(p[0]*r)):0;
 if(p&&far<=Math.max(55,2*Math.max(g.acc||0,m.acc||0))){if((g.acc||0)<(m.acc||0)){m.at=g.pos.slice();m.acc=g.acc||0}return g.speed>FAST}   // a rough position that turns exact jumps, and that is no driving
 m.at=g.pos.slice();m.acc=g.acc||0;return !!p||g.speed>FAST}
if(typeof module!=='undefined'){module.exports={does:does,running:running,turn:turn,draw:draw,shuffle:shuffle,local:local,motion:motion};return}
var d=new Date(),day=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
var all=BOARD,next=null,home=document.getElementById('driver');
if(!home||root.TREAD_CARDS)return;
var a=document.createElement('a'),name=document.createElement('b'),tag=document.createElement('small'),cur=BOARD[0],told=true,order=[0],shown=-1,shots=[],since=0,moved=-1e12,due=0,till=0,track={},trip=null,$=function(s){return document.querySelector(s)};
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
/* the list and the pause: asked for when the app opens and at every new trip, used from the next card on. Pictures that do not arrive never leave an empty card behind */
function ready(s){return Promise.all(s.pics.map(function(p){return new Promise(function(ok){var i=new Image();i.onload=function(){ok(true)};i.onerror=function(){ok(false)};i.src=p.src})})).then(function(r){s.pics=s.pics.filter(function(p,q){return r[q]});return s})}
var asked=0;
function ask(){asked=Date.now();var p=fetch('/api/sponsors').then(function(r){return r.ok?r.json():{}}).then(function(j){if(j.away>=1&&j.away<=610)AWAY=j.away*1000;return j.sponsors||[]});
 p.then(function(l){return Promise.all(running(l,day).map(ready))}).then(function(l){next=l.filter(function(s){return s.pics.length})}).catch(function(){});return p}
root.TreadBoard=ask().catch(function(){return[]});   // pins.js reads the same list
/* drawn at the very moment the card comes up, so it knows where the phone is. Nobody for this place: it advertises itself */
function pick(pos){if(next){all=next.length?next:BOARD;next=null}var l=local(all,pos);if(!l.length)l=BOARD;cur=l[draw(l.length)];told=!cur.id;put()}
/* one more seen, or tapped. The owner can leave his own phone out, on /admin/results */
function tell(what){if(!cur.id)return;try{if(localStorage.getItem('tread-nocount'))return}catch(e){}
 fetch('/api/sponsors/count',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({id:cur.id,what:what})}).catch(function(){})}
a.addEventListener('click',function(e){if(!a.hasAttribute('href'))return;tell('tap');var on=cur.pics&&cur.pics[shown];if(!does(on)||on.tap.act!=='go')return;
 e.preventDefault();tell('go');var t=on.tap.to,p={lat:t.lat,lon:t.lon,label:t.name.toLowerCase().indexOf(cur.name.toLowerCase())===0?t.name:cur.name+', '+t.name};if(root.TreadTalk&&TreadTalk.stop)TreadTalk.stop(p);else TreadNav.to(p)});   // a picture without a link opens nothing, so it is no tap
function up(s){var e=$(s);return !!e&&!e.hidden&&e.getClientRects().length>0}
function show(on){a.classList.toggle('up',on);document.body.classList.toggle('sponsored',on);a.tabIndex=on?0:-1;a.setAttribute('aria-hidden',String(!on))}
function look(){var nav=root.TreadNav,g=nav&&nav.gps(),t=nav&&nav.trip(),now=Date.now(),on=till>0;if(motion(track,g))moved=now;
 function away(ms){if(on)show(false);on=false;till=0;due=now+ms}
 if(!document.body.dataset.route||!up('.nvsum')){away(AFTER);trip=null;return}                     // the trip card comes first
 if(t&&t.id!==trip){if(now-asked>21000)ask();trip=t.id;away(AFTER)}                                                          // a new route
 var ok=!$('#nvstage').classList.contains('road')&&!$('#nvpanel:not(.collapsed):focus-within')&&!up('#nvsheet')&&!up('#nvpl')&&!up('#shop');
 if(on&&!ok)away(AFTER);                                                                            // cut short: again a little later, drawn anew
 else if(on&&now>=till)away(AWAY);
 else if(!on&&ok&&now>=due){till=now+STAY;since=now;pick(g&&g.pos);show(true)}
 else if(on){if(!told&&now-since>=SEEN&&!document.hidden){told=true;tell('seen')}if(shots.length&&now-moved>=STILL)face(order[turn(shots.length,now-since)%shots.length])}}
put();show(false);setInterval(look,250);
})(typeof window!=='undefined'?window:globalThis);
