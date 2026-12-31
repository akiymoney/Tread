/* Shops on the map: a sponsor's round logo where the shop is, always marked Ad. A logo keeps still, like a sign at the road, so it stays while driving too. It never talks, moves or opens by itself.
   A tap opens the shop's card: Take me there, or its website. This phone picks which shops are near by itself, its position goes nowhere. Counted is that a logo was in sight, tapped or the way asked for, never by whom. */
(function(root){
'use strict';
var MOST=5,ROOM=55,EDGE=21,NEAR=11,STAY=21000,LOOK=9;                         // logos in sight at once; pixels between two; and to the rim; from this zoom on; the card goes by itself on a trip (ms); in sight for this many looks around, 5 seconds, it counts, once per visit
/* which ones: none on top of another, nor on Home and Work (held = [{x,y}]). Where many shops crowd one corner they take turns: every visit draws a new order, each with the same chance, and it holds for that visit so nothing blinks.
   Closer in there is more room, so more of them show. L = [{x,y,turn}], x and y in pixels on the map */
function choose(L,w,h,held){var out=[];held=held||[];L.filter(function(p){return p.x>=EDGE&&p.y>=EDGE&&p.x<=w-EDGE&&p.y<=h-EDGE}).sort(function(a,b){return a.turn-b.turn}).forEach(function(p){
  if(out.length<MOST&&(p.turn<0||held.concat(out).every(function(q){return Math.hypot(p.x-q.x,p.y-q.y)>=ROOM})))out.push(p)});return out}
function shops(list,day){return(Array.isArray(list)?list:[]).filter(function(s){var p=s&&s.shop;return !!(p&&s.name&&isFinite(p.lat)&&isFinite(p.lon)&&/^\/api\/sponsors\/[0-9a-f]+\.webp$/.test(p.src)&&(!s.link||/^https:\/\//.test(s.link))&&(!s.until||day<=s.until))})}
if(typeof module!=='undefined'){module.exports={choose:choose,shops:shops};return}
var home=document.getElementById('driver'),$=function(q){return document.querySelector(q)};if(!home||root.TREAD_CARDS||!root.TreadBoard)return;
var all=[],on={},cur=null,till=0,el=function(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x)e.textContent=x;return e};
root.TreadBoard.then(function(l){var d=new Date();all=shops(l,d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2));all.forEach(function(s){s.turn=Math.random()})});
function tell(what,s){s=s||cur;if(!s)return;try{if(localStorage.getItem('tread-nocount'))return}catch(e){}
 fetch('/api/sponsors/count',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({id:s.id,what:what})}).catch(function(){})}
/* the card */
var c=el('section');c.id='shop';c.hidden=true;c.setAttribute('role','dialog');
var ban=el('div','ban'),pic=el('img'),x=el('button','x'),head=el('b'),where=el('p'),row=el('div','row'),go=el('button','go','Take me there'),web=el('a','',"Website");
pic.alt='';x.type=go.type='button';x.setAttribute('aria-label','Close');x.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';web.target='_blank';web.rel='noopener noreferrer sponsored';
ban.append(pic,el('i','','Ad'));row.append(go,web);c.append(ban,x,head,where,row);home.appendChild(c);
function close(){if(c.hidden)return;c.hidden=true;c.classList.remove('up');cur=null;paint()}
/* on the way to this shop: its logo lights up, is there from any height, and is the goal itself */
function headed(s){var g=document.body.dataset.route&&root.TreadNav&&TreadNav.goal&&TreadNav.goal();return !!g&&Math.hypot((s.shop.lat-g.lat)*111195,(s.shop.lon-g.lon)*111195*Math.cos(g.lat*Math.PI/180))<21}
function paint(){for(var id in on)on[id].e.classList.toggle('on',!!cur&&cur.id===id||all.some(function(s){return s.id===id&&headed(s)}))}
function open(s){cur=s;var p=s.pics&&s.pics[0],far=root.TreadNav&&TreadNav.far?TreadNav.far(s.shop):'';ban.classList.toggle('logo',!p);pic.src=p?p.src:s.shop.src;head.textContent=s.name;where.textContent=s.shop.name+(far?' · '+far:'');
 c.setAttribute('aria-label','Sponsored: '+s.name);web.hidden=!s.link;if(s.link)web.href=s.link;else web.removeAttribute('href');c.hidden=false;void c.offsetWidth;c.classList.add('up');till=Date.now()+STAY;tell('pin');paint()}
x.onclick=close;web.addEventListener('click',function(){tell('tap')});
go.onclick=function(){var s=cur;if(!s)return;tell('go');close();TreadNav.to({lat:s.shop.lat,lon:s.shop.lon,label:s.shop.name.toLowerCase().indexOf(s.name.toLowerCase())===0?s.shop.name:s.name+', '+s.shop.name})};
document.addEventListener('pointerdown',function(e){if(c.hidden)return;var t=e.target.closest&&e.target.closest('#shop,.shoppin');if(!t)close();else till=Date.now()+STAY},true);
document.addEventListener('keydown',function(e){if(e.key==='Escape')close()});
function pin(s){var e=el('button','shoppin'),i=el('img');e.type='button';e.setAttribute('aria-label',s.name+', sponsored shop');i.src=s.shop.src;i.alt='';e.append(i,el('small','','Ad'));e.addEventListener('click',function(v){v.stopPropagation();open(s)});
 i.onerror=function(){all=all.filter(function(q){return q!==s})};                                    // no picture, no empty circle
 return e}
function look(){var g=root.__treadGL,m=g&&g.map,road=$('#nvstage').classList.contains('road');if(road||document.body.dataset.route&&Date.now()>till)close();
 if(!m||!root.maplibregl||road||document.hidden)return;
 var want=[];var near=m.getZoom()>=NEAR,to=all.some(headed);if(near||to){var b=m.getBounds(),k=m.getContainer(),P=TreadNav.places?TreadNav.places():{},held=[P.home,P.work].filter(Boolean).map(function(p){return m.project([p.lon,p.lat])});
  want=choose(all.filter(function(s){return (near||headed(s))&&b.contains([s.shop.lon,s.shop.lat])}).map(function(s){var q=m.project([s.shop.lon,s.shop.lat]);return{s:s,x:q.x,y:q.y,turn:cur===s||headed(s)?-1:s.turn}}),k.clientWidth,k.clientHeight,held)}
 root.TreadShops=want.map(function(q){return{x:q.x,y:q.y}});                                        // the stickers make room for them
 var up=root.TreadUp?TreadUp.get():0,keep={};
 want.forEach(function(p){var s=p.s;keep[s.id]=1;if(!on[s.id]){var e=pin(s);on[s.id]={e:e,m:new maplibregl.Marker({element:e,anchor:'center'}).setLngLat([s.shop.lon,s.shop.lat]).addTo(m)};paint()}on[s.id].m.setRotation(up)});
 all.forEach(function(s){if(!keep[s.id]){if(s.n<LOOK)s.n=0}else if((s.n=(s.n||0)+1)===LOOK)tell('look',s)});
 for(var id in on)if(!keep[id]){on[id].m.remove();delete on[id]}
 paint();document.body.classList.toggle('to-shop',to&&want.some(function(q){return headed(q.s)}))}
setInterval(look,610);
})(typeof window!=='undefined'?window:globalThis);
