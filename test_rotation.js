const fs=require('fs'),assert=require('assert');
const s=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('mapui.css','utf8');
// One up (TREAD_ONE_UP_SPEC): extract the real held()/upFor() from index.html.
const mh=s.match(/function held\(x,y\)\{[\s\S]*?return d\}/);
const mu=s.match(/function upFor\(dd,a\)\{[^}]+\}/);
assert(mh&&mu,'held/upFor found in index.html');
let d=0,ios=false;
eval(mh[0]);eval(mu[0]);
// Gravity vectors (Android signs) for each held orientation.
const vec={0:[0,9.8],90:[9.8,0],180:[0,-9.8],270:[-9.8,0]};
// All 16 combinations of d and a, Android and iOS signs.
for(const dd of[0,90,180,270])for(const a of[0,90,180,270]){
  ios=false;d=0;assert.strictEqual(held(...vec[dd]),dd,'android d='+dd);
  ios=true;d=0;assert.strictEqual(held(-vec[dd][0],-vec[dd][1]),dd,'ios d='+dd);
  assert.strictEqual(upFor(dd,a),(dd-a+360)%360,'U d='+dd+' a='+a);
}
// Browser already turned the page: U=0, nothing turns twice.
for(const dd of[0,90,180,270])assert.strictEqual(upFor(dd,dd),0);
// Flat or in between (no axis beats the other by 1.4x): keep the last d.
ios=false;d=90;
assert.strictEqual(held(0,0),90,'flat keeps last');
assert.strictEqual(held(1,1),90,'diagonal keeps last');
assert.strictEqual(held(7,6),90,'ratio under 1.4 keeps last');
assert.strictEqual(held(0,9.8),0,'clear axis changes d');
d=270;assert.strictEqual(held(6,7),270,'ratio under 1.4 keeps last (270)');
// Detector frame rotates (360-U), manual still adds; video never rotates.
assert(s.includes('autoRot=(360-U)%360;var r=rot=(autoRot+manualRot)%360'),'detector rotate (360-U)+manual');
assert(!s.includes('autoRotation'),'old autoRotation replaced');
assert(s.includes("v.style.transform=''"),'video transform cleared, never rotated');
assert(!/#nvmap[^{]*\{[^}]*transform/.test(css),'map canvas never CSS-rotated');
// Map: bearing -U, labels text-rotate U.
assert(s.includes('map._gl.setBearing(-U)'),'map setBearing(-U)');
assert(s.includes("setLayoutProperty(id,'text-rotate',U)"),'labels text-rotate U');
// One place, both views, no camera needed; redraw on change.
assert(s.includes("document.dispatchEvent(new CustomEvent('tread:up'"),'up change dispatched');
assert(s.includes("document.addEventListener('tread:up',applyUpMap)"),'map listens');
assert(s.includes("document.addEventListener('tread:up',function(){draw()})"),'live redraws at once');
// U=0 identical: every One-Up CSS rule is scoped to data-up 90/180/270 or
// :not([data-up="0"]); no unscoped rule uses --up.
const oneUp=css.slice(css.indexOf('ONE UP'));
for(const line of oneUp.split('\n')){
  if(!line.includes('--up')&&!/rotate\((90|180|270)deg\)/.test(line))continue;
  assert(/data-up/.test(line),'unscoped One-Up rule would change U=0: '+line);
}
console.log('test_rotation: ok (one up, 16 combos, ios signs, flat keeps last)');
