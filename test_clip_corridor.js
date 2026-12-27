// Clip playback uses the live corridor code, stays in the past, and tells Trae what the live view would.
const fs=require('fs'),assert=require('assert'),html=fs.readFileSync(__dirname+'/index.html','utf8');
const TreadCorridor=require('./corridor.js'),window={TreadCorridor};
const clipLanes=eval('('+html.match(/function clipLanes\(d\)\{[\s\S]*?\n\}/)[0]+')');
const side=(x,c)=>({color:c,points:[...Array(9)].map((_,k)=>{const y=1-k*.055;return[.5+(x-.5)*(y-.45)/.55,y,1]})});
const frames=[...Array(40)].map((_,n)=>({boxes:[],lanes:n<20?[side(.2,'yellow'),side(.8,'white')]:[]}));
const d={fps:10,frames,lanes:{engine:'BaYou Light test',error:null,window:[.1,0,.8,1]}};
const a=clipLanes(d);
assert(a.cor[15],'corridor from the clip\'s lanes');
assert(a.cor[30],'carried for a moment when the paint is lost');
const half=clipLanes({...d,frames:frames.slice(0,16)});
assert.deepStrictEqual(half.cor[15],a.cor[15],'a frame never knows what comes later');
const long=clipLanes({...d,frames:frames.concat([...Array(40)].map(()=>({boxes:[],lanes:[]})))});
assert(!long.cor[79],'gone when the paint stays lost');
assert.strictEqual(clipLanes({frames}),null,'older results: boxes as before');
const load=html.slice(html.indexOf('function loadJSON'),html.indexOf('$(\'#fj\').onchange'));
assert(!/lanes:/.test(load.slice(load.indexOf('F=d.frames.map'),load.indexOf('});'))), 'F holds no lanes');
// Trae on a clip: the live rules, on this phone, once through
{const src=html.match(/function clipBoxes\(n\)\{[\s\S]*?\n\}/)[0],B=(x,y,w,h,o)=>({id:'a',k:'vehicle',label:'Vehicle',conf:.9,unk:false,state:'confirmed',x,y,w,h,...o});
 const run=(CL,b)=>Function('window','CL','F','n','return ('+src+')(n)')(window,CL,b,0);
 const full=clipLanes({...d,lanes:{...d.lanes,window:[0,0,1,1]},frames:frames.slice(0,16)}),at=n=>({...full,say:[full.say[n]]});
 const own=run(at(15),[{b:[B(.4,.55,.2,.2)]}])[0];assert.strictEqual(own.lane&&own.lane.at,'own','in our lane');assert.strictEqual(own.kind,'vehicle');
 const cut=run({...at(15),win:[.1,0,.8,1]},[{b:[B(.42,.55,.16,.2)]}])[0];assert.strictEqual(cut.lane&&cut.lane.at,'own','the same car in a picture with black bars');assert.strictEqual(cut.w,.16,'its size stays the size in the whole picture');
 assert(!run(null,[{b:[B(.4,.55,.2,.2)]}])[0].lane,'no lanes: no lane words');assert.strictEqual(run(null,[{b:[B(.4,.55,.2,.2,{state:null})]}])[0].state,'confirmed','older results without a state still count');
 const tick=html.match(/function clipTick\(\)\{[\s\S]*?\n\}/)[0];assert(!/fetch|XMLHttp/.test(tick)&&/liveNarrate\(/.test(tick)&&/CLIP\.done=true/.test(tick)&&/VOICE\.on&&!VOICE\.unlocked/.test(tick));assert(/if\(on\)CLIP\.done=false/.test(html));}
console.log('test_clip_corridor: ok');
