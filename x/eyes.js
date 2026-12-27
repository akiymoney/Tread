/* Reads a BaYou model file (.onnx) in the browser: just the parts BaYou uses. */
(function(root){
'use strict';
function R(u8,a,b){this.u=u8;this.p=a;this.e=b;this.d=new DataView(u8.buffer,u8.byteOffset)}
R.prototype={v:function(){var r=0,m=1,b;do{b=this.u[this.p++];r+=(b&127)*m;m*=128}while(b&128);return r>9007199254740991?r-18446744073709551616:r},
 each:function(f){while(this.p<this.e){var t=this.v(),k=t%8,n=(t-k)/8;if(k===0)f(n,this.v(),null);else if(k===2){var l=this.v(),s=this.p;this.p+=l;f(n,null,new R(this.u,s,s+l))}else if(k===5){f(n,this.d.getFloat32(this.p,true),null);this.p+=4}else if(k===1){f(n,this.d.getFloat64(this.p,true),null);this.p+=8}else throw Error('model file: unknown part')}},
 s:function(){return new TextDecoder().decode(this.u.subarray(this.p,this.e))},
 ints:function(){var o=[];while(this.p<this.e)o.push(this.v());return o},
 bytes:function(){return this.u.slice(this.p,this.e)}};
function tensor(r){var t={dims:[],type:1,name:'',data:null},fl=null,il=null;r.each(function(n,v,m){if(n===1){if(m)t.dims=t.dims.concat(m.ints());else t.dims.push(v)}else if(n===2)t.type=v;else if(n===8)t.name=m.s();else if(n===9)t.data=m.bytes();else if(n===4&&m)fl=new Float32Array(m.bytes().buffer);else if(n===7&&m)il=m.ints()});
 if(t.type===1)t.data=t.data?new Float32Array(t.data.buffer):fl;else if(t.type===7)t.data=t.data?Array.from(new BigInt64Array(t.data.buffer),Number):il;else if(t.type===6)t.data=t.data?Array.from(new Int32Array(t.data.buffer)):il;return t}
function attr(r){var a={name:'',v:null},ii=[];r.each(function(n,v,m){if(n===1)a.name=m.s();else if(n===2)a.v=v;else if(n===3)a.v=v;else if(n===4)a.v=m.s();else if(n===5)a.v=tensor(m);else if(n===8){if(m)ii=ii.concat(m.ints());else ii.push(v)}});if(ii.length)a.v=ii;return a}
function node(r){var o={op:'',i:[],o:[],a:{}};r.each(function(n,v,m){if(n===1)o.i.push(m.s());else if(n===2)o.o.push(m.s());else if(n===4)o.op=m.s();else if(n===5){var a=attr(m);o.a[a.name]=a.v}});return o}
function info(r){var o={name:'',dims:[]};r.each(function(n,v,m){if(n===1)o.name=m.s();else if(n===2)m.each(function(n,v,m){if(n===1)m.each(function(n,v,m){if(n===2)m.each(function(n,v,m){if(n===1){var d=-1;m.each(function(n,v){if(n===1)d=v});o.dims.push(d)}})})})});return o}
root.readOnnx=function(buf){var g={nodes:[],w:{},inputs:[],outputs:[]},u=new Uint8Array(buf);new R(u,0,u.length).each(function(n,v,m){if(n===7)m.each(function(n,v,m){if(n===1)g.nodes.push(node(m));else if(n===5){var t=tensor(m);g.w[t.name]=t}else if(n===11)g.inputs.push(info(m));else if(n===12)g.outputs.push(info(m))})});return g};
if(typeof module!=='undefined')module.exports=root.readOnnx;
})(typeof window!=='undefined'?window:globalThis);
/* BaYou's real eyes on this device's own graphics chip (WebGPU). No outside library: BaYou only needs six kinds of layers.
   BXEyes.load(gpu, file) -> run(rgba 640x360) -> the model's raw answer, the same numbers the server gets. */
(function(root){
'use strict';
var CHUNK='struct T{d:array<vec4<F>>};';
function four(n){return Math.ceil(n/4)}
function half(){                                                     // plain numbers -> half size numbers
 var f=new Float32Array(1),i=new Int32Array(f.buffer);return function(v){f[0]=v;var x=i[0],s=x>>16&0x8000,m=x&0x7fffff,e=x>>23&255;if(e<103)return s;if(e<113){m|=0x800000;var t=126-e;return s|((m>>t)+(m>>t-1&1))}if(e>142)return s|0x7bff;return s|((e-112<<10|m>>13)+(m>>12&1))}}
function full(h){var s=h&0x8000?-1:1,e=h>>10&31,m=h&1023;return s*(e?Math.pow(2,e-15)*(1+m/1024):Math.pow(2,-14)*m/1024)}
async function device(){
 if(!navigator.gpu)throw Error('This browser has no WebGPU');var a=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});if(!a)throw Error('No graphics chip offered to the browser');
 var f16=a.features.has('shader-f16'),L=a.limits,dev=await a.requestDevice({requiredFeatures:f16?['shader-f16']:[],requiredLimits:{maxStorageBufferBindingSize:Math.min(L.maxStorageBufferBindingSize,268435456),maxBufferSize:Math.min(L.maxBufferSize,268435456)}});
 return {dev:dev,f16:f16,name:(a.info&&(a.info.description||a.info.architecture||a.info.vendor))||'graphics chip'}}
async function load(gpu,file){                                       // half size numbers are faster. If this chip gets them wrong, use whole ones
 if(gpu.f16)try{var m=await build(gpu,file,true),t=[].concat(await m.run(new Uint8Array(640*360*4).fill(120)));if(t.every(function(q){return q.every(isFinite)&&q.some(function(v){return v!==0})}))return m;m.free()}catch(_){}
 return build(gpu,file,false)}
function inLine(f){var last=Promise.resolve();return function(x){var p=last.then(function(){return f(x)});last=p.catch(function(){});return p}}        // one look at a time: a new road can ask while the old look is still on the chip
async function build(gpu,file,f16){
 var g=root.readOnnx(file),dev=gpu.dev,by=f16?8:16,h16=half(),val={},steps=[],keep=[],U=GPUBufferUsage,want=[];
 dev.pushErrorScope('validation');dev.pushErrorScope('out-of-memory');
 var F=(f16?'enable f16;alias F=f16;alias M=mat4x4<f16>;':'alias F=f32;alias M=mat4x4<f32>;')+CHUNK;
 function buf(n,u){var b=dev.createBuffer({size:Math.max(16,n),usage:u||U.STORAGE});keep.push(b);return b}
 function numbers(a){var b=buf(a.length*by/4,U.STORAGE|U.COPY_DST);dev.queue.writeBuffer(b,0,f16?Uint16Array.from(a,h16):a);return b}
 function add(code,bufs,x,y,z){want.push((async function(at){var p=await dev.createComputePipelineAsync({layout:'auto',compute:{module:dev.createShaderModule({code:F+code}),entryPoint:'main'}});
   steps[at]={p:p,g:dev.createBindGroup({layout:p.getBindGroupLayout(0),entries:bufs.map(function(b,i){return {binding:i,resource:{buffer:b}}})}),x:Math.ceil(x/8),y:Math.ceil(y/8),z:z||1}})(steps.length));steps.push(null)}
 var IN=function(i){return '@group(0) @binding('+i+') var<storage,read> a'+i+':T;'},OUT=function(i){return '@group(0) @binding('+i+') var<storage,read_write> o:T;'},HEAD='@compute @workgroup_size(8,8,1) fn main(@builtin(global_invocation_id) q:vec3<u32>){let x=i32(q.x);let y=i32(q.y);let c=i32(q.z);';
 function make(c,h,w){return {c:c,h:h,w:w,b:buf(four(c)*h*w*by)}}
 var inp=g.inputs.filter(function(i){return !g.w[i.name]})[0],ih=inp.dims[2],iw=inp.dims[3],px=buf(iw*ih*4,U.STORAGE|U.COPY_DST),t0=make(3,ih,iw);val[inp.name]=t0;
 add('@group(0) @binding(0) var<storage,read> p:array<u32>;'+OUT(1)+HEAD+'if(x>='+iw+'||y>='+ih+'){return;}let v=unpack4x8unorm(p[y*'+iw+'+x]);o.d[y*'+iw+'+x]=vec4<F>(vec4<f32>((v.rgb-vec3<f32>(.485,.456,.406))/vec3<f32>(.229,.224,.225),0.));}',[px,t0.b],iw,ih);
 var W=function(n){return g.w[n]||wv[n]},wv={},uses={},alias={};g.nodes.forEach(function(n){n.i.forEach(function(i){(uses[i]=uses[i]||[]).push(n)})});
 function weights(t){if(t.type!==10)return t.data;var u=new Uint16Array(t.data.buffer),o=new Float32Array(u.length);for(var i=0;i<u.length;i++)o[i]=full(u[i]);return o}
 function relu(n){var u=uses[n.o[0]];return u&&u.length===1&&u[0].op==='Relu'?u[0]:null}
 g.nodes.forEach(function(n){var A=val[n.i[0]],o,r;
  if(n.op==='Cast'){wv[n.o[0]]={dims:g.w[n.i[0]].dims,data:weights(g.w[n.i[0]])}}
  else if(n.op==='Constant')wv[n.o[0]]={dims:n.a.value.dims,data:n.a.value.data};
  else if(n.op==='Shape'||n.op==='Slice'){}
  else if(n.op==='Conv'){var w=W(n.i[1]),bi=W(n.i[2]),wd=weights(w),oc=w.dims[0],ic=w.dims[1],kh=w.dims[2],kw=w.dims[3],st=n.a.strides[0],pd=n.a.pads[0],o4=four(oc),i4=four(ic),m=new Float32Array(o4*i4*kh*kw*16),B=new Float32Array(o4*4);if(n.a.group!==1||ic!==A.c)throw Error('model file: layer not known');
   for(var a=0;a<oc;a++)for(var b=0;b<ic;b++)for(var y=0;y<kh;y++)for(var x=0;x<kw;x++)m[((((a>>2)*kh+y)*kw+x)*i4+(b>>2))*16+(b&3)*4+(a&3)]=wd[((a*ic+b)*kh+y)*kw+x];B.set(weights(bi));
   o=make(oc,Math.floor((A.h+2*pd-kh)/st)+1,Math.floor((A.w+2*pd-kw)/st)+1);r=relu(n);
   var body='var s=vec4<F>();for(var ky=0;ky<'+kh+';ky++){let iy=y*'+st+'+ky-'+pd+';if(iy<0||iy>='+A.h+'){continue;}for(var kx=0;kx<'+kw+';kx++){let ix=x*'+st+'+kx-'+pd+';if(ix<0||ix>='+A.w+'){continue;}var i=iy*'+A.w+'+ix;let k=((c*'+kh+'+ky)*'+kw+'+kx)*'+i4+';for(var j=0;j<'+i4+';j++){s+=w[k+j]*a0.d[i];i+='+A.w*A.h+';}}}';
   add(IN(0)+'@group(0) @binding(1) var<storage,read> w:array<M>;'+IN(2)+OUT(3)+HEAD+'if(x>='+o.w+'||y>='+o.h+'){return;}'+body+'s+=a2.d[c];o.d[(c*'+o.h+'+y)*'+o.w+'+x]='+(r?'max(s,vec4<F>())':'s')+';}',[A.b,numbers(m),numbers(B),o.b],o.w,o.h,o4);val[n.o[0]]=o;if(r)val[r.o[0]]=o}
  else if(n.op==='Relu'){if(val[n.o[0]])return;throw Error('model file: layer not known')}
  else if(n.op==='Add'){var Q=val[n.i[1]];o=make(A.c,A.h,A.w);r=relu(n);add(IN(0)+IN(1)+OUT(2)+HEAD+'if(x>='+o.w+'||y>='+o.h+'){return;}let i=(c*'+o.h+'+y)*'+o.w+'+x;let s=a0.d[i]+a1.d[i];o.d[i]='+(r?'max(s,vec4<F>())':'s')+';}',[A.b,Q.b,o.b],o.w,o.h,four(o.c));val[n.o[0]]=o;if(r)val[r.o[0]]=o}
  else if(n.op==='MaxPool'){o=make(A.c,A.h/2,A.w/2);add(IN(0)+OUT(1)+HEAD+'if(x>='+o.w+'||y>='+o.h+'){return;}var s=vec4<F>(-60000.);for(var ky=-1;ky<2;ky++){let iy=y*2+ky;if(iy<0||iy>='+A.h+'){continue;}for(var kx=-1;kx<2;kx++){let ix=x*2+kx;if(ix<0||ix>='+A.w+'){continue;}s=max(s,a0.d[(c*'+A.h+'+iy)*'+A.w+'+ix]);}}o.d[(c*'+o.h+'+y)*'+o.w+'+x]=s;}',[A.b,o.b],o.w,o.h,four(o.c));val[n.o[0]]=o}
  else if(n.op==='Resize'){o=make(A.c,A.h*2,A.w*2);var at=function(yy,xx){return 'a0.d[(c*'+A.h+'+'+yy+')*'+A.w+'+'+xx+']'};
   add(IN(0)+OUT(1)+HEAD+'if(x>='+o.w+'||y>='+o.h+'){return;}'+(n.a.mode==='nearest'?'let s='+at('y/2','x/2')+';':'let y0=clamp((y+1)/2-1,0,'+(A.h-1)+');let y1=min((y+1)/2,'+(A.h-1)+');let x0=clamp((x+1)/2-1,0,'+(A.w-1)+');let x1=min((x+1)/2,'+(A.w-1)+');let fy=F(select(.25,.75,(y&1)==0));let fx=F(select(.25,.75,(x&1)==0));let s=mix(mix('+at('y0','x0')+','+at('y0','x1')+',fx),mix('+at('y1','x0')+','+at('y1','x1')+',fx),fy);')+'o.d[(c*'+o.h+'+y)*'+o.w+'+x]=s;}',[A.b,o.b],o.w,o.h,four(o.c));val[n.o[0]]=o}
  else if(n.op==='Concat'){if(!A)return;var Z=val[n.i[1]];if(A.c%4||n.i.length!==2)throw Error('model file: layer not known');o=make(A.c+Z.c,A.h,A.w);add(IN(0)+IN(1)+OUT(2)+HEAD+'if(x>='+o.w+'||y>='+o.h+'){return;}let p=y*'+o.w+'+x;if(c<'+A.c/4+'){o.d[c*'+o.w*o.h+'+p]=a0.d[c*'+o.w*o.h+'+p];}else{o.d[c*'+o.w*o.h+'+p]=a1.d[(c-'+A.c/4+')*'+o.w*o.h+'+p];}}',[A.b,Z.b,o.b],o.w,o.h,four(o.c));val[n.o[0]]=o}
  else throw Error('model file: layer '+n.op+' not known')});
 var ends=g.outputs.map(function(t){var end=val[t.name],n=end.c*end.h*end.w*4,out=buf(n,U.STORAGE|U.COPY_SRC),back=buf(n,U.MAP_READ|U.COPY_DST);
  add(IN(0)+'@group(0) @binding(1) var<storage,read_write> r:array<f32>;'+HEAD+'if(x>='+end.w+'||y>='+end.h+'){return;}let v=vec4<f32>(a0.d[(c*'+end.h+'+y)*'+end.w+'+x]);for(var i=0;i<4;i++){let k=c*4+i;if(k<'+end.c+'){r[(k*'+end.h+'+y)*'+end.w+'+x]=v[i];}}}',[end.b,out],end.w,end.h,four(end.c));return {name:t.name,c:end.c,h:end.h,w:end.w,n:n,out:out,back:back}}),end=ends[0];
 await Promise.all(want);var e1=await dev.popErrorScope(),e2=await dev.popErrorScope();if(e1||e2)throw Error((e1||e2).message);
 async function once(rgba){       // rgba: the whole 640x360 picture, top row first
   dev.queue.writeBuffer(px,0,rgba,(360-ih)*iw*4,ih*iw*4);var en=dev.createCommandEncoder(),p=en.beginComputePass();steps.forEach(function(s){p.setPipeline(s.p);p.setBindGroup(0,s.g);p.dispatchWorkgroups(s.x,s.y,s.z)});p.end();ends.forEach(function(e){en.copyBufferToBuffer(e.out,0,e.back,0,e.n)});dev.queue.submit([en.finish()]);
   var all=await Promise.all(ends.map(async function(e){await e.back.mapAsync(GPUMapMode.READ);var r=new Float32Array(e.back.getMappedRange().slice(0));e.back.unmap();return r}));return all.length>1?all:all[0]}       // one answer, or a list when the model gives several
 return {top:360-ih,c:end.c,h:end.h,w:end.w,outs:ends.map(function(e){return {name:e.name,c:e.c,h:e.h,w:e.w}}),run:inLine(once),free:function(){keep.forEach(function(b){b.destroy()})}}}

// ---- from raw answers to lines and boxes: the same steps as bayou_lx.py and bayou_cx.py
var W=640,H=360;
function lines(o,h,top){                                             // Lx: 0 road, 1 white line, 2 yellow line, 3 crosswalk
 var n=W*h,m=new Uint8Array(n);for(var i=0;i<n;i++){var b=0,v=o[i];for(var c=1;c<4;c++)if(o[c*n+i]>v){v=o[c*n+i];b=c}m[i]=b===3?0:b}
 return trace(m,h,top)}
function trace(m,h,top){                                             // a mask, 1 white and 2 yellow -> lines
 var live=[],done=[],out=[];
 for(var y=h-1;y>=0;y--){var runs=[],s=-1;for(var x=0;x<=W;x++){var on=x<W&&m[y*W+x];if(on&&s<0)s=x;else if(!on&&s>=0){runs.push([s,x-1]);s=-1}}
  var pairs=[],ti={},rj={};live.forEach(function(t,i){var l=t[t.length-1];runs.forEach(function(r,j){if(r[0]<=l[2]+2&&r[1]>=l[1]-2)pairs.push([Math.abs(r[0]+r[1]-l[1]-l[2]),i,j])})});pairs.sort(function(a,b){return a[0]-b[0]||a[1]-b[1]||a[2]-b[2]});
  pairs.forEach(function(p){if(ti[p[1]]===undefined&&!rj[p[2]]){ti[p[1]]=p[2];rj[p[2]]=1}});var keep=[];live.forEach(function(t,i){if(ti[i]!==undefined){t.push([y,runs[ti[i]][0],runs[ti[i]][1]]);keep.push(t)}else done.push(t)});runs.forEach(function(r,j){if(!rj[j])keep.push([[y,r[0],r[1]]])});live=keep}
 done.concat(live).forEach(function(t){var L=t.length;if(L<3)return;var x=t.map(function(q){return (q[1]+q[2])/2}),y=t.map(function(q){return q[0]+top}),lean=Math.sign(x[L-1]-x[0]),hi=Math.max.apply(null,t.map(function(q){return q[2]})),lo=Math.min.apply(null,t.map(function(q){return q[1]}));
  if(hi-lo>3*L&&lean){x[0]=lean>0?t[0][1]:t[0][2];x[L-1]=lean>0?t[L-1][2]:t[L-1][1]}
  var k=Math.min(9,Math.floor(L/3)*2+1),r=k>>1,z=x.map(function(_,i){var s=0;for(var j=-r;j<=r;j++){var q=i+j;s+=q<0?2*x[0]-x[-q]:q>=L?2*x[L-1]-x[2*L-2-q]:x[q]}return s/k});
  if(Math.hypot(z[L-1]-z[0],y[L-1]-y[0])<6)return;var ye=0,wh=0;t.forEach(function(q){var v=m[q[0]*W+Math.max(0,Math.min(W-1,Math.round((q[1]+q[2])/2)))];if(v===2)ye++;else if(v===1)wh++});
  var P=[];(function cut(a,b){var d=0,at=-1,ux=z[b]-z[a],uy=y[b]-y[a],l=Math.hypot(ux,uy)||1;for(var i=a+1;i<b;i++){var e=Math.abs((z[i]-z[a])*uy-(y[i]-y[a])*ux)/l;if(e>d){d=e;at=i}}if(d>1){cut(a,at);P.pop();cut(at,b)}else P.push(a,b)})(0,L-1);
  out.push({color:ye>wh?'yellow':'white',points:P.map(function(i){return [z[i]/W,y[i]/H,1]})})});return out}
function vehicles(o,h,w,top,least){                                  // Cx: how surely a middle is here, how far each side is
 var n=w*h,sg=function(v){return 1/(1+Math.exp(-v))},f=[],cut=Math.log(least/(1-least)),e=function(c,i){return Math.exp(Math.max(-4,Math.min(6,o[c*n+i])))};
 for(var y=0;y<h;y++)for(var x=0;x<w;x++){var i=y*w+x,v=o[i];if(v<cut)continue;var best=true;for(var a=-1;a<2&&best;a++)for(var b=-1;b<2;b++){var yy=y+a,xx=x+b;if(yy>=0&&yy<h&&xx>=0&&xx<w&&o[yy*w+xx]>v){best=false;break}}if(!best)continue;
  f.push([Math.max(0,(x+.5-e(1,i))*4),Math.max(0,(y+.5-e(2,i))*4+top),Math.min(W,(x+.5+e(3,i))*4),Math.min(H,(y+.5+e(4,i))*4+top),sg(v)])}
 f.sort(function(a,b){return b[4]-a[4]});var out=[];f.forEach(function(q){if(!out.some(function(p){var i=Math.max(0,Math.min(q[2],p[2])-Math.max(q[0],p[0]))*Math.max(0,Math.min(q[3],p[3])-Math.max(q[1],p[1]));return i/((q[2]-q[0])*(q[3]-q[1])+(p[2]-p[0])*(p[3]-p[1])-i)>=.5}))out.push(q)});
 return out.map(function(q){return {kind:'vehicle',x:q[0]/W,y:q[1]/H,w:(q[2]-q[0])/W,h:(q[3]-q[1])/H,score:q[4]}})}
root.BXEyes={inLine:inLine,device:device,load:load,lines:lines,trace:trace,vehicles:vehicles};
})(typeof window!=='undefined'?window:globalThis);
