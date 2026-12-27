// The corridor: whole lane from broken marks, memory, honest fading, Fibonacci sizes, and its wiring into the page.
const fs=require('fs'),assert=require('assert'),C=require('./corridor.js');
const A=16/9,VX=.5*A,VY=.55;
// a made-up straight road: every line aims at one far point; at() gives the point of a line at height y
const at=(xb,y)=>[(VX+(xb*A-VX)*(y-VY)/(1-VY))/A,y,1];
const dash=(xb,y0,y1)=>({color:'white',points:[at(xb,y0),at(xb,(y0+y1)/2),at(xb,y1)]});
const L=[dash(.2,.62,.66),dash(.2,.75,.84)],R=[dash(.8,.6,.95)],near=(a,b,t,m)=>assert(Math.abs(a-b)<t,m+': '+a+' vs '+b);
// 1. broken dashes on the left, one line on the right: one full lane, both sides at the right place
let m=C.create();m.look(L.concat(R),0);let v=m.view(0);
assert(v,'lane found');near(v.l,.2*A,.02,'left side');near(v.r,.8*A,.02,'right side');assert.deepStrictEqual(v.how,['seen','seen']);assert(v.ql===1&&v.qr===1);
// 2. one side goes missing: it stays, is not called seen, and is dimmer
m.look(R,.2);v=m.view(.2);assert(v,'lane kept');near(v.l,.2*A,.03,'left side from memory');assert(v.how[0]!=='seen'&&v.ql<1,'not shown as seen');
// 3. nothing seen: fades, then goes
m=C.create({hold:2,gone:3});m.look(L.concat(R),0);assert(m.view(1.9).ql===1,'holds');assert(m.view(2.5).ql<1,'fades');assert(m.view(3).ql===0,'gone at 3 s');
// 4. one side only, never both: the known lane shape is bent onto that line, and the made side is marked and dimmer
const sh={ratio:.6*A/(1-VY),far:VY};
m=C.create({shape:sh});m.look(R,0);v=m.view(0);assert(v,'lane from one side');near(v.l,.2*A,.04,'left side rebuilt');near(v.r,.8*A,.02,'right side seen');assert.deepStrictEqual(v.how,['inferred','seen']);assert(v.ql<v.qr,'made side dimmer');
m=C.create({shape:sh});m.look([dash(.2,.6,.95)],0);v=m.view(0);near(v.r,.8*A,.04,'right side rebuilt');assert.deepStrictEqual(v.how,['seen','inferred']);
m.look(L.concat(R),1);v=m.view(1);assert.deepStrictEqual(v.how,['seen','seen'],'real paint takes over');near(v.r,.8*A,.03,'on the real line');
m=C.create({shape:sh});m.look([dash(1.3,.6,.8)],0);assert(m.view(0)===null,'a line far off to the side is not ours');
m=C.create({shape:sh});m.look([dash(.8,.7,.74)],0);assert(m.view(0)===null,'a tiny mark is not enough');
m=C.create({shape:{ratio:99,far:0}});for(let i=0;i<9;i++)m.look(L.concat(R),i);near(m.shape().ratio,sh.ratio,.1,'learns the shape, ignores a bad saved one');near(m.shape().far,VY,.02,'learns the far end');
// 4b. a line in the middle means two lanes: take ours, never both. This rule was once lost inside a comment
m=C.create();m.look([dash(.02,.6,.95),dash(.32,.62,.95),dash(.74,.6,.95)],0);v=m.view(0);assert(v);near(v.l,.32*A,.03,'nearest left line, not the far one');near(v.r,.74*A,.03,'right side');
// 4c. home base: our lane's middle stays in the middle column of the 3x3 grid, and a railing cannot stand in for a lane line
m=C.create();m.look([dash(-.55,.6,.95),dash(.8,.6,.95)],0);v=m.view(0);assert(!v||(v.l+v.r)/2>A/3,'two lanes wide is not our lane');
m=C.create({shape:sh});m.look([dash(.2,.6,.95),dash(1.1,.6,.9)],0);v=m.view(0);assert(v,'lane kept');near(v.r,.8*A,.04,'railing ignored, right side rebuilt');assert.deepStrictEqual(v.how,['seen','inferred']);
m=C.create({shape:{ratio:sh.ratio/1.45,far:VY}});for(let i=0;i<10;i++)m.look(L.concat(R),i);v=m.view(9);near(v.r-v.l,.6*A,.03,'phone moved: learns the new width');
// 4d. 1 + 1 = 2: a left line in one look and a right line in the next make one joined lane, and settle its true width
const far=x=>dash(x,.6,.95);m=C.create();m.look([far(.2)],0);const g1=m.view(0);m.look([far(.8)],1);m.look([far(.2)],2);v=m.view(2);
assert.deepStrictEqual(v.how,['seen','carried'],'joined, not guessed');near(v.r,.8*A,.05,'joined lane');assert(Math.abs(v.r-.8*A)<Math.abs(g1.r-.8*A)-.05,'better than one line alone');
m=C.create();m.look([far(.2)],0);m.look([far(.8)],9);assert.deepStrictEqual(m.view(9).how,['inferred','seen'],'a line from long ago is not joined');
// 4e. a rebuilt side lasts as long as the other side is really seen, then fades with it
m=C.create({hold:2,gone:3});m.look(L.concat(R),0);for(let i=1;i<9;i++)m.look(R,i);v=m.view(8.5);assert(v&&v.how[0]!=='seen'&&v.ql>.5&&v.ql<1,'still there after 8 s, still marked as made');m.look([],9);m.look([],10);m.look([],11);v=m.view(12);assert(!v||v.ql===0,'gone when nothing is seen');
// 4f. a road that really bends is drawn bent, both ways, and only the drawing bends: the memory stays straight
const bent=(xb,k)=>{const P=[];for(let y=.98;y>VY+.03;y-=.02){const h=y-VY,H=1-VY;P.push([(VX+(xb*A-VX)/H*h+k*(1/h-1/H)*Math.min(1,h/.05))/A,y,1])}return {color:'white',points:P}};
const at2=(xb,k,y)=>{const h=y-VY,H=1-VY;return VX+(xb*A-VX)/H*h+k*(1/h-1/H)},top=(z,s)=>C.X(z,s,VY+.07);
for(const k of [.006,-.006]){m=C.create({shape:sh});m.look([bent(.2,k),bent(.8,k)],0);m.look([bent(.2,k),bent(.8,k)],1);v=m.view(1);near(top(v,0),at2(.2,k,VY+.07),.03,'left side follows the bend far away');near(top(v,1),at2(.8,k,VY+.07),.03,'right side too')}
m=C.create({shape:sh});m.look([bent(.2,0),bent(.8,0)],0);v=m.view(0);assert(v.k===0&&v.j===0,'straight stays straight');
m=C.create({shape:sh});m.look([far(.2),far(.8),{color:'white',points:[[.62,.6,1],[.64,.59,1]]}],0);v=m.view(0);assert(v.k===0&&v.j===0,'a far speck does not bend it');
m=C.create({shape:sh});for(let i=0;i<3;i++)m.look([bent(.2,.006),bent(.8,.006)],i);m.look([far(.2),far(.8)],3);v=m.view(3);assert(Math.abs(v.k)<3e-4);near(v.l,.2*A,.05,'after the bend it is right back on the straight lane');
m=C.create({shape:sh,curve:false});m.look([bent(.2,.006),bent(.8,.006)],0);assert(m.view(0).k===0,'can be switched off');
// 4g. listening to all the lines: never across a yellow one, other lanes vote, specks are not a lane
const yel=x=>Object.assign(dash(x,.6,.95),{color:'yellow'});
m=C.create();m.look([dash(-.2,.6,.95),yel(.32),dash(.76,.6,.95)],0);v=m.view(0);assert(v);near(v.l,.32*A,.04,'our lane starts at the yellow line, not across it');
m=C.create();m.look([dash(-.3,.6,.95),dash(.22,.62,.7),dash(.74,.6,.95),dash(1.26,.6,.78)],0);v=m.view(0);assert(v);near(v.l,.22*A,.04,'evenly spaced lines agree on our left side');near(v.r,.74*A,.04,'and on our right side');
m=C.create();m.look([{color:'white',points:[[.40,.72,1],[.39,.735,1]]},{color:'white',points:[[.60,.72,1],[.61,.735,1]]}],0);assert(m.view(0)===null,'two specks are not a lane');
// 4h. one bad look cannot tip the horizon; two in a row can. A known long line beside us holds our lane when our own dashes are missed
const road=(ox,l)=>l.map(z=>({color:z.color,points:z.points.map(p=>[p[0]+ox*(1-(p[1]-VY)/(1-VY)),p[1],1])}));
m=C.create({hold:2,gone:3});for(let i=0;i<3;i++)m.look([far(.2),far(.8)],i);const x0=m.view(2).vx;m.look(road(-.16,[far(.2),far(.8)]),3);assert(Math.abs(m.view(3).vx-x0)<.02,'one odd look is not believed');
m.look(road(-.16,[far(.2),far(.8)]),4);assert(m.view(4).vx<x0-.15,'the second one is');
m=C.create({hold:2,gone:3});m.look([yel(-.3),far(.2),far(.75)],0);for(let i=1;i<4;i++)m.look([yel(-.3)],i);v=m.view(3);assert(v&&v.ql>.5&&v.qr>.5,'held by the yellow line for 3 s');near(v.l,.2*A,.05,'and still in place');assert.strictEqual(v.own,0,'but it says how old our own paint is');
for(let i=4;i<8;i++)m.look([yel(-.3)],i);v=m.view(7);assert(!v||Math.min(v.ql,v.qr)<.05,'a neighbour line alone cannot keep our lane alive');
// 4i. the sides are laid on BaYou's lines on straight roads too, and ease onto them when looks come fast
m=C.create({shape:sh});m.look([far(.2),far(.8)],0);for(let i=1;i<4;i++)m.look([far(.23),far(.8)],i);near(m.view(3).l,.23*A,.012,'left side sits on its line');
m=C.create({shape:sh});for(let i=0;i<60;i++)m.look([far(.2),far(.8)],i/60);let big=0,p0=m.view(1).l;for(let i=60;i<120;i++){m.look([far(.24),far(.8)],i/60);const l=m.view(i/60).l;big=Math.max(big,Math.abs(l-p0));p0=l}assert(big<.02,'no jump at 60 looks a second: '+big);near(p0,.24*A,.02,'but it gets there');
// 4j. side by side lanes in the home base: ours is the most centered one, and a line in between means two lanes
const row=(c,w)=>[-1.5,-.5,.5,1.5].map(k=>far(.5+c+k*w)).filter(l=>l.points.length>1);
for(const c of [-.15,0,.15]){m=C.create();m.look(row(c,.55),0);v=m.view(0);near((v.l+v.r)/2,(.5+c)*A,.04,'most centered lane '+c);near(v.r-v.l,.55*A,.05,'one lane wide')}
// 4k. paint outside the home base never becomes a side of our lane
const out={color:'white',points:[[.02,.60,1],[.10,.59,1],[.20,.58,1]]};m=C.create();m.look([out],0);assert(!m.view(0),'outside paint alone makes no lane');
// 4l. the flat top is halfway through the middle block: paint above it never becomes a side
m=C.create();m.look([.36,.64].map(x=>({color:'white',points:[[x,.47,1],[x+(x<.5?-.02:.02),.485,1],[x+(x<.5?-.04:.04),.499,1]]})),0);assert(!m.view(0),'paint above the flat top alone makes no lane');
// 4m. a real stretch where BaYou saw only one or two short dashes a look: two tiny dashes must not pull the far end of the road away
const DRIVE=[[0.0,[["w",[0.403,0.919],[0.414,0.906],[0.468,0.797]],["w",[0.273,0.792],[0.291,0.781],[0.291,0.781]],["w",[0.309,0.769],[0.319,0.761],[0.319,0.761]],["w",[0.498,0.728],[0.504,0.706],[0.504,0.706]]]],[0.98,[["w",[0.857,0.997],[0.845,0.975],[0.845,0.975]],["w",[0.393,0.997],[0.413,0.939],[0.441,0.875]],["w",[0.21,0.842],[0.358,0.744],[0.358,0.744]],["w",[0.291,0.753],[0.328,0.728],[0.328,0.728]],["w",[0.513,0.728],[0.522,0.703],[0.522,0.703]]]],[1.88,[["w",[0.802,0.997],[0.803,0.986],[0.809,0.975]],["w",[0.791,0.975],[0.784,0.961],[0.784,0.961]],["w",[0.116,0.967],[0.12,0.95],[0.12,0.95]],["w",[0.372,0.997],[0.396,0.944],[0.396,0.944]],["w",[0.127,0.931],[0.146,0.911],[0.356,0.764]],["w",[0.482,0.761],[0.497,0.725],[0.497,0.725]]]],[2.98,[["w",[0.276,0.842],[0.354,0.781],[0.354,0.781]],["w",[0.445,0.806],[0.472,0.753],[0.472,0.753]]]],[3.94,[["w",[0.239,0.881],[0.295,0.831],[0.295,0.831]],["w",[0.37,0.842],[0.399,0.797],[0.399,0.797]]]],[4.91,[["w",[0.293,0.872],[0.294,0.853],[0.305,0.836]],["w",[0.451,0.706],[0.461,0.689],[0.461,0.689]]]],[5.95,[["w",[0.652,0.858],[0.641,0.825],[0.641,0.825]],["w",[0.662,0.847],[0.645,0.797],[0.645,0.797]],["w",[0.748,0.825],[0.723,0.786],[0.723,0.786]]]],[6.92,[["w",[0.372,0.806],[0.382,0.786],[0.382,0.786]]]],[7.99,[["w",[0.742,0.997],[0.731,0.964],[0.731,0.964]],["w",[0.894,0.997],[0.817,0.883],[0.817,0.883]]]],[8.93,[["w",[0.175,0.728],[0.254,0.697],[0.277,0.683]],["w",[0.412,0.639],[0.43,0.633],[0.43,0.633]]]],[9.93,[["w",[0.397,0.803],[0.408,0.783],[0.448,0.733]]]],[10.95,[["w",[0.25,0.983],[0.258,0.961],[0.351,0.853]],["w",[0.345,0.667],[0.368,0.65],[0.368,0.65]]]],[11.93,[["w",[0.728,0.886],[0.722,0.872],[0.722,0.872]],["w",[0.449,0.767],[0.469,0.736],[0.469,0.736]],["w",[0.18,0.742],[0.263,0.708],[0.263,0.708]]]],[12.94,[["w",[0.305,0.983],[0.317,0.958],[0.317,0.958]],["w",[0.326,0.95],[0.332,0.922],[0.419,0.797]],["w",[0.517,0.672],[0.527,0.653],[0.527,0.653]]]]];
m=C.create({hold:2,gone:3});let off=[];DRIVE.forEach(([t,L],i)=>{m.look(L.map(l=>({color:l[0]==='y'?'yellow':'white',points:l.slice(1).map(p=>[p[0],p[1],1])})),t);const v=m.view(t);if(i>=3){assert(v,'lane held at look '+i);const wide=(v.r-v.l)/(1-v.vy);assert(wide>1.9&&wide<2.75,'lane keeps a normal width at look '+i+': '+wide);off.push(Math.hypot(v.vx-.59*A,v.vy-.58))}});
off.sort((a,b)=>a-b);assert(off[off.length>>1]<.08&&off[off.length-1]<.14,'far end stays put: '+off.map(x=>x.toFixed(2)));
// 4n. only our left line in sight while the phone swings: the lane is picked up again instead of going blank
const SWING=[[0.0,[["w",[0.094,0.986],[0.104,0.95],[0.104,0.95]],["w",[0.119,0.886],[0.127,0.878],[0.127,0.878]],["w",[0.404,0.919],[0.447,0.836],[0.448,0.822]],["w",[0.226,0.819],[0.242,0.808],[0.242,0.808]],["w",[0.456,0.822],[0.474,0.783],[0.474,0.783]],["w",[0.269,0.794],[0.295,0.775],[0.295,0.775]],["w",[0.497,0.731],[0.505,0.703],[0.505,0.703]],["w",[0.425,0.686],[0.448,0.669],[0.448,0.669]]]],[0.98,[["w",[0.111,0.983],[0.129,0.933],[0.129,0.933]],["w",[0.394,0.997],[0.412,0.942],[0.435,0.883]],["w",[0.515,0.722],[0.522,0.7],[0.522,0.7]],["w",[0.449,0.669],[0.463,0.656],[0.463,0.656]]]],[1.88,[["w",[0.483,0.761],[0.498,0.722],[0.498,0.722]]]],[2.98,[["w",[0.445,0.806],[0.487,0.733],[0.487,0.733]],["w",[0.511,0.694],[0.519,0.678],[0.519,0.678]],["w",[0.488,0.644],[0.495,0.633],[0.495,0.633]]]],[3.95,[["w",[0.338,0.892],[0.397,0.803],[0.406,0.786]],["w",[0.48,0.694],[0.494,0.672],[0.494,0.672]]]],[4.91,[["w",[0.202,0.997],[0.233,0.953],[0.237,0.939]],["w",[0.252,0.939],[0.257,0.925],[0.285,0.894]],["w",[0.272,0.869],[0.284,0.861],[0.284,0.861]],["w",[0.314,0.869],[0.323,0.856],[0.323,0.856]],["w",[0.304,0.881],[0.326,0.828],[0.376,0.767]],["w",[0.438,0.722],[0.466,0.683],[0.466,0.683]]]],[5.95,[["w",[0.412,0.764],[0.428,0.739],[0.445,0.719]],["w",[0.492,0.672],[0.511,0.647],[0.511,0.647]]]],[6.92,[["w",[0.375,0.803],[0.386,0.789],[0.386,0.789]],["w",[0.473,0.703],[0.488,0.678],[0.488,0.678]],["w",[0.506,0.667],[0.516,0.647],[0.516,0.647]]]],[7.99,[["w",[0.257,0.911],[0.266,0.9],[0.266,0.9]],["w",[0.251,0.939],[0.281,0.897],[0.294,0.869]],["w",[0.302,0.881],[0.313,0.869],[0.313,0.869]],["w",[0.352,0.831],[0.361,0.817],[0.359,0.806]]]],[8.93,[["w",[0.461,0.722],[0.492,0.681],[0.492,0.681]],["w",[0.144,0.739],[0.28,0.689],[0.341,0.661]],["w",[0.4,0.647],[0.444,0.628],[0.444,0.628]]]],[9.93,[["w",[0.168,0.836],[0.16,0.817],[0.16,0.817]],["w",[0.386,0.817],[0.408,0.783],[0.475,0.706]],["w",[0.372,0.656],[0.445,0.625],[0.445,0.625]]]],[10.95,[["w",[0.254,0.978],[0.263,0.961],[0.275,0.947]],["w",[0.29,0.933],[0.314,0.9],[0.336,0.878]],["w",[0.495,0.692],[0.534,0.642],[0.534,0.642]],["w",[0.339,0.667],[0.416,0.633],[0.416,0.633]],["w",[0.548,0.631],[0.576,0.597],[0.576,0.597]]]],[11.93,[["w",[0.164,0.894],[0.164,0.856],[0.148,0.808]],["w",[0.438,0.783],[0.449,0.764],[0.488,0.711]],["w",[0.152,0.758],[0.313,0.692],[0.348,0.672]],["w",[0.372,0.678],[0.398,0.667],[0.398,0.667]],["w",[0.526,0.669],[0.545,0.642],[0.545,0.642]]]]];
m=C.create({hold:2,gone:3});SWING.forEach(([t,L],i)=>{m.look(L.map(l=>({color:l[0]==='y'?'yellow':'white',points:l.slice(1).map(p=>[p[0],p[1],1])})),t);const v=m.view(t);assert(v,'blank at look '+i);assert(v.vy<.68,'far end dragged down at look '+i+': '+v.vy)});
// 5. an empty or odd answer does not break it
m=C.create();m.look([],0);m.look(null,1);m.look([{points:[[.5,.5,1]]}],2);assert(m.view(2)===null);
// 6. every size is a Fibonacci number, and rounding picks the nearest
Object.keys(C.sizes).forEach(k=>assert(C.fib(C.sizes[k])===C.sizes[k],k+' is Fibonacci'));assert(C.fib(6)===5&&C.fib(28)===34&&C.fib(1)===1);
// 7. drawing works on a plain canvas stand-in, and labels stay inside the picture
const said=[],ctx=new Proxy({},{get:(t,k)=>k in t?t[k]:k==='measureText'?()=>({width:60}):/^create.*Gradient$/.test(String(k))?()=>({addColorStop(){}}):k==='fillText'?(s,x,y)=>said.push([s,x,y]):()=>{},set:(t,k,x)=>{t[k]=x;return true}});
const map=(u,w)=>[u*1280,w*720];m=C.create();m.look(L.concat(R),0);v=m.view(0);
C.drawCorridor(ctx,map,v,[{kind:'vehicle',x:.47,y:.55,w:.06,h:.08}],1);
C.drawBox(ctx,map,{x:0,y:0,w:.02,h:.1},v,1,'Car',1280);C.drawBox(ctx,map,{x:.98,y:.4,w:.02,h:.1},v,1,'Car',1280);
assert(said[0][1]>=30&&said[0][2]>=21,'top left label inside');assert(said[1][1]<=1250,'right label inside');
// 8. wiring
const h=fs.readFileSync(__dirname+'/index.html','utf8'),py=fs.readFileSync(__dirname+'/main.py','utf8');
assert(py.includes('_read("corridor.js")'),'page gets corridor.js');
assert(h.includes('laneLook(m);laneShow={seq:m.seq'),'memory is fed before the newest answer is stored');
assert(h.includes('if(!m.engine||m.lane_error'),'only BaYou lanes, never a failed look');
assert(h.includes('a.rot!==b.rot'),'turning the phone starts a new memory');
const js=fs.readFileSync(__dirname+'/corridor.js','utf8');assert(!/^.*\/\/ .*C\.forEach/m.test(js),'no code hidden in a comment');assert(!/<\/script|fetch\(|localStorage|TreadAI/.test(js),'draws only: no network, storage or Trae');
// the look: thirteen chevrons on a clear road we really see, fewer when a vehicle is close, nothing drawn past it, and only finite numbers
{const draw=(boxes,more)=>{let n=0,k0=0,top=1e9,ghosts=0;const G={addColorStop(){}},side=[];const x=new Proxy({},{get:(o,k)=>k in o?o[k]:k==='createLinearGradient'?()=>G:k==='createRadialGradient'?()=>({addColorStop(){}}):(...a)=>{if(k==='beginPath')k0=0;if(k==='arc')ghosts++;if(k==='moveTo'||k==='lineTo'){a.forEach(q=>assert(Number.isFinite(q),'finite'));top=Math.min(top,a[1]);if(k==='moveTo')k0++}if(k==='fill'&&o.fillStyle===G)n+=k0;if(k==='fill'&&o.fillStyle==='#e8f3fb')side.push(+o.globalAlpha.toFixed(2))}});
C.drawCorridor(x,(u,v)=>[u*1280,v*720],Object.assign({l:.3,r:1.45,vx:.88,vy:.55,k:0,j:0,far:.03,ql:1,qr:1,how:['seen','seen']},more),boxes,1);return {n:n/C.sizes.chevSoftSteps,top,ghosts,side}};
assert.strictEqual(draw([]).n,13,'thirteen chevrons');assert.strictEqual(draw([]).ghosts,C.sizes.ghosts,'and the haze under them');
assert(C.sizes.chevStep*C.sizes.chevN===273,'thirteen fit where eight were');const part=draw([],{see:2.2,blind:0}).ghosts;assert(part>20&&part<C.sizes.ghosts,'the haze ends with the chevrons');const car=draw([{kind:'vehicle',x:.44,y:.6,w:.1,h:.2}]);assert(car.n>=1&&car.n<13,'fewer behind a close car');assert(car.top>.8*720-12,'nothing drawn past the car');
const right=draw([{kind:'vehicle',x:.4,y:.5,w:.2,h:.45}]);assert(right.n===0&&right.ghosts===0,'no chevron painted on a car right in front');
assert(draw([],{see:2.2,blind:0}).n===4,'none past the last paint really seen');assert(draw([],{see:9,blind:.5}).n===0,'none on memory alone');assert(draw([],{see:9,blind:0}).n===13);
const s1=draw([],{how:['inferred','seen'],ql:.62}).side,s2=draw([],{how:['carried','seen'],ql:.8}).side;assert(Math.min(...s1)===.34&&Math.min(...s2)===.55&&Math.max(...s1)===1,'only the unsure side dims: remembered 55, worked out 34')}
// how long it has been blind: a gap between dashes is not, an empty road is, and paint far to the side does not count
{const M=C.create({hold:2,gone:3});for(let i=0;i<20;i++)M.look(L.concat(R),i/10);assert.strictEqual(M.view(1.9).blind,0);assert(M.view(1.9).see>4,'sees well up the road');M.look([],2);M.look([],2.1);assert.strictEqual(M.view(2.1).blind,0,'two empty looks are only a gap');for(let i=22;i<30;i++)M.look([],i/10);const v=M.view(2.9);assert(v.blind>.4&&v.ql>.7,'the memory still holds the lane, but it says it is blind');M.look(L.concat(R),3);assert.strictEqual(M.view(3).blind,0)}
// vehicles: two corners and one light underneath. People: four corners, nothing on the road. Tiny far vehicles: just the light underneath
{const count=b=>{let corners=0,glow=0,n=0;const x=new Proxy({},{get:(o,k)=>k in o?o[k]:k==='measureText'?()=>({width:60}):k==='createRadialGradient'?()=>{glow++;return {addColorStop(){}}}:k==='beginPath'?()=>{n=0}:k==='quadraticCurveTo'?()=>{n++;corners=Math.max(corners,n)}:(...a)=>{if(k==='moveTo'||k==='lineTo')a.forEach(q=>assert(Number.isFinite(q)))}});
C.drawBox(x,map,b,null,1,'',1280);return [corners,glow]};
assert.deepStrictEqual(count({kind:'vehicle',x:.4,y:.5,w:.1,h:.1}),[2,1],'vehicle');assert.deepStrictEqual(count({kind:'person',x:.4,y:.5,w:.04,h:.2}),[4,0],'person');
assert.deepStrictEqual(count({kind:'vehicle',x:.4,y:.5,w:.01,h:.012}),[0,1],'far vehicle');assert.deepStrictEqual(count({kind:'vehicle',unknown:true,x:.4,y:.5,w:.1,h:.1}),[2,1],'unknown object');count({kind:'vehicle',x:.4,y:.5,w:0,h:0})}
// 9. winding road: each side rides its own line all the way up, and stops where the paint stops
{const vy=.6,at=(x1,y)=>.62+(x1-.62)*(y-vy)/(1-vy)-.012*(1/(y-vy)-1/(1-vy)),bendy=x1=>({color:x1<.5?'yellow':'white',points:[...Array(25)].map((_,k)=>{const y=1-k*.0135;return[at(x1,y),y,1]})});
let M=C.create({hold:2,gone:3});for(let i=0;i<20;i++)M.look([bendy(.28),bendy(.76)],i/10);let c=M.view(1.9),worst=0;assert(c.rows,'a real bend');
for(let y=.7;y<1;y+=.02)worst=Math.max(worst,Math.abs(C.X(c,0,y)/A-at(.28,y)),Math.abs(C.X(c,1,y)/A-at(.76,y)));assert(worst<.012,'both sides on the paint up the bend: '+worst);
for(let i=20;i<60;i++)M.look(L.concat(R),i/10);assert(!M.view(5.9).rows,'back to the straight lane on a straight road');
const hp=[...Array(8)].map((_,k)=>{const y=.57+k*.02;return[.5+1.6*(y-VY)/(1-VY),y,1]}).filter(p=>p[0]<.97),hook={color:'white',points:hp.concat([[.985,hp[hp.length-1][1]+.03,1]])};M=C.create({hold:2,gone:3});for(let i=0;i<9;i++)M.look(L.concat(R,[hook]),i/10);const h1=M.view(.8);M=C.create({hold:2,gone:3});for(let i=0;i<9;i++)M.look(L.concat(R),i/10);const h0=M.view(.8);
assert(!h1.rows&&Math.abs(h1.l-h0.l)<.02&&Math.abs(h1.r-h0.r)<.02,'a hooked road edge far to the side does not bend our lane');
assert(!C.sizes.groove,'no dark line between the lights')}
// where a box stands on the road
{const K=require('./corridor.js'),M=K.create({}),ln=(x,c)=>({color:c||'white',points:[[x,1,1],[.5+(x-.5)*.5,.75,1],[.5+(x-.5)*.2,.6,1]]});
 for(let t=0;t<3;t+=.2)M.look([ln(.2),ln(.8),ln(1.4),ln(-.4,'yellow')].map(l=>({...l,points:l.points.filter(p=>p[0]>=0&&p[0]<=1)})),t);
 const c=M.view(2.8,true),by=M.beside(2.8),b=(cx,w,y)=>({x:cx-w/2,y:y-.15,w,h:.15}),f=o=>{const p=K.place(c,o,by);return p&&p.at+(p.side?' '+p.side:'')};assert(c&&c.how.join()==='seen,seen');
 assert.strictEqual(f(b(.5,.2,.75)),'own');assert.strictEqual(f(b(.8,.2,.75)),by.some(k=>Math.abs(k-2)<.35)?'next right':'beside right');assert(/left$/.test(f(b(.2,.2,.75))));assert.strictEqual(f(b(.97,.05,.7)),'far right');
 assert.strictEqual(f(b(.65,.2,.75)),null,'on the line: not said');assert.strictEqual(f(b(.5,.02,c.vy+.03)),null,'too far up the road to tell');
 assert.strictEqual(K.place({...c,blind:1},b(.5,.2,.75),by),null);assert.strictEqual(K.place({...c,how:['carried','inferred']},b(.5,.2,.75),by),null,'on memory alone: not said');assert.strictEqual(K.place(null,b(.5,.2,.75),by),null);
 assert(K.outside(b(.1,.1,.6))&&!K.outside(b(.5,.2,.6))&&!K.outside(b(.1,.1,.99)),'the home base')}
console.log('test_corridor: ok');
