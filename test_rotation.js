const assert=require('assert');
function autoRotation(grav,vw,vh,ios){var physLand=Math.abs(grav.x)>Math.abs(grav.y)*1.4,physPort=Math.abs(grav.y)>Math.abs(grav.x)*1.4;if(!physLand&&!physPort)return 0;if(physLand===(vw>vh))return 0;return (ios?grav.x<0:grav.x>0)?270:90}
// top-left: Android x>0, iOS x<0, both 270 (portrait stream)
assert.strictEqual(autoRotation({x:9,y:0},720,1280,false),270);
assert.strictEqual(autoRotation({x:-9,y:0},720,1280,true),270);
// top-right opposite
assert.strictEqual(autoRotation({x:-9,y:0},720,1280,false),90);
assert.strictEqual(autoRotation({x:9,y:0},720,1280,true),90);
// matching orientation no rotation
assert.strictEqual(autoRotation({x:0,y:9},720,1280,false),0);
assert.strictEqual(autoRotation({x:9,y:0},1280,720,false),0);
console.log('test_rotation: ok');
