/* The sponsor's card. Who is on it comes from /api/sponsors, which the owner fills on /admin/sponsors: a name, a link, up to three pictures
   (4:1, they take turns while the card stands there) and a last day. With nobody on it, it advertises itself, like an empty billboard.
   It takes its cues from the trip card and is never there without it. The route starts: the trip card first, this one 5 seconds later, up from the bottom edge, then away again.
   Next stop: once more, and so on, once per stop. The route ends: both are gone together. The trip card moves up to make room and is otherwise left alone.
   Only while the car stands still, and only when the phone knows where it is. Never in Trae's voice. Nothing is counted, and nothing about the driver is sent. */
(function(root){
'use strict';
var BOARD=[['Your business here','Advertise with us'],['Own a business?','Put it on the map'],['This spot is open','Right here, every trip']].map(function(b){return{name:b[0],tag:b[1],text:true}});
/* several sponsors share the place: every phone begins with another one, then they take turns, so nobody is always first */
var STAY=21000,AFTER=5000,STILL=55000,PARKED=5000,FAST=2.5;            // in sight (ms); behind the trip card; standing still that long to be a stop, and once arrived; moving (m/s)
var TURNS={1:[21000],2:[13000,8000],3:[8000,8000,5000]};               // how long each picture is in sight. Together: STAY
var safe=function(l){return !l||/^https:\/\//.test(l)};
function running(list,day){return (Array.isArray(list)?list:[]).filter(function(s){return s&&s.name&&s.pics&&s.pics.length&&s.pics.length<4&&safe(s.link)&&s.pics.every(function(p){return safe(p.link)&&/^\/api\/sponsors\/[0-9a-f]+\.webp$/.test(p.src)})&&(!s.until||day<=s.until)})}
/* which picture stands there after ms: the turns go on where the last card began plus one, so none is always first */
function turn(n,ms){var t=TURNS[n]||TURNS[1],i=0;while(i<t.length-1&&ms>=t[i]){ms-=t[i];i++}return i}
function quiet(o){return !o.road&&!o.busy&&o.now-(o.fix||0)<STILL&&o.now-o.moved>=(o.end?PARKED:STILL)}
/* what is waiting: 'start' once per trip, gone when the car sets off; 'stop' once per stop after that. t = the trip or null, k = what is remembered */
function moment(k,t,rolling,over){if(over)k.id=null;                      // the route has ended: the next one is a new trip, even to the same place
 if(t&&t.live&&t.id!==k.id){k.id=t.id;k.wait='start';k.drove=false}
 if(!t||rolling){k.wait='';k.drove=k.drove||!!rolling}else if(k.drove){k.drove=false;k.wait='stop'}return k.wait||''}
/* moving: the phone says so, or, where it gives no speed, the place itself has changed by more than the position can wobble */
function motion(m,g){if(!g||!g.pos)return false;var r=Math.PI/180,p=m.at,far=p?6371000*Math.hypot((g.pos[0]-p[0])*r,(g.pos[1]-p[1])*r*Math.cos(p[0]*r)):0;
 if(p&&far<=Math.max(55,2*Math.max(g.acc||0,m.acc||0))){if((g.acc||0)<(m.acc||0)){m.at=g.pos.slice();m.acc=g.acc||0}return g.speed>FAST}   // a rough position that turns exact jumps, and that is no driving
 m.at=g.pos.slice();m.acc=g.acc||0;return !!p||g.speed>FAST}
if(typeof module!=='undefined'){module.exports={running:running,turn:turn,TURNS:TURNS,STAY:STAY,quiet:quiet,motion:motion,moment:moment};return}
var d=new Date(),day=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
var all=BOARD,next=null,home=document.getElementById('driver');
if(!home||root.TREAD_CARDS)return;
var a=document.createElement('a'),name=document.createElement('b'),tag=document.createElement('small'),n=Math.floor(Math.random()*all.length),first=0,shown=-1,shots=[],since=0,moved=-1e12,due=0,till=0,track={},trip={},was='',$=function(s){return document.querySelector(s)};
a.id='sponsor';a.target='_blank';a.rel='noopener noreferrer sponsored';
var words=document.createElement('span');words.className='words';words.append(name,tag);var label=document.createElement('i');label.textContent='Ad';a.append(words,label);home.appendChild(a);
function face(k){var s=all[n];if(k===shown||!shots.length)return;shown=k;shots.forEach(function(e,q){e.classList.toggle('on',q===k);e.classList.toggle('gone',q===(k+shots.length-1)%shots.length&&shots.length>1)});
 var l=s.pics[k].link||s.link;if(l)a.href=l;else a.removeAttribute('href')}
function put(){var s=all[n];shots.forEach(function(e){e.remove()});shots=[];shown=-1;words.hidden=!!s.pics;label.hidden=!s.pics;a.classList.toggle('pic',!!s.pics);a.removeAttribute('href');
 a.setAttribute('aria-label',s.pics?'Sponsored: '+s.name:s.tag+': '+s.name);if(!s.pics){name.textContent=s.name;tag.textContent=s.tag;return}
 s.pics.forEach(function(p){var e=document.createElement('span'),b=document.createElement('span'),i=document.createElement('img');e.className='shot';b.className='back';b.style.backgroundImage='url("'+p.src+'")';i.alt='';i.src=p.src;e.append(b,i);a.insertBefore(e,label);shots.push(e)});
 first%=shots.length;face(first)}
/* the list: asked for once, used from the next card on. Pictures that do not arrive never leave an empty card behind */
function ready(s){return Promise.all(s.pics.map(function(p){return new Promise(function(ok){var i=new Image();i.onload=function(){ok(true)};i.onerror=function(){ok(false)};i.src=p.src})})).then(function(r){s.pics=s.pics.filter(function(p,q){return r[q]});return s})}
fetch('/api/sponsors').then(function(r){return r.ok?r.json():{}}).then(function(j){return Promise.all(running(j.sponsors,day).map(ready))}).then(function(l){l=l.filter(function(s){return s.pics.length});if(l.length){next=l;if(!till)take()}}).catch(function(){});
function take(){if(!next)return;all=next;next=null;n=Math.floor(Math.random()*all.length);first=0;put()}
function up(s){var e=$(s);return !!e&&!e.hidden&&e.getClientRects().length>0}
function show(on){a.classList.toggle('up',on);document.body.classList.toggle('sponsored',on);a.tabIndex=on?0:-1;a.setAttribute('aria-hidden',String(!on))}
function look(){var nav=root.TreadNav,g=nav&&nav.gps(),t=nav&&nav.trip(),now=Date.now(),on=till>0,rolling=motion(track,g),id=trip.id;if(rolling)moved=now;
 var m=moment(trip,t,rolling,!document.body.dataset.route);if(trip.id!==id){due=now+AFTER;if(on){show(false);till=0;on=false}}   // a new route: never together with its trip card
 var ok=!!m&&!!document.body.dataset.route&&quiet({end:!!(t&&t.arrived),road:$('#nvstage').classList.contains('road'),busy:!!$('#dock.open')||!!$('#nvpanel:not(.collapsed):focus-within')||up('#nvsheet')||up('#nvpl'),fix:g&&g.pos?g.ts:0,now:now,moved:moved});
 if(on&&(!ok||now>=till)){show(false);if(now>=till){trip.wait='';setTimeout(function(){if(next){take();return}n=(n+1)%all.length;if(!n)first++;put()},700)}else due=now+AFTER;till=0}   // seen: done until the next stop, and the next logo waits. Cut short: again a little later
 else if(!on&&!up('.nvsum'))due=Math.max(due,now+AFTER);   // the trip card is out of sight: when it is back, it comes first
 else if(!on&&ok&&now>=due){till=now+STAY;since=now;face(first);show(true)}
 else if(on&&shots.length)face((first+turn(shots.length,now-since))%shots.length)}
put();show(false);setInterval(look,250);
})(typeof window!=='undefined'?window:globalThis);
