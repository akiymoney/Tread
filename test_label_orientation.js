const fs=require('fs'),assert=require('assert');
const s=fs.readFileSync('index.html','utf8');
// Display video rotates with sent frame; overlay canvas itself is never rotated,
// so label text stays upright relative to viewer in portrait and landscape.
assert(s.includes("v.style.transform='translate(-50%,-50%) rotate('+r+'deg)'"),'video display-rotated 90/270');
assert(s.includes("v.style.transform=r===180?'rotate(180deg)':''"),'video display-rotated 180 / cleared 0');
assert(!/cv\.style\.transform/.test(s),'overlay canvas not rotated (labels upright)');
// Boxes map directly in detector/display coords (no inverse rotation of label space)
assert(s.includes('render(nctx,function(u,vv){return[ox+u*dw*sc,oy+vv*dh*sc]})'),'direct display-space box map');
assert(!s.includes('invRot(u,vv,meta.rot)'),'no inverse-rotated overlay');
// Recording composite paints camera at same rotation, overlay cropped to display aspect
assert(s.includes('cctx.rotate(recRot*Math.PI/180)'),'recorded frame rotated like display');
assert(s.includes('var osc=Math.min(cv.width/comp.width,cv.height/comp.height)'),'overlay crop uses display aspect');
// Geometry check: rotated display frame contain-rect for all combos
function rect(stageW,stageH,vw,vh,rot){const dw=rot%180?vh:vw,dh=rot%180?vw:vh,sc=Math.min(stageW/dw,stageH/dh);return{dw,dh,w:dw*sc,h:dh*sc}}
let r=rect(390,700,1280,720,90);assert(r.dw===720&&r.dh===1280&&r.h<=700&&r.w<=390,'portrait phone, landscape stream rotated upright');
r=rect(800,390,720,1280,270);assert(r.dw===1280&&r.dh===720&&r.w<=800,'landscape phone, portrait stream rotated upright');
r=rect(390,700,720,1280,0);assert(r.dw===720&&r.dh===1280,'portrait/portrait unchanged');
r=rect(800,390,1280,720,0);assert(r.dw===1280&&r.dh===720,'landscape/landscape unchanged');
console.log('test_label_orientation: ok');
