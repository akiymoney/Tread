// The sponsor's card: who is on it, until when, and never while driving.
const assert=require('assert'),fs=require('fs'),S=require('./sponsor.js'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const A={name:'A',link:'https://a.example',logos:['x','y'],until:'2027-01-31'};
assert.strictEqual(S.running([A],'2027-01-31').length,1,'its last day counts');assert.strictEqual(S.running([A],'2027-02-01').length,0,'then it is gone');
assert.strictEqual(S.running([{name:'B',link:'javascript:alert(1)'},{name:'C',link:'http://c.example'},{link:'https://d.example'},null],'2027-01-01').length,0,'https and a name, or not at all');
assert.deepStrictEqual(S.slides([A,{name:'B'}]).map(s=>s.name+s.logo),['Ax','Ay','B']);
const q=o=>S.quiet(Object.assign({road:false,busy:false,trip:false,arrived:false,now:1e6,moved:-1e12},o));
assert(q({}));assert(!q({road:true}),'not on the camera');assert(!q({busy:true}));assert(!q({moved:1e6-54000}),'not in a moving car');assert(q({moved:1e6-55000}));
const s=r('sponsor.js');assert(s.includes("'Sponsored'")&&s.includes('noopener noreferrer sponsored'));assert(!/fetch\(|sendBeacon|speak|innerHTML/.test(s),'silent, and nothing leaves the phone');
assert(/body\[data-route\]\.sponsored #m-nav \.nvsum\{translate:0 -60px\}/.test(r('mapui.css')),'the trip card makes room: 55 and 5');assert(r('main.py').includes('_read("sponsor.js")'));
const h=r('index.html'),c=r('mapui.css');
assert(h.includes('Turn your phone sideways for lane and vehicle detection.')&&h.includes('Please keep your eyes on the road.')&&!h.includes('Turn the phone sideways for lanes'),'one note, not on the recording');
assert(h.includes("$('#nvtg').innerHTML=road?PIN:CAMERA"),'back to the map: the marker itself');assert(/#nvtg svg\[viewBox="0 0 34 55"\]\{width:21px;height:34px/.test(c));
console.log('sponsor: ok');
