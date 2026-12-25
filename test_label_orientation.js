const fs=require('fs'),assert=require('assert');
const s=fs.readFileSync('index.html','utf8');
// The displayed video is never rotated: screen and camera turn together, so
// the raw video already looks right to the viewer (PR #110 rotating it was
// the landscape bug). Only the overlay rotates back into screen space.
assert(!/v\.style\.transform='[^']*rotate/.test(s),'video never CSS-rotated');
assert(s.includes("v.style.width='100%';v.style.height='100%';v.style.left='0';v.style.top='0'"),'video always full stage at 0,0');
assert(s.includes("v.style.transform=''"),'video transform always cleared');
assert(!/cv\.style\.transform/.test(s),'overlay canvas element not CSS-rotated');
// Overlay drawing rotates by -q for q!=0; q=0 path is the original direct map.
assert(s.includes('nctx.rotate(-q*Math.PI/180)'),'overlay rotated by -q');
assert(s.includes('render(nctx,function(u,vv){return[ox+u*dw*sc,oy+vv*dh*sc]})'),'q=0 direct box map unchanged');
assert(s.includes('if(!q){var dw=meta.vw,dh=meta.vh'),'q=0 uses raw frame dims');
assert(s.includes('render(nctx,function(u,vv){return[u*uw*sc2,vv*uh*sc2]},uw*sc2)'),'rotated render with clampW');
assert(s.includes("tag?b.label:'',clampW||ctx.canvas.width)"),'label clamp uses clampW, defaults to canvas width');
// Recording composite: camera and overlay both drawn inside the same
// recRot rotation, overlay into the same destination rectangle, sourced
// from the raw video contain-fit area of the overlay canvas.
assert(s.includes('cctx.rotate(recRot*Math.PI/180)'),'recorded frame rotated upright');
assert(s.includes('var k=Math.min(cv.width/v.videoWidth,cv.height/v.videoHeight)'),'overlay source is raw contain-fit area');
assert(s.includes('cctx.drawImage(cv,(cv.width-ow)/2,(cv.height-oh)/2,ow,oh,dx,dy,dw2,dh2)'),'overlay drawn in same dest rect as video');
assert(!s.includes('var osc=Math.min(cv.width/comp.width'),'old separate overlay draw removed');
// Geometry: for q=90/180/270 the spec transform maps box corners to the
// same screen points as invRot(u,v,q) mapped through the raw contain fit.
function invRot(u,v,r){return r===90?[v,1-u]:r===180?[1-u,1-v]:r===270?[1-v,u]:[u,v]}
assert(s.includes('function invRot(u,v,r){return r===90?[v,1-u]:r===180?[1-u,1-v]:r===270?[1-v,u]:[u,v]}'),'invRot present as in index.html');
function specPoint(u,v,q,ncW,ncH,vw,vh){
  const side=(q===90||q===270),uw=side?vh:vw,uh=side?vw:vh;
  const sc=Math.min(ncW/vw,ncH/vh);
  const x=u*uw*sc-uw*sc/2,y=v*uh*sc-uh*sc/2;
  const a=-q*Math.PI/180,cos=Math.round(Math.cos(a)),sin=Math.round(Math.sin(a));
  return[ncW/2+x*cos-y*sin,ncH/2+x*sin+y*cos];
}
function invPoint(u,v,q,ncW,ncH,vw,vh){
  const sc=Math.min(ncW/vw,ncH/vh),ox=(ncW-vw*sc)/2,oy=(ncH-vh*sc)/2;
  const[iu,iv]=invRot(u,v,q);
  return[ox+iu*vw*sc,oy+iv*vh*sc];
}
for(const q of[90,180,270]){
  for(const[u,v]of[[0,0],[1,0],[0,1],[1,1],[0.2,0.3],[0.85,0.6]]){
    for(const[ncW,ncH,vw,vh]of[[780,1400,720,1280],[1600,780,1280,720],[780,1400,1280,720]]){
      const a=specPoint(u,v,q,ncW,ncH,vw,vh),b=invPoint(u,v,q,ncW,ncH,vw,vh);
      assert(Math.abs(a[0]-b[0])<1e-6&&Math.abs(a[1]-b[1])<1e-6,
        'q='+q+' corner '+u+','+v+' stage '+ncW+'x'+ncH+' stream '+vw+'x'+vh+': spec '+a+' vs invRot '+b);
    }
  }
}
console.log('test_label_orientation: ok');
