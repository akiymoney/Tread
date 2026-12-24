// Live Trae narration: confirmed-only live snapshots, no growth, bad-data and
// late-reply gates, source-switch reset, and the clip-leak guard in aiTick.
const fs = require('fs'), assert = require('assert');
const html = fs.readFileSync('index.html', 'utf8');
const m = html.match(/\/\/ live-narration-begin[\s\S]*?\/\/ live-narration-end/);
assert(m, 'live narration block present');
// stubs for aiSourceReset
var AI = {scene: {x: 1}, recent: [{text: 'old'}], lastSig: 'sig'};
var VOICE = {q: [{t: 'turn left', road: false}, {t: 'car ahead', road: true}], busy: true, curRoad: true};
var speechSynthesis = {cancelled: false, cancel() { this.cancelled = true; }};
eval(m[0]);

const box = (kind, label, state, id) => ({kind, label, state, id, conf: 0.8, unknown: false, x: 0.4, y: 0.5, w: 0.2, h: 0.1});
const frame = {boxes: [
  box('vehicle', 'Car', 'confirmed', 'obj_1'),
  box('person', 'Person', 'confirmed', 'obj_2'),
  box('vehicle', 'Truck', 'detected', 'obj_3'),
  box('person', 'Person', 'provisional', 'obj_4'),
  box('vehicle', 'Bus', null, 'obj_5'),
]};
const snap = liveSnap(frame, 7, 12.34, null);
assert.strictEqual(snap.clip.source, 'live');
assert.strictEqual(snap.clip.playing, true);
assert.strictEqual(snap.clip.seconds, 12.3);
assert.deepStrictEqual(snap.objects.map(o => o.id).sort(), ['obj_1', 'obj_2'], 'confirmed only');
assert.strictEqual(snap.objects_total, 5);
snap.objects.forEach(o => assert.deepStrictEqual(o.growth, {trend: 'unavailable'}, 'never growth'));
assert.ok(!/getting|closer|time_to_contact/.test(JSON.stringify(snap)));

// Gates: stale / disconnected / error / throttle / inflight send nothing.
const base = {on: true, connected: true, error: false, tCapture: 100000, inflight: false, failUntil: 0, lastSend: 0};
assert.strictEqual(liveGate(base, 102000), null);
assert.strictEqual(liveGate({...base, on: false}, 102000), 'camera_off');
assert.strictEqual(liveGate({...base, connected: false}, 102000), 'disconnected');
assert.strictEqual(liveGate({...base, error: true}, 102000), 'detection_error');
assert.strictEqual(liveGate(base, 103001), 'stale');
assert.strictEqual(liveGate({...base, tCapture: 0}, 102000), 'stale');
assert.strictEqual(liveGate({...base, inflight: true}, 102000), 'inflight');
assert.strictEqual(liveGate({...base, tCapture: 104000, lastSend: 100000}, 105000), 'throttle', 'min 8s between requests');
assert.strictEqual(liveGate({...base, tCapture: 107000, lastSend: 100000}, 108000), null);

// Late replies and replies after camera stop/restart are not spoken.
assert.strictEqual(liveReplyOk(1000, 3, 3, true, 5000), true);
assert.strictEqual(liveReplyOk(1000, 3, 3, true, 9001), false, 'snapshot over 8s old');
assert.strictEqual(liveReplyOk(1000, 3, 3, false, 5000), false, 'camera stopped');
assert.strictEqual(liveReplyOk(1000, 3, 4, true, 5000), false, 'camera restarted');

// Source switch: scene/recent/sig reset, queued road speech dropped, turns kept.
aiSourceReset();
assert.strictEqual(AI.scene, null); assert.deepStrictEqual(AI.recent, []); assert.strictEqual(AI.lastSig, null);
assert.deepStrictEqual(VOICE.q, [{t: 'turn left', road: false}], 'turn callout survives');
assert.strictEqual(VOICE.busy, false); assert.strictEqual(speechSynthesis.cancelled, true, 'speaking road narration cut');

// Clip leak: aiTick routes to live before any clip snapshot; liveSnap reads only the live frame.
const tick = html.match(/function aiTick\(\)\{[\s\S]*?\n\}/)[0];
assert.ok(tick.indexOf('if(LIVE.on){liveTick();return}') > -1 && tick.indexOf('if(LIVE.on)') < tick.indexOf('aiSnap(n)'), 'live branch before clip snapshot');
assert.ok(!/\bF\[|aiSnap|growth\(/.test(m[0]), 'live snapshot never touches clip frames/growth');
assert.ok(/TreadAI\.liveFrame\(m,detError\)/.test(html), 'ws result bridged to Trae');
assert.ok(html.indexOf('draw();if(detError)') < html.indexOf('TreadAI.liveFrame(m,detError)'), 'bridge after box drawing');
assert.ok(/trae:mySegCtx\.trae/.test(html), 'sidecar carries trae trace');
assert.ok(/voice_busy/.test(html) && /Not watching camera/.test(html));
console.log('test_live_narration: ok');
