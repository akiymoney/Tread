const fs=require('fs'),assert=require('assert');
const s=fs.readFileSync('index.html','utf8');
const m=s.match(/function autoRotation\(vw,vh\)\{[^}]+\}/);
assert(m,'autoRotation found');
let grav=null,autoRot=0,navigator={userAgent:''};
eval(m[0]);
function run(g,ua){grav=g;navigator.userAgent=ua;return autoRotation(720,1280)}
assert.strictEqual(run({x:9,y:0},'Android'),270);
assert.strictEqual(run({x:-9,y:0},'iPhone'),270);
assert.strictEqual(run({x:-9,y:0},'Android'),90);
assert.strictEqual(run({x:9,y:0},'iPhone'),90);
console.log('test_rotation: ok (real index.html code)');
