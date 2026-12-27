// BaYou-Light on the phone: raw answers to lines and boxes, the numbers on vehicles, and the stand-in for the server's connection.
const fs=require('fs'),assert=require('assert'),{execFileSync}=require('child_process');
require('./x/eyes.js');const T=require('./light.js');
// a yellow line on the left, a white one on the right, at half size
{const w=320,h=144,n=w*h,o=new Float32Array(4*n);for(let i=0;i<n;i++)o[i]=3;for(let y=60;y<h;y++){for(let k=-1;k<2;k++){o[2*n+y*w+150-(y-60)+k]=6;o[n+y*w+170+(y-60)+k]=6}}
 const c=new Float32Array(6*72*160).fill(-9);const i=30*160+80;c[i]=3;for(let k=1;k<5;k++)c[k*72*160+i]=Math.log(5);
 const outs=[{c:6,h:72,w:160},{c:4,h:144,w:320}],a=T.answer([c,o],outs,{x:0,y:0,w:1,h:1});
 assert.deepStrictEqual(a.lanes.map(l=>l.color).sort(),['white','yellow']);const y=a.lanes.find(l=>l.color==='yellow').points[0];assert(Math.abs(y[0]-(150-83)*2/640)<.012&&y[1]>.98,'the line starts where the paint does '+y);
 assert(a.boxes.length===1&&Math.abs(a.boxes[0].w-40/640)<1e-3&&Math.abs(a.boxes[0].y-(25.5*4+72)/360)<1e-3&&a.boxes[0].label==='Vehicle','one box');
 const b=T.answer([c,o],outs,{x:0,y:.125,w:1,h:.75});assert(Math.abs(b.boxes[0].y-(.125+.75*a.boxes[0].y))<1e-3,'a taller picture: put back where it was')}
// the same numbering as the server's perception.py
{let s=7;const R=()=>(s=(s*16807)%2147483647)/2147483647,F=[];let O=[...Array(5)].map(()=>({x:R()*.8,y:.4+R()*.3,w:.05+R()*.1,h:.05+R()*.1}));
 for(let i=0;i<60;i++){O.forEach(b=>{b.x+=(R()-.5)*.05;b.w*=1+(R()-.5)*.1});if(R()<.1)O[R()*5|0]={x:R()*.8,y:.4+R()*.3,w:.05+R()*.1,h:.05+R()*.1};F.push(O.filter(()=>R()<.8).map(b=>({kind:'vehicle',label:'Vehicle',x:b.x,y:b.y,w:b.w,h:b.h})))}
 const py=`import sys,json\nfrom perception import PerceptionSession as P\ns=P(model=1);o=[]\nfor f in json.load(sys.stdin):\n  b=s._assign_ids([dict(x) for x in f]);o.append([[(x["id"],x["state"]) for x in b],[l["id"] for l in s._lost]])\nprint(json.dumps(o))`;
 const want=JSON.parse(execFileSync('python3',['-c',py],{input:JSON.stringify(F),cwd:__dirname})),t=T.tracker();F.forEach((f,i)=>{const r=t(f);assert.deepStrictEqual([r.boxes.map(b=>[b.id,b.state]),r.lost.map(l=>l.id)],want[i],'look '+i)})}
// wiring: the server stays the fallback, Trae gets one look a second and never the lanes
const html=fs.readFileSync('index.html','utf8'),src=fs.readFileSync('light.js','utf8');
assert(html.includes("TreadLight.ready()?TreadLight.socket():new WebSocket("),'the server is still there');assert(/slow:s/.test(src)&&/SLOW=1000/.test(src),'Trae hears about one look a second');
assert(!/\.onnx|r2\.|cloudflare/i.test(src),'no model file name or link on a public page');
console.log('test_light: ok');
