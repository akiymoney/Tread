/* The sponsor's card. Who is on it comes from /api/sponsors, which the owner fills on /admin/sponsors: a name, a link, up to three pictures
   (4:1, they take turns while the card stands there) and a last day. With nobody on it, it advertises itself, like an empty billboard.
   It takes its cues from the trip card and is never there without it. The route starts: the trip card first, this one 5 seconds later, up from the bottom edge, then away again.
   It comes back about every minute for as long as the car stands there with the trip card up, and at the next stop. The route ends: both are gone together. The trip card moves up to make room and is otherwise left alone.
   A campaign can be a story of three: the photo with the name on it, the offer, and what to do. This file draws the last two in the sponsor's color, and a tap on any of the three does the same: the way there, a call, or a page.
   Only while the car stands still, and only when the phone knows where it is. Never in Trae's voice.
   A campaign may be meant for the surroundings of one place: this phone checks that itself, its position goes nowhere. What is sent is that a card was seen or tapped, and nothing about the driver. */
(function(root){
'use strict';
var BOARD=[['Your business here','Advertise with us'],['Own a business?','Put it on the map'],['This spot is open','Right here, every trip']].map(function(b){return{name:b[0],tag:b[1],link:'/advertise',text:true}});
/* several campaigns share the place: see draw */
var STAY=24000,AFTER=5000,STILL=55000,PARKED=5000,FAST=2.5;            // in sight (ms); behind the trip card; standing still that long to be a stop, and once arrived; moving (m/s)
var GAP=55000;                                                         // the car still stands there: the next campaign this long after the last one left
var SEEN=5000;                                                         // it counts as seen after this long
var EACH=8000;                                                         // several pictures take turns, this long each. One alone stays the whole time
var safe=function(l){return !l||/^https:\/\//.test(l)};
/* what a tap can do: [the words, what the campaign must have for it] */
var ACTS={go:['Get directions','to'],call:['Call now','phone'],order:['Order now','link'],book:['Book now','link'],more:['Learn more','link']};
function story(s){var t=s&&s.story;return !!t&&t.kind==='story'&&!!t.offer&&/^#[0-9a-f]{6}$/.test(t.color)&&Object.prototype.hasOwnProperty.call(ACTS,t.act)&&(t.act==='go'?!!t.to&&isFinite(t.to.lat)&&isFinite(t.to.lon):t.act==='call'?/^\+?[0-9]{7,15}$/.test(t.phone):/^https:/.test(s.link))}
/* dark or white letters, whichever stands out more on that color */
function ink(h){var c=[1,3,5].map(function(i){var v=parseInt(h.slice(i,i+2),16)/255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)}),l=.2126*c[0]+.7152*c[1]+.0722*c[2];return(l+.05)/.055>1.05/(l+.05)?'#06101b':'#ffffff'}
/* a story plays 1, 2, 3, and so do pictures with an order of their own. The others take turns by chance */
function plays(s,n,rnd){return s.story?Array.apply(null,{length:n}).map(function(_,i){return i}):shuffle(n,rnd)}
function running(list,day){return (Array.isArray(list)?list:[]).filter(function(s){return s&&s.name&&(!s.story||s.story.kind==='order'||story(s))&&s.pics&&s.pics.length&&s.pics.length<4&&safe(s.link)&&s.pics.every(function(p){return safe(p.link)&&/^\/api\/sponsors\/[0-9a-f]+\.webp$/.test(p.src)})&&(!s.until||day<=s.until)})}
/* which turn it is after ms */
function turn(n,ms){return n>1?Math.min(Math.floor(ms/EACH),Math.ceil(STAY/EACH)-1):0}
/* chance, at two levels. Which campaign: drawn anew every time the card comes up, each with the same chance, however many one sponsor has.
   And its pictures: shuffled every time, so any of them can open. Two take turns, three are all seen */
function draw(n,rnd){return Math.min(n-1,Math.floor((rnd||Math.random)()*n))}
function shuffle(n,rnd){var o=[],i,k,t;for(i=0;i<n;i++)o.push(i);for(i=n-1;i>0;i--){k=draw(i+1,rnd);t=o[i];o[i]=o[k];o[k]=t}return o}
/* the campaigns meant for where this phone is now: those for everywhere, and those whose place is near enough */
function local(list,pos){return list.filter(function(s){var z=s.area;if(!z)return true;if(!pos)return false;var r=Math.PI/180,x=Math.sin((z.lat-pos[0])*r/2),y=Math.sin((z.lon-pos[1])*r/2);
 return 2*6371*Math.asin(Math.min(1,Math.sqrt(x*x+Math.cos(pos[0]*r)*Math.cos(z.lat*r)*y*y)))<=z.miles*1.609344})}
function quiet(o){return !o.road&&!o.busy&&o.now-(o.fix||0)<STILL&&o.now-o.moved>=(o.end?PARKED:STILL)}
/* what is waiting: 'start' once per trip, gone when the car sets off; 'stop' at every stop after that. It lasts until the car rolls again. t = the trip or null, k = what is remembered */
function moment(k,t,rolling,over){if(over)k.id=null;                      // the route has ended: the next one is a new trip, even to the same place
 if(t&&t.live&&t.id!==k.id){k.id=t.id;k.wait='start';k.drove=false}
 if(rolling){k.wait='';k.drove=true}else if(t&&k.drove){k.drove=false;k.wait='stop'}return t&&k.wait||''}   // the trip can blink away for a moment while a wobbling position is off the route: what is waiting stays
/* moving: the phone says so, or, where it gives no speed, the place itself has changed by more than the position can wobble */
function motion(m,g){if(!g||!g.pos)return false;var r=Math.PI/180,p=m.at,far=p?6371000*Math.hypot((g.pos[0]-p[0])*r,(g.pos[1]-p[1])*r*Math.cos(p[0]*r)):0;
 if(p&&far<=Math.max(55,2*Math.max(g.acc||0,m.acc||0))){if((g.acc||0)<(m.acc||0)){m.at=g.pos.slice();m.acc=g.acc||0}return g.speed>FAST}   // a rough position that turns exact jumps, and that is no driving
 m.at=g.pos.slice();m.acc=g.acc||0;return !!p||g.speed>FAST}
if(typeof module!=='undefined'){module.exports={story:story,ink:ink,plays:plays,ACTS:ACTS,running:running,turn:turn,draw:draw,shuffle:shuffle,local:local,quiet:quiet,motion:motion,moment:moment};return}
var d=new Date(),day=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
var all=BOARD,next=null,home=document.getElementById('driver');
if(!home||root.TREAD_CARDS)return;
var a=document.createElement('a'),name=document.createElement('b'),tag=document.createElement('small'),cur=BOARD[0],told=true,order=[0],shown=-1,shots=[],since=0,moved=-1e12,due=0,till=0,track={},trip={},was='',$=function(s){return document.querySelector(s)};
a.id='sponsor';a.target='_blank';a.rel='noopener noreferrer sponsored';
var words=document.createElement('span');words.className='words';words.append(name,tag);var label=document.createElement('i');label.textContent='Ad';a.append(words,label);home.appendChild(a);
/* the next one always enters from the right, also when it left to the left a moment ago: it is put back there first, unseen */
function face(k){var s=cur;if(k===shown||!shots.length)return;var old=shown,e=shots[k];shown=k;
 e.style.transition='none';e.classList.remove('gone');void e.offsetWidth;e.style.transition='';
 shots.forEach(function(x,q){x.classList.toggle('on',q===k);x.classList.toggle('gone',q===old)});
 var t=story(s)?s.story:null,l=t?(t.act==='go'?'#':t.act==='call'?'tel:'+t.phone:s.link):s.pics[k].link||s.link;if(l)a.href=l;else a.removeAttribute('href');
 if(t&&(t.act==='go'||t.act==='call'))a.removeAttribute('target');else a.target='_blank'}
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x)e.textContent=x;return e}
/* the second and the third of a story: the same card for everybody, in the sponsor's color. The arrows are the ones that lead down the lane */
function draws(t){var say=el('span','shot say'),act=el('span','shot say act'),v=el('span','chev');say.append(el('span','',t.offer));act.append(el('span','',ACTS[t.act][0]),v);
 var g=document.createElementNS('http://www.w3.org/2000/svg','svg');g.setAttribute('viewBox','0 0 34 21');g.setAttribute('aria-hidden','true');[3,13,23].forEach(function(x){var q=document.createElementNS('http://www.w3.org/2000/svg','path');q.setAttribute('d','M'+x+' 4l6 6.500-6 6.500');g.appendChild(q)});v.append(g);
 [say,act].forEach(function(e){e.style.background=t.color;e.style.color=ink(t.color);a.insertBefore(e,label);shots.push(e)})}
function put(){var s=cur;shots.forEach(function(e){e.remove()});shots=[];shown=-1;words.hidden=!!s.pics;label.hidden=!s.pics;a.classList.toggle('pic',!!s.pics);a.removeAttribute('href');
 a.setAttribute('aria-label',s.pics?'Sponsored: '+s.name+(story(s)?'. '+s.story.offer+'. '+ACTS[s.story.act][0]:''):s.tag+': '+s.name);if(!s.pics){name.textContent=s.name;tag.textContent=s.tag;a.href=s.link;return}
 s.pics.forEach(function(p){var e=document.createElement('span'),b=document.createElement('span'),i=document.createElement('img');e.className='shot';b.className='back';b.style.backgroundImage='url("'+p.src+'")';i.alt='';i.src=p.src;e.append(b,i);if(story(s))e.append(el('span','who',s.name));a.insertBefore(e,label);shots.push(e)});
 if(story(s))draws(s.story);order=plays(s,shots.length);face(order[0])}
/* the list: asked for once, used from the next card on. Pictures that do not arrive never leave an empty card behind */
function ready(s){return Promise.all(s.pics.map(function(p){return new Promise(function(ok){var i=new Image();i.onload=function(){ok(true)};i.onerror=function(){ok(false)};i.src=p.src})})).then(function(r){s.pics=s.pics.filter(function(p,q){return r[q]});if(story(s))s.pics=s.pics.slice(0,1);return s})}
root.TreadBoard=fetch('/api/sponsors').then(function(r){return r.ok?r.json():{}}).then(function(j){return j.sponsors||[]}).catch(function(){return[]});   // pins.js reads the same list
root.TreadBoard.then(function(l){return Promise.all(running(l,day).map(ready))}).then(function(l){l=l.filter(function(s){return s.pics.length||story(s)});if(l.length){next=l}}).catch(function(){});
/* drawn at the very moment the card comes up, so it knows where the phone is. Nobody for this place: it advertises itself */
function pick(pos){if(next){all=next;next=null}var l=local(all,pos);if(!l.length)l=BOARD;cur=l[draw(l.length)];told=!cur.id;put()}
/* one more seen, or tapped. The owner can leave his own phone out, on /admin/results */
function tell(what){if(!cur.id)return;try{if(localStorage.getItem('tread-nocount'))return}catch(e){}
 fetch('/api/sponsors/count',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({id:cur.id,what:what})}).catch(function(){})}
a.addEventListener('click',function(e){var t=story(cur)?cur.story:null;if(!a.hasAttribute('href'))return;tell('tap');if(!t||t.act!=='go')return;
 e.preventDefault();tell('go');var p={lat:t.to.lat,lon:t.to.lon,label:t.to.name.toLowerCase().indexOf(cur.name.toLowerCase())===0?t.to.name:cur.name+', '+t.to.name};if(root.TreadTalk&&TreadTalk.stop)TreadTalk.stop(p);else TreadNav.to(p)});   // a picture without a link opens nothing, so it is no tap
function up(s){var e=$(s);return !!e&&!e.hidden&&e.getClientRects().length>0}
function show(on){a.classList.toggle('up',on);document.body.classList.toggle('sponsored',on);a.tabIndex=on?0:-1;a.setAttribute('aria-hidden',String(!on))}
function look(){var nav=root.TreadNav,g=nav&&nav.gps(),t=nav&&nav.trip(),now=Date.now(),on=till>0,rolling=motion(track,g),id=trip.id;if(rolling){moved=now;due=0}   // a drive in between: the next stop does not wait for that minute
 var m=moment(trip,t,rolling,!document.body.dataset.route);if(trip.id!==id){due=now+AFTER;if(on){show(false);till=0;on=false}}   // a new route: never together with its trip card
 var ok=!!m&&!!document.body.dataset.route&&quiet({end:!!(t&&t.arrived),road:$('#nvstage').classList.contains('road'),busy:!!$('#nvpanel:not(.collapsed):focus-within')||up('#nvsheet')||up('#nvpl')||up('#shop'),fix:g&&g.pos?g.ts:0,now:now,moved:moved});
 if(on&&(!ok||now>=till)){show(false);due=now+(now>=till?GAP:AFTER);till=0}   // seen: the next one in about a minute. Cut short: again a little later. Either way it is drawn anew
 else if(!on&&!up('.nvsum'))due=Math.max(due,now+AFTER);   // the trip card is out of sight: when it is back, it comes first
 else if(!on&&ok&&now>=due){till=now+STAY;since=now;pick(g.pos);show(true)}
 else if(on){if(!told&&now-since>=SEEN&&!document.hidden){told=true;tell('seen')}if(shots.length)face(order[turn(shots.length,now-since)%shots.length])}}
put();show(false);setInterval(look,250);
})(typeof window!=='undefined'?window:globalThis);
