// When a phone tells the others that a road is slow, and when it keeps quiet.
const assert=require('assert'),fs=require('fs'),D=require('./drivers.js'),T=require('./traffic.js'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const pts=[],cum=[];for(let i=0;i<=80;i++){pts.push([29.7+i*100/111195,-95.4]);cum.push(i*100)}
const rt={pts,cum,total:8000,dur:640,steps:[{at:0,s:{duration:320}},{at:4000,s:{duration:320}},{at:8000,s:{duration:0}}]};   // 45 km/h all the way
assert(Math.abs(D.should(rt,3000,5000)-160)<1e-6);assert(Math.abs(D.should({...rt,steps:[]},0,1000)-80)<1e-6);
assert.strictEqual(D.verdict(987,79,79,0),0);assert.strictEqual(D.verdict(987,150,79,60),null,'two red lights are not traffic');assert(D.verdict(987,300,79,40)>3);
assert.strictEqual(D.verdict(987,500,79,300),null,'a stop for gas');assert(D.verdict(987,500,32,300)>7,'on a motorway that is a jam');assert(D.verdict(987,80,32,0)>.7);
// drive: speed(at) in m/s, one look a second
const drive=(speed,o={},x={})=>{const m={},out=[];let a=o.from||0,t=0;while(a<(o.to||8000)){const s=speed(a,t);a+=s;t++;const g=D.step(m,Object.assign({rt,along:Math.min(a,8000),live:true,way:'car',acc:5},x,typeof x.f==='function'?x.f(a,t):{}),t*1000);if(g)out.push(Object.assign({a},g));if(t>9000)break}return out};
assert.deepStrictEqual(drive(()=>12.5),[],'all is well: nothing leaves the phone');
let g=drive(a=>a>2900&&a<5000?2.5:12.5);assert(g.length>=2&&g.every(x=>x.late>=2&&x.line.length===9),JSON.stringify(g.map(x=>[x.a,x.late])));
assert(!JSON.stringify(g).match(/id|phone|time|dest/),'where and how late, nothing else');
assert.deepStrictEqual(drive(a=>a<900?2:12.5),[],'never near the start');assert.deepStrictEqual(drive(a=>a>7300?2:12.5),[],'never near the end');
for(const x of [{way:'bike'},{live:false},{off:true},{arrived:true},{acc:80}])assert.deepStrictEqual(drive(()=>2.5,{},x),[],JSON.stringify(x));
const J=[{what:'one',at:3000,end:4000}];g=drive(()=>12.5,{},{jams:J});assert(g.length>=1&&g.every(x=>x.late===0),'it flows again, said where somebody was stuck');
assert.deepStrictEqual(D.tiles(rt,0),['29.7,-95.4']);const far={pts:[[48.12,11.52],[48.95,11.52]],cum:[0,92292]};assert.strictEqual(D.tiles(far,0).length,9);assert.deepStrictEqual(D.tiles({pts:[[-33.91,18.41],[-33.90,18.42]],cum:[0,1400]},0)[0],'-34.0,18.4');
// what another phone makes of it
const L=D.cut(rt,3000,3987),W=[{what:'drivers',line:L,min:4,n:2},{what:'drivers',line:D.cut(rt,3987,4974),min:3,n:2}];
let S=T.sort(rt,W);assert.strictEqual(S.length,1);assert(Math.abs(S[0].min-7)<.01,'a kilometer after the other adds up');assert(Math.abs(T.late(S,0)-7)<.01);
S=T.sort(rt,[{what:'one',line:L,min:4,n:1}]);assert.strictEqual(T.late(S,0),0,'one driver alone does not move the arrival time');assert.strictEqual(T.sort(rt,[{what:'one',line:L,min:1,n:1}]).length,0);
assert.strictEqual(T.say(S[0],3000,'en','2 miles'),'A driver was slowed down, 2 miles ahead, by about 4 minutes.');assert.strictEqual(T.brief(S[0],3000,'1.9 mi'),'A driver was slowed, 4 min · in 1.9 mi');
for(const l of['en','de','fr','es','zh'])for(const w of['drivers','one']){const t=T.say({what:w,min:5},3000,l,'X');assert(t&&!/[{}]|undefined/.test(t)&&t.includes('X'),l+w)}
const s=r('drivers.js');assert(s.includes("if(got&&yes==='yes')")&&r('main.py').includes('_read("drivers.js")')&&r('mapui.js').includes('id="nvtell"'),'only after a yes, and it can be taken back');
console.log('drivers: ok');
