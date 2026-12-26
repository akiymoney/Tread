// Trae speech gate: detected/provisional excluded, confirmed + legacy pass.
// Extracts real aiRel from index.html.
const fs=require('fs');const html=fs.readFileSync('index.html','utf8');
const m=html.match(/function aiRel\(o\)\{[^}]+\}/);if(!m)throw new Error('aiRel not found');
const aiRel=eval('('+m[0].replace('function aiRel','function')+')');
const assert=require('assert');
assert.strictEqual(aiRel({k:'vehicle',state:'detected'}),false);
assert.strictEqual(aiRel({k:'vehicle',state:'provisional'}),false);
assert.strictEqual(aiRel({k:'person',state:'detected'}),false);
assert.strictEqual(aiRel({k:'vehicle',state:'confirmed'}),true);
assert.strictEqual(aiRel({k:'vehicle',state:null}),true); // legacy/simulated
assert.ok(!aiRel({k:'obj',state:'confirmed'}));
// Overlay: live draw loop must not filter by state
assert.ok(html.includes('fol.boxes():f.boxes||[]')&&html.includes('bx.forEach(function(b){'),'overlay draws all boxes');
assert.ok(!/f\.boxes[^\n]*state/.test(html),'overlay not state-gated');
console.log('test_speech_gate: ok');
