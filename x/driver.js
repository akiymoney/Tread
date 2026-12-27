/* BaYou-X, the driver. It never touches the world. It gets Tread's corridor, the vehicle boxes, its own speed and its own turning,
   and answers with a steering wheel and two pedals.
   Its rules: stay in the middle of the corridor. Count the chevrons: each is a golden slice (0.382)
   of a second of road, and never closer than 2 seconds. No fresh paint, no speed: memory only helps it stop straight. Then beep, hand over. */
(function(root){
'use strict';
var B=root.BX,C=root.TreadCorridor,A=16/9,CAM=B.CAM,cl=B.clamp;
root.BXDriver=function(){
 var d={mode:'auto',cruise:65/B.MPH,chev:0,free:13,tight:false,blind:0,conf:0,gap:null,cor:null,boxes:[],handovers:0,why:'lane',v:27},still=0,low=0,good=0,since=0,bend=0,track=null,me={x:0,z:0,h:0},past=[],path=null,I=0,since0=0,tilt=0;      // tilt: how far the horizon has moved because the nose dips under braking. The phone feels it turn; the lane corrects it
 var mem=d.mem=C.create({glide:.35,hold:2,gone:3}),raw=C.create({glide:0,hold:2,gone:3});
 function then(t){for(var i=past.length-1;i>=0;i--)if(past[i].t<=t+1e-6)return past[i];return past[0]||me}
 function over(c,q){                                                  // is it reaching into our lane? A long vehicle beside us shows its side, and that side runs up the road next to our line, not over it
  var y=Math.min(.999,q.y+q.h),d=y-c.vy;if(d<=.012)return false;var z=CAM.f*CAM.h/d,far=z+(q.unknown?1:q.h*z/CAM.f>2.6?19:5.5),yf=Math.max(c.vy+.005,c.vy+CAM.f*CAM.h/far),in35=.35*CAM.f/far;
  return (q.x+q.w)*A>C.X(c,0,yf)+in35&&q.x*A<C.X(c,1,yf)-in35}
 function mine(p){var a=p[0]-me.x,b=p[1]-me.z,c=Math.cos(me.h),s=Math.sin(me.h);return [a*c-b*s,a*s+b*c]}
 d.see=function(lanes,boxes,t){                                      // what Tread found in the picture taken at t
  mem.look(lanes,t);raw.look(lanes,t);d.boxes=boxes;d.lookAt=t;var c=raw.view(t),at=then(t),best=null,odd=false;
  if(c&&raw.state.own===t){var off=c.vy-CAM.vy-at.tilt;if(Math.abs(off)<.05){off*=.12;tilt+=off;past.forEach(function(p){p.tilt+=off})}}
  var hz=CAM.vy+(at.tilt||0);
  if(c&&raw.state.own===t){path=[];for(var z=5;z<=130;z+=5){var x=(C.X(c,.5,hz+CAM.f*CAM.h/z)-A/2)*z/CAM.f,f=z+CAM.z;path.push([at.x+Math.cos(at.h)*x+Math.sin(at.h)*f,at.z-Math.sin(at.h)*x+Math.cos(at.h)*f])}}     // the middle of the lane, laid on the ground, so an older look is still a good one
  if(c)boxes.forEach(function(q){if(q.kind!=='person'&&over(c,q)){var z=CAM.f*CAM.h/Math.max(.004,q.y+q.h-hz);if(best===null||z<best){best=z;odd=q.unknown}}});              // how far: only from where its box touches the road
  if(best!==null){if(!track||Math.abs(best-(track.z+track.vz*(t-track.t)))>Math.max(6,track.z*.3)){if(!track||best<track.z||++track.odd>2)track={z:best,vz:odd?-d.v:0,t:t,ok:t,odd:0}}
   else{var dt=t-track.t;if(dt>0){var g=track.z+track.vz*dt,e=best-g;track.z=g+Math.min(.7,.35+dt*.5)*e;track.vz=cl(track.vz+Math.min(1,.18+dt*.45)*e/Math.max(dt,.1)*.5,-45,20);track.t=t;track.ok=t;track.odd=0}}}
  else if(track&&t-track.ok>1.2)track=null};
 d.path=function(){return path&&path.map(mine)};
 d.drive=function(t,dt,v,yaw,nod){                                   // v: speedometer. yaw and nod: how fast we turn and how fast the nose dips, which any phone feels
  tilt+=CAM.f*(nod||0)*dt-tilt*dt*.05;  me.h+=yaw*dt;me.x+=Math.sin(me.h)*v*dt;me.z+=Math.cos(me.h)*v*dt;past.push({t:t,x:me.x,z:me.z,h:me.h,tilt:tilt});if(past.length>420)past.shift();
  var c=d.cor=mem.view(t);d.conf=c?Math.min(c.ql,c.qr):0;var sec=Math.max(5,v);d.chev=sec*.382;if(c)since0=1;d.blind=c?c.blind:since0?9:0;                // one chevron = 0.382 of a second of road: 13 of them reach as far as the 8 of 0.618 did
  if(d.conf<.35){low+=dt;good=0}else{low=0;if(d.conf>.6)good+=dt}if(d.blind>0)good=0;                                                             // the wheel is given back only after a full second of real paint
  d.v=v;still=d.mode==='auto'&&v<.5&&track&&track.z<14&&Math.abs(track.vz)<.6?still+dt:0;
  if(d.mode==='auto'&&(low>.25||d.blind>.89)){d.mode='beep';d.why='lane';since=0;d.handovers++}
  if(still>7){d.mode='beep';d.why='blocked';since=0;still=0;d.handovers++}                                                         // stopped, and whatever is ahead is not moving: this one is for a person
  if((d.mode==='beep'||d.mode==='stop')&&good>1&&!d.blind&&(d.why==='lane'||!track||track.z>22))d.mode='auto';
  if(d.mode==='beep'&&(since+=dt)>4)d.mode='stop';
  var aim=null,z=cl(v*1.15,9,40);if(path){var q=path.map(mine);for(var i=0;i<q.length-1;i++)if(q[i][1]<=z&&q[i+1][1]>z)aim=q[i][0]+(q[i+1][0]-q[i][0])*(z-q[i][1])/(q[i+1][1]-q[i][1])}
  if(aim!==null){var a0=q[0],a1=q[1];if(a1&&a0[1]>-20){var u=(0-a0[1])/(a1[1]-a0[1]),here=a0[1]>0?a0[0]-aim*a0[1]*a0[1]/(z*z)-(a1[0]-a0[0]-aim*(a1[1]*a1[1]-a0[1]*a0[1])/(z*z))/(a1[1]-a0[1])*a0[1]:a0[0]+(a1[0]-a0[0])*u;if(d.mode==='auto'&&Math.abs(here)<1)I=cl(I+here*dt*.00035,-.0006,.0006)}bend=2*aim/(z*z)+I}else bend*=Math.exp(-dt/1.5);
  var wheel=Math.atan(bend*(B.LB+B.US*B.LB*v*v));                                                                                  // hands: how far to turn for that bend at this speed
  var top=Math.min(d.cruise,12+(d.cruise-12)*cl((d.conf-.3)/.45,0,1)),a=Math.max(-1.8,1.5*(1-Math.pow(v/top,4)));d.gap=null;d.tight=false;d.free=13;                            // no faster than it can see: a fading lane slows it down before the lane is gone
  if(track){var g=Math.max(.5,track.z+track.vz*(t-track.t)-2.1),close=-track.vz;d.gap=g;d.free=cl(Math.floor(g/d.chev),0,13);d.tight=g<2*sec;                 // whole chevrons of clear road ahead of our nose
   var want=4+sec*2.1+Math.max(0,v*close/(2*Math.sqrt(1.6*2.6)));a=Math.min(a,1.6*(1-Math.pow(v/d.cruise,4)-Math.pow(want/g,2)));a=Math.max(a,-2.4-Math.max(0,close)*.5);if(d.tight&&close>0)a=Math.min(a,-1.2);if(close>.5&&g/close<3.2)a=Math.min(a,-close*close/(2*Math.max(1,g-3))*1.25)}
  if(d.blind>0){d.free=0;a=Math.min(a,-3-3*Math.min(1,d.blind/.55))}                                                               // it does not see the road any more: slow down now, not when the memory is gone
  if(d.mode==='beep')a=Math.min(a,d.why==='lane'?-5:-1);if(d.mode==='stop')a=Math.min(a,-5);d.want=a;
  // feet: gas or brake, never both
  var hold=(.42*v*v+210)/5200*Math.max(1,v*5200/125000),gas=a>-.35?cl(hold+a*1650/Math.min(5200,125000/Math.max(v,4)),0,1):0,brake=a<-.35?cl((-a-.3)/9.02,0,1):0;
  return {wheel:cl(wheel,-.5,.5),gas:gas,brake:brake}};
 return d}
})(typeof window!=='undefined'?window:globalThis);
