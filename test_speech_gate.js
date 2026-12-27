// The overlay draws every box, whatever its state. What Trae says about them is tested in test_live_narration.js.
const fs=require('fs');const html=fs.readFileSync('index.html','utf8');
const assert=require('assert');
// Overlay: live draw loop must not filter by state
assert.ok(html.includes('fol.boxes():f.boxes||[]')&&html.includes('bx.forEach(function(b){'),'overlay draws all boxes');
assert.ok(!/f\.boxes[^\n]*state/.test(html),'overlay not state-gated');
console.log('test_speech_gate: ok');
