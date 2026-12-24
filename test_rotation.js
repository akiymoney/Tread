const fs=require('fs'),assert=require('assert');
const s=fs.readFileSync('index.html','utf8');
const m=s.match(/function autoRotation\(vw,vh\)\{[^}]+\}/);
assert(m,'autoRotation found');
let grav=null,autoRot=0,navigator={userAgent:'Android'};
let window={innerWidth:390,innerHeight:844,matchMedia:q=>({matches:window.innerWidth>window.innerHeight})};
let screen={orientation:{angle:0}};window.screen=screen;
eval(m[0]);
// portrait screen + portrait stream: no rotation
assert.strictEqual(autoRotation(720,1280),0);
// landscape screen (angle 90) + portrait stream: rotate 270 to match screen
window.innerWidth=844;window.innerHeight=390;screen.orientation.angle=90;
assert.strictEqual(autoRotation(720,1280),270);
// landscape other way (angle 270) + portrait stream: rotate 90
screen.orientation.angle=270;
assert.strictEqual(autoRotation(720,1280),90);
// landscape screen + landscape stream: no rotation
assert.strictEqual(autoRotation(1280,720),0);
// portrait screen + landscape stream, angle absent: gravity fallback sign
window.innerWidth=390;window.innerHeight=844;screen.orientation.angle=0;grav={x:9,y:0};
assert.strictEqual(autoRotation(1280,720),270);
grav={x:-9,y:0};
assert.strictEqual(autoRotation(1280,720),90);
// full-screen stage both orientations, contain fill
const css=fs.readFileSync('mapui.css','utf8');
assert(css.includes('#nvstage.road{position:fixed;inset:0;width:100dvw;height:100dvh'),'road stage full-screen');
assert(css.includes('@media(orientation:landscape)')&&css.includes('@media(orientation:portrait)'),'both orientations');
assert(s.includes("matchMedia('(orientation: landscape)')"),'screen orientation used');
assert(s.includes('orientationchange'),'orientationchange handled');
console.log('test_rotation: ok (screen orientation, real index.html code)');
