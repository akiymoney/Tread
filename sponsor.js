/* The sponsor's card. One entry per sponsor. With nobody in the list it advertises itself, like an empty billboard.
   {name:'Shop name', link:'https://...', logos:['data:image/svg+xml;base64,...'], until:'2027-01-31'}   until = last day, may be left out
   It takes its cues from the trip card and is never there without it. The route starts: the trip card first, this one 5 seconds later, up from the bottom edge, then away again.
   Next stop: once more, and so on, once per stop. The route ends: both are gone together. The trip card moves up to make room and is otherwise left alone.
   Only while the car stands still, and only when the phone knows where it is. Never in Trae's voice. Nothing is counted or sent. */
(function(root){
'use strict';
var LIST=[],BOARD=[['Your business here','Advertise with us'],['Own a business?','Put it on the map'],['This spot is open','Right here, every trip']].map(function(b){return{name:b[0],tag:b[1],text:true}});
/* several sponsors share the place: every phone begins with another one, then they take turns, so nobody is always first */
var STAY=21000,AFTER=5000,STILL=55000,PARKED=5000,FAST=2.5;            // in sight (ms); behind the trip card; standing still that long to be a stop, and once arrived; moving (m/s)
function running(list,day){return list.filter(function(s){return s&&s.name&&(!s.link||/^https:\/\//.test(s.link))&&(!s.until||day<=s.until)})}
function slides(list){var out=[];list.forEach(function(s){(s.logos&&s.logos.length?s.logos:['']).forEach(function(l){out.push({name:s.name,tag:s.tag||'Sponsored',link:s.link||'',logo:l,text:!!s.text})})});return out}
function quiet(o){return !o.road&&!o.busy&&o.now-(o.fix||0)<STILL&&o.now-o.moved>=(o.end?PARKED:STILL)}
/* what is waiting: 'start' once per trip, gone when the car sets off; 'stop' once per stop after that. t = the trip or null, k = what is remembered */
function moment(k,t,rolling,over){if(over)k.id=null;                      // the route has ended: the next one is a new trip, even to the same place
 if(t&&t.live&&t.id!==k.id){k.id=t.id;k.wait='start';k.drove=false}
 if(!t||rolling){k.wait='';k.drove=k.drove||!!rolling}else if(k.drove){k.drove=false;k.wait='stop'}return k.wait||''}
/* moving: the phone says so, or, where it gives no speed, the place itself has changed by more than the position can wobble */
function motion(m,g){if(!g||!g.pos)return false;var r=Math.PI/180,p=m.at,far=p?6371000*Math.hypot((g.pos[0]-p[0])*r,(g.pos[1]-p[1])*r*Math.cos(p[0]*r)):0;
 if(p&&far<=Math.max(55,2*Math.max(g.acc||0,m.acc||0))){if((g.acc||0)<(m.acc||0)){m.at=g.pos.slice();m.acc=g.acc||0}return g.speed>FAST}   // a rough position that turns exact jumps, and that is no driving
 m.at=g.pos.slice();m.acc=g.acc||0;return !!p||g.speed>FAST}
if(typeof module!=='undefined'){module.exports={running:running,slides:slides,quiet:quiet,motion:motion,moment:moment};return}
var d=new Date(),day=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
var paid=running(LIST,day),all=slides(paid.length?paid:BOARD),home=document.getElementById('driver');
if(!home||root.TREAD_CARDS)return;
var a=document.createElement('a'),img=document.createElement('span'),name=document.createElement('b'),tag=document.createElement('small'),n=Math.floor(Math.random()*all.length),moved=-1e12,due=0,till=0,track={},trip={},was='',$=function(s){return document.querySelector(s)};
a.id='sponsor';a.target='_blank';a.rel='noopener noreferrer sponsored';img.className='logo';
var words=document.createElement('span');words.className='words';words.append(name,tag);a.append(img,words);home.appendChild(a);
function put(){var s=all[n];name.textContent=s.name;tag.textContent=s.tag;img.hidden=s.text;if(s.link)a.href=s.link;else a.removeAttribute('href');a.setAttribute('aria-label',s.tag+': '+s.name);
 img.textContent='';if(s.logo){var i=document.createElement('img');i.alt='';i.src=s.logo;img.appendChild(i)}else img.textContent=s.name.charAt(0)}
function up(s){var e=$(s);return !!e&&!e.hidden&&e.getClientRects().length>0}
function show(on){a.classList.toggle('up',on);document.body.classList.toggle('sponsored',on);a.tabIndex=on?0:-1;a.setAttribute('aria-hidden',String(!on))}
function look(){var nav=root.TreadNav,g=nav&&nav.gps(),t=nav&&nav.trip(),now=Date.now(),on=till>0,rolling=motion(track,g),id=trip.id;if(rolling)moved=now;
 var m=moment(trip,t,rolling,!document.body.dataset.route);if(trip.id!==id){due=now+AFTER;if(on){show(false);till=0;on=false}}   // a new route: never together with its trip card
 var ok=!!m&&!!document.body.dataset.route&&quiet({end:!!(t&&t.arrived),road:$('#nvstage').classList.contains('road'),busy:!!$('#dock.open')||!!$('#nvpanel:not(.collapsed):focus-within')||up('#nvsheet')||up('#nvpl'),fix:g&&g.pos?g.ts:0,now:now,moved:moved});
 if(on&&(!ok||now>=till)){show(false);if(now>=till){trip.wait='';setTimeout(function(){n=(n+1)%all.length;put()},700)}else due=now+AFTER;till=0}   // seen: done until the next stop, and the next logo waits. Cut short: again a little later
 else if(!on&&!up('.nvsum'))due=Math.max(due,now+AFTER);   // the trip card is out of sight: when it is back, it comes first
 else if(!on&&ok&&now>=due){till=now+STAY;show(true)}}
put();show(false);setInterval(look,250);
})(typeof window!=='undefined'?window:globalThis);
