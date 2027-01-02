/* What the camera view does, shown before it opens the first time. Most people open it on the couch, where there is no road to see.
   A phone turns sideways and the road in it comes alive. Lane and box are drawn by the same code as the real camera view (corridor.js), so nothing here looks better than it is. */
(function(root){
'use strict';
var A=16/9,VY=.46,TURN=[1.3,2.2],LANE=2.5,CAR=3.9,LAMP=5.3,GREEN=7.3,END=9;      // seconds
var SAY=[[0,''],[LANE,'Your lane'],[CAR,'The car ahead'],[LAMP,'Red light'],[GREEN,'Green light']];
function ease(x){x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
function say(t,lamps){if(t>=(lamps?END:LAMP+1))return'';var s='';SAY.forEach(function(q,i){if(t>=q[0]&&(lamps||i<3))s=q[1]});return s}
/* how far we have driven, and how fast: steady, a soft stop at the red light, and on */
function way(t,lamps){if(lamps===false)return t;var v=1,a=LAMP+.2,b=GREEN-.5,c=GREEN+.5;if(t<a)return t;var d=b-a,s=a+(t<b?(t-a)-(t-a)*(t-a)/(2*d):d/2);if(t>c)s+=t<c+1.5?(t-c)*(t-c)/3:.75+(t-c-1.5);return s}
function scene(ctx,w,h,t,o){                                              // the picture is w x h; it goes on above and below, for a phone held upright
 var P=function(x,y){return[x*w,y*h]},Z=function(z){return VY+(1-VY)/z},X=function(f,z){return .5+f/z},R=function(x,y,a,b,c){ctx.fillStyle=c;ctx.fillRect(x*w,y*h,a*w,b*h)};
 var poly=function(c,L){ctx.fillStyle=c;ctx.beginPath();L.forEach(function(p){ctx.lineTo(p[0]*w,p[1]*h)});ctx.fill()};
 var g=ctx.createLinearGradient(0,-.5*h,0,VY*h);g.addColorStop(0,'#0b1a30');g.addColorStop(.6,'#1d4468');g.addColorStop(1,'#f0a58c');ctx.fillStyle=g;ctx.fillRect(-w,-h,3*w,(1+VY)*h);
 [[-.12,.09,.16],[-.02,.07,.1],[.06,.06,.2],[.13,.08,.13],[.23,.05,.24],[.29,.08,.15],[.64,.07,.14],[.72,.05,.22],[.78,.09,.12],[.88,.06,.19],[.95,.1,.11]].forEach(function(b,i){R(b[0],VY-b[2],b[1],b[2]+.01,i%2?'#16304b':'#1b3a58')});
 R(-1,VY,3,1.5,'#16293b');poly('#22344a',[[X(-.02,9),VY],[X(.02,9),VY],[X(1.5,.62),Z(.62)],[X(-1.5,.62),Z(.62)]]);
 var s=way(t,!!o.lamps)*6.5,line=function(f,hw,z0,z1,c){if(z1<.5)return;z0=Math.max(.5,z0);poly(c,[[X(f-hw,z0),Z(z0)],[X(f+hw,z0),Z(z0)],[X(f+hw,z1),Z(z1)],[X(f-hw,z1),Z(z1)]])};
 line(-.98,.016,.5,40,'#e9b949');line(1.02,.016,.5,40,'#dfe8ef');
 for(var k=0;k<14;k++){var z=.5+((k*1.5-s*.5)%21+21)%21;line(-.33,.014,z,z+.62,'#dfe8ef');line(.33,.014,z,z+.62,'#dfe8ef')}
 /* the crossing: our stop line, and the light behind it */
 var d=(way(GREEN)*6.5-s)*.5,zl=3.3+d;if(o.lamps&&zl<34&&zl>.5){line(0,.98,zl,zl+.16,'#dfe8ef');
  var zm=4.4+d,top=function(q){return VY-q/zm},px=X(1.16,zm);if(zm>.9){R(px,top(1.3),.05/zm,(1.3+(1-VY))/zm,'#0c1724');R(X(-.35,zm),top(1.3),1.53/zm,.045/zm*A,'#0c1724');
   lamp(-.0,true);lamp(.66,false)}}
 function lamp(f,ours){var W=.19/zm,H=.86/zm,x=X(f,zm)-W/2,y=top(1.42),green=t>=GREEN,r=W*.31*w;ctx.fillStyle='#0c1724';ctx.beginPath();ctx.roundRect(x*w,y*h,W*w,H*h,r*.7);ctx.fill();
  ['#ff5b50','#ffc94d','#4fe3a5'].forEach(function(c,i){var on=i===(green?2:0),cy=(y+H*(.2+.3*i))*h;ctx.globalAlpha=on?1:.16;if(on){ctx.shadowColor=c;ctx.shadowBlur=r*3}ctx.fillStyle=c;ctx.beginPath();ctx.arc((x+W/2)*w,cy,r,0,7);ctx.fill();ctx.shadowBlur=0;ctx.globalAlpha=1});
  if(ours)LB=[x,y,W,H]}
 /* the car ahead, from behind. It brakes with us */
 var LB,zc=2.5-(o.lamps?.3*ease((t-LAMP)/1.6)-.5*ease((t-GREEN)/1.6):0),cw=.5/zc,ch=.74/zc,cx=X(0,zc)-cw/2,cy=Z(zc)-ch,br=o.lamps&&t>LAMP+.1&&t<GREEN+.35;
 ctx.fillStyle='rgba(4,10,18,.45)';ctx.beginPath();ctx.ellipse(w/2,Z(zc)*h,cw*w*.56,ch*h*.08,0,0,7);ctx.fill();
 var rr=function(a,b,e,f,q,c){ctx.fillStyle=c;ctx.beginPath();ctx.roundRect((cx+a*cw)*w,(cy+b*ch)*h,e*cw*w,f*ch*h,q*cw*w);ctx.fill()};
 rr(.06,.8,.18,.2,.03,'#0a1420');rr(.76,.8,.18,.2,.03,'#0a1420');
 ctx.fillStyle='#d9e6ee';ctx.beginPath();[[.14,.44],[.25,.04],[.3,0],[.7,0],[.75,.04],[.86,.44]].forEach(function(p){ctx.lineTo((cx+p[0]*cw)*w,(cy+p[1]*ch)*h)});ctx.fill();
 ctx.fillStyle='#17324c';ctx.beginPath();[[.21,.4],[.29,.08],[.71,.08],[.79,.4]].forEach(function(p){ctx.lineTo((cx+p[0]*cw)*w,(cy+p[1]*ch)*h)});ctx.fill();
 rr(0,.4,1,.48,.09,'#d9e6ee');rr(.02,.72,.96,.16,.05,'#a9bccb');rr(.36,.6,.28,.14,.02,'#f4f8fb');
 if(br){ctx.shadowColor='#ff5b50';ctx.shadowBlur=.16*cw*w}rr(.04,.48,.19,.13,.04,br?'#ff5b50':'#b2443f');rr(.77,.48,.19,.13,.04,br?'#ff5b50':'#b2443f');ctx.shadowBlur=0;
 /* and what Tread sees in it */
 var C=root.TreadCorridor,M=function(x,y){return[x*w,y*h]},on=ease((t-LANE)/.5),box={x:cx-.012,y:cy-.02,w:cw+.024,h:ch+.02,kind:'vehicle'},seen=t>=CAR;
 if(on>0&&C){var c={l:(.5-.33)*A,r:(.5+.33)*A,vx:.5*A,vy:VY,ql:on,qr:on,how:['seen','seen'],blind:0,see:1+8*ease((t-LANE)/.8)};
  C.drawCorridor(ctx,M,c,[box],h/720);if(seen){var q=ease((t-CAR)/.34),b={x:box.x-(1-q)*.05,y:box.y-(1-q)*.08,w:box.w+(1-q)*.1,h:box.h+(1-q)*.1,kind:'vehicle'};ctx.globalAlpha=q;C.drawBox(ctx,M,b,c,Math.max(.55,h/720),'',w)}}
 if(o.lamps&&LB&&t>=LAMP&&LB[1]+LB[3]>.02){var e=ease((t-LAMP)/.34),col=t>=GREEN?'#94d7c3':'#ff6a5a',m=.012+(1-e)*.03,x0=(LB[0]-m)*w,y0=(LB[1]-m*A)*h,x1=(LB[0]+LB[2]+m)*w,y1=(LB[1]+LB[3]+m*A)*h,a=(x1-x0)*.3;ctx.globalAlpha=e;ctx.lineCap='round';ctx.lineJoin='round';
  [[9,.16],[6,.28],[3,1]].forEach(function(l){ctx.lineWidth=l[0]*Math.max(.6,h/260);ctx.globalAlpha=e*l[1];ctx.strokeStyle=col;[[x0,y0,1,1],[x1,y0,-1,1],[x1,y1,-1,-1],[x0,y1,1,-1]].forEach(function(p){ctx.beginPath();ctx.moveTo(p[0]+p[2]*a,p[1]);ctx.lineTo(p[0],p[1]);ctx.lineTo(p[0],p[1]+p[3]*a);ctx.stroke()})});ctx.globalAlpha=1}}
/* the phone in the middle of a W x H field: upright first, then sideways. side: he already holds it sideways, so it starts that way */
function draw(ctx,W,H,t,o){o=o||{};var u=o.side?1:ease((t-TURN[0])/(TURN[1]-TURN[0])),L=Math.min(W*.97,H*.97*A),S=(Math.min(H*.97,L)/L)*(1-u)+u,w=L,h=L/A,r=L*.045;S*=1-.26*Math.sin(Math.PI*u);if(o.side)S=1;
 ctx.clearRect(0,0,W,H);ctx.save();ctx.translate(W/2,H/2);ctx.scale(S,S);ctx.save();ctx.rotate((1-u)*Math.PI/2);ctx.beginPath();ctx.roundRect(-w/2,-h/2,w,h,r);ctx.restore();ctx.save();ctx.clip();
 var z=1+.12*(1-u);ctx.scale(z,z);ctx.translate(-w/2,-h/2);scene(ctx,w,h,t,o);ctx.restore();
 ctx.rotate((1-u)*Math.PI/2);ctx.beginPath();ctx.roundRect(-w/2,-h/2,w,h,r);ctx.lineWidth=L*.016;ctx.strokeStyle='#0a1726';ctx.stroke();ctx.lineWidth=L*.006;ctx.strokeStyle='#3fe0ff';ctx.stroke();ctx.restore()}
var api={draw:draw,say:say,way:way,END:END,GREEN:GREEN,LAMP:LAMP};
if(typeof module!=='undefined'){module.exports=api;return}
var home=document.getElementById('driver'),el=function(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x)e.textContent=x;return e};if(!home||root.TREAD_CARDS||!root.TreadNav)return;
/* ---- the card. Once by itself, before the camera opens the first time, and once more when the model has learned traffic lights. After that from the menu. Never on a trip, never while moving ---- */
var KEY='tread-seeing',box=el('div'),c=el('section'),v=el('canvas'),w=el('p','now'),x=el('button','x'),go=el('button','go','Open camera'),mine=el('p','mine','The camera picture stays on your phone.'),then=null,t0=0,raf=0;
box.id='seeing';box.hidden=true;c.setAttribute('role','dialog');c.setAttribute('aria-label','What the camera does');v.setAttribute('aria-hidden','true');x.type=go.type='button';x.setAttribute('aria-label','Close');x.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
var text=el('div','txt');text.append(w,el('h3','','Tread sees the road with you'),el('p','','Turn your phone sideways on the dash for road detection.'),mine,go,el('p','eyes','Keep your eyes on the road.'));c.append(v,text,x);box.append(c);home.appendChild(box);
function lamps(){var l=root.TreadLight;return !!(l&&l.lights&&l.lights())}                          // does the model on this phone know traffic lights? Until then none are shown here
function step(now){raf=0;if(box.hidden)return;if(!v.isConnected||document.hidden){raf=requestAnimationFrame(step);return}
 var D=Math.min(3,root.devicePixelRatio||1),W=v.clientWidth,H=v.clientHeight,o={lamps:lamps(),side:home.offsetWidth>home.offsetHeight},q=matchMedia('(prefers-reduced-motion:reduce)').matches,t=q?(o.lamps?GREEN-.8:LAMP):(now-t0)/1000+(o.side?TURN[0]:0),z=v.getContext('2d');
 if(W&&H){if(v.width!==Math.round(W*D)||v.height!==Math.round(H*D)){v.width=Math.round(W*D);v.height=Math.round(H*D)}z.setTransform(D,0,0,D,0,0);draw(z,W,H,t,o)}
 var l=say(t,o.lamps);if(w.textContent!==l)w.textContent=l;if(!q)raf=requestAnimationFrame(step)}
function close(){box.hidden=true;then=null;cancelAnimationFrame(raf);raf=0}
function open(f){then=f;mine.style.visibility='hidden';box.hidden=false;t0=performance.now();raf=requestAnimationFrame(step);go.focus({preventScroll:true});
 if(root.TreadLight)TreadLight.load().then(function(ok){if(ok)mine.style.visibility='';try{localStorage.setItem(KEY,lamps()?'2':'1')}catch(e){}})}      // only where the phone does the looking itself is that line true
function seen(){try{return +localStorage.getItem(KEY)||0}catch(e){return 9}}                       // a phone that keeps nothing would show it every time: then never by itself
api.first=function(f){var g=TreadNav.gps();if(seen()>=(lamps()?2:1)||document.body.dataset.route||(g.speed||0)>2.5)return false;open(f);return true};
go.onclick=function(){var f=then;close();if(f)f()};x.onclick=close;box.addEventListener('click',function(e){if(e.target===box)close()});document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!box.hidden)close()});
api.open=open;root.TreadSeeing=api;
var m=document.getElementById('nvsee');if(m)m.onclick=function(){document.getElementById('nvmenu').click();open(function(){document.getElementById('nvtg').click()})};
})(typeof window!=='undefined'?window:globalThis);
