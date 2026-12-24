// ?debug=1 landscape readout: formatter behavior + wiring, no side effects.
const fs=require('fs'),assert=require('assert');
const s=fs.readFileSync('index.html','utf8');
const m=s.match(/ function debugReadoutText\(o\)\{[\s\S]*?\}\n var debugReadout/);
assert(m,'debugReadoutText present');
const fmt=eval('('+m[0].replace(/\n var debugReadout$/,'').trim().replace(/^function debugReadoutText/,'function')+')');
assert.strictEqual(fmt({vw:1280,vh:720,sw:800,sh:450,angle:90,held:90,up:0,autoRot:0,manualRot:90,sentW:640,sentH:360}),
 'video 1280×720\nstage 800×450\nscreen.angle 90°\nheld 90°  U 0°\ndetector auto 0° manual 90°\nsent 640×360');
assert(fmt({}).includes('video —×—'),'missing values shown as —, not invented');
// Only with ?debug=1; inside #driver so it stays readable when sheet turns.
assert(s.includes("new URLSearchParams(location.search).get('debug')==='1'"),'gated on ?debug=1');
assert(s.includes("(document.getElementById('driver')||document.body).appendChild(debugReadout)"),'readout in #driver sheet');
assert(s.includes('pointer-events:none'),'readout never blocks taps');
assert(s.includes('sentW=cap.width;sentH=cap.height;'),'sent frame size recorded at capture');
// Diagnosis only: video display / overlay untouched by this change.
assert(s.includes("v.style.transform=''"),'video still never rotated');
console.log('test_debug_readout: ok');
