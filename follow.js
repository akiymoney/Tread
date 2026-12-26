// Fills the gaps between server answers. The server finds the vehicles and people about once a second; the phone sees every
// frame, so it follows what is inside each box until the next answer. It never finds anything by itself: a box appears and
// goes away only when the server says so. Display only: nothing here is recorded, sent, or shown to Trae.
(function(root){
var LEVELS=3,HALF=4,GRID=5,TURNS=6,EASE=.21,KEEP=3;       // picture sizes, half window, points per side, tries per point, seconds to ease in a correction, seconds of frames kept
function pyramid(g,w,h){var P=[{g:g,w:w,h:h}];for(var l=1;l<LEVELS;l++){var a=P[l-1],W=a.w>>1,H=a.h>>1,o=new Uint8Array(W*H);
  for(var y=0;y<H;y++)for(var x=0,i=2*y*a.w,k=y*W;x<W;x++,i+=2,k++)o[k]=(a.g[i]+a.g[i+1]+a.g[i+a.w]+a.g[i+a.w+1]+2)>>2;P.push({g:o,w:W,h:H})}return P}
var N=(2*HALF+1)*(2*HALF+1),I=new Float32Array(N),IX=new Float32Array(N),IY=new Float32Array(N);
function at(a,x,y){var x0=x|0,y0=y|0,fx=x-x0,fy=y-y0,i=y0*a.w+x0,g=a.g;return (g[i]*(1-fx)+g[i+1]*fx)*(1-fy)+(g[i+a.w]*(1-fx)+g[i+a.w+1]*fx)*fy}
function step(P,Q,x,y,sx,sy){                                         // where did the small patch at x,y of picture P go in picture Q? sx,sy: first guess
 var dx=sx/(1<<(LEVELS-1)),dy=sy/(1<<(LEVELS-1)),err=0,m=HALF+2;
 for(var l=LEVELS-1;l>=0;l--){var a=P[l],b=Q[l],s=1/(1<<l),px=x*s,py=y*s,A=0,B=0,C=0,n=0,u,v;
  if(px<m||py<m||px>=a.w-m||py>=a.h-m){if(l)  {dx*=2;dy*=2;continue}return null}
  for(v=-HALF;v<=HALF;v++)for(u=-HALF;u<=HALF;u++,n++){var X=px+u,Y=py+v;I[n]=at(a,X,Y);var gx=(at(a,X+1,Y)-at(a,X-1,Y))/2,gy=(at(a,X,Y+1)-at(a,X,Y-1))/2;IX[n]=gx;IY[n]=gy;A+=gx*gx;B+=gx*gy;C+=gy*gy}
  var det=A*C-B*B,low=(A+C-Math.sqrt((A-C)*(A-C)+4*B*B))/2/N;
  if(low<2){if(l){dx*=2;dy*=2;continue}return null}                    // nothing to hold on to here
  for(var k=0;k<TURNS;k++){var qx=px+dx,qy=py+dy;if(qx<m||qy<m||qx>=b.w-m||qy>=b.h-m)return null;var p=0,q=0;err=0;n=0;
   for(v=-HALF;v<=HALF;v++)for(u=-HALF;u<=HALF;u++,n++){var d=I[n]-at(b,qx+u,qy+v);p+=d*IX[n];q+=d*IY[n];err+=d<0?-d:d}
   var mx=(C*p-B*q)/det,my=(A*q-B*p)/det;dx+=mx;dy+=my;if(mx*mx+my*my<.0009)break}
  if(l){dx*=2;dy*=2}}
 return err/N>21?null:[dx,dy]}
function med(a){a.sort(function(p,q){return p-q});var n=a.length;return n&1?a[n>>1]:(a[(n>>1)-1]+a[n>>1])/2}
function iou(a,b){var w=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),h=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);if(w<=0||h<=0)return 0;var i=w*h;return i/(a.w*a.h+b.w*b.h-i)}
function geo(b){return {x:b.x,y:b.y,w:b.w,h:b.h}}
function moved(b,m){var s=m.s;return {x:b.x+m.dx-(s-1)*b.w/2,y:b.y+m.dy-(s-1)*b.h/2,w:b.w*s,h:b.h*s}}
function from(o,a,b){return {dx:b.x+b.w/2-a.x-a.w/2,dy:b.y+b.h/2-a.y-a.h/2,s:b.w/a.w}}            // the move that takes box a to box b
function create(){
 var W=0,H=0,last=null,ring=[],T=[],keys={};
 function boxMove(P,Q,b,guess){                                       // middle move and size change of a grid of points inside the box
  var pw=b.w*W,ph=b.h*H;if(Math.min(pw,ph)<8)return null;
  var A=[],i,j;for(j=0;j<GRID;j++)for(i=0;i<GRID;i++){var x=(b.x+b.w*(.13+.74*i/(GRID-1)))*W,y=(b.y+b.h*(.13+.68*j/(GRID-1)))*H,d=step(P,Q,x,y,guess[0]*W,guess[1]*H);if(d)A.push([x,y,d[0],d[1]])}
  if(A.length<5)return null;
  var mx=med(A.map(function(p){return p[2]})),my=med(A.map(function(p){return p[3]})),lim=Math.max(1.5,Math.max(pw,ph)*.08);
  A=A.filter(function(p){return Math.hypot(p[2]-mx,p[3]-my)<lim});if(A.length<5)return null;
  var S=[];for(i=0;i<A.length;i++)for(j=i+1;j<A.length;j++){var a=A[i],q=A[j],d0=Math.hypot(a[0]-q[0],a[1]-q[1]);if(d0>Math.min(pw,ph)*.3)S.push(Math.hypot(a[0]+a[2]-q[0]-q[2],a[1]+a[3]-q[1]-q[3])/d0)}
  var s=S.length>3?med(S):1;s=Math.max(.94,Math.min(1.06,s));
  var cx=(b.x+b.w/2)*W,cy=(b.y+b.h/2)*H;                               // the points' middle is not the box's middle: take the size change out first
  mx=med(A.map(function(p){return p[2]-(s-1)*(p[0]-cx)}));my=med(A.map(function(p){return p[3]-(s-1)*(p[1]-cy)}));
  return {dx:mx/W,dy:my/H,s:s}}
 function carry(P,Q,b,v){return boxMove(P,Q,b,v||[0,0])||v&&boxMove(P,Q,b,[0,0])||{dx:0,dy:0,s:1,lost:true}}   // nothing to hold on to (too small, too dark): stay put, as without this file
 function frame(g,w,h,t){                                              // every video frame, gray
  if(w!==W||h!==H){W=w;H=h;last=null;ring=[];T=[];keys={};}
  var P=pyramid(g,w,h),dt=last?Math.max(.001,t-last.t):0;
  if(last&&dt<1){T.forEach(function(k){var m=carry(last.P,P,k.b,k.v);k.v=[m.dx,m.dy];k.lost=m.lost?(k.lost||0)+dt:0;k.b=moved(k.b,m);
    if(k.fix){var e=1-Math.exp(-dt/EASE),f=k.fix;['x','y','w','h'].forEach(function(q){k.b[q]+=f[q]*e;f[q]*=1-e})}})}
  else if(last){T=[];keys={}}
  last={P:P,t:t};ring.push(last);while(ring.length&&t-ring[0].t>KEEP)ring.shift();
  T.forEach(function(k){k.log.push([t,geo(k.b),k.fix?Object.assign({},k.fix):null]);while(k.log.length&&t-k.log[0][0]>KEEP)k.log.shift()})}
 function key(seq){if(last)keys[seq]=last.t;Object.keys(keys).forEach(function(s){if(last&&last.t-keys[s]>10)delete keys[s]})}      // the newest frame is the one sent to the server as picture number seq
 function answer(seq,boxes){                                           // the server's boxes for picture seq, which is already in the past
  var t0=keys[seq],used=[],out=[];if(t0===undefined||!last){T=[];return false}
  var k0=ring.findIndex(function(r){return r.t===t0});
  (boxes||[]).forEach(function(b){
   var best=null,bi=.3;T.forEach(function(k){if(used.indexOf(k)>=0||(k.src.kind==='person')!==(b.kind==='person'))return;var l=k.log.find(function(q){return q[0]===t0});if(!l)return;
     var was=l[2]?{x:l[1].x+l[2].x,y:l[1].y+l[2].y,w:l[1].w+l[2].w,h:l[1].h+l[2].h}:l[1],o=iou(was,b);if(o>bi){bi=o;best=[k,l]}});
   if(best&&!(best[0].lost>.5)){var k=best[0],l=best[1][1],s=k.b.w/l.w,q=Math.max(.5,Math.min(2,s));used.push(k);   // known: it already followed this one. Fix what it was off by, gently
    var now={w:b.w*q,h:b.h*q};now.x=b.x+b.w/2+(k.b.x+k.b.w/2-l.x-l.w/2)-now.w/2+(q-1)*((b.x+b.w/2)-(l.x+l.w/2));now.y=b.y+b.h/2+(k.b.y+k.b.h/2-l.y-l.h/2)-now.h/2+(q-1)*((b.y+b.h/2)-(l.y+l.h/2));
    k.fix={x:now.x-k.b.x,y:now.y-k.b.y,w:now.w-k.b.w,h:now.h-k.b.h};k.src=b;out.push(k);return}
   var n={b:geo(b),v:null,src:b,log:[],fix:null,lost:0};               // new: follow it from the picture it was found in up to now
   if(k0>=0){for(var i=k0,j;i<ring.length-1;i=j){j=Math.min(ring.length-1,i+2);var A=ring[i],B=ring[j],m=carry(A.P,B.P,n.b,n.v);n.v=[m.dx,m.dy];n.b=moved(n.b,m)}
    if(n.v&&ring.length-1>k0)n.v=[n.v[0]/2,n.v[1]/2]}
   n.log.push([last.t,geo(n.b),null]);out.push(n)});
  T=out;return true}
 function boxes(){return T.map(function(k){return Object.assign({},k.src,geo(k.b))}).filter(function(b){return b.x<1&&b.y<1&&b.x+b.w>0&&b.y+b.h>0})}
 return {frame:frame,key:key,answer:answer,boxes:boxes,clear:function(){last=null;ring=[];T=[];keys={}}}}
root.TreadFollow={create:create};
if(typeof module!=='undefined')module.exports=root.TreadFollow;
})(typeof window!=='undefined'?window:globalThis);
