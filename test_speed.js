// The speed sign: the posted limit in black, the driver's own speed in red above it, never a guess.
const assert=require('assert'),fs=require('fs'),S=require('./speed.js'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8'),us=(mph,limit)=>S.face({speed:mph==null?null:mph/2.236936,limit,unit:'mph',us:true});
const rt={limits:{unit:'mph',us:true,at:[[0,30],[500,0],[900,60]]}};
assert.deepStrictEqual([0,499,500,899,900,99999].map(m=>S.limit(rt,m)),[30,30,0,0,60,60]);assert.strictEqual(S.limit({},5),0);assert.strictEqual(S.limit(null,5),0);
let f=us(52,60);assert(f.n===60&&!f.over&&f.top==='SPEED LIMIT'&&f.ring==='us');f=us(60,60);assert(f.n===60&&!f.over,'at the limit is not above it');
f=us(61,60);assert(f.n===61&&f.over&&f.top==='YOUR SPEED'&&f.say==='Your speed 61 mph, the limit is 60');f=us(59.6,60);assert(!f.over);assert(us(null,60).n===60,'no GPS: the limit stays');
f=S.face({speed:20,limit:0,unit:'mph'});assert(f.n===45&&!f.over&&f.low==='mph'&&!f.ring);assert.strictEqual(S.face({speed:null,limit:0,unit:'mph'}),null);
f=S.face({speed:30,limit:100,unit:'km/h',us:false});assert(f.n===108&&f.over&&f.ring==='eu'&&f.low==='km/h'&&!f.top);
const j=r('speed.js');assert(!/fetch\(|localStorage|TreadAI/.test(j),'nothing sent, kept or said');assert(r('main.py').includes('_read("speed.js")')&&r('index.html').includes('limits:r.limits&&{'));
const F=[0,1,2,3,5,8,13,21,34,55,89];for(const l of r('mapui.css').split('\n').filter(l=>l.startsWith('#nvlimit')))for(const m of l.replace('bottom:68px','').matchAll(/(\d+)px/g))assert(F.includes(+m[1]),l+': '+m[0]);
const t=r('x/speedtest.html');assert(t.includes('<!--EYES-->')&&!/<script[^>]+src=/.test(t)&&t.includes('type="file"')&&(t.match(/fetch\(/g)||[]).length===1,'a chosen model file is timed here and sent nowhere');
console.log('speed: ok');
