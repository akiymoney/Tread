// Live Trae narration v2: fixed phrases on the phone, no /api/agent for live
// frames. Grid zones by bottom-center, size thresholds with hysteresis,
// zone-occupancy announcements (once, re-arm after 4s empty), priority,
// bad-data silence, source-switch reset, clip-leak guard.
const fs = require('fs'), assert = require('assert');
const html = fs.readFileSync('index.html', 'utf8');
const m = html.match(/\/\/ live-narration-begin[\s\S]*?\/\/ live-narration-end/);
assert(m, 'live narration block present');
var AI = {scene: {x: 1}, recent: [{text: 'old'}], lastSig: 'sig'};
var LIVE = {narr: null, pending: {a: 1}};
var VOICE = {q: [{t: 'turn left', road: false}, {t: 'car ahead', road: true}], busy: true, curRoad: true};
var speechSynthesis = {cancelled: false, cancel() { this.cancelled = true; }};
eval(m[0]);

const car = (cx, by, w = 0.2, id = 'obj_1', label = 'Car', state = 'confirmed') =>
  ({kind: 'vehicle', label, state, id, conf: 0.8, unknown: false, x: cx - w / 2, y: by - 0.2, w, h: 0.2});
const person = (cx, by, h = 0.3, id = 'obj_9', state = 'confirmed') =>
  ({kind: 'person', label: 'Person', state, id, conf: 0.8, unknown: false, x: cx - 0.05, y: by - h, w: 0.1, h});
const say = (st, boxes, now) => liveNarrate(st, boxes, now).map(a => a.text);

for (const [cx, zone] of [[0.16, 'left'], [0.5, 'ahead'], [0.83, 'right']]) {
  for (const by of [0.5, 0.9]) assert.strictEqual(liveZoneRaw(car(cx, by)), zone, `cell ${cx},${by}`);
  assert.strictEqual(liveZoneRaw(car(cx, 0.2)), null, 'top row silent');
}
assert.deepStrictEqual(say(liveNarrState(), [car(0.5, 0.2)], 0), [], 'top-row car silent');
assert.deepStrictEqual(say(liveNarrState(), [car(0.16, 0.9)], 0), ["There's a car on your left."]);
assert.deepStrictEqual(say(liveNarrState(), [car(0.5, 0.9)], 0), ['Watch out for the car ahead.']);
assert.deepStrictEqual(say(liveNarrState(), [car(0.83, 0.9, 0.3, 'o', 'Truck')], 0), ["There's a truck on your right."]);
assert.deepStrictEqual(say(liveNarrState(), [person(0.5, 0.9)], 0), ['Watch out, person ahead.']);
assert.deepStrictEqual(say(liveNarrState(), [person(0.16, 0.9)], 0), ['Person on your left.']);

// area % thresholds (w*h*100, the label value): car >3, truck/bus >5, person >0.5
assert.deepStrictEqual(say(liveNarrState(), [car(0.5, 0.9, 0.15)], 0), [], 'car exactly 3% silent');
assert.strictEqual(say(liveNarrState(), [car(0.5, 0.9, 0.151)], 0).length, 1, 'car 3.02% speaks');
assert.deepStrictEqual(say(liveNarrState(), [car(0.5, 0.9, 0.25, 'o', 'Truck')], 0), [], 'truck exactly 5% silent');
assert.strictEqual(say(liveNarrState(), [car(0.5, 0.9, 0.251, 'o', 'Bus')], 0).length, 1, 'bus 5.02% speaks');
assert.deepStrictEqual(say(liveNarrState(), [person(0.5, 0.9, 0.05)], 0), [], 'person exactly 0.5% silent');
assert.strictEqual(say(liveNarrState(), [person(0.5, 0.9, 0.051)], 0).length, 1, 'person 0.51% speaks');
for (const st of ['detected', 'provisional', null])
  assert.deepStrictEqual(say(liveNarrState(), [car(0.5, 0.9, 0.3, 'o', 'Car', st)], 0), [], st + ' silent');

let st = liveNarrState();
assert.strictEqual(say(st, [car(0.5, 0.9)], 0).length, 1);
assert.deepStrictEqual(say(st, [car(0.5, 0.9)], 1000), [], 'still there, silent');
assert.deepStrictEqual(say(st, [car(0.5, 0.9, 0.2, 'obj_2')], 2000), [], 'new ID, same zone, silent');
assert.deepStrictEqual(say(st, [], 3000), []);
assert.deepStrictEqual(say(st, [car(0.5, 0.9)], 5000), [], 'back before 4s empty, silent');
assert.deepStrictEqual(say(st, [car(0.5, 0.9)], 9000), [], 'still occupied after suppressed return');
assert.deepStrictEqual(say(st, [], 10000), []);
assert.deepStrictEqual(say(st, [car(0.5, 0.9)], 13999), [], '3.999s empty: not yet');
assert.deepStrictEqual(say(st, [], 14000), []);
assert.strictEqual(say(st, [car(0.5, 0.9)], 18000).length, 1, 'announced again after 4s empty');

st = liveNarrState();
assert.deepStrictEqual(say(st, [car(0.32, 0.9)], 0), ["There's a car on your left."]);
assert.deepStrictEqual(say(st, [car(0.35, 0.9)], 1000), [], '2% past line: still left');
assert.deepStrictEqual(say(st, [car(0.32, 0.9)], 2000), [], 'flicker back: silent');
assert.deepStrictEqual(say(st, [car(0.38, 0.9)], 3000), ['Watch out for the car ahead.'], '4%+ past line: ahead');

st = liveNarrState();
assert.strictEqual(say(st, [car(0.5, 0.9, 0.16)], 0).length, 1, 'car 3.2% enters');
assert.deepStrictEqual(say(st, [car(0.5, 0.9, 0.13)], 1000), [], 'car 2.6% (>=2.5 drop): still occupied, silent');
assert.deepStrictEqual(say(st, [car(0.5, 0.9, 0.12)], 2000), [], 'car 2.4% (<2.5): dropped');
assert.deepStrictEqual(say(st, [car(0.5, 0.9, 0.13)], 3000), [], 'car 2.6% cannot re-enter');
st = liveNarrState();
assert.strictEqual(say(st, [car(0.5, 0.9, 0.26, 'o', 'Truck')], 0).length, 1, 'truck 5.2% enters');
assert.deepStrictEqual(say(st, [car(0.5, 0.9, 0.23, 'o', 'Truck')], 1000), [], 'truck 4.6% (>=4.5 drop): still occupied');
assert.deepStrictEqual(say(st, [car(0.5, 0.9, 0.22, 'o', 'Truck')], 2000), [], 'truck 4.4% (<4.5): dropped');
st = liveNarrState();
assert.strictEqual(say(st, [person(0.5, 0.9, 0.06)], 0).length, 1, 'person 0.6% enters');
assert.deepStrictEqual(say(st, [person(0.5, 0.9, 0.045)], 1000), [], 'person 0.45% (>=0.4 drop): still occupied');
assert.deepStrictEqual(say(st, [person(0.5, 0.9, 0.039)], 2000), [], 'person 0.39% (<0.4): dropped');

let fresh = liveNarrate(liveNarrState(),
  [car(0.16, 0.9, 0.2, 'a'), person(0.83, 0.9, 0.3, 'b'), car(0.5, 0.9, 0.2, 'c'), person(0.5, 0.9, 0.3, 'd')], 0);
assert.deepStrictEqual(fresh.map(a => a.kind + '-' + a.zone),
  ['person-ahead', 'vehicle-ahead', 'person-right', 'vehicle-left'], 'priority order');
assert.strictEqual(fresh[0].level, 'caution');

assert.deepStrictEqual(
  say(liveNarrState(), [car(0.16, 0.9, 0.2, 'a'), car(0.83, 0.9, 0.2, 'b')], 0),
  ['Cars on both sides.']);

st = liveNarrState(); const texts = [];
for (let t = 0; t < 3; t++) { texts.push(say(st, [car(0.5, 0.9)], t * 10000)[0]); say(st, [], t * 10000 + 1000); }
assert.strictEqual(new Set(texts).size, 3, 'three wordings rotate: ' + texts);
texts.forEach(x => assert.ok(!/view|frame|third|detect|\d/i.test(x), x));

const base = {on: true, connected: true, error: false, tCapture: 100000};
assert.strictEqual(liveGate(base, 102000), null);
assert.strictEqual(liveGate({...base, on: false}, 102000), 'camera_off');
assert.strictEqual(liveGate({...base, connected: false}, 102000), 'disconnected');
assert.strictEqual(liveGate({...base, error: true}, 102000), 'detection_error');
assert.strictEqual(liveGate(base, 103001), 'stale');
assert.strictEqual(liveGate({...base, tCapture: 0}, 102000), 'stale');

aiSourceReset();
assert.strictEqual(AI.scene, null); assert.deepStrictEqual(AI.recent, []); assert.strictEqual(AI.lastSig, null);
assert.deepStrictEqual(LIVE.narr.occ, {}); assert.strictEqual(LIVE.pending, null);
assert.deepStrictEqual(VOICE.q, [{t: 'turn left', road: false}], 'turn callout survives');
assert.strictEqual(VOICE.busy, false); assert.strictEqual(speechSynthesis.cancelled, true);

const liveFns = html.match(/function liveTrace[\s\S]*?\nfunction aiTick/)[0];
assert.ok(!/fetch|\/api\/agent/.test(liveFns), 'no agent call in live narration');
assert.ok(!/fetch|\/api\/agent/.test(m[0]), 'no agent call in pure live logic');
const tick = html.match(/function aiTick\(\)\{[\s\S]*?\n\}/)[0];
assert.ok(tick.indexOf('if(LIVE.on){liveTick();return}') > -1 && tick.indexOf('if(LIVE.on)') < tick.indexOf('aiSnap(n)'),
  'clip never leaks into live; live branch before clip snapshot');
assert.ok(/fetch\('\/api\/agent'/.test(tick), 'clip narration unchanged');
assert.ok(!/\bF\[|aiSnap|growth\(/.test(m[0]), 'live logic never touches clip frames/growth');
assert.ok(/TreadAI\.liveFrame\(m,detError\)/.test(html), 'ws result bridged to Trae');
assert.ok(html.indexOf('draw();if(detError)') < html.indexOf('TreadAI.liveFrame(m,detError)'), 'bridge after box drawing');
assert.ok(/liveNarrateFrame\(\)/.test(html), 'narration runs on live frame arrival');
assert.ok(/zone:a\.zone/.test(html) && /box_width_percent/.test(html) && /box_height_percent/.test(html) && /box_area_percent/.test(html));
assert.ok(/trae:mySegCtx\.trae/.test(html), 'sidecar carries trae trace');
assert.ok(/expires:Date\.now\(\)\+2000/.test(html), 'ahead may wait up to 2s behind a turn callout');
assert.ok(/voice_busy/.test(html) && /Not watching camera/.test(html));
console.log('test_live_narration: ok');
