// Live Trae narration: fixed phrases on the phone, no /api/agent for live
// frames. Grid zones by bottom-center, size thresholds with hysteresis,
// zone-occupancy announcements (once, re-arm after 3s empty), grouping
// counts, very-close tier escalation, sentence-shape variety, priority,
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
const say = (st, boxes, now) => {   // models liveNarrateFrame: highest priority speaks, the rest are skipped
  const fresh = liveNarrate(st, boxes, now);
  if (fresh.length) liveMarkSpoken(st, fresh[0]);
  return fresh.map(a => a.text);
};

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
assert.deepStrictEqual(say(st, [car(0.5, 0.9)], 5000), [], 'back before 3s empty, silent');
assert.deepStrictEqual(say(st, [car(0.5, 0.9)], 9000), [], 'still occupied after suppressed return');
assert.deepStrictEqual(say(st, [], 10000), []);
assert.deepStrictEqual(say(st, [car(0.5, 0.9)], 12999), [], '2.999s empty: not yet');
assert.deepStrictEqual(say(st, [], 14000), []);
assert.strictEqual(say(st, [car(0.5, 0.9)], 17000).length, 1, 'announced again after 3s empty');

st = liveNarrState();
assert.deepStrictEqual(say(st, [car(0.32, 0.9)], 0), ["There's a car on your left."]);
assert.deepStrictEqual(say(st, [car(0.35, 0.9)], 1000), [], '2% past line: still left');
assert.deepStrictEqual(say(st, [car(0.32, 0.9)], 2000), [], 'flicker back: silent');
assert.deepStrictEqual(say(st, [car(0.38, 0.9)], 3000), ['Car up ahead, stay alert.'], '4%+ past line: ahead, next shape');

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

// --- grouping: count confirmed above threshold per zone-kind; count change alone is silent
st = liveNarrState();
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.2, 'a'), car(0.2, 0.9, 0.2, 'b')], 0),
  ['Two cars on your left.'], 'two cars grouped');
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.2, 'a'), car(0.2, 0.9, 0.2, 'b'), car(0.12, 0.9, 0.2, 'c')], 1000),
  [], 'count 2->3 alone silent');
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.2, 'a')], 2000), [], 'count drop alone silent');
assert.deepStrictEqual(say(liveNarrState(),
  [car(0.16, 0.9, 0.2, 'a'), car(0.2, 0.9, 0.3, 'b', 'Truck'), car(0.12, 0.9, 0.3, 'c', 'Bus')], 0),
  ['Three vehicles on your left.'], 'mixed car/truck/bus are vehicles');
assert.deepStrictEqual(say(liveNarrState(),
  [car(0.16, 0.9, 0.2, 'a'), car(0.2, 0.9, 0.2, 'b'), car(0.12, 0.9, 0.2, 'c'), car(0.24, 0.9, 0.2, 'd')], 0),
  ['Several cars on your left.'], 'four or more is several');
assert.deepStrictEqual(say(liveNarrState(), [person(0.5, 0.9, 0.1, 'a'), person(0.56, 0.9, 0.1, 'b')], 0),
  ['Two people ahead.'], 'people grouped separately');
fresh = liveNarrate(liveNarrState(), [car(0.5, 0.9, 0.2, 'a'), person(0.56, 0.9, 0.1, 'b')], 0);
assert.deepStrictEqual(fresh.map(a => a.kind + ':' + a.count), ['person:1', 'vehicle:1'],
  'person and vehicle in one zone count separately');
assert.strictEqual(liveNarrate(liveNarrState(),
  [car(0.16, 0.9, 0.2, 'a'), car(0.2, 0.9, 0.2, 'b', 'Car', 'detected')], 0)[0].count, 1,
  'unconfirmed not counted');

// --- very-close tier: area person >3, car >13, truck/bus >21 (h=0.2 => area = w*20)
assert.deepStrictEqual(say(liveNarrState(), [car(0.5, 0.9, 0.65)], 0),
  ['Watch out for the car ahead.'], 'car exactly 13% is normal tier');
assert.deepStrictEqual(say(liveNarrState(), [car(0.5, 0.9, 0.66)], 0),
  ['Watch out, that car ahead is very close.'], 'car 13.2% very close');
assert.deepStrictEqual(say(liveNarrState(), [car(0.16, 0.9, 1.05, 'o', 'Truck')], 0),
  ["There's a truck on your left."], 'truck exactly 21% normal');
assert.deepStrictEqual(say(liveNarrState(), [car(0.16, 0.9, 1.06, 'o', 'Truck')], 0),
  ['That truck on your left is very close.'], 'truck 21.2% very close');
assert.deepStrictEqual(say(liveNarrState(), [person(0.5, 0.9, 0.3)], 0),
  ['Watch out, person ahead.'], 'person exactly 3% normal');
assert.deepStrictEqual(say(liveNarrState(), [person(0.5, 0.9, 0.31)], 0),
  ['Watch out, that person ahead is very close.'], 'person 3.1% very close');

st = liveNarrState();   // escalation inside an already-announced zone, once
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.2, 'a')], 0), ["There's a car on your left."]);
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.7, 'a')], 1000),
  ['Careful, car very close on your left.'], 'very-close escalation speaks');
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.7, 'a')], 2000), [], 'very close said once');
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.56, 'a')], 3000), [],
  'car 11.2% (>=11 drop): still very close, silent');
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.54, 'a')], 4000), [],
  'car 10.8% (<11): very-close tier dropped, zone still occupied');
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.6, 'a')], 5000), [],
  'car 12% cannot re-enter very close');
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.7, 'a')], 6000), [],
  'back very close before 3s without: silent');
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.2, 'a')], 7000), [], 'very close gone at 7s');
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.7, 'a')], 9999), [], '2.999s without very close: not yet');
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.2, 'a')], 11000), []);
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.7, 'a')], 14000),
  ['Very close on your left, a car.'], 'very close re-armed after 3s without (shape 2)');
st = liveNarrState();   // person / truck drop hysteresis
assert.strictEqual(say(st, [person(0.5, 0.9, 0.31, 'p')], 0).length, 1);
assert.deepStrictEqual(say(st, [person(0.5, 0.9, 0.26, 'p')], 1000), [], 'person 2.6% stays very close');
assert.deepStrictEqual(say(st, [person(0.5, 0.9, 0.24, 'p')], 2000), [], 'person 2.4% drops very close');
assert.deepStrictEqual(say(st, [person(0.5, 0.9, 0.28, 'p')], 3000), [], 'person 2.8% cannot re-enter');
st = liveNarrState();
assert.strictEqual(say(st, [car(0.83, 0.9, 1.06, 't', 'Truck')], 0).length, 1);
assert.deepStrictEqual(say(st, [car(0.83, 0.9, 0.91, 't', 'Truck')], 1000), [], 'truck 18.2% stays very close');
assert.deepStrictEqual(say(st, [car(0.83, 0.9, 0.89, 't', 'Truck')], 2000), [], 'truck 17.8% drops very close');

// group with one very close: largest named, others not called far
fresh = liveNarrate(liveNarrState(),
  [car(0.16, 0.9, 0.2, 'a'), car(0.2, 0.9, 0.2, 'b'), car(0.12, 0.9, 1.06, 'c', 'Truck')], 0);
assert.deepStrictEqual(fresh.map(a => a.text),
  ['Three vehicles on your left, especially that truck, very close.']);
assert.strictEqual(fresh[0].tier, 'very_close'); assert.strictEqual(fresh[0].count, 3);
assert.strictEqual(fresh[0].label, 'truck');
// several very close: largest named
fresh = liveNarrate(liveNarrState(),
  [car(0.16, 0.9, 0.7, 'a'), car(0.2, 0.9, 1.1, 'b', 'Truck')], 0);
assert.deepStrictEqual(fresh.map(a => a.text),
  ['Two vehicles on your left, especially that truck, very close.']);

// priority: very close ahead > very close sides > person ahead > vehicle ahead > sides
fresh = liveNarrate(liveNarrState(), [
  car(0.16, 0.9, 0.2, 'a'),                 // vehicle left normal
  person(0.5, 0.9, 0.1, 'b'),               // person ahead normal
  car(0.83, 0.9, 0.7, 'c'),                 // vehicle right very close
  car(0.5, 0.9, 0.7, 'd'),                  // vehicle ahead very close
  person(0.16, 0.9, 0.1, 'e')], 0);         // person left normal
assert.deepStrictEqual(fresh.map(a => a.tier + ':' + a.kind + '-' + a.zone),
  ['very_close:vehicle-ahead', 'very_close:vehicle-right', 'normal:person-ahead',
   'normal:person-left', 'normal:vehicle-left'], 'very-close priority order');
assert.deepStrictEqual(fresh.map(a => a.shape), [0, 0, 0, 0, 0], 'shapes provisional at generation; only the spoken one advances');

// --- variety: >=3 shapes per type, never same shape twice in a row across zones/types
const phraseCases = [
  [{type: 'single', zone: 'left', kind: 'vehicle', label: 'car', count: 1, nouns: {car: 1}},
   ["There's a car on your left.", 'Heads up, car to your left.', 'On your left, a car.']],
  [{type: 'single', zone: 'ahead', kind: 'vehicle', label: 'car', count: 1, nouns: {car: 1}},
   ['Watch out for the car ahead.', 'Car up ahead, stay alert.', 'Eyes on that car in front.']],
  [{type: 'single', zone: 'right', kind: 'person', label: 'person', count: 1, nouns: {person: 1}},
   ['Person on your right.', 'Heads up, person to your right.', 'On your right, a person.']],
  [{type: 'group', zone: 'left', kind: 'vehicle', label: 'car', count: 3, nouns: {car: 1}},
   ['Three cars on your left.', 'Pay attention to the three cars to your left.', 'On your left, three cars.']],
  [{type: 'group', zone: 'ahead', kind: 'vehicle', label: 'car', count: 3, nouns: {car: 1}},
   ['Three cars ahead.', 'Watch the three cars in front.', 'Up ahead, three cars.']],
  [{type: 'very_close', zone: 'left', kind: 'vehicle', label: 'truck', vcLabel: 'truck', count: 1, nouns: {truck: 1}},
   ['That truck on your left is very close.', 'Careful, truck very close on your left.', 'Very close on your left, a truck.']],
  [{type: 'very_close', zone: 'ahead', kind: 'vehicle', label: 'truck', vcLabel: 'truck', count: 1, nouns: {truck: 1}},
   ['Watch out, that truck ahead is very close.', 'Very close truck in front.', "Careful, you're right up on that truck."]],
  [{type: 'group_very_close', zone: 'left', kind: 'vehicle', label: 'truck', vcLabel: 'truck', count: 3, nouns: {car: 1, truck: 1}},
   ['Three vehicles on your left, especially that truck, very close.',
    'Watch your left: three vehicles, and the truck is very close.',
    'That truck on your left is very close, with two more vehicles there.']],
  [{type: 'group_very_close', zone: 'ahead', kind: 'person', label: 'person', vcLabel: 'person', count: 2, nouns: {person: 1}},
   ['Two people ahead, especially that person, very close.',
    'Watch ahead: two people, and the person is very close.',
    'That person ahead is very close, with one more person there.']],
  [{type: 'both', zone: 'both', kind: 'vehicle', label: 'cars', groupLabel: 'cars', count: 2, nouns: {car: 1}},
   ['Cars on both sides.', "You've got cars left and right.", 'Watch both sides, cars there.']],
  [{type: 'both_very_close', zone: 'both', kind: 'person', label: 'people', groupLabel: 'people', count: 2, nouns: {person: 1}},
   ['People very close on both sides.', 'Careful, people very close left and right.', 'Very close on both sides, people.']],
];
for (const [a, expected] of phraseCases) {
  a.groupLabel = a.groupLabel || liveGroupLabel(a);
  assert.deepStrictEqual([0, 1, 2].map(sh => livePhrase(a, sh)), expected, a.type + '/' + a.zone);
  expected.forEach(x => assert.ok(!/view|frame|third|detect|\d/i.test(x), x));
}
st = liveNarrState(); const shapes = [];
for (let t = 0; t < 6; t++) {   // alternate zones; shape must still never repeat
  const a = liveNarrate(st, [car(t % 2 ? 0.83 : 0.16, 0.9, 0.2, 'x' + t)], t * 10000);
  liveMarkSpoken(st, a[0]);   // actually spoken
  shapes.push(a[0].shape); say(st, [], t * 10000 + 1000);
}
assert.deepStrictEqual(shapes, [0, 1, 2, 0, 1, 2], 'shape cycle across zones');
assert.deepStrictEqual(
  say(liveNarrState(), [car(0.16, 0.9, 0.7, 'a'), car(0.83, 0.9, 0.7, 'b')], 0),
  ['Cars very close on both sides.'], 'very close both sides, one sentence');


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
assert.ok(/tier:a\.tier\|\|'normal'/.test(html) && /count:a\.count\|\|1/.test(html), 'sidecar trace logs tier and count');
assert.ok(/trae:mySegCtx\.trae/.test(html), 'sidecar carries trae trace');
assert.ok(/expires:Date\.now\(\)\+2000/.test(html), 'ahead may wait up to 2s behind a turn callout');
assert.ok(/voice_busy/.test(html) && /Not watching camera/.test(html));

// --- voice: very close cuts ordinary road speech, never a turn callout
const traces = [], spokenTexts = [];
var window = {TreadLive: {traceSink: () => e => traces.push(e)}};
var TreadLive = window.TreadLive;   // browser: window.TreadLive is the global
var aiAdd = () => {};
var vSay = t => spokenTexts.push(t);
var vNext = () => { vNext.called = (vNext.called || 0) + 1; };
eval(html.match(/function liveTrace[\s\S]*?(?=\nfunction liveNarrateFrame)/)[0]);
const ann = (zone, tier, rank) => ({text: tier + ' ' + zone, level: 'caution', zone, tier, rank,
  kind: 'vehicle', label: 'car', count: 2, box: {w: 0.7, h: 0.2}});
function voiceSetup(busy, curRoad, q) {
  VOICE.ok = true; VOICE.on = true; VOICE.busy = busy; VOICE.curRoad = curRoad; VOICE.curRank = null; VOICE.q = q;
  LIVE.on = true; LIVE.connected = true; LIVE.error = false; LIVE.gen = 1;
  LIVE.tCapture = Date.now(); LIVE.pending = null;
  traces.length = 0; spokenTexts.length = 0; speechSynthesis.cancelled = false; vNext.called = 0;
}
voiceSetup(true, true, [{t: 'old road', road: true}]);   // road speech speaking+queued
liveSpeak(ann('left', 'very_close', 1), 123);
assert.strictEqual(speechSynthesis.cancelled, true, 'very close cuts road speech');
assert.deepStrictEqual(spokenTexts, ['very_close left']);
assert.deepStrictEqual(VOICE.q, [], 'queued road speech dropped');
assert.strictEqual(traces[0].spoken, true);
assert.strictEqual(traces[0].tier, 'very_close'); assert.strictEqual(traces[0].count, 2);

voiceSetup(true, false, []);   // turn callout speaking
liveSpeak(ann('left', 'very_close', 1), 123);
assert.strictEqual(speechSynthesis.cancelled, false, 'turn callout never cut');
assert.deepStrictEqual(spokenTexts, [], 'very close waits behind turn');
assert.ok(LIVE.pending && LIVE.pending.expires - Date.now() <= 2000, 'waits up to 2s');
VOICE.busy = false; LIVE.tCapture = Date.now(); liveTick();   // turn finished
assert.deepStrictEqual(spokenTexts, ['very_close left'], 'spoken after turn callout');
assert.strictEqual(LIVE.pending, null);

voiceSetup(true, false, []);   // pending expires behind a long turn
liveSpeak(ann('right', 'very_close', 1), 123);
LIVE.pending.expires = Date.now() - 1; LIVE.tCapture = Date.now(); liveTick();
assert.deepStrictEqual(spokenTexts, [], 'expired very close not spoken late');
assert.strictEqual(traces[traces.length - 1].discarded_reason, 'voice_busy');

voiceSetup(true, true, [{t: 'turn left', road: false}]);   // road speaking, turn queued
liveSpeak(ann('ahead', 'very_close', 0), 123);
assert.strictEqual(speechSynthesis.cancelled, true, 'road speech cut so turn can start');
assert.strictEqual(vNext.called, 1, 'turn callout started');
assert.deepStrictEqual(VOICE.q, [{t: 'turn left', road: false}], 'turn kept, very close pending');
assert.ok(LIVE.pending, 'very close waits behind queued turn');

voiceSetup(true, false, []);   // very close supersedes a pending ordinary ahead
liveSpeak(ann('ahead', 'normal', 3), 100);
assert.ok(LIVE.pending && LIVE.pending.a.tier === 'normal');
liveSpeak(ann('left', 'very_close', 1), 101);
assert.strictEqual(LIVE.pending.a.tier, 'very_close', 'very close takes the pending slot');
assert.ok(traces.some(e => e.discarded_reason === 'superseded_by_very_close'));

voiceSetup(true, false, []);   // ordinary side still dropped while busy
liveSpeak(ann('left', 'normal', 5), 123);
assert.strictEqual(LIVE.pending, null);
assert.strictEqual(traces[0].discarded_reason, 'voice_busy');
assert.strictEqual(traces[0].tier, 'normal'); assert.strictEqual(traces[0].count, 2);

// --- bug 1: very close cuts playing road speech only if higher priority (lower rank)
assert.ok(/rank:o\.rank==null\?null:o\.rank/.test(html), 'voice entry keeps its rank');
assert.ok(/VOICE\.curRank=_e\.rank==null\?null:_e\.rank/.test(html), 'playing sentence rank kept');
voiceSetup(true, true, []); VOICE.curRank = 0;   // very-close ahead playing
liveSpeak(ann('left', 'very_close', 1), 123);   // very-close side is lower priority
assert.strictEqual(speechSynthesis.cancelled, false, 'lower-priority very close does not cut');
assert.deepStrictEqual(spokenTexts, [], 'lower-priority very close waits');
assert.ok(LIVE.pending && LIVE.pending.expires - Date.now() <= 2000, 'waits up to 2s');
VOICE.busy = false; VOICE.curRoad = false; VOICE.curRank = null; LIVE.tCapture = Date.now(); liveTick();
assert.deepStrictEqual(spokenTexts, ['very_close left'], 'spoken after higher-priority sentence finishes');

voiceSetup(true, true, []); VOICE.curRank = 1;   // equal priority playing
liveSpeak(ann('right', 'very_close', 1), 123);
assert.strictEqual(speechSynthesis.cancelled, false, 'equal-priority very close does not cut');
assert.deepStrictEqual(spokenTexts, []);
assert.ok(LIVE.pending, 'equal-priority very close waits');

voiceSetup(true, true, []); VOICE.curRank = 1;   // very-close side playing
liveSpeak(ann('ahead', 'very_close', 0), 123);  // very-close ahead is higher priority
assert.strictEqual(speechSynthesis.cancelled, true, 'higher-priority very close cuts');
assert.deepStrictEqual(spokenTexts, ['very_close ahead']);

voiceSetup(true, true, []); VOICE.curRank = null;   // road speech with no rank is lowest
liveSpeak(ann('left', 'very_close', 1), 123);
assert.strictEqual(speechSynthesis.cancelled, true, 'very close cuts no-rank road speech');
assert.deepStrictEqual(spokenTexts, ['very_close left']);

voiceSetup(true, true, [{t: 'turn left', road: false}]); VOICE.curRank = 0;   // VC ahead playing, turn queued
liveSpeak(ann('left', 'very_close', 1), 123);
assert.strictEqual(speechSynthesis.cancelled, false, 'lower very close does not cut even to start a turn');
assert.deepStrictEqual(VOICE.q, [{t: 'turn left', road: false}], 'turn callout stays queued');
assert.ok(LIVE.pending, 'lower very close waits behind playing sentence and turn');

// --- bug 2: shape advances only when a sentence is actually spoken
st = liveNarrState();   // lower-priority announcement is skipped, must not use a shape
fresh = liveNarrate(st, [person(0.5, 0.9, 0.1, 'p'), car(0.16, 0.9, 0.2, 'c')], 0);
assert.strictEqual(fresh.length, 2);
voiceSetup(false, false, []); LIVE.narr = st;
liveSpeak(fresh[0], 0);   // person ahead speaks; vehicle left is lower_priority, never spoken
assert.deepStrictEqual(spokenTexts, ['Watch out, person ahead.']);
assert.strictEqual(st.shape, 1, 'only the spoken sentence advanced the shape');
say(st, [], 1000);
assert.deepStrictEqual(say(st, [car(0.83, 0.9, 0.2, 'd')], 10000),
  ['Heads up, car to your right.'], 'next spoken sentence uses shape 1, skipped one consumed nothing');

st = liveNarrState();   // dropped (voice busy) sentence must not use a shape
fresh = liveNarrate(st, [car(0.16, 0.9, 0.2, 'c')], 0);
voiceSetup(true, false, []); LIVE.narr = st;   // turn callout playing; ordinary side drops
liveSpeak(fresh[0], 0);
assert.deepStrictEqual(spokenTexts, []);
assert.strictEqual(st.shape, 0, 'dropped sentence did not advance the shape');
say(st, [], 1000);
assert.deepStrictEqual(say(st, [car(0.83, 0.9, 0.2, 'd')], 10000),
  ["There's a car on your right."], 'next spoken sentence still shape 0');

st = liveNarrState();   // expired pending sentence must not use a shape
fresh = liveNarrate(st, [car(0.5, 0.9, 0.7, 'c')], 0);   // very close ahead
voiceSetup(true, false, []); LIVE.narr = st;   // turn callout playing; very close waits
liveSpeak(fresh[0], 0);
assert.ok(LIVE.pending, 'very close pending behind turn');
LIVE.pending.expires = Date.now() - 1; LIVE.tCapture = Date.now(); liveTick();
assert.deepStrictEqual(spokenTexts, [], 'expired sentence not spoken');
assert.strictEqual(st.shape, 0, 'expired sentence did not advance the shape');

st = liveNarrState();   // waited sentence advances shape when finally spoken, never repeats
fresh = liveNarrate(st, [car(0.16, 0.9, 0.7, 'a')], 0);   // very close left, waits behind turn
voiceSetup(true, false, []); LIVE.narr = st;
liveSpeak(fresh[0], 0);
assert.ok(LIVE.pending);
const aheadVc = liveNarrate(st, [car(0.5, 0.9, 0.7, 'b')], 1000)[0];   // very close ahead
VOICE.busy = true; VOICE.curRoad = true; VOICE.curRank = 5; VOICE.q = [];   // ordinary road speech playing
liveSpeak(aheadVc, 1000);   // higher priority cuts and speaks first
assert.deepStrictEqual(spokenTexts, ['Watch out, that car ahead is very close.']);
VOICE.busy = false; VOICE.curRoad = false; VOICE.curRank = null; LIVE.tCapture = Date.now(); liveTick();
assert.deepStrictEqual(spokenTexts,
  ['Watch out, that car ahead is very close.', 'Careful, car very close on your left.'],
  'waited sentence spoken next with a different shape, never the same twice in a row');
assert.strictEqual(st.shape, 2, 'both spoken sentences advanced the shape once each');

console.log('test_live_narration: ok');
