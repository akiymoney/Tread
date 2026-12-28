/* The sponsor's card, bottom center of the map. One entry per sponsor; an empty list shows nothing.
   {name:'Shop name', link:'https://...', logos:['data:image/svg+xml;base64,...'], until:'2027-01-31'}   until = last day, may be left out
   It slides up from the bottom edge, stays a moment and slides away; a trip card moves up with it to make room. Only while the car stands still, on a trip or not.
   Never in Trae's voice. Nothing is counted or sent.
   treadrive.com/?sponsor shows a stand-in, to see the place before there is a logo. */
(function(root){
'use strict';
var LIST=[];
var STAY=5000,REST=21000,FIRST=3000,STILL=55000,FAST=2.5;             // in sight, then away (ms). STAY is 5 seconds for testing. After driving (m/s): 55 seconds of standing still first
function running(list,day){return list.filter(function(s){return s&&s.name&&(!s.link||/^https:\/\//.test(s.link))&&(!s.until||day<=s.until)})}
function slides(list){var out=[];list.forEach(function(s){(s.logos&&s.logos.length?s.logos:['']).forEach(function(l){out.push({name:s.name,link:s.link||'',logo:l})})});return out}
function quiet(o){return !o.road&&!o.busy&&o.now-o.moved>=STILL}
if(typeof module!=='undefined'){module.exports={running:running,slides:slides,quiet:quiet};return}
var d=new Date(),day=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
var all=slides(/[?&]sponsor\b/.test(location.search)?[{name:'Your business here'}]:running(LIST,day)),home=document.getElementById('driver');
if(!all.length||!home||root.TREAD_CARDS)return;
var a=document.createElement('a'),img=document.createElement('span'),name=document.createElement('b'),tag=document.createElement('small'),n=0,moved=-1e12,due=Date.now()+FIRST,till=0,$=function(s){return document.querySelector(s)};
a.id='sponsor';a.target='_blank';a.rel='noopener noreferrer sponsored';tag.textContent='Sponsored';img.className='logo';
var words=document.createElement('span');words.className='words';words.append(name,tag);a.append(img,words);home.appendChild(a);
function put(){var s=all[n];name.textContent=s.name;if(s.link)a.href=s.link;else a.removeAttribute('href');a.setAttribute('aria-label','Sponsored: '+s.name);
 img.textContent='';if(s.logo){var i=document.createElement('img');i.alt='';i.src=s.logo;img.appendChild(i)}else img.textContent=s.name.charAt(0)}
function up(s){var e=$(s);return !!e&&!e.hidden&&e.getClientRects().length>0}
function show(on){a.classList.toggle('up',on);document.body.classList.toggle('sponsored',on);a.tabIndex=on?0:-1;a.setAttribute('aria-hidden',String(!on))}
function look(){var nav=root.TreadNav,g=nav&&nav.gps(),now=Date.now(),on=till>0;if(g&&g.speed>FAST)moved=now;
 var ok=quiet({road:$('#nvstage').classList.contains('road'),busy:!!$('#dock.open')||!!$('#nvpanel:not(.collapsed):focus-within')||up('#nvsheet')||up('#nvpl'),now:now,moved:moved});
 if(on&&(!ok||now>=till)){till=0;due=now+(ok?REST:FIRST);show(false);if(ok)setTimeout(function(){n=(n+1)%all.length;put()},700)}   // cut short: the same one again. Else the next logo, changed out of sight
 else if(!on&&!ok)due=Math.max(due,now+FIRST);
 else if(!on&&now>=due){till=now+STAY;show(true)}}
put();show(false);setInterval(look,250);
})(typeof window!=='undefined'?window:globalThis);
