/* What stands on the toy road, as boxes: only what the dash picture shows, with misses and wobble, so the driver still has to react.
   Its lane marks are only the stand-in for when the real BaYou-Light is not loaded. */
(function(root){
'use strict';
var B=root.BX,cl=B.clamp;
root.BXPretend=function(seed){var R=B.rng(seed||3),n=function(){return (R()+R()+R()-1.5)/1.5};
 function boxes(w){var to=B.eye(w),me=w.me,out=[],hide=[];w.cars.forEach(function(c){if(c.s<me.s+1.5||c.s>me.s+170)return;var b=B.boxOf(w,c,to);if(b.b<=0||b.a>=1||b.z<1.3)return;var x0=cl(b.a,0,1),x1=cl(b.b,0,1),y0=cl(b.t,0,1),y1=Math.min(1,b.d);if(x1-x0<.0045)return;hide.push({x0:x0,x1:x1,y0:y0,y1:y1,z:b.z});
   var seen=(x1-x0)/(b.b-b.a),miss=y1-y0<.022?.35:seen<.45?.3:.04;if(R()<miss)return;out.push({kind:'vehicle',unknown:c.kind==='drum'||c.kind==='crate',x:x0+n()*.0012,y:y0+n()*.0012,w:x1-x0,h:y1-y0+n()*.0012})});return {out:out,hide:hide}}
 function lanes(w,hide){var to=B.eye(w),me=w.me,L=[];for(var i=0;i<=B.LANES;i++){var run=[],wob,tilt,skip,roll=function(){wob=n()*.0013;tilt=n()*.004;skip=null};roll();
   var flush=function(){if(run.length>1&&run[0][1]-run[run.length-1][1]>.004)L.push({color:i?'white':'yellow',points:run});run=[];roll()};
   for(var s=me.s+2.5,ds;s<me.s+80;s+=ds){ds=Math.max(.35,(s-me.s)*.03);var q=w.wear(i,s),on=w.dash(i,s)&&q>.05;if(on&&q<.8){if(skip===null)skip=R()<.45;on=!skip}if(!on){flush();continue}
    var g=to(w.at(s,B.W*i));if(g[1]<2)continue;var p=B.shot(g,0,me.pitch),z=g[1];if(p[1]>1||p[0]<0||p[0]>1||hide.some(function(h){return h.z<z&&p[0]>h.x0&&p[0]<h.x1&&p[1]>h.y0&&p[1]<h.y1})){flush();continue}
    run.push([p[0]+wob+tilt*(p[1]-.7),p[1],1])}flush()}return L}
 return {boxes:function(w){return boxes(w).out},look:function(w){var b=boxes(w);return {lanes:lanes(w,b.hide),boxes:b.out}}}}
})(typeof window!=='undefined'?window:globalThis);
