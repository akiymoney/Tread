/* Tread corridor. BaYou gives marks; this works out the whole lane and draws our own clean version.
   Display only. seen = paint in this picture, carried = memory, inferred = from the other side and the lane width. */
(function(root){
'use strict';
var A=16/9;                                                   // all maths in picture heights: x 0..A, y 0..1
var C0=A/3,C1=A*2/3;                                         // home base: the middle column of the 3x3 grid. Our lane's middle lives there from the bottom to the horizon
var laneX=X;
// the home base: the whole bottom of the picture, up to halfway through the middle block. Our lane is built only from lines in here
function inBase(p){return p[1]>=1/2&&p[0]>=(1-p[1])*2/3&&p[0]<=1-(1-p[1])*2/3}
function home(x){return x>=C0&&x<=C1}
var RULE={narrow:1.3,chain:3,specks:.08,curve:1,snap:1};
var EASE=.25;                                                // seconds to ease onto new paint
var TIP=.3;                                                  // seconds a tipped horizon must last before it is believed
var HOLD=.2;                                                 // it keeps the lane alive, it barely steers: a far line's small wobble is a big one down here
var ANCHOR=5;                                                // seconds a known neighbour line can hold our lane without our own paint; it fades on the way
var PAIR=2.5;                                                 // seconds a line stays good enough to be joined with one on the other side
var ONE=.11;                                                  // a lone line must be at least this long: about one close dash
function med(a){a.sort(function(p,q){return p[0]-q[0]});var s=0,t=0;a.forEach(function(p){s+=p[1]});for(var i=0;i<a.length;i++){t+=a[i][1];if(t>=s/2)return a[i][0]}return null}
function fit(l){                                              // straight line x = a + b*y through one mark. A mark that bends is judged by its near part: that is where our lane is
 var f=line(l.points,l.color);if(!f||f.len<.25)return f;
 var P=l.points,lo=Math.max.apply(null,P.map(function(p){return p[1]})),hi=Math.min.apply(null,P.map(function(p){return p[1]})),off=0;P.forEach(function(p){off=Math.max(off,Math.abs(p[0]*A-f.a-f.b*p[1]))});
 if(off<.02||lo-hi<.12||!P.some(function(p){return p[1]===lo&&inBase(p)&&p[0]>.02&&p[0]<.98}))return f;      // only a line that starts in the home base: one far to the side has a small hook where it leaves the picture
 var cut=lo-(lo-hi)*.45,g=line(P.filter(function(p){return p[1]>=cut}),l.color);if(!g||g.len<.08)return f;g.len=f.len;g.p=P;g.bent=true;return g}
function line(P,color){
 var n=0,sy=0,sx=0,syy=0,sxy=0,L=0,i,j;
 for(i=1;i<P.length;i++){var ax=P[i-1][0]*A,ay=P[i-1][1],bx=P[i][0]*A,by=P[i][1],d=Math.hypot(bx-ax,by-ay);L+=d;
  for(j=0;j<5;j++){var u=j/4,x=ax+(bx-ax)*u,y=ay+(by-ay)*u;n+=d;sy+=d*y;sx+=d*x;syy+=d*y*y;sxy+=d*x*y}}
 var D=n*syy-sy*sy;if(!L||D<1e-9)return null;var b=(n*sxy-sx*sy)/D;return {a:(sx-b*sy)/n,b:b,len:L,color:color,p:P}}
function bow(h,H,far){h=Math.max(h,far||.03);return 1/h-1/H}            // a steady curve: how far it moves the lane at height h below the horizon
function late(h,H,far){h=Math.max(h,far||.03);return .05*(1/(h*h)-1/(H*H))}  // a curve that starts further up the road: almost nothing near the car
function solve(M,b){var n=b.length,i,j,k;for(i=0;i<n;i++){var p=i;for(j=i+1;j<n;j++)if(Math.abs(M[j][i])>Math.abs(M[p][i]))p=j;var t=M[i];M[i]=M[p];M[p]=t;t=b[i];b[i]=b[p];b[p]=t;if(Math.abs(M[i][i])<1e-12)return null;
  for(j=i+1;j<n;j++){var q=M[j][i]/M[i][i];for(k=i;k<n;k++)M[j][k]-=q*M[i][k];b[j]-=q*b[i]}}
 for(i=n-1;i>=0;i--){for(j=i+1;j<n;j++)b[i]-=M[i][j]*b[j];b[i]/=M[i][i]}return b}
function curve(F,vx,vy,H,l,r){                                 // the lane bent onto the paint that starts at our two sides; null = straight
 var S=[l,r].map(function(x,s){return x===null?null:{x:x,s:s}}),pts=[],span=0,far=9,near=0;
 F.forEach(function(f){var P=f.p.filter(function(p){return p[1]-vy>.018});if(P.length<2)return;
  var low=P.reduce(function(a,p){return p[1]>a[1]?p:a}),top=P.reduce(function(a,p){return p[1]<a[1]?p:a}),hl=low[1]-vy,ht=top[1]-vy,best=null;
  S.forEach(function(e){if(!e)return;var n=0,d=0;P.forEach(function(p){var h=p[1]-vy;if(h<hl*.55)return;n++;d+=Math.abs(p[0]*A-(vx+(e.x-vx)/H*h))});d/=n;if(d<.02+.13*hl&&(!best||d<best.d))best={d:d,s:e.s}});
  if(!best)return;                                             // a line belongs to the side its near end sits on, and then all of it counts
  var long=hl>.14&&f.len>.2&&hl/ht>=RULE.chain;if(hl>.14&&f.len>.2)span=Math.max(span,hl/ht);
  for(var i=0;i<P.length-1;i++)for(var u=0;u<4;u++){var x=(P[i][0]+(P[i+1][0]-P[i][0])*u/4)*A,h=P[i][1]+(P[i+1][1]-P[i][1])*u/4-vy;far=Math.min(far,h);near=Math.max(near,h);pts.push({x:x,h:h,y:h+vy,long:long,s:best.s,w:Math.hypot((P[i+1][0]-P[i][0])*A,P[i+1][1]-P[i][1])/4+.0005})}});
 if(pts.length<8)return null;var canBend=span>=RULE.chain;
 var on=S.filter(Boolean),n=on.length,fm=Math.max(.03,far);
 function fitTo(bend){var N=n+1+(bend?2:0),M=[],b=[],i,j;for(i=0;i<N;i++){M.push([]);for(j=0;j<N;j++)M[i].push(0);b.push(0)}
  function add(v,x,w){for(var a=0;a<N;a++){for(var c=0;c<N;c++)M[a][c]+=w*v[a]*v[c];b[a]+=w*v[a]*x}}
  pts.forEach(function(p){p.h=p.y-vy;if(p.h<.012)p.h=.012});
  pts.forEach(function(p){var v=[1-p.h/H];on.forEach(function(e){v.push(e.s===p.s?p.h/H:0)});if(bend)v.push(bow(p.h,H,fm),late(p.h,H,fm));add(v,p.x,p.w)});
  for(i=0;i<N;i++){var e=[];for(j=0;j<N;j++)e.push(i===j?1:0);add(e,i===0?vx:i<=n?on[i-1].x:0,i===0?.004:i<=n?.01:i===n+1?.05:.3)}
  var q=solve(M,b);if(!q)return null;var o={vx:q[0],vy:vy,l:l,r:r,k:bend?q[n+1]:0,j:bend?q[n+2]:0,far:fm};on.forEach(function(e,i){if(e.s)o.r=q[i+1];else o.l=q[i+1]});
  if(l===null)o.l=null;if(r===null)o.r=null;var er=0,sw=0;pts.forEach(function(p){var d=p.x-(o.vx*(1-p.h/H)+(p.s?o.r:o.l)*p.h/H+o.k*bow(p.h,H,fm)+o.j*late(p.h,H,fm));if(canBend&&!p.long)return;er+=p.w*d*d;sw+=p.w});o.err=Math.sqrt(er/sw);return o}   // judged on the long lines only: a double line can never be hit twice
 var st=null,o=null,v0=vy,H0=H;                                // a bend tilts the lines, so they cross at a slightly wrong height: try a few horizons, for a straight lane too
 for(var i=-6;i<=2;i++){vy=v0+i*.015;H=1-vy;fm=Math.max(.03,far-i*.015);var pay=1+Math.abs(i)*.03,a=canBend||i===0||on.length===2&&Math.abs(i)<3?fitTo(false):null,c=canBend?fitTo(true):null;   // one short line alone cannot move the horizon
  if(a&&(!st||a.err*pay<st.err)){a.err*=pay;st=a}if(c&&(!o||c.err*pay<o.err)){c.err*=pay;o=c}}
 if(!st||!o||st.err<.0035||o.err>.016||o.err>st.err*.65){                    // no bend: lay the straight lane on the same paint
  if(!st||!RULE.snap||st.err>.03)return null;o=st;if(near<.12)return null}
 if(l!==null&&r!==null&&(o.r-o.l<(r-l)*.7||o.r-o.l>(r-l)*1.35))return null;
 if(!o.k&&!o.j&&(Math.abs(o.vx-vx)>.12||l!==null&&Math.abs(o.l-l)>.15||r!==null&&Math.abs(o.r-r)>.15))return null;return o}
// ---- rails: on a bend each side rides BaYou's own line, row by row, from the bottom of the picture up to where the paint ends
var ROWS=41,ROW0=.36,ROWD=(1-ROW0)/(ROWS-1);
function rowY(j){return ROW0+j*ROWD}
function follow(F,vx,vy,x1,s){                                 // the paint of one side (s 0 left, 1 right), piece after piece. x1: where that side meets the bottom of the picture
 var H=1-vy,used=[],out=[],all=F.map(function(f){var P=f.p.map(function(p){return [p[0]*A,p[1]]}).sort(function(a,b){return b[1]-a[1]}),L=0;for(var i=1;i<P.length;i++)L+=Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);return {f:f,P:P,L:L,c:f.color}}).filter(function(m){return m.P.length>1&&m.P[0][1]-m.P[m.P.length-1][1]>.006}),near=[],first=null;
 all.forEach(function(m){if(m.P[0][1]-vy<H*.3)return;var b=m.f.a+m.f.b,d=Math.abs(b-x1);      // the first piece: aimed by its own near part, it meets the bottom of the picture at our side
  if(d<.3)near.push({m:m,ok:d<.17,d:d+(1-m.P[0][1])*.6+Math.max(0,.2-m.L)*1.5,b:b})});
 near.forEach(function(q){if(q.ok&&(!first||q.d<first.d))first=q});if(!first)return out;
 near.forEach(function(q){var n=(s?-1:1)*(q.b-first.b);if(n>.01&&n<.16&&q.m.L>.12&&q.m.c===first.m.c&&q.m.P[0][1]>first.m.P[0][1]-.12)first=q});      // a double line: ours is the inner one
 function add(m,x,y){used.push(m);m.P.forEach(function(p){if(!out.length||p[1]<out[out.length-1][1]-1e-4)out.push([p[0],p[1],m])})}
 add(first.m);
 for(;;){var best=null,e=out[out.length-1],k=0;while(k<out.length-1&&out[out.length-1-k][1]-e[1]<.035)k++;var o=out[out.length-1-k],sl=o[1]-e[1]>1e-3?(e[0]-o[0])/(o[1]-e[1]):0;
  all.forEach(function(m){if(used.indexOf(m)>=0||m.P[m.P.length-1][1]>e[1]-.004)return;var a=m.P[0],i,x,d,gap=e[1]-a[1];if(gap>.09)return;
   if(gap<=0){for(i=0;i<m.P.length-1&&m.P[i+1][1]>e[1];i++);x=m.P[i][0]+(m.P[i+1][0]-m.P[i][0])*(m.P[i][1]-e[1])/Math.max(1e-6,m.P[i][1]-m.P[i+1][1]);gap=0;a=[x,e[1]]}      // the other line of a pair carries on where ours stops
   d=Math.abs(a[0]-(e[0]+sl*gap));if(d>.02+.18*(e[1]-vy)*(gap?0:1)+gap*.7)return;d+=gap;if(!best||d<best.d)best={d:d,m:m}});
  if(!best)break;add(best.m)}
 return out}
function rails(F,vx,vy,l,r,W0){                                   // both sides as rows of x. Paint decides where there is paint, smoothness and the lane's width fill the rest
 var P=[l===null?[]:follow(F,vx,vy,l,0),r===null?[]:follow(F,vx,vy,r,1)],top=[2,2],i,j,q;
 P.forEach(function(p,s){if(p.length)top[s]=p[p.length-1][1]});if(Math.min(top[0],top[1])>1)return null;
 var up=Math.min(top[0],top[1]);vy=Math.min(vy,up-.03);
 var N=2*ROWS,M=[],b=[];for(i=0;i<N;i++){M.push(new Float64Array(N));b.push(0)}
 function eq(ix,v,y,w){for(var a=0;a<ix.length;a++){for(var c=0;c<ix.length;c++)M[ix[a]][ix[c]]+=w*v[a]*v[c];b[ix[a]]+=w*v[a]*y}}
 P.forEach(function(p,s){for(i=0;i<p.length-1;i++){if(p[i][2]!==p[i+1][2]&&p[i][1]-p[i+1][1]>.012)continue;                                           // no paint in the gap between two dashes
   var n=Math.max(1,Math.ceil((p[i][1]-p[i+1][1])/ROWD*2));for(q=0;q<n;q++){var u=(q+.5)/n,x=p[i][0]+(p[i+1][0]-p[i][0])*u,y=p[i][1]+(p[i+1][1]-p[i][1])*u,g=(y-ROW0)/ROWD,k=Math.floor(g);if(k<0||k>=ROWS-1)continue;eq([s*ROWS+k,s*ROWS+k+1],[1-(g-k),g-k],x,(p[i][1]-p[i+1][1])/n/ROWD/Math.pow(Math.max(y-vy,.04),1))}}});
 for(j=0;j<ROWS;j++){var h=Math.max(rowY(j)-vy,.012),W=l!==null&&r!==null?r-l:W0||null;
  if(W!==null)eq([j,ROWS+j],[-1,1],W*h/(1-vy),TIE/Math.max(h,.04));                      // the lane keeps its width
  for(q=0;q<2;q++){if(j>0&&j<ROWS-1)eq([q*ROWS+j-1,q*ROWS+j,q*ROWS+j+1],[1,-2,1],0,STIFF*h*h/.04);eq([q*ROWS+j],[1],vx+((q?(r===null?l+(W||0):r):(l===null?r-(W||0):l))-vx)/(1-vy)*h,1e-5)}}
 var z=solve(M.map(function(m){return Array.from(m)}),b);if(!z)return null;
 // only a real bend counts, seen on enough paint: how far a side leaves the straight line through itself
 var bent=0;P.forEach(function(p,s){if(p.length<3||p[0][1]-p[p.length-1][1]<.1)return;var n=0,a=0,B=0,c=0,d=0;p.forEach(function(e){n++;a+=e[1];B+=e[0];c+=e[1]*e[1];d+=e[0]*e[1]});var k=(n*d-a*B)/(n*c-a*a||1),m=(B-k*a)/n;p.forEach(function(e){bent=Math.max(bent,Math.abs(e[0]-m-k*e[1]))})});
 for(j=0;j<ROWS;j++)if(rowY(j)>=up+.02&&z[ROWS+j]-z[j]<.25*((l!==null&&r!==null?r-l:W0||1)*(rowY(j)-vy)/(1-vy)))return null;      // the sides would touch: not a lane
 return {l:z.slice(0,ROWS),r:z.slice(ROWS),top:Math.max(ROW0,up),vy:vy,bent:bent}}
var BENT=.03;                                                 // picture heights
var STIFF=6,TIE=.02;
function create(opt){
 opt=opt||{};var hold=opt.hold||1.2,gone=opt.gone||2.5;    // seconds since the paint was last seen: full until hold, off at gone
 var S={vp:null,L:null,R:null,k:0,w:null,odd:0,t:null,seen:{}},V=null;
 // the lane's fixed shape: width over camera height, and where the far end sits. Starts typical, then learned from lanes with both sides seen
 var sh=opt.shape,shape=sh&&sh.ratio>1.3&&sh.ratio<3.2&&sh.far>.35&&sh.far<.8?{ratio:sh.ratio,far:sh.far,n:0,known:true}:{ratio:2.3,far:.57,n:0,known:false};
 function look(lanes,t){                                      // one BaYou answer
  var F=(lanes||[]).map(fit).filter(function(f){return f&&Math.abs(f.b)<6}),dt=S.t===null?1:Math.max(.001,t-S.t);if(S.t!==null)S.every=S.every?S.every+(Math.min(dt,2)-S.every)*.3:dt;S.t=t;
  // 1. where the lane sides meet: the far end of the road
  function around(x){var W=S.w||shape.ratio*(1-shape.far);return Math.abs((x<A/2?x+W/2:x-W/2)-A/2)/W}   // 0 = the camera is in the middle of the lane this line would make
  var X=[],Y=[];
  function meet2(p,q,g,to){if(p.b*q.b>0&&Math.abs(p.b-q.b)<.8||Math.abs(p.b-q.b)<.5)return;
   var y=(q.a-p.a)/(p.b-q.b),x=p.a+p.b*y;if(y<.3||y>.82||!home(x))return;to(x,y,p.len*q.len*Math.min(2,Math.abs(p.b-q.b))*g)}
  for(var i=0;i<F.length;i++)for(var j=i+1;j<F.length;j++)meet2(F[i],F[j],1,function(x,y,w){X.push([x,w]);Y.push([y,w])});
  // a few short dashes are weak proof of where the road ends. Then the last looks help: their proof counts too, and a line of this look may meet a line of the look before (1 + 1 = 2)
  var now=X.reduce(function(s,x){return s+x[1]},0),vp=X.length?[med(X),med(Y)]:null;
  S.ev=(S.ev||[]).filter(function(e){return t-e.t<7.2});S.old=(S.old||[]).filter(function(o){return t-o.t<3.6});
  X.forEach(function(x,i){S.ev.push({t:t,x:x[0],y:Y[i][0],w:x[1]})});
  if(dt>.2)S.old.forEach(function(o){F.forEach(function(f){meet2(f,o.f,1*Math.exp((o.t-t)/3.6),function(x,y,w){S.ev.push({t:t,x:x,y:y,w:w})})})});
  if(dt>.2)F.forEach(function(f){S.old.push({t:t,f:f})});
  if(now<0.02&&S.ev.length){var E=S.ev.map(function(e){return [e,e.w*Math.exp((e.t-t)/1.5)]});vp=[med(E.map(function(p){return [p[0].x,p[1]]})),med(E.map(function(p){return [p[0].y,p[1]]}))]}
  if(vp&&S.vp&&!S.vguess&&(Math.abs(vp[0]-S.vp[0])>.16||Math.abs(vp[1]-S.vp[1])>.07)){   // the horizon does not tip over in one look: a second one has to agree
   var c0=S.vcand,same=c0&&t-c0.t<=3&&Math.hypot(c0.x-vp[0],c0.y-vp[1])<=.08;
   S.vcand={x:vp[0],y:vp[1],t:t,t0:same?c0.t0:t};if(!same||t-c0.t0<TIP||S.ev.reduce(function(s,e){return s+e.w*Math.exp((e.t-t)/1.5)},0)<0.01)vp=null
  }else if(vp)S.vcand=null;
  if(vp&&S.vp){var far=Math.hypot(vp[0]-S.vp[0],vp[1]-S.vp[1])>.03;S.vodd=far?(S.vodd||0)+dt:0;
   if(S.vodd>.12){S.vp=vp;S.vodd=0}                              // the view really changed: follow it at once
   else{var kk=(1-Math.exp(-dt/.5))*(far?.3:1);S.vp=[S.vp[0]+(vp[0]-S.vp[0])*kk,S.vp[1]+(vp[1]-S.vp[1])*kk]}}else if(vp)S.vp=vp;
  if(vp)S.vguess=false;else if(!S.vp||S.vguess){                 // one line alone: it points at the far end, at the height our shape says
   var big=F.filter(function(f){return f.len>ONE&&Math.abs(f.a+f.b*shape.far-A/2)<.3&&around(f.a+f.b)<.35}).sort(function(p,q){return around(p.a+p.b)-around(q.a+q.b)})[0];
   if(big){var o=S.seen[big.a+big.b<A/2?'R':'L'],meet=null;        // 1 + 1 = 2: a line seen a moment ago on the other side, with this one, gives the real far end
    if(o&&t-o.t<PAIR&&Math.abs(o.b-big.b)>.8){var my=(big.a-o.a)/(o.b-big.b),mx=o.a+o.b*my;if(home(mx)&&Math.abs(my-shape.far)<.12)meet=[mx,my]}
    S.vp=meet||[big.a+big.b*shape.far,shape.far];S.vguess=true}}
  if(!S.vp){age(dt);return}
  var vx=S.vp[0],vy=S.vp[1],H=1-vy;
  // 2. marks that aim at the same spot are the same line: this joins the dashes
  var G=[];F.forEach(function(f){var n=0,m=0,w=0;f.p.forEach(function(p){var h=p[1]-vy;if(h>.03){var g=h;m+=g*((p[0]*A-vx)/h);w+=g;n++}});if(!n)return;m/=w;
   var aim=Math.abs(f.a+f.b*vy-vx);if(aim>(f.bent?.45:.16))return;        // does not point down our road. A bend may point elsewhere
   if(f.bent)m=(f.a+f.b-vx)/H;
   G.push({x:vx+m*H,len:f.len,color:f.color,f:f})});
  G.sort(function(p,q){return p.x-q.x});var C=[];G.forEach(function(g){var c=C[C.length-1];if(c&&g.x-c.x<.13){c.x=(c.x*c.len+g.x*g.len)/(c.len+g.len);c.len+=g.len;c.m.push(g)}else C.push({x:g.x,len:g.len,m:[g]})});
  C=C.filter(function(c){return c.len>.022});
  C.forEach(function(c){var i=0,n=0;c.m.forEach(function(g){g.f.p.forEach(function(p){n++;if(inBase(p))i++})});c.base=n&&i/n>=.5});   // lines outside still help aim, but never become a side
  // 3. our lane: line up the lanes side by side in the home base, ours is the most centered one
  var mid=A/2,best=null,alt=null,sure=shape.known||shape.n>=3;
  C.forEach(function(l){if(!l.base||l.x>=mid+.05)return;C.forEach(function(r){var w=r.x-l.x;if(!r.base||r.x<=mid-.05||w<.45||w>2.2||!home((l.x+r.x)/2)||w/H>3.4||w/H<RULE.narrow)return;
   if(C.some(function(q){return q.base&&q.len>.045&&q.x>l.x+.2&&q.x<r.x-.2}))return;                          // a line in between: that is two lanes, not one
   var s=-Math.abs((l.x+r.x)/2-mid)*2;
   if(!sure&&l.len+r.len<RULE.specks)return;if(S.w)s-=Math.abs(w-S.w)*1.2;if(S.L&&S.R)s-=(Math.abs(l.x-S.L.x)+Math.abs(r.x-S.R.x))*.8;
   var fit=w/(shape.ratio*H);                                   // too wide for our lane: one of the two is a railing, a curb or the next lane
   var wide=l.len>.3&&r.len>.3&&S.L&&S.R&&Math.abs(l.x-S.L.x)<.25&&Math.abs(r.x-S.R.x)<.25?1.5:1.3;      // two long lines still about where our sides were: a bend makes the lane look wider
   if(sure&&(fit>wide||fit<.7)){if(!alt||s>alt.s)alt={s:s,l:l,r:r};return}
   if(!best||s>best.s)best={s:s,l:l,r:r}})});
  if(best||!alt)S.wide=0;else if((S.wide=(S.wide||0)+dt)>6){best=alt;shape.known=false;shape.n=0;S.wide=0}   // the same new width for 6 s: the phone was moved, learn again
  var nl=best&&best.l,nr=best&&best.r;
  if(!best&&alt&&S.L&&S.R){                                     // keep the side that has not moved
   if(Math.abs(alt.l.x-S.L.x)<=Math.abs(alt.r.x-S.R.x))nl=alt.l;else nr=alt.r;if(Math.abs((nl||nr).x-(nl?S.L:S.R).x)>.16)nl=nr=null}
  if(!best&&!nl&&!nr&&(S.w||S.one)){                                      // only one side seen
   C.forEach(function(c){if(S.L&&Math.abs(c.x-S.L.x)<reach(S.L))nl=c;else if(S.R&&Math.abs(c.x-S.R.x)<reach(S.R))nr=c})}
  if(!best&&!nl&&!nr&&S.L&&S.R&&S.anchor&&t-S.anchor.t<ANCHOR){    // our own lines are missing, but a long line beside us is still there: the lane hangs on it
   var W2=S.R.x-S.L.x,got=null;
   S.anchor.list.forEach(function(a){C.forEach(function(c){var d=c.x-(S.L.x+a.off*W2);if(c.len>.15&&Math.abs(d)<.3&&c.m.some(function(g){return g.color===a.color})&&(!got||c.len>got.len))got={len:c.len,d:d}})});
   if(got){var g2=1-Math.exp(-dt/.22);['L','R'].forEach(function(z){S[z].x+=got.d*g2*HOLD;S[z].how='carried';S[z].age+=dt*Math.min(1,gone/ANCHOR)});S.odd=0;S.road=t;return}}
  if(nl||nr)S.own=S.road=t;                                            // our own paint, not a neighbour's: the honest age of the corridor
  // the phone swung and our one line is no longer where it was: if a line still makes a well centered lane, that is ours
  S.lost=S.one&&!best&&!nl&&!nr&&S.L&&S.R?(S.lost||0)+Math.min(dt,1):0;
  if(!nl&&!nr&&(!S.L||!S.R||S.lost>.35)){                                    // never had both sides: bend the known shape onto the one line we have
   var W=S.w||shape.ratio*H,pick=null;
   C.forEach(function(c){if(c.len<ONE||!c.base)return;var left=c.x<mid,off=Math.abs((left?c.x+W/2:c.x-W/2)-mid);   // the camera must sit inside the lane it makes
    if(off<W*(S.lost>.35?.25:.35)&&home(left?c.x+W/2:c.x-W/2)&&(!pick||off<pick.off))pick={off:off,c:c,left:left}});
   if(pick){join(pick.left?'L':'R',pick.c);W=S.w||shape.ratio*H;var P=put(null,pick.c),O=other(pick.left?'R':'L',P.x+(pick.left?W:-W));S.L=pick.left?P:O;S.R=pick.left?O:P;S.one=true;S.odd=0;S.own=S.road=t;bend(pick.left?pick.c:null,pick.left?null:pick.c);return}}
  if(S.one&&!best){var c1=nl||nr;if(!c1){age(dt);return}
   join(nl?'L':'R',c1);var W1=S.w||shape.ratio*H,p1=put(nl?S.L:S.R,c1),o1=other(nl?'R':'L',p1.x+(nl?W1:-W1));S.L=nl?p1:o1;S.R=nl?o1:p1;bend(nl,nr);return}
  if(best){S.one=false;var q1=1/Math.min(8,++shape.n),ra=(nr.x-nl.x)/H;if(!shape.known&&shape.n===1)q1=1;else if(shape.known)q1=Math.min(q1,.25);
   if(ra>1.3&&ra<3.2){shape.ratio+=(ra-shape.ratio)*q1;shape.far+=(vy-shape.far)*q1}}
  if(best){join('L',nl);join('R',nr)}
  if(best){var beside=[];C.forEach(function(c){if(c!==nl&&c!==nr&&c.len>.15)beside.push({off:(c.x-nl.x)/(nr.x-nl.x),color:c.m.slice().sort(function(a,b){return b.len-a.len})[0].color})});if(beside.length)S.anchor={t:t,list:beside}}
  // 4. memory: move gently, and make a big jump prove itself first
  var jump=best&&S.L&&S.R&&(Math.abs(nl.x-S.L.x)>.22||Math.abs(nr.x-S.R.x)>.22);
  if(jump&&S.odd+dt<.35&&dt<.5){S.odd+=dt;age(dt);return}
  if(jump){S.L=S.R=null;S.w=null}S.odd=0;
  var k=1-Math.exp(-dt/.22);
  function join(side,c){                                       // remember this line, and let it settle the lane's width with the one last seen on the other side
   var g=c.m.slice().sort(function(a,b){return b.len-a.len})[0].f,o=S.seen[side==='L'?'R':'L'];S.seen[side]={a:g.a,b:g.b,x:c.x,t:t};
   if(best||!o||t-o.t>PAIR||o.t===t)return;var ra=Math.abs(c.x-o.x)/H,off=ra/shape.ratio;
   if(!home((c.x+o.x)/2)||ra<1.3||ra>3.2||(sure&&(off>1.3||off<.7)))return;S.joins=(S.joins||0)+1;var qj=sure?.25/6:1/Math.min(8,6+S.joins);shape.n++;shape.ratio+=(ra-shape.ratio)*qj;shape.far+=(vy-shape.far)*qj}
  function other(side,x){var o=S.seen[side],ok=o&&t-o.t<PAIR&&Math.abs(o.x-x)<.2;return {x:ok?x+(o.x-x)*.5:x,color:null,how:ok?'carried':'inferred',age:0}}   // seen a moment ago = joined, not guessed
  function reach(o){return o.how==='inferred'&&S.one&&!sure?.3:.16}            // a guessed side may be further from the real paint
  // 5. the road's curve. It only changes what is drawn: the memory above stays straight, so a bend can never lead it astray
  function bend(nl,nr){if(!(opt.curve===undefined?RULE.curve:opt.curve)||!S.L||!S.R)return;
   var c=nl||nr?curve(F,S.vp[0],S.vp[1],1-S.vp[1],nl?S.L.x:null,nr?S.R.x:null):null,W3=S.R.x-S.L.x;
   if(c){if(c.l===null)c.l=c.r-W3;if(c.r===null)c.r=c.l+W3}
   var R=nl||nr?rails(F,S.vp[0],S.vp[1],nl?base(nl):null,nr?base(nr):null,W3):null,b0=S.rows&&S.rows.bend;if(R&&R.bent<(b0?BENT*.7:BENT))R=null;
   // ease onto the paint: many looks a second flow, one look a second still lands on it at once
   var to=c?{vx:c.vx-S.vp[0],vy:c.vy-S.vp[1],l:c.l-S.L.x,r:c.r-S.R.x,k:c.k,j:c.j,far:c.far}:{vx:0,vy:0,l:0,r:0,k:0,j:0,far:.03},g=1-Math.exp(-dt/EASE);
   if(!S.c){S.c={vx:0,vy:0,l:0,r:0,k:0,j:0,far:to.far};if(S.fresh===undefined){S.fresh=1;g=1}}
   if(c&&dt<.5)g=quick(dt,Math.max(Math.abs(to.l-S.c.l),Math.abs(to.r-S.c.r),Math.abs(to.vx-S.c.vx)));
   for(var q in to)S.c[q]+=(to[q]-S.c[q])*g;if(Math.abs(S.c.k)+Math.abs(S.c.j)<1e-5){S.c.k=0;S.c.j=0}S.c.t=t;
   var cv=R?R.vy:S.vp[1]+to.vy,N={l:[],r:[],vy:cv,top:R?R.top:cv+(1-cv)/D.reach,bend:!!R,t:t},f0={vx:S.vp[0]+to.vx,vy:S.vp[1]+to.vy,l:S.L.x+to.l,r:S.R.x+to.r,k:to.k,j:to.j,far:to.far};
   for(var i=0;i<ROWS;i++){N.l.push(R?R.l[i]:laneX(f0,0,rowY(i)));N.r.push(R?R.r[i]:laneX(f0,1,rowY(i)))}
   if(S.rows&&t-S.rows.t<2.5&&(S.rows.bend||N.bend)){var far1=0,n1=0;for(i=0;i<ROWS;i++)if(rowY(i)>=N.top){n1++;far1+=N.l[i]+N.r[i]-S.rows.l[i]-S.rows.r[i]}mix(S.rows,N,quick(dt,Math.abs(far1/2/Math.max(1,n1))));S.rows.bend=N.bend}else S.rows=N;S.rows.t=t}
  function base(c){var f=c.m.reduce(function(a,g){return !a||g.f.p[0]&&low(g.f)-Math.max(0,.2-g.f.len)>low(a)-Math.max(0,.2-a.len)?g.f:a},null);return Math.abs(f.a+f.b-c.x)<.25?f.a+f.b:c.x}   // where its nearest good piece really meets the bottom of the picture
  function low(f){return Math.max.apply(null,f.p.map(function(p){return p[1]}))}
  function put(o,c){k=1-Math.exp(-dt/.22);return {x:o?o.x+(c.x-o.x)*k:c.x,color:c.m.slice().sort(function(a,b){return b.len-a.len})[0].color,how:'seen',age:0}}
  if(nl)S.L=put(S.L,nl);if(nr)S.R=put(S.R,nr);
  if(nl&&nr){var w=S.R.x-S.L.x;S.w=S.w?S.w+(w-S.w)*(1-Math.exp(-dt/1.5)):w}
  else if(nl&&S.w){S.R={x:S.L.x+S.w,color:S.R?S.R.color:null,how:'inferred',age:0}}
  else if(nr&&S.w){S.L={x:S.R.x-S.w,color:S.L?S.L.color:null,how:'inferred',age:0}}
  else age(dt);
  bend(nl,nr);
 }
 function age(dt){['L','R'].forEach(function(s){if(S[s]){S[s].age+=dt;if(S[s].how==='seen')S[s].how='carried';if(S[s].age>gone)S[s]=null}})}
 function quick(dt,d){return 1-Math.exp(-dt/(EASE-(EASE-.07)*Math.min(1,d/.04)))}            // small wobbles are smoothed, a real move is followed fast
 function mix(a,b,g){for(var i=0;i<ROWS;i++){a.l[i]+=(b.l[i]-a.l[i])*g;a.r[i]+=(b.r[i]-a.r[i])*g}a.vy+=(b.vy-a.vy)*g;a.top+=(b.top-a.top)*g}
 function view(t,peek){                                       // what to draw now; glides between answers
  var V0=V;try{return see(t)}finally{if(peek)V=V0}}
 function see(t){
  if(!S.vp||!S.L||!S.R){V=null;return null}
  var b=S.c&&S.t-S.c.t<2.5?S.c:{vx:0,vy:0,l:0,r:0,k:0,j:0,far:.03},tgt={vx:S.vp[0]+b.vx,vy:S.vp[1]+b.vy,l:S.L.x+b.l,r:S.R.x+b.r,k:b.k,j:b.j,far:b.far},g=Math.min(opt.glide||0,(S.every||9)*.35),e=1;
  if(!V||!g||Math.abs(tgt.l-V.l)>.3||Math.abs(tgt.r-V.r)>.3)V=tgt;else{e=1-Math.exp(-Math.max(0,t-V.t)/g);['vx','vy','l','r','k','j','far'].forEach(function(q){V[q]+=(tgt[q]-V[q])*e})}
  V.t=t;var N=S.rows&&t-S.rows.t<2.5&&(S.rows.bend||V.rows)?S.rows:null;                          // rows only while the road bends, and while it eases back to straight
  if(!N)V.rows=null;else if(!V.rows||!g)V.rows={l:N.l.slice(),r:N.r.slice(),vy:N.vy,top:N.top};else{mix(V.rows,N,e||0);if(!N.bend&&Math.abs(V.rows.l[20]-laneX(V,0,rowY(20)))+Math.abs(V.rows.r[20]-laneX(V,1,rowY(20)))<.006)V.rows=null}
  var late=Math.max(0,t-S.t);function q(o){return Math.max(.0,Math.min(1,(o.how==='seen'?1:o.how==='inferred'?.62:.8)*(1-Math.max(0,o.age+late-hold)/(gone-hold))))}
  return {rows:V.rows,vx:V.vx,vy:V.rows?V.rows.vy:V.vy,l:V.rows?V.rows.l[ROWS-1]:V.l,r:V.rows?V.rows.r[ROWS-1]:V.r,k:V.k,j:V.j,far:V.far,own:S.own,blind:blind(t),see:(S.tops||[]).reduce(function(a,q){return Math.max(a,q[1])},0),ql:q(S.L),qr:q(S.R),how:[S.L.how,S.R.how]}}
 function blind(t){return S.road===undefined?9:Math.max(0,S.t-S.road+Math.max(0,t-S.t-1-2*(S.every||0))-.3-(S.every||0))}   // seconds without any paint that places our lane beyond what a gap between dashes explains. 0 = it still sees the road
 function limits(h,g){hold=h;gone=g}
 function look2(lanes,t){look(lanes,t);var c=S.L&&S.R&&S.vp?view(t,true):null,y=c&&S.own===t?sight(c,lanes):null;S.tops=(S.tops||[]).filter(function(q){return t-q[0]<1+(S.every||0)});if(y!==null)S.tops.push([t,(1-c.vy)/(y-c.vy)])}   // a missed dash or two is normal, so the best of the last second counts
 function beside(t){return S.anchor&&t-S.anchor.t<3?S.anchor.list.map(function(a){return a.off}):[]}
 return {look:look2,view:view,beside:beside,limits:limits,shape:function(){return {ratio:shape.ratio,far:shape.far,n:shape.n}},state:S}}
// ---- drawing
var INK='#030a12',MINT='#94D7C3',TEAL='#3fe0ff',VIO='#8fb0ff',CORE='#e8f3fb',GLOW='#0589ab',AMBER='#ffb23e';
// Every size is a Fibonacci number. px sizes are for a 1280x720 picture (sc = picture width / 1280); pct sizes are percents.
// A tie goes to the closer one by proportion.
var PHI=(1+Math.sqrt(5))/2,FIB=[1,2,3,5,8,13,21,34,55,89,144,233];
function fib(v){return FIB.reduce(function(a,b){var d=Math.abs(b-v)-Math.abs(a-v);return d<-1e-9||(d<1e-9&&b/v<v/a)?b:a})}
var D={lightW:34,lightEdge:1,lightCore:34,lightLen:55,lightGap:34,lightGlow:13,lightGlowSteps:8,lightGlowOp:8,       // px px, then pct: core width of the light, length and gap as steps down the road; glow px, layers, pct each
 panelNear:3,panelFade:21,panelMin:55,reach:8,                                       // pct ... , reach = steps ahead
 ghosts:233,ghostR:3,ghostOp:13,ghostCore:21,                                                     // hazy little lights under the chevrons, over the same ground as the whole row: count, pct of the lane, pct each, pct of it that is the brighter heart
 sideMemory:55,sideGuess:34,                                                         // pct: a side line only remembered, and one worked out from the other side
 chevN:13,chevW:55,chevFirst:13,chevStep:21,chevDeep:21,chevThick:8,chevNear:55,chevFar:13,chevSoft:55,chevSoftSteps:13,chevOut:34,   // count, pct ... The whole row shares one light: chevNear pct at the car to chevFar pct at the far end. chevSoft: pct of each wing that fades out, in so many steps. chevOut: hundredths of a second they take to go out when it is blind
 boxW:5,boxMin:2,boxMax:8,boxGlow:21,boxRound:13,cornerLen:21,barIn:13,boxTiny:21,       // vehicle and people lights. width: pct of the smaller side, kept between two px sizes; glow px at full width; pct pct pct; px
 underW:89,underH:21,underOp:55,                                                       // soft light on the road under a vehicle: pct pct pct
 text:21,textEdge:3,textGap:8};
function X(c,f,y){if(c.rows){var q=(y-ROW0)/ROWD,i=Math.max(0,Math.min(ROWS-2,Math.floor(q)));q-=i;var a=c.rows.l[i]+(c.rows.l[i+1]-c.rows.l[i])*q,b=c.rows.r[i]+(c.rows.r[i+1]-c.rows.r[i])*q;return a+(b-a)*f}
 var h=Math.max(.004,y-c.vy),H=1-c.vy,x=c.l+(c.r-c.l)*f;return c.vx+(x-c.vx)/H*h+(c.k?c.k*bow(h,H,c.far):0)+(c.j?c.j*late(h,H,c.far):0)}   // f: 0 left side, 1 right side
function lean(c,f,y){                                          // how much the road runs sideways here: 1 straight ahead, more in a turn. Lights keep their real width and length with it
 if(!c.rows)return 1;var d=.012,a=y-d-c.vy,b=y+d-c.vy;if(a<.01)return 1;var q=((X(c,f,y-d)-c.vx)/a-(X(c,f,y+d)-c.vx)/b)/(1/a-1/b);return Math.min(3,Math.sqrt(1+q*q))}
function yz(c,z){return c.vy+(1-c.vy)/z}
function strip(ctx,map,c,f,hw,z0,z1){var a=[],b=[],n=8;for(var i=0;i<=n;i++){var y=yz(c,z0*Math.pow(z1/z0,i/n)),w=hw*(y-c.vy)/(1-c.vy),x=X(c,f,y);a.push(map((x-w)/A,y));b.push(map((x+w)/A,y))}
 ctx.beginPath();a.concat(b.reverse()).forEach(function(p,i){i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1])});ctx.closePath()}
function sight(c,lanes){                                      // how far up the road the paint of our own two sides was really seen in this picture: its height, or null. A mark is ours by its near end, and then all of it counts
 var top=null,W=(X(c,1,1)-X(c,0,1))/(1-c.vy);(lanes||[]).forEach(function(l){var P=l.points||[];if(P.length<2)return;
  var low=P.reduce(function(a,p){return p[1]>a[1]?p:a}),far=P.reduce(function(a,p){return p[1]<a[1]?p:a}),h=low[1]-c.vy;if(h<.012)return;var x=low[0]*A,w=.013+.21*W*h;
  if(Math.abs(x-X(c,0,low[1]))<w||Math.abs(x-X(c,1,low[1]))<w){var y=Math.max(far[1],c.vy+.012);if(top===null||y<top)top=y}});return top}
function inside(c,b){var y=Math.min(.999,b.y+b.h),x=(b.x+b.w/2)*A;return y>c.vy+.012&&x>X(c,0,y)&&x<X(c,1,y)}
// where a box stands on the road, by its foot. at: own = in our lane, next = in the lane beside it, beside = just outside our lane (no paint proves a lane there), far = further out.
// null = not sure enough to say. beside: the other long lines the memory knows, as shares of our lane's width (0 our left side, 1 our right side)
function place(c,b,beside){
 var y=Math.min(.999,b.y+b.h);if(!c||y-c.vy<.05||c.blind>0||Math.min(c.ql,c.qr)<.5||c.how[0]!=='seen'&&c.how[1]!=='seen')return null;
 var l=X(c,0,y),w=X(c,1,y)-l;if(!(w>.06))return null;var m=c.how[0]==='seen'&&c.how[1]==='seen'?.12:.22,p=(b.x*A-l)/w,q=((b.x+b.w)*A-l)/w,f=(p+q)/2;      // m: a side that is remembered or worked out needs more room for doubt
 if(f>=m&&f<=1-m)return Math.max(0,Math.min(1,q)-Math.max(0,p))/Math.min(1,q-p)>.5?{at:'own',side:null}:null;
 var side=f<.5?'left':'right',o=f<.5?-f:f-1;if(o<m/2)return null;                     // o: lanes away from our nearest side
 if(o>1.2)return {at:'far',side:side};if(o>.9)return null;
 return {at:(beside||[]).some(function(k){return Math.abs(k-(side==='left'?-1:2))<.35})?'next':'beside',side:side}}
function outside(b){var y=Math.min(.999,b.y+b.h),n=0;if(y<.52)return false;for(var i=0;i<=8;i++)if(inBase([b.x+b.w*i/8,y]))n++;return n<4}      // most of its foot is out of the home base
function drawCorridor(ctx,map,c,boxes,sc){
 if(!c)return;var stop=D.reach;                                     // end the lane at the vehicle ahead
 (boxes||[]).forEach(function(b){if(b.kind!=='person'&&inside(c,b))stop=Math.min(stop,(1-c.vy)/(b.y+b.h-c.vy))});var free=stop;stop=Math.max(1+D.panelMin/100,Math.min(stop,c.rows?(1-c.vy)/Math.max(.02,c.rows.top-c.vy):stop));   // free: clear road up to the vehicle, for the chevrons
 var q=Math.min(c.ql,c.qr);ctx.save();ctx.lineJoin='round';ctx.lineCap='butt';
 var far=stop,op=D.chevFirst/100+D.chevStep/100*(D.chevN-1)+(D.chevDeep+D.chevThick)/100;
 // chevrons count road we may use: none past the vehicle ahead, none past the last paint really seen, none on memory alone
 var see=c.see===undefined?9:c.see,awake=c.blind===undefined?1:Math.max(0,1-c.blind/(D.chevOut/100)),lim=Math.min(free,see),row=[],i;
 for(i=0;i<D.chevN;i++){var z0=1+(D.chevFirst+i*D.chevStep)/100,room=Math.min(1,(lim-z0-(D.chevDeep+D.chevThick)/100)/.13);if(room<=0)break;row.push([z0,room])}
 if(row.length&&awake>0){
  ghosts(ctx,map,c,row[row.length-1][0]+(D.chevDeep+D.chevThick)/100,q*awake);
  // one light for the whole row, laid along the road, and the wings laid over each other a little shorter each time: full in the middle, gone at the tips
  var n=D.chevSoftSteps,p0=map(X(c,.5,yz(c,1+D.chevFirst/100))/A,yz(c,1+D.chevFirst/100)),p1=map(X(c,.5,yz(c,1+op))/A,yz(c,1+op)),y0=yz(c,1+D.chevFirst/100),y1=yz(c,1+op),g=ctx.createLinearGradient(p0[0],p0[1],p1[0],p1[1]);
  for(i=0;i<=8;i++){var u=i/8,z=(1-c.vy)/(y0+(y1-y0)*u-c.vy),f=(z-1-D.chevFirst/100)/(op-D.chevFirst/100),o=(D.chevNear+(D.chevFar-D.chevNear)*f)/100;g.addColorStop(u,rgba(TEAL,1-Math.pow(1-o,1/n)))}
  ctx.fillStyle=g;
  [1,0].forEach(function(whole){var set=row.filter(function(r){return (r[1]===1)===!!whole});if(!set.length)return;ctx.globalAlpha=q*awake*(whole?1:set[0][1]);
   for(var k=1;k<=n;k++){ctx.beginPath();set.forEach(function(r){chevron(ctx,map,c,r[0],1-D.chevSoft/100*(1-k/n))});ctx.fill()}})}
 // lane sides: lights set in the road. Our own even spacing down the full line, not the paint's breaks
 [0,1].forEach(function(f){var h=c.how&&c.how[f],s=[f,(f?c.qr:c.ql)*(h==='inferred'?D.sideGuess/62:h==='carried'?D.sideMemory/80:1)];      // the surer the brighter: seen, remembered, worked out
  for(var z=1,q=1;z<far;z+=(D.lightLen+D.lightGap)/100/q){q=lean(c,s[0],yz(c,z+.2));var e=Math.min(far,z+D.lightLen/100/q);if(e-z<D.lightLen/200/q)break;
   ctx.fillStyle=MINT;ctx.globalAlpha=s[1]*D.lightGlowOp/100;for(var w=D.lightGlowSteps;w>0;w-=z<2?1:2){var r=D.lightGlow*Math.pow(w/D.lightGlowSteps,PHI)/720;light(ctx,map,c,s[0],D.lightW/2/720+r,z,e,r);ctx.fill()}   // tight and bright at the light, gone a little way out
   light(ctx,map,c,s[0],(D.lightW/2+D.lightEdge)/720,z,e,D.lightEdge/720);ctx.globalAlpha=s[1]*.55;ctx.fillStyle=INK;ctx.fill();
   light(ctx,map,c,s[0],D.lightW/2/720,z,e,0);ctx.globalAlpha=s[1];ctx.fillStyle=MINT;ctx.fill();
   light(ctx,map,c,s[0],D.lightW*D.lightCore/200/720,z,e,-D.lightW*(1-D.lightCore/100)/2/720);ctx.fillStyle=CORE;ctx.fill()}});
 ctx.restore()}
function outline(ctx,p){ctx.beginPath();p.forEach(function(q,i){i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1])});ctx.closePath()}
function chevron(ctx,map,c,z,part){var a=[],b=[],h=D.chevW/200,d=D.chevDeep/100,t=D.chevThick/100;for(var i=-8;i<=8;i++){var u=i/8*part,y=yz(c,z+d*(1-Math.abs(u))),w=yz(c,z+t+d*(1-Math.abs(u)));a.push(map(X(c,.5+u*h,y)/A,y));b.push(map(X(c,.5+u*h,w)/A,w))}   // part: how much of the wings
 a.concat(b.reverse()).forEach(function(q,i){i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1])});ctx.closePath()}
function ghosts(ctx,map,c,end,q){                                    // almost invisible balls of light, spread by the golden ratio so they never line up. Each one lies still on the road
 var z0=1+D.chevFirst/100,g=ctx.createRadialGradient(0,0,0,0,0,1),h=D.chevW/100;g.addColorStop(0,rgba(TEAL,1));g.addColorStop(D.ghostCore/100,rgba(TEAL,.55));g.addColorStop(.55,rgba(TEAL,.13));g.addColorStop(1,rgba(TEAL,0));ctx.fillStyle=g;
 for(var i=0,all=z0+(D.chevStep*(D.chevN-1)+D.chevDeep+D.chevThick)/100;i<D.ghosts;i++){var u=(i+.5)/D.ghosts,z=z0*Math.pow(all/z0,u);if(z>end)break;var y=yz(c,z),f=.5+((i*(PHI-1))%1-.5)*h,size=.55+.45*((i*(PHI-1)*(PHI-1)*3)%1),r=(X(c,1,y)-X(c,0,y))*D.ghostR/100*size*(1+D.ghostCore/100),m=map(X(c,f,y)/A,y),e=map(X(c,f,y)/A,y-r),R=Math.hypot(e[0]-m[0],e[1]-m[1]);if(!(R>0))continue;
  ctx.globalAlpha=q*(D.ghostOp/100)*(1+(1-u))*(1-Math.pow(Math.abs(f-.5)*2/h,3)*.55);ctx.save();ctx.translate(m[0],m[1]);ctx.scale(R,R);ctx.beginPath();ctx.arc(0,0,1,0,7);ctx.fill();ctx.restore()}}
function light(ctx,map,c,f,hw,z0,z1,grow){   // a rounded light lying on the road. grow: how much longer than the light itself, both ends, seen from right in front
 var H=1-c.vy,n=16,a=[],b=[],y0=yz(c,z0),y1=yz(c,z1);y0+=grow/z0;y1-=grow/z1;if(y1<c.vy+.002)y1=c.vy+.002;if(y0-y1<.0005){ctx.beginPath();return}
 for(var i=0;i<=n;i++){var t=(1-Math.cos(Math.PI*i/n))/2,y=y0+(y1-y0)*t,k=(y-c.vy)/H,r=Math.min(hw*k,(y0-y1)/2),e=Math.min(y0-y,y-y1),w=hw*k*(e<r?Math.sqrt(Math.max(0,1-Math.pow(1-e/r,2))):1)*lean(c,f,y),x=X(c,f,y);
  a.push(map((x-w)/A,y));b.push(map((x+w)/A,y))}outline(ctx,a.concat(b.reverse()))}
function rgba(h,a){return 'rgba('+parseInt(h.slice(1,3),16)+','+parseInt(h.slice(3,5),16)+','+parseInt(h.slice(5,7),16)+','+a+')'}
function lit(ctx,go,w,g,col){                                       // any line made of the lane light: glow, thin dark edge, color, bright core
 ctx.lineCap='round';ctx.lineJoin='round';go();ctx.strokeStyle=col;ctx.globalAlpha=D.lightGlowOp/100;
 for(var i=D.lightGlowSteps;i>0;i--){ctx.lineWidth=w+2*g*Math.pow(i/D.lightGlowSteps,PHI);ctx.stroke()}
 ctx.globalAlpha=.55;ctx.lineWidth=w*(1+2*D.barIn/100);ctx.strokeStyle=INK;ctx.stroke();
 ctx.globalAlpha=1;ctx.lineWidth=w;ctx.strokeStyle=col;ctx.stroke();ctx.lineWidth=w*D.lightCore/100;ctx.strokeStyle=CORE;ctx.stroke()}
// Vehicles and unknown objects: two light corners on top and a light on the road underneath. People: four light corners.
function drawBox(ctx,map,b,c,sc,label,maxW){
 var p=map(b.x,b.y),d=map(b.x+b.w,b.y+b.h),x=p[0],y=p[1],w=d[0]-p[0],h=d[1]-p[1],col=b.unknown?AMBER:c&&inside(c,b)?MINT:VIO,m=Math.min(w,h),man=b.kind==='person';if(!(m>0))return;
 var lw=Math.max(D.boxMin*sc,Math.min(D.boxMax*sc,m*D.boxW/100)),g=lw*D.boxGlow/D.boxMax,r=m*D.boxRound/100,arm=r+m*D.cornerLen/100;ctx.save();
 if(!man){var R=w*D.underW/100,q;ctx.save();ctx.translate(x+w/2,y+h);ctx.scale(1,h*D.underH/100/R);q=ctx.createRadialGradient(0,0,0,0,0,R);
  q.addColorStop(0,rgba(col,1));q.addColorStop(.34,rgba(col,.55));q.addColorStop(.55,rgba(col,.21));q.addColorStop(1,rgba(col,0));ctx.globalAlpha=D.underOp/100;ctx.fillStyle=q;ctx.beginPath();ctx.arc(0,0,R,0,7);ctx.fill();ctx.restore();
  lit(ctx,function(){ctx.beginPath();ctx.moveTo(x+w*D.barIn/100,y+h);ctx.lineTo(x+w*(1-D.barIn/100),y+h)},lw,g,col)}
 if(man||m>=D.boxTiny*sc)lit(ctx,function(){ctx.beginPath();[[x,y,1,1],[x+w,y,-1,1],[x+w,y+h,-1,-1],[x,y+h,1,-1]].slice(0,man?4:2).forEach(function(q){   // far away vehicles keep just the light underneath
  ctx.moveTo(q[0],q[1]+q[3]*arm);ctx.lineTo(q[0],q[1]+q[3]*r);ctx.quadraticCurveTo(q[0],q[1],q[0]+q[2]*r,q[1]);ctx.lineTo(q[0]+q[2]*arm,q[1])})},lw,g,col);
 if(label){ctx.globalAlpha=1;ctx.font='600 '+(D.text*sc)+'px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='bottom';ctx.lineWidth=D.textEdge*sc;ctx.strokeStyle='rgba(3,10,18,.55)';
  var tw=ctx.measureText(label).width/2+D.textGap*sc,tx=x+w/2,ty=y-D.textGap*sc;       // keep the label inside the picture
  tx=Math.max(tw,maxW?Math.min(maxW-tw,tx):tx);if(ty-D.text*sc<0)ty=y+h+(D.text+2*D.textGap)*sc;
  ctx.strokeText(label,tx,ty);ctx.fillStyle=CORE;ctx.fillText(label,tx,ty)}
 ctx.restore()}
// BaYou's own marks, for when there is no full lane to draw yet. Used by the live view and by clip playback.
function drawMarks(ctx,map,lanes){
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
 lanes.forEach(function(l){if(!l.points||l.points.length<2)return;
  function path(ps){ctx.beginPath();ps.forEach(function(p,i){var q=map(p[0],p[1]);i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1])});ctx.stroke()}
  if(l.color){ctx.globalAlpha=.6;ctx.lineWidth=8;ctx.strokeStyle='#030a12';path(l.points)}   // dark rim so lines read on pale concrete
  ctx.strokeStyle=l.color==='yellow'?'#ffb000':l.color==='white'?'#25e6ff':'#3dff7a';ctx.globalAlpha=.35;ctx.lineWidth=3;path(l.points);   // lighter across fitted gaps
  ctx.globalAlpha=.95;ctx.lineWidth=4.5;var run=[];                                          // solid where paint seen
  function flush(){if(run.length>=2)path(run);run=[]}
  l.points.forEach(function(p){if(p[2])run.push(p);else flush()});flush()});
 ctx.restore()}
root.TreadCorridor={create:create,rails:rails,drawCorridor:drawCorridor,drawBox:drawBox,drawMarks:drawMarks,inside:inside,place:place,outside:outside,sight:sight,X:X,sizes:D,fib:fib};
if(typeof module!=='undefined')module.exports=root.TreadCorridor;
})(typeof window!=='undefined'?window:globalThis);
