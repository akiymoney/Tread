/* The sponsor's card, bottom center of the map. One entry per sponsor; an empty list shows nothing.
   {name:'Shop name', link:'https://...', logos:['data:image/svg+xml;base64,...'], until:'2027-01-31'}   until = last day, may be left out
   It is only there while nobody is driving: map view, no trip under way, not moving. Never in Trae's voice. Nothing is counted or sent.
   treadrive.com/?sponsor shows a stand-in, to see the place before there is a logo. */
(function(root){
'use strict';
var LIST=[];
var TURN=13000,STILL=55000,FAST=2.5;                                 // each logo 13 seconds; back 55 seconds after the car last moved (m/s)
function running(list,day){return list.filter(function(s){return s&&s.name&&(!s.link||/^https:\/\//.test(s.link))&&(!s.until||day<=s.until)})}
function slides(list){var out=[];list.forEach(function(s){(s.logos&&s.logos.length?s.logos:['']).forEach(function(l){out.push({name:s.name,link:s.link||'',logo:l})})});return out}
function quiet(o){return !o.road&&!o.busy&&(!o.trip||o.arrived)&&o.now-o.moved>=STILL}
if(typeof module!=='undefined'){module.exports={running:running,slides:slides,quiet:quiet};return}
var d=new Date(),day=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
var all=slides(/[?&]sponsor\b/.test(location.search)?[{name:'Your business here'}]:running(LIST,day)),home=document.getElementById('driver');
if(!all.length||!home||root.TREAD_CARDS)return;
var a=document.createElement('a'),img=document.createElement('span'),name=document.createElement('b'),tag=document.createElement('small'),n=0,moved=-1e12,$=function(s){return document.querySelector(s)};
a.id='sponsor';a.target='_blank';a.rel='noopener noreferrer sponsored';a.hidden=true;tag.textContent='Sponsored';img.className='logo';
var words=document.createElement('span');words.className='words';words.append(name,tag);a.append(img,words);home.appendChild(a);
function put(){var s=all[n];name.textContent=s.name;if(s.link)a.href=s.link;else a.removeAttribute('href');a.setAttribute('aria-label','Sponsored: '+s.name);
 img.textContent='';if(s.logo){var i=document.createElement('img');i.alt='';i.src=s.logo;img.appendChild(i)}else img.textContent=s.name.charAt(0)}
function up(s){var e=$(s);return !!e&&!e.hidden&&e.getClientRects().length>0}
function look(){var nav=root.TreadNav,g=nav&&nav.gps(),t=nav&&nav.trip(),f=nav&&nav.facts(),now=Date.now();if(g&&g.speed>FAST)moved=now;
 var on=quiet({road:$('#nvstage').classList.contains('road'),busy:!!$('#dock.open')||!!$('#nvpanel:not(.collapsed)')||up('#nvsheet')||up('#nvpl'),trip:!!(f&&f.active),arrived:!!(t&&t.arrived),now:now,moved:moved});
 if(on){var b=f&&f.active&&$('.nvsum');a.style.setProperty('--lift',(b?b.offsetHeight:0)+'px');a.classList.toggle('over',!!b)}
 a.hidden=!on}
put();look();setInterval(look,250);
if(all.length>1)setInterval(function(){if(a.hidden)return;a.classList.add('turn');setTimeout(function(){n=(n+1)%all.length;put();a.classList.remove('turn')},340)},TURN);
})(typeof window!=='undefined'?window:globalThis);
