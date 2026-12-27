/* BaYou-X, the world. It knows everything and tells nobody: the car's driver only ever gets a picture, its own speed and its own turning.
   Every other driver has a mind of its own: a favorite speed, patience, a gap they like, an exit to catch, a wandering eye. Nothing is scripted. */
(function(root){
'use strict';
var W=3.7,N=4,DS=2,MPH=2.23694,CAM={h:1.4,f:1.4,vy:.56,z:.3};        // lane width and the phone on the dash, in metres. f: lens, vy: where the horizon sits. z: ahead of the car's middle
function rng(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function cl(x,a,b){return Math.max(a,Math.min(b,x))}
function sm(u){u=cl(u,0,1);return u*u*(3-2*u)}
var KINDS={sedan:{len:4.7,wid:1.84,hi:1.46},suv:{len:4.9,wid:1.96,hi:1.78},pickup:{len:5.7,wid:2.02,hi:1.88},van:{len:6.4,wid:2.1,hi:2.6},semi:{len:19.5,wid:2.56,hi:4.05},drum:{len:.6,wid:.6,hi:1.05},crate:{len:1.2,wid:1.4,hi:1}};
var PAINT=['#e9ebec','#dfe2e4','#16191c','#24282c','#8b9096','#a9aeb2','#5a6168','#7c1f24','#1f3f77','#2b5a86','#4a5a45','#b39a6b','#9b2c22','#c7ccd0'];

// ---------------------------------------------------------------- a car as a machine: weight, tires, springs, an engine and brakes
function Car(){return {v:27,vy:0,yaw:0,wheel:0,turn:0,gas:0,brk:0,ax:0,ay:0,pitch:0,dp:0,roll:0,dr:0,heave:0,dh:0}}
var M=1650,IZ=2900,LF=1.25,LR=1.55,CF=92000,CR=105000,G=9.81;
function roll(c,cmd,dt,bump){                                       // cmd: wheel (front tires, radians), gas 0..1, brake 0..1
 c.wheel+=cl(cmd.wheel-c.wheel,-.35*dt,.35*dt);c.turn+=(c.wheel-c.turn)*Math.min(1,dt/.06);                                     // hands, then the steering gear
 c.gas+=cl(cmd.gas-c.gas,-6*dt,2.2*dt);c.brk+=cl(cmd.brake-c.brk,-6*dt,4.5*dt);
 var v=Math.max(c.v,0),pull=c.gas*Math.min(5200,125000/Math.max(v,4)),drag=.42*v*v+(v>.1?210:0),stop=c.brk*M*G*.92,fx=pull-drag-(v>.05?stop+(c.gas<.02?260:0):0),ax=fx/M;
 if(v<4){                                                           // crawling: it just rolls where the tires point
  c.yaw=v*Math.tan(c.turn)/(LF+LR);c.vy=0;c.ay=v*c.yaw}
 else{var n=4;for(var i=0;i<n;i++){var h=dt/n,af=c.turn-(c.vy+LF*c.yaw)/v,ar=-(c.vy-LR*c.yaw)/v,grip=.95*M*G/2,ff=grip*Math.tanh(CF*af/grip),fr=grip*Math.tanh(CR*ar/grip);
   c.vy+=((ff+fr)/M-v*c.yaw)*h;c.yaw+=(LF*ff-LR*fr)/IZ*h;c.ay=(ff+fr)/M}}
 c.v=Math.max(0,v+ax*dt);if(c.v<.05&&c.gas<.05)c.v=0;c.ax+=(ax-c.ax)*Math.min(1,dt/.05);
 c.dp+=((-c.ax*.0032-c.pitch)*85-c.dp*11)*dt+bump*.012*Math.sqrt(dt);c.pitch+=c.dp*dt;                                         // nose up on gas, down on brakes
 c.dr+=((-c.ay*.0048-c.roll)*75-c.dr*10)*dt;c.roll+=c.dr*dt;c.dh+=(-c.heave*110-c.dh*12)*dt+bump*.05*Math.sqrt(dt);c.heave+=c.dh*dt}

function World(o){
 o=o||{};var R=rng(o.seed||7),w={t:0,cars:[],paint:o.paint||'mixed',seed:o.seed||7,light:['clear','warm','grey'][Math.floor(rng((o.seed||7)*31)()*3)]},traffic=o.traffic===undefined?1:o.traffic,n=0;
 var gauss=function(){return (R()+R()+R()+R()-2)*1.2};
 // ---- the road, made up as we go
 var P=[{x:0,z:0,h:0}],k=0,kt=0,left=70;
 w.road=function(s){while(P.length*DS<s+DS*2){if(left--<=0){left=70+R()*150;kt=R()<.35?0:(R()<.5?-1:1)/(620+R()*1500)}k+=(kt-k)*.025;var q=P[P.length-1],h=q.h+k*DS;P.push({x:q.x+Math.sin(h)*DS,z:q.z+Math.cos(h)*DS,h:h})}
  var i=cl(Math.floor(s/DS),0,P.length-2),u=s/DS-i,a=P[i],b=P[i+1];return {x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u,h:a.h+(b.h-a.h)*u}};
 w.at=function(s,lat){var p=w.road(s);return [p.x+Math.cos(p.h)*lat,p.z-Math.sin(p.h)*lat]};
 // ---- ramps: a lane that joins on the right, or one that leaves
 var ramps=[],RL=330;
 function ramp(s){while(!ramps.length||ramps[ramps.length-1].b<s+1500){var l=ramps.length?ramps[ramps.length-1].b+RL:120;ramps.push({b:l+350+R()*900,on:R()<.55})}
  for(var i=ramps.length-1;i>=0;i--){var r=ramps[i];if(s>r.b-70&&s<r.b+RL+70){var u=r.on?s-r.b:RL-(s-r.b),x=u<90?W+(u<0?17+(-u)*.42:17*(1-sm(u/90))):u<255?W:W*(1-sm((u-255)/75));return u>RL?null:{r:r,u:u,x:x}}}return null}
 w.ramp=ramp;w.rampList=function(){return ramps};
 // ---- the paint
 var S=[];for(var i=0;i<=N;i++)S.push([]);
 var patch=[],pr=rng((o.seed||7)*97+5),salt=(o.seed||7)*131;            // bad paint has stretches where 70 to 90 percent of every line is gone, and only specks are left. f: how much is still there
 function remains(s){while(!patch.length||patch[patch.length-1].e<s){var p=patch[patch.length-1],b=p?p.e:0,bad=w.paint==='bad'&&b>=250;patch.push(!bad?{e:b+(b<250?250:55),f:1}:p.f<1||!p.bad?{e:b+89+pr()*144,f:1,bad:true}:{e:b+55+pr()*89,f:.1+pr()*.2,bad:true})}
  for(var i=patch.length-1;i>0;i--)if(patch[i-1].e<=s)return patch[i].f;return patch[0].f}
 function speck(line,s){var k=Math.sin((Math.floor(s/.89)*12.9898+line*78.233+salt)*1.7)*43758.5453;return k-Math.floor(k)}
 w.faded=function(s){return remains(s)<1};
 w.wear=function(line,s){if(w.fade&&s>w.fade[0]&&s<w.fade[1])return 0;if(s<0)return 1;var f=remains(s);if(f<1)return speck(line,s)<f?.55+.4*speck(line+9,s):0;
  var L=S[line];while(!L.length||L[L.length-1].e<s){var b=L.length?L[L.length-1].e:0,r=R(),m=w.paint,q=b<250?1:m==='good'?.9+r*.1:m==='bad'?(r<.35?.9:r<.72?.5:0):(r<.62?.95:r<.93?.6:0);L.push({e:b+(q===0?20+R()*(m==='bad'?65:35):60+R()*140),q:q})}
  var a=0,z=L.length-1;while(a<z){var c=a+z>>1;if(L[c].e<s)a=c+1;else z=c}return L[a].q};
 w.dash=function(line,s){if(line===0)return true;if(line===N){var r=ramp(s);return !r||r.x>W*1.04||r.x<W*.96||s%3.66<1.2}return s%12.2<3.05};
 var top=[];w.top=function(s){while(!top.length||top[top.length-1].e<s)top.push({e:(top.length?top[top.length-1].e:0)+500+R()*1100,q:top.length%2?1:0});for(var i=top.length-1;i>0;i--)if(top[i-1].e<=s)return top[i].q;return top[0].q};   // 0 asphalt, 1 concrete
 // ---- us
 var me=w.me=Car();me.s=30;me.lat=W*2.5;me.len=4.7;me.wid=1.86;me.v=26;var p0=w.at(me.s,me.lat);me.x=p0[0];me.z=p0[1];me.h=w.road(me.s).h;
 // ---- everyone else
 w.add=function(s,lane,v,kind){var r=R();kind=kind||(r<.4?'sedan':r<.66?'suv':r<.8?'pickup':r<.87?'van':'semi');var K=KINDS[kind],big=kind==='semi',nerve=cl(.5+gauss()*.5,0,1);
  var c={id:++n,kind:kind,s:s,lane:lane,lat:0,vl:0,v:v,len:K.len*(big?1:.95+R()*.1),wid:K.wid,hi:K.hi,col:kind==='van'?'#e6e8e8':big?['#eceae4','#d9dee2','#c8c3b6','#8f2f26'][R()*4|0]:PAINT[R()*PAINT.length|0],
   want:big?27+R()*2.5:28+nerve*6.5+gauss(),gap:big?1.7+R():2-nerve*1.25+R()*.3,nerve:nerve,tidy:R(),a:0,wob:0,wt:0,sig:0,mull:R()*6,away:0,exit:null,mood:0};
  c.lat=mid(c);w.cars.push(c);return c};
 function mid(c,s){if(c.lane<N)return W*(c.lane+.5);var r=ramp(s===undefined?c.s:s);return N*W+(r?r.x:W)-W/2}
 w.mid=mid;
 w.drop=function(s,lane){var k=['drum','crate','sedan','suv'][R()*4|0],c=w.add(s,lane,0,k);c.still=true;c.a=0;c.wob=0;if(k==='drum')c.col='#f07a2a';if(k==='crate')c.col='#b08a55';return c};      // something that should not be there: a drum, a crate, a car that died
 var trouble=me.s+700+R()*900;
 function near(c,lat,wd){var f=null,fg=1e9,b=null,bg=1e9,all=w.cars.concat([me]);for(var i=0;i<all.length;i++){var q=all[i];if(q===c||q===w.none)continue;var hit=Math.abs(q.lat-lat)<(q.wid+c.wid)/2+(wd||.35)||q!==me&&q.to!==undefined&&Math.abs(q.to-lat)<1;if(!hit)continue;var qs=q===me?q.s+q.len/2:q.s,cs=c===me?c.s+c.len/2:c.s;
   if(qs>=cs){var g=qs-q.len-cs;if(g<fg){fg=g;f=q}}else{g=cs-c.len-qs;if(g<bg){bg=g;b=q}}}return {f:f,fg:fg,b:b,bg:bg}}
 w.ahead=function(){var q=near(me,me.lat);return [q.f,q.fg]};
 function follow(c,v0,f,g){var ss=f?2.5+c.v*c.gap+Math.max(0,c.v*(c.v-f.v)/(2*Math.sqrt(1.5*2.4))):0;return 1.5*(1-Math.pow(c.v/Math.max(1,v0),4)-(f&&g<200?Math.pow(ss/Math.max(.4,g),2):0))}
 function think(c){                                                // is there a better lane? Everyone weighs it their own way
  var here=near(c,c.lat),v0=c.want,now=follow(c,v0,here.f,here.fg),best=null,bs=0,r=ramp(c.s);
  [-1,1].forEach(function(d){var l=c.lane+d;if(l<0||l>N||c.kind==='semi'&&l===0)return;if(l===N&&!(c.exit&&r&&r.r===c.exit&&!r.r.on&&r.x>W*.9&&r.x<W*1.3))return;
   if(c.lane===N&&d>0)return;if(c.lane===N&&!(r&&r.r.on&&r.x<W*1.2&&r.x>W*.7))return;
   var y=l===N?mid({lane:N,s:c.s}):W*(l+.5),q=near(c,y,.2),need=c.lane===N?cl((r.u-90)/160,0,1):c.exit&&d>0?cl(1-(c.exit.b-c.s)/700,0,1):0,room=5+c.v*(.75-.45*c.nerve)*(1-.5*need);
   if(q.fg<room*.8||q.bg<room+Math.max(0,(q.b?q.b.v:0)-c.v)*(2.6-need)+Math.pow(Math.max(0,(q.b?q.b.v:0)-c.v),2)/8)return;
   var hurt=q.b?follow({v:q.b.v,gap:1.1},q.b.want||29,c,q.bg):0;if(hurt<-2.2-2*need)return;
   var win=follow(c,v0,q.f,q.fg)-now+need*4+(c.exit&&d>0?.8:0)-(c.exit&&d<0?3:0)+(d>0&&!c.exit?.12:0)-(.35+.4*(1-c.nerve));if(win>bs){bs=win;best=l}});
  return best}
 w.step=function(dt,cmd){w.t+=dt;
  roll(me,cmd,dt,(R()-.5)*Math.min(1,me.v/20)*(w.top(me.s)?1.5:1));me.h+=me.yaw*dt;var sv=Math.sin(me.h),cv=Math.cos(me.h);me.x+=(sv*me.v+cv*me.vy)*dt;me.z+=(cv*me.v-sv*me.vy)*dt;
  for(var i=0;i<3;i++){var r=w.road(me.s);me.s+=(me.x-r.x)*Math.sin(r.h)+(me.z-r.z)*Math.cos(r.h)}r=w.road(me.s);me.lat=(me.x-r.x)*Math.cos(r.h)-(me.z-r.z)*Math.sin(r.h);
  w.cars.forEach(function(c){c.jam=c.v<.3?(c.jam||0)+dt:0;if(!c.still&&c.jam>30)c.gone=Math.abs(c.s-me.s)>12||c.jam>45;if(c.still){if(me.v<.6&&c.s-c.len>me.s&&c.s-me.s<130&&(c.tow=(c.tow||0)+dt)>25)c.gone=true;return}                       // nobody helped for a while: it gets cleared
   var q=near(c,c.lat,c.jam>4?-.3:0),v0=c.want,rp=ramp(c.s);
   if((c.mood-=dt)<-20-60*c.tidy&&R()<dt*.12){c.mood=2+R()*3;c.dip=.72+R()*.2}                                   // looks away, eases off, wakes up
   if(c.mood>0)v0*=c.dip;if(c.hard>0){c.hard-=dt;v0=Math.min(v0,c.v*.5)}
   var a=follow(c,v0,q.f,q.fg);if(c.hard>0)a=Math.min(a,-5);
   if(c.lane===N&&rp){if(rp.r.on){v0=Math.min(v0,rp.u<60?22:31);a=Math.min(a,follow(c,v0,q.f,q.fg));if(rp.u>120)a=Math.min(a,follow(c,v0,{v:0},Math.max(1,rp.r.b+300-c.s)))}else if(rp.x>W*1.5)a=Math.min(a,follow(c,20,q.f,q.fg))}   // end of the ramp is a wall
   if(rp&&rp.r.on&&c.lane===N-1&&rp.u<255&&c.tidy>.5&&c.v>5){var m=w.cars.filter(function(z){return z.lane===N&&z.s>c.s-3&&z.s<c.s+28})[0];if(m)a=Math.min(a,cl(follow(c,v0,m,Math.max(4,m.s-m.len-c.s+6)),-1.6,2))}     // the polite ones make room
   c.a+=cl(cl(a,-8,1.7)-c.a,-14*dt,3*dt);c.v=Math.max(0,c.v+c.a*dt);var was=c.lane===N&&rp?mid(c):null;c.s+=c.v*dt;if(was!==null&&ramp(c.s))c.lat+=mid(c)-was;           // on a ramp the lane itself swings, the car goes with it
   
   if((c.mull-=dt)<0&&c.go===undefined&&!c.away){c.mull=.6+R()*2.5*(1.3-c.nerve);
    if(!c.exit&&c.lane<N&&R()<.02){var e=ramps.filter(function(z){return !z.on&&z.b>c.s+120&&z.b<c.s+900})[0];if(e)c.exit=e}
    if(c.exit&&c.s>c.exit.b+240&&c.lane<N)c.exit=null;                                                              // missed it, takes the next one
    var l=think(c);if(l!==null){c.next=l;c.go=c.tidy>.25?.7+R()*1.4:.1;c.sig=c.tidy>.25?(l>c.lane?1:-1):0}}
   if(c.go!==undefined&&c.lane!==c.next&&(c.go-=dt)<0){var y=c.next===N?mid({lane:N,s:c.s}):W*(c.next+.5),z=near(c,y,.2);if(z.fg>3+c.v*.2&&z.bg>3+Math.max(0,(z.b?z.b.v:0)-c.v)*2+Math.pow(Math.max(0,(z.b?z.b.v:0)-c.v),2)/9){c.lane=c.next;c.to=y}else{c.go=undefined;c.sig=0}}
   var tgt=mid(c),dl=tgt+c.wob-c.lat;c.wt-=dt;if(c.wt<0){c.wt=1.5+R()*4;c.wq=gauss()*.16*(c.kind==='semi'?.6:1)*(c.mood>0?2:1)}c.wob+=((c.wq||0)-c.wob)*dt*.7;
   var vm=(.75+.75*c.nerve)*Math.min(1,c.v/8);c.vl+=cl(cl(dl*.9,-vm,vm)-c.vl,-1.6*dt,1.6*dt);c.lat+=c.vl*dt;
   if(c.go!==undefined&&c.lane===c.next&&Math.abs(tgt-c.lat)<.35){c.go=undefined;c.to=undefined;c.sig=0}
   if(c.lane===N&&rp&&!rp.r.on&&rp.x>W*3)c.gone=true;if(c.lane===N&&!rp)c.gone=c.s>30&&true});
  if(traffic){w.cars=w.cars.filter(function(c){return !c.gone&&c.s>me.s-170&&c.s<me.s+520});
   var busy=11+7*Math.sin(me.s/1900+w.seed)*Math.sin(me.s/743);                                                          // the road breathes: quiet stretches, then a crowd
   if(w.cars.length<busy*traffic*1.35&&R()<dt*2){var f=R()<.62,s=f?me.s+380+R()*120:me.s-120-R()*40,l=Math.min(3,R()*4|0),c={wid:2.6,len:20,lat:W*(l+.5),s:s},q=near(c,c.lat);if(q.fg>30+(f?0:0)&&q.bg>(f?90:30)&&(!q.f||q.fg>40+Math.pow(Math.max(0,30-q.f.v),2)/3))w.add(s,l,f?25+R()*3:32)}
   if(me.s+430>trouble){var tl=R()<.45?cl(Math.floor(me.lat/W),0,3):R()*4|0;if(!w.cars.some(function(z){return z.s>trouble-12&&z.s-z.len<trouble+12&&Math.abs(z.lat-W*(tl+.5))<2.6}))w.drop(trouble,tl);trouble+=900+R()*1800}
   ramps.forEach(function(r){if(r.on&&r.b-60>me.s-160&&r.b-60<me.s+420&&R()<dt*.16){if(!w.cars.some(function(z){return z.lane===N&&Math.abs(z.s-r.b+60)<45}))w.add(r.b-60,N,19)}})}};
 // ---- a nudge from outside, for testing
 w.cutIn=function(){var ml=cl(Math.floor(me.lat/W),0,3),c=w.cars.filter(function(c){return !c.still&&c.lane<N&&Math.abs(c.lane-ml)===1&&c.kind!=='semi'&&c.s-c.len-me.s>8&&c.s-me.s<45&&Math.abs(c.v-me.v)<5})[0];if(!c){var sd=[ml-1,ml+1].filter(function(l){return l>=0&&l<N&&!w.cars.some(function(z){return z.s>me.s-4&&z.s-z.len<me.s+34&&Math.abs(z.lat-W*(l+.5))<2.6})});if(!sd.length||w.ahead()[1]<32)return null;c=w.add(me.s+me.len/2+15,sd[0],me.v,'sedan')}c.want=Math.max(20,me.v*.92);c.sig=0;c.next=ml;c.lane=ml;c.go=0;c.to=W*(ml+.5);return c};
 w.brakeCheck=function(){var q=w.ahead(),c=q[0];if(!c||c.still||q[1]>70){if(c&&q[1]<=me.v*2+12)return null;c=w.add(me.s+me.len/2+Math.max(30,me.v*2)+5,cl(Math.floor(me.lat/W),0,3),me.v)}c.hard=2.2;return c};
  w.block=function(){var l=cl(Math.floor(me.lat/W),0,3),s=me.s+Math.max(60,me.v*4.2),q=w.ahead();if(q[0]&&q[1]<s-me.s+12)return null;return w.drop(s,l)};
 /* for the tests: every line gone at once */ w.fadePaint=function(n){w.fade=[me.s+25,me.s+25+(n||170)];w.fadeId=(w.fadeId||0)+1};
 if(traffic)for(i=0;i<9;i++){var l=i*3%4;w.add(75+i*36,l,25+R()*4)}
 return w}

// ---------------------------------------------------------------- where things land in the dash picture (only for the pretend eyes, the referee and tests)
function eye(w){var m=w.me,x=m.x+Math.sin(m.h)*CAM.z,z=m.z+Math.cos(m.h)*CAM.z,c=Math.cos(m.h),s=Math.sin(m.h);return function(p){var a=p[0]-x,b=p[1]-z;return [a*c-b*s,a*s+b*c]}}
function shot(q,y,pitch){return [.5+CAM.f*q[0]/q[1]/(16/9),CAM.vy+CAM.f*((CAM.h-(y||0))/q[1]+(pitch||0))]}
function boxOf(w,c,to){var a=1e9,b=-1e9,t=1e9,d=-1e9,z=1e9,p=w.me.pitch;[[0,-1],[0,1],[1,-1],[1,1]].forEach(function(k){var q=to(w.at(c.s-c.len*k[0],c.lat+c.wid/2*k[1]));if(q[1]<1.2)q=[q[0],1.2];var lo=shot(q,0,p),hi=shot(q,c.hi,p);a=Math.min(a,lo[0]);b=Math.max(b,lo[0]);t=Math.min(t,hi[1]);d=Math.max(d,lo[1]);z=Math.min(z,q[1])});return {a:a,b:b,t:t,d:d,z:z}}

// ---------------------------------------------------------------- the referee: knows the truth, tells only the scoreboard
function Referee(w){var r={miles:0,time:0,auto:0,worst:0,off:[],out:0,crash:0,mine:0,tight:99,ln:cl(Math.floor(w.me.lat/W),0,N-1)},was=false,hit=0,m=w.me,gone=false;
 r.step=function(dt,mode){var ds=m.v*dt;r.miles+=ds/1609.34;r.time+=dt;if(mode==='you'){r.ln=cl(Math.floor(m.lat/W),0,N-1);was=false;r.now=undefined}
  else{if(mode==='auto'){r.auto+=ds/1609.34}var o=m.lat-W*(r.ln+.5);r.now=o;if(mode==='auto'){r.off.push(Math.abs(o));if(r.off.length>36000)r.off.shift();r.worst=Math.max(r.worst,Math.abs(o))}
   var over=Math.abs(o)>W/2-m.wid/2;if(over&&!was)r.out++;was=over;if(Math.abs(o)>W*.75)r.ln=cl(Math.floor(m.lat/W),0,N-1);
   var l=w.ahead();if(l[0]&&m.v>5&&mode==='auto')r.tight=Math.min(r.tight,l[1]/m.v)}
  var rp=w.ramp(m.s),off=m.lat<-1.75||m.lat>N*W+2.9&&!(rp&&m.lat<N*W+rp.x+1.6);if(off&&!gone){r.crash++;r.grass=(r.grass||0)+1}gone=off;                 // off the road counts, hit or not
  hit-=dt;if(hit<=0){var c=w.cars.filter(function(c){return c.s-c.len<m.s+m.len/2&&c.s>m.s-m.len/2&&Math.abs(c.lat-m.lat)<(c.wid+m.wid)/2-.08})[0];if(c){r.crash++;if(c.s>m.s+m.len/2)r.mine++;hit=4;r.last=c}}};
 return r}
root.BX={World:World,Referee:Referee,CAM:CAM,W:W,LANES:N,A:16/9,MPH:MPH,KINDS:KINDS,LB:LF+LR,US:M*(LR/CF-LF/CR)/(LF+LR)/(LF+LR),eye:eye,shot:shot,boxOf:boxOf,clamp:cl,rng:rng};
if(typeof module!=='undefined')module.exports=root.BX;
})(typeof window!=='undefined'?window:globalThis);
