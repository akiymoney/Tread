// The phone follows boxes between server answers: right place, no jumps, and it never invents or keeps anything on its own.
const fs=require('fs'),assert=require('assert'),F=require('./follow.js'),W=480,H=270;
let R=7;const rnd=()=>(R=R*16807%2147483647)/2147483647,tex=n=>{const s=Array.from({length:n*n},()=>40+170*rnd());return (u,v)=>{const x=u*(n-1),y=v*(n-1),i=Math.min(n-2,x|0),j=Math.min(n-2,y|0),a=x-i,b=y-j;return (s[j*n+i]*(1-a)+s[j*n+i+1]*a)*(1-b)+(s[(j+1)*n+i]*(1-a)+s[(j+1)*n+i+1]*a)*b}};
const back=tex(40),skins=[tex(9),tex(9),tex(9)];
function scene(cars){const g=new Uint8Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let c=back(x/W,y/H)*.5;cars.forEach((b,k)=>{const u=(x/W-b.x)/b.w,v=(y/H-b.y)/b.h;if(u>=0&&u<1&&v>=0&&v<1)c=skins[k](u,v)});g[y*W+x]=c}return g}
const car=t=>({kind:'vehicle',label:'Car',id:'a',x:.2+.16*t,y:.4-.03*t,w:.2-.03*t,h:.24-.036*t}),man=t=>({kind:'person',label:'Person',id:'b',x:.8-.1*t,y:.4,w:.06,h:.22});
const off=(a,b)=>Math.hypot((a.x+a.w/2-b.x-b.w/2)*1280,(a.y+a.h/2-b.y-b.h/2)*720);
// one look a second, answers .7 s late
let f=F.create(),q=[],n=0,last=null,worst=0,jump=0;
for(let i=0;i<60;i++){const t=i/20;f.frame(scene([car(t),man(t)]),W,H,t);if(i%20===0){f.key(n);q.push([i+14,n++,[car(t),man(t)]])}
 if(q[0]&&q[0][0]===i){const a=q.shift();assert(f.answer(a[1],a[2]))}
 const b=f.boxes();if(i<14){assert.strictEqual(b.length,0,'nothing before the server says so');continue}
 assert.strictEqual(b.length,2);assert.deepStrictEqual(b.map(x=>x.label+x.id),['Cara','Personb'],'names and ids kept');
 worst=Math.max(worst,off(b[0],car(t)),off(b[1],man(t)));if(last)jump=Math.max(jump,Math.abs(off(b[0],last)-off(car(t),car(t-.05))));last=b[0]}
assert(worst<13,'on the real place: '+worst);assert(jump<8,'no jumps: '+jump);
const size=f.boxes()[0].w/car(59/20).w;assert(size>.93&&size<1.07,'size follows too: '+size);
// the server says it is gone: gone. An error in between, an unknown picture number, a changed picture size: start over, never guess
f.key(9);assert(f.answer(9,[man(2.95)]));assert.deepStrictEqual(f.boxes().map(b=>b.label),['Person']);
assert.strictEqual(f.answer(77,[car(0)]),false);assert.strictEqual(f.boxes().length,0);
f.key(10);f.answer(10,[car(2.95)]);f.frame(new Uint8Array(270*480),270,480,3.1);assert.strictEqual(f.boxes().length,0,'phone turned');
// a black picture: the box stays where the server put it
f=F.create();f.frame(new Uint8Array(W*H),W,H,0);f.key(0);const src=car(0);f.answer(0,[src]);for(let i=1;i<9;i++)f.frame(new Uint8Array(W*H),W,H,i/20);assert(off(f.boxes()[0],car(0))<.01);
f.boxes()[0].x=5;assert.strictEqual(src.x,.2,'the server\'s own box is never changed');
// smaller pictures for slow phones: the same car is still followed well
[[320,180],[240,135]].forEach(([w,h])=>{const small=(g)=>{const o=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)o[y*w+x]=g[Math.floor((y+.5)*H/h)*W+Math.floor((x+.5)*W/w)];return o};
 f=F.create();f.frame(small(scene([car(0)])),w,h,0);f.key(0);let far=0;for(let i=1;i<40;i++){const t=i/20;f.frame(small(scene([car(t)])),w,h,t);if(i===8)f.answer(0,[car(0)]);if(i>=8)far=Math.max(far,off(f.boxes()[0],car(t)))}assert(far<34,w+': '+far)});
// wiring
const h=fs.readFileSync(__dirname+'/index.html','utf8'),py=fs.readFileSync(__dirname+'/main.py','utf8');
assert(py.includes('_read("follow.js")'),'page gets follow.js');assert(!/fol\.boxes\(\)/.test(h.replace(/bx=folOk[^;]*;/,'')),'followed boxes are only drawn: never recorded, never to Trae');
assert(h.includes('if(folOk&&!glideT)draw()')&&!h.includes('if(!folOk)draw()'),'the corridor keeps its own drawing pace');
assert(h.includes('folCost>34&&folMax>240')&&h.includes('if(folCost>233)')&&!h.includes('folCost>89'),'a slow phone gets a smaller picture before it gives up');
console.log('test_follow: ok (worst '+worst.toFixed(1)+' px, jump '+jump.toFixed(1)+' px of 1280)');
