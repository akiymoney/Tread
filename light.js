/* BaYou-Light on this phone. One small model finds the lanes and the vehicles on the phone's own graphics chip, so no picture leaves the phone
   and the server does nothing. It hands the live view the same messages the server would, only more often. If it can't run here, the live view
   keeps using the server. Nothing is guessed: no file, no chip or a broken look means "not ready". */
(function(root){
'use strict';
var EVERY=125,SLOW=1000,W=640,H=360,LTOP=168;                        // 8 looks a second. Trae keeps getting one a second, as before
var model=null,name='',least=.5,works=false,trying=null,gpu=null;
function load(){                                                     // tries once per page. Resolves true when the model is ready here
 if(trying)return trying;return trying=(async function(){try{
  if(!root.BXEyes||!root.navigator||!navigator.gpu)return false;
  var r=await fetch('/api/light',{cache:'no-cache'});if(!r.ok)return false;
  var n=r.headers.get('X-Model'),sure=+r.headers.get('X-Least');if(!n||!(sure>0&&sure<1))return false;
  gpu=await BXEyes.device();var m=await BXEyes.load(gpu,await r.arrayBuffer());if(!m.outs||m.outs.length!==2||m.outs[0].name!=='cars'||m.outs[1].name!=='road')throw Error('not a BaYou-Light file');
  gpu.dev.lost.then(function(){model=null;works=false;live.slice().forEach(function(s){s.close()})});
  model=m;name=n;least=sure;return true}catch(e){model=null;return false}})()}
var live=[];

// ---- raw answers -> what the live view draws
function mask(o,out){                                                // half-size answers: 0 no paint, 1 white, 2 yellow. Blown up to full size only where there is paint
 var w=out.w,h=out.h,n=w*h,j0=(LTOP-(H-h*2))/2,m=new Uint8Array(W*(H-LTOP)),d=new Float32Array(n),j,i;
 for(i=0;i<n;i++)d[i]=Math.max(o[n+i],o[2*n+i])-o[i];
 for(j=j0;j<h;j++)for(i=0;i<w;i++){var k=j*w+i,near=false;for(var a=Math.max(0,j-1);a<=Math.min(h-1,j+1)&&!near;a++)for(var b=Math.max(0,i-1);b<=Math.min(w-1,i+1);b++)if(d[a*w+b]>0){near=true;break}if(!near)continue;
  var c=o[2*n+k]>o[n+k]?2:1;for(var q=0;q<2;q++)for(var p=0;p<2;p++){var j2=Math.max(0,Math.min(h-1,j+(q?1:-1))),i2=Math.max(0,Math.min(w-1,i+(p?1:-1)));
   if(.5625*d[k]+.1875*(d[j*w+i2]+d[j2*w+i])+.0625*d[j2*w+i2]>0)m[((j-j0)*2+q)*W+i*2+p]=c}}
 return m}
function round(v){return Math.round(Math.max(0,Math.min(1,v))*1e4)/1e4}
function answer(raw,outs,win){                                       // win: where the looked-at 16:9 window sits in the sent picture, as shares
 var c=outs[0],bs=BXEyes.vehicles(raw[0],c.h,c.w,H-c.h*4,least),at=function(x,y){return [win.x+x*win.w,win.y+y*win.h]};
 return {boxes:bs.map(function(b){var p=at(b.x,b.y);return {kind:'vehicle',label:'Vehicle',conf:Math.round(b.score*1000)/1000,unknown:false,x:round(p[0]),y:round(p[1]),w:round(b.w*win.w),h:round(b.h*win.h)}}),
  lanes:BXEyes.trace(mask(raw[1],outs[1]),H-LTOP,LTOP).map(function(l){return {color:l.color,points:l.points.map(function(q){var p=at(q[0],q[1]);return [p[0],p[1],1]})}})}}

// ---- the same vehicle keeps its number: perception.py's rule, word for word
function tracker(){var T=[],id=1;return function(boxes){
 var P=[],ub={},ut={},M={};boxes.forEach(function(b,bi){T.forEach(function(t){var x=Math.min(t.b.x+t.b.w,b.x+b.w)-Math.max(t.b.x,b.x),y=Math.min(t.b.y+t.b.h,b.y+b.h)-Math.max(t.b.y,b.y),i=Math.max(0,x)*Math.max(0,y),u=t.b.w*t.b.h+b.w*b.h-i,iou=u>0?i/u:0,
   disp=Math.hypot(t.b.x+t.b.w/2-b.x-b.w/2,t.b.y+t.b.h/2-b.y-b.h/2)/Math.max((t.b.w+t.b.h+b.w+b.h)/4,1e-6);if(iou>.3||disp<=2)P.push([-(iou-.1*disp),bi,t])})});
 P.sort(function(a,b){return a[0]-b[0]||a[1]-b[1]||a[2].id-b[2].id}).forEach(function(p){if(ub[p[1]]||ut[p[2].id])return;ub[p[1]]=ut[p[2].id]=1;M[p[1]]=p[2]});
 var out=boxes.map(function(b,bi){var t=M[bi];if(!t){t={id:id++,missed:0,hits:0,hist:[]};T.push(t);ut[t.id]=1}t.b=b;t.missed=0;t.hits++;return [b,t]}),lost=[];
 T=T.filter(function(t){var hit=!!ut[t.id];if(!hit)t.missed++;t.hist=t.hist.concat(hit).slice(-3);if(t.missed>3)lost.push({id:'obj_'+('00'+t.id).slice(-3),state:'lost',label:'Vehicle'});return t.missed<=3});
 return {boxes:out.map(function(p){var t=p[1];return Object.assign({},p[0],{id:'obj_'+('00'+t.id).slice(-Math.max(3,(''+t.id).length)),track_label:'Vehicle',state:t.hist.filter(Boolean).length>=2?'confirmed':t.hits===1?'detected':'provisional'})}),lost:lost}}}
function frame(t){return {corridor:[],projected:[],path:{source:'none',conf:0},boxes:t.boxes,lost:t.lost}}

// ---- stands where the server's connection stood
function socket(){
 var S={local:true,readyState:0,bufferedAmount:0,onopen:null,onmessage:null,onclose:null,onerror:null},busy=false,last=-1e9,slowAt=-1e9,fast=tracker(),slow=tracker(),cv=document.createElement('canvas');cv.width=W;cv.height=H;var cx=cv.getContext('2d',{willReadFrequently:true});
 function tell(m,extra){if(S.readyState===1&&S.onmessage)S.onmessage(Object.assign({data:JSON.stringify(m)},extra))}
 S.free=function(){return S.readyState===1&&!busy&&performance.now()-last>=EVERY-8};
 S.close=function(){if(S.readyState===3)return;S.readyState=3;works=false;live=live.filter(function(q){return q!==S});setTimeout(function(){if(S.onclose)S.onclose()},0)};
 S.look=function(pic,seq,t){busy=true;last=performance.now();var t0=last,w=pic.width,h=pic.height,cw=Math.min(w,Math.round(h*16/9)),ch=Math.min(h,Math.round(w*9/16)),x0=Math.floor((w-cw)/2),y0=Math.floor((h-ch)/2),win={x:x0/w,y:y0/h,w:cw/w,h:ch/h};
  return (async function(){try{cx.drawImage(pic,x0,y0,cw,ch,0,0,W,H);var raw=await model.run(cx.getImageData(0,0,W,H).data);if(S.readyState!==1)return;var a=answer(raw,model.outs,win),ms=Math.round(performance.now()-t0),up=h>w;works=true;
    var m={seq:seq,t_capture:t,processing_ms:ms,dropped:0,detection_error:false,frame:frame(fast(a.boxes))},s=null;if(t0-slowAt>=SLOW-60){slowAt=t0;s=Object.assign({},m,{frame:frame(slow(a.boxes))})}
    tell(m,{slow:s});tell(up?{type:'lanes',seq:seq,t_capture:t,lanes:[],lane_error:'landscape_only',engine:name,experimental:true}:{type:'lanes',seq:seq,t_capture:t,lanes:a.lanes,lane_ms:ms,engine:name,experimental:true})}
   catch(e){model=null;S.close()}finally{busy=false}})()};
 live.push(S);setTimeout(function(){if(S.readyState===0){S.readyState=1;if(S.onopen)S.onopen()}},0);return S}
root.TreadLight={load:load,ready:function(){return !!model},name:function(){return model?name:''},running:function(){return works?name:''},socket:socket,answer:answer,mask:mask,tracker:tracker};
if(typeof module!=='undefined')module.exports=root.TreadLight;
})(typeof window!=='undefined'?window:globalThis);
