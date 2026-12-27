// Live Trae narration: fixed phrases on the phone, no server for live or for test clips
// frames. Grid zones by bottom-center, size thresholds with hysteresis,
// zone-occupancy announcements (once, re-arm after 3s empty), grouping
// counts, very-close tier escalation, sentence-shape variety, priority,
// bad-data silence, source-switch reset, clip-leak guard.
const fs = require('fs'), assert = require('assert');
const html = fs.readFileSync('index.html', 'utf8');
const m = html.match(/\/\/ live-narration-begin[\s\S]*?\/\/ live-narration-end/);
assert(m, 'live narration block present');
var AI = {st: '', warn: null};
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
assert.deepStrictEqual(say(liveNarrState(), [car(0.5, 0.9)], 0), ['Car up ahead, stay alert.'], '4%: first step, calm');
assert.deepStrictEqual(say(liveNarrState(), [car(0.5, 0.9, 0.3)], 0), ['Watch out for the car ahead.'], '6%: second step');
assert.deepStrictEqual(say(liveNarrState(), [car(0.83, 0.9, 0.3, 'o', 'Truck')], 0), ['Heads up, truck to your right.'], '6% to the side: heads up');
assert.deepStrictEqual(say(liveNarrState(), [person(0.5, 0.9)], 0), ['Watch out, person ahead.']);
assert.deepStrictEqual(say(liveNarrState(), [person(0.16, 0.9)], 0), ['Person on your left.']);

// area % thresholds (w*h*100, the label value): one vehicle row by kind,
// not label -- Vehicle/Car/Truck/Bus near >3, person >0.5 unchanged
for (const label of ['Vehicle', 'Car', 'Truck', 'Bus']) {
  assert.deepStrictEqual(say(liveNarrState(), [car(0.5, 0.9, 0.15, 'o', label)], 0), [], label + ' exactly 3.0% silent (far, box only)');
  assert.strictEqual(say(liveNarrState(), [car(0.5, 0.9, 0.155, 'o', label)], 0).length, 1, label + ' 3.1% speaks');
}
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
assert.deepStrictEqual(say(st, [car(0.38, 0.9)], 3000), ['Eyes on that car in front.'], '4%+ past line: ahead, the other calm sentence');

st = liveNarrState();
assert.strictEqual(say(st, [car(0.5, 0.9, 0.155)], 0).length, 1, 'vehicle 3.1% enters');
assert.deepStrictEqual(say(st, [car(0.5, 0.9, 0.15)], 1000), [], 'vehicle 3.0% holds, silent');
assert.strictEqual(liveQualifies(car(0.5, 0.9, 0.15), true), true, 'holds at exactly 3.0');
assert.strictEqual(liveQualifies(car(0.5, 0.9, 0.145), true), false, 'lets go at 2.9');
assert.deepStrictEqual(say(st, [car(0.5, 0.9, 0.145)], 2000), [], 'vehicle 2.9%: dropped');
assert.deepStrictEqual(say(st, [car(0.5, 0.9, 0.13)], 3000), [], 'vehicle 2.6% cannot re-enter');
st = liveNarrState();   // wobble 2.2-3.4 speaks once
assert.deepStrictEqual([0.11, 0.17, 0.11, 0.17, 0.11, 0.17].map((w, i) =>
  say(st, [car(0.5, 0.9, w)], i * 1000).length), [0, 1, 0, 0, 0, 0], 'wobble speaks once');
st = liveNarrState();
assert.strictEqual(say(st, [car(0.5, 0.9, 0.155, 'o', 'Truck')], 0).length, 1, 'truck 3.1% enters (vehicle row)');
assert.deepStrictEqual(say(st, [car(0.5, 0.9, 0.1, 'o', 'Truck')], 1000), [], 'truck 2.0% holds');
assert.deepStrictEqual(say(st, [car(0.5, 0.9, 0.095, 'o', 'Truck')], 2000), [], 'truck 1.9%: dropped');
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
assert.strictEqual(new Set(texts).size, 2, 'the two calm wordings take turns: ' + texts); assert.notStrictEqual(texts[1], texts[0]); assert.notStrictEqual(texts[2], texts[1]);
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
  ['Pay attention to the three vehicles to your left.'], 'mixed car/truck/bus are vehicles');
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

// --- very-close tier: vehicle >8 same for every label, person >3
// unchanged (h=0.2 => area = w*20)
for (const label of ['Vehicle', 'Car', 'Truck', 'Bus']) {
  const at8 = liveNarrate(liveNarrState(), [car(0.5, 0.9, 0.4, 'o', label)], 0);
  assert.strictEqual(at8.length, 1, label + ' 8.0% speaks');
  assert.strictEqual(at8[0].tier, 'normal', label + ' exactly 8.0% is not very close');
  const at81 = liveNarrate(liveNarrState(), [car(0.5, 0.9, 0.405, 'o', label)], 0);
  assert.strictEqual(at81[0].tier, 'very_close', label + ' 8.1% very close');
}
assert.strictEqual(liveVeryClose(car(0.5, 0.9, 0.25), true), true, 'very close holds at exactly 5.0');
assert.strictEqual(liveVeryClose(car(0.5, 0.9, 0.245), true), false, 'very close lets go at 4.9');
assert.deepStrictEqual(say(liveNarrState(), [person(0.5, 0.9, 0.3)], 0),
  ['Watch out, person ahead.'], 'person exactly 3% normal');
assert.deepStrictEqual(say(liveNarrState(), [person(0.5, 0.9, 0.31)], 0),
  ['Watch out, that person ahead is very close.'], 'person 3.1% very close');

// live steps must match significance.py (the replay copy)
{
  const py = fs.readFileSync('significance.py', 'utf8').match(/\nSTEPS = \(([\d., ]+)\)/)[1].split(',').map(Number);
  assert.deepStrictEqual(LIVE_STEPS, py, 'LIVE_STEPS == STEPS'); assert.deepStrictEqual(LIVE_STEPS, [3, 5, 8]);
  assert.deepStrictEqual([LIVE_AREA.vehicle, LIVE_HEADS_AREA.vehicle, LIVE_VC_AREA.vehicle], [[3, 3], [5, 3], [8, 5]], 'each step lets go one lower, the first at its own size');
  assert.deepStrictEqual([LIVE_AREA.person, LIVE_VC_AREA.person], [[0.5, 0.4], [3, 2.5]], 'people keep their own sizes');
}
// in order of intensity. One vehicle growing in our own lane: three sentences, each stronger. To the side: heads-up is not said twice
{
  const grow = (x, lane) => { const st = liveNarrState(); return [0.14, 0.16, 0.2, 0.26, 0.3, 0.41, 0.5].map((w, i) => { const f = liveNarrate(st, [{...car(x, 0.9, w, 'a', 'Vehicle'), lane}], i * 1000); if (f.length) liveMarkSpoken(st, f[0]); return f.length ? f[0].step + ' ' + f[0].text : ''; }).filter(Boolean); };
  assert.deepStrictEqual(grow(0.5, {at: 'own', side: null}), ['1 Vehicle in your lane.', '2 Eyes up, vehicle in your lane.', '3 That vehicle in your lane is very close.'], 'own lane');
  assert.deepStrictEqual(grow(0.83, {at: 'next', side: 'right'}).map(t => t[0]), ['1', '3'], 'to the side');
  const st = liveNarrState(), n = [0.16, 0.26, 0.2, 0.26, 0.2, 0.26].filter((w, i) => { const f = liveNarrate(st, [car(0.5, 0.9, w, 'a', 'Vehicle')], i * 1000); if (f.length) liveMarkSpoken(st, f[0]); return f.length; }).length;
  assert.strictEqual(n, 2, 'a size wobbling around 5 says it once');
}
// same recording as test_significance.py: areas 3.0, 3.1, 8.0, 8.1, 5.0,
// 4.9, 2.0, 1.9 ahead, one frame a second -- first step at frame 1,
// second at frame 2, very close at frame 3, nothing else, in both engines
st = liveNarrState();
assert.deepStrictEqual([0.15, 0.155, 0.4, 0.405, 0.25, 0.245, 0.1, 0.095].map((w, i) => {
  const fresh = liveNarrate(st, [car(0.5, 0.9, w, 'a', 'Vehicle')], i * 1000);
  if (fresh.length) liveMarkSpoken(st, fresh[0]);
  return fresh.map(a => a.tier);
}), [[], ['normal'], ['normal'], ['very_close'], [], [], [], []], 'same recording as significance.py');

st = liveNarrState();   // escalation inside an already-announced zone, once
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.2, 'a')], 0), ["There's a car on your left."]);
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.45, 'a')], 1000),
  ['Careful, car very close on your left.'], 'very-close escalation speaks (9%)');
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.45, 'a')], 2000), [], 'very close said once');
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.26, 'a')], 3000), [],
  'car 5.2% (>=5 drop): still very close, silent');
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.24, 'a')], 4000), [],
  'car 4.8% (<5): very-close tier dropped, zone still occupied');
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.3, 'a')], 5000), [],
  'car 6% cannot re-enter very close');
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.45, 'a')], 6000), [],
  'back very close before 3s without: silent');
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.2, 'a')], 7000), [], 'very close gone at 7s');
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.45, 'a')], 9999), [], '2.999s without very close: not yet');
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.2, 'a')], 11000), []);
assert.deepStrictEqual(say(st, [car(0.16, 0.9, 0.45, 'a')], 14000),
  ['Very close on your left, a car.'], 'very close re-armed after 3s without (shape 2)');
st = liveNarrState();   // person / truck drop hysteresis
assert.strictEqual(say(st, [person(0.5, 0.9, 0.31, 'p')], 0).length, 1);
assert.deepStrictEqual(say(st, [person(0.5, 0.9, 0.26, 'p')], 1000), [], 'person 2.6% stays very close');
assert.deepStrictEqual(say(st, [person(0.5, 0.9, 0.24, 'p')], 2000), [], 'person 2.4% drops very close');
assert.deepStrictEqual(say(st, [person(0.5, 0.9, 0.28, 'p')], 3000), [], 'person 2.8% cannot re-enter');
st = liveNarrState();
assert.strictEqual(say(st, [car(0.83, 0.9, 0.405, 't', 'Truck')], 0).length, 1);
assert.deepStrictEqual(say(st, [car(0.83, 0.9, 0.25, 't', 'Truck')], 1000), [], 'truck 5.0% stays very close');
assert.deepStrictEqual(say(st, [car(0.83, 0.9, 0.245, 't', 'Truck')], 2000), [], 'truck 4.9% drops very close');
assert.deepStrictEqual(say(st, [car(0.83, 0.9, 0.3, 't', 'Truck')], 3000), [], 'truck 6% cannot re-enter very close');

// group with one very close: largest named, others not called far
fresh = liveNarrate(liveNarrState(),
  [car(0.16, 0.9, 0.2, 'a'), car(0.2, 0.9, 0.2, 'b'), car(0.12, 0.9, 0.5, 'c', 'Truck')], 0);
assert.deepStrictEqual(fresh.map(a => a.text),
  ['Three vehicles on your left, especially that truck, very close.']);
assert.strictEqual(fresh[0].tier, 'very_close'); assert.strictEqual(fresh[0].count, 3);
assert.strictEqual(fresh[0].label, 'truck');
// several very close: largest named
fresh = liveNarrate(liveNarrState(),
  [car(0.16, 0.9, 0.45, 'a'), car(0.2, 0.9, 0.55, 'b', 'Truck')], 0);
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
assert.deepStrictEqual(shapes, [0, 2, 0, 2, 0, 2], 'calm shapes take turns across zones');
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
assert.deepStrictEqual(LIVE.narr.occ, {}); assert.strictEqual(LIVE.pending, null);
assert.deepStrictEqual(VOICE.q, [{t: 'turn left', road: false}], 'turn callout survives');
assert.strictEqual(VOICE.busy, false); assert.strictEqual(speechSynthesis.cancelled, true);

const liveFns = html.match(/function liveTrace[\s\S]*?\nfunction aiTick/)[0];
assert.ok(!/fetch|\/api\/agent/.test(liveFns), 'no agent call in live narration');
assert.ok(!/fetch|\/api\/agent/.test(m[0]), 'no agent call in pure live logic');
const tick = html.match(/function aiTick\(\)\{[\s\S]*?\n\}/)[0];
assert.ok(tick.indexOf('if(LIVE.on){liveTick();return}') > -1 && tick.indexOf('if(LIVE.on)') < tick.indexOf('clipTick()'),
  'clip never leaks into live; live branch before the clip');
assert.ok(!/\/api\/(agent|journey)/.test(html), 'the old narrator and its trip memory are gone');
assert.ok(!/\bF\[|aiSnap|growth\(/.test(m[0]), 'live logic never touches clip frames/growth');
assert.ok(/TreadAI\.liveFrame\(detError\?forTrae:lanePlaces\(forTrae\),detError\)/.test(html)&&/var forTrae=myWs\.local\?ev\.slow:m;/.test(html), 'ws result bridged to Trae');
assert.ok(html.indexOf('draw();if(detError)') < html.indexOf('TreadAI.liveFrame(detError?forTrae'), 'bridge after box drawing');
assert.ok(/liveNarrateFrame\(\)/.test(html), 'narration runs on live frame arrival');
assert.ok(/zone:a\.zone/.test(html) && /box_width_percent/.test(html) && /box_height_percent/.test(html) && /box_area_percent/.test(html));
assert.ok(/tier:a\.tier\|\|'normal'/.test(html) && /count:a\.count\|\|1/.test(html), 'sidecar trace logs tier and count');
assert.ok(/trae:mySegCtx\.trae/.test(html), 'sidecar carries trae trace');
assert.ok(/expires:Math\.max\(Date\.now\(\)\+2000/.test(html), 'ahead may wait up to 2s behind a turn callout');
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

voiceSetup(false, false, []);   // the breath between two sentences
VOICE.free = Date.now() + 1500; liveSpeak(ann('left', 'normal', 3), 123);
assert.deepStrictEqual(spokenTexts, [], 'an ordinary line waits its turn');
liveSpeak(ann('ahead', 'very_close', 0), 123);
assert.deepStrictEqual(spokenTexts, ['very_close ahead'], 'a very close warning never waits');
VOICE.free = 0;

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
  ['On your right, a car.'], 'the calm sentence whose turn it is');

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


// --- personality: light tag after about 1 in 5 ordinary side vehicle warnings, spoken only
st = liveNarrState(); const sideTexts = [];
for (let t = 0; t < 10; t++) {   // alternate sides; each warning actually spoken via say()
  sideTexts.push(say(st, [car(t % 2 ? 0.83 : 0.16, 0.9, 0.2, 'j' + t)], t * 10000)[0]);
  say(st, [], t * 10000 + 1000);
}
const tagged = sideTexts.map((x, i) => LIVE_TAGS.some(tag => x.endsWith(' ' + tag)) ? i : -1).filter(i => i >= 0);
assert.deepStrictEqual(tagged, [4, 9], 'tag on the 5th and 10th side vehicle warnings only: ' + sideTexts);
const tagsUsed = tagged.map(i => LIVE_TAGS.find(tag => sideTexts[i].endsWith(tag)));
assert.notStrictEqual(tagsUsed[0], tagsUsed[1], 'never the same tag twice in a row');
assert.ok(LIVE_TAGS.length >= 3, 'several tags');
LIVE_TAGS.forEach(tag => assert.ok(!/speed|fast|slow|lane|safe|clear|moving|passing/i.test(tag), 'tag claims nothing: ' + tag));
assert.strictEqual(liveJokeEligible({kind: 'vehicle', tier: 'normal', zone: 'left'}), true);
assert.strictEqual(liveJokeEligible({kind: 'vehicle', tier: 'normal', zone: 'both'}), true);
assert.strictEqual(liveJokeEligible({kind: 'person', tier: 'normal', zone: 'left'}), false, 'no jokes about people');
assert.strictEqual(liveJokeEligible({kind: 'vehicle', tier: 'normal', zone: 'ahead'}), false, 'no jokes ahead');
assert.strictEqual(liveJokeEligible({kind: 'vehicle', tier: 'very_close', zone: 'left'}), false, 'no jokes very close');
st = liveNarrState();   // people/ahead/very-close warnings do not advance the 1-in-5 count
for (let t = 0; t < 4; t++) { say(st, [car(0.16, 0.9, 0.2, 's' + t)], t * 10000); say(st, [], t * 10000 + 1000); }
say(st, [person(0.16, 0.9, 0.1, 'pp')], 40000); say(st, [], 41000);
say(st, [car(0.5, 0.9, 0.2, 'aa')], 50000); say(st, [], 51000);
const vcText = say(st, [car(0.83, 0.9, 0.7, 'vv')], 60000)[0]; say(st, [], 61000);
assert.ok(!LIVE_TAGS.some(tag => vcText.endsWith(tag)), 'very close warning untagged');
const fifth = say(st, [car(0.16, 0.9, 0.2, 's4')], 70000)[0];
assert.ok(LIVE_TAGS.some(tag => fifth.endsWith(' ' + tag)), '5th eligible side warning tagged: ' + fifth);
assert.ok(livePhrase({type: 'very_close', zone: 'ahead', kind: 'vehicle', label: 'truck', vcLabel: 'truck', count: 1, nouns: {truck: 1}}, 2)
  === "Careful, you're right up on that truck.", 'kept wording');

// --- quiet drive line: 3 healthy quiet minutes, confirmed seen, moving, voice free, 10-min cap
const qOpts = (over) => Object.assign({warned: false, confirmed: true, moving: true, voiceFree: true}, over || {});
function quietRun(st, from, to, step, over) {   // healthy frames every step ms; returns announcements
  const out = [];
  for (let t = from; t <= to; t += step) { const a = liveQuietFrame(st, t, qOpts(over)); if (a) out.push([t, a]); }
  return out;
}
st = liveNarrState();
assert.deepStrictEqual(quietRun(st, 0, 179000, 1000), [], 'silent before 3 minutes');
let qOut = quietRun(st, 180000, 180000, 1000);
assert.strictEqual(qOut.length, 1, 'quiet line at 3 minutes');
assert.strictEqual(qOut[0][1].text, 'Smooth, quiet drive so far. No crazy traffic. Good job.');
assert.strictEqual(qOut[0][1].rank, 9, 'lowest priority');
assert.deepStrictEqual(quietRun(st, 181000, 779000, 1000), [], 'at most once every 10 minutes');
qOut = quietRun(st, 780000, 780000, 1000);
assert.strictEqual(qOut.length, 1, 'again after 10 minutes');
assert.notStrictEqual(qOut[0][1].text, 'Smooth, quiet drive so far. No crazy traffic. Good job.', 'wording varies');
assert.ok(!/\bsafe\b|\bclear\b|all good/i.test(qOut[0][1].text), 'never safe/clear/all good');
st = liveNarrState();   // no confirmed detection in the window: blocked/dark camera is not quiet
assert.deepStrictEqual(quietRun(st, 0, 300000, 1000, {confirmed: false}), [], 'no confirmed detection, no quiet line');
assert.strictEqual(quietRun(st, 301000, 301000, 1000, {confirmed: true}).length, 1, 'one confirmed detection unlocks it');
st = liveNarrState();   // not moving / voice busy: held, not consumed
quietRun(st, 0, 180000, 1000, {moving: false});
assert.deepStrictEqual(quietRun(st, 181000, 181000, 1000, {moving: false}), [], 'parked: silent');
assert.deepStrictEqual(quietRun(st, 182000, 182000, 1000, {voiceFree: false}), [], 'voice busy: silent');
assert.strictEqual(quietRun(st, 183000, 183000, 1000).length, 1, 'speaks once moving with a free voice');
st = liveNarrState();   // a road warning resets the 3 minutes
quietRun(st, 0, 170000, 1000);
liveQuietFrame(st, 171000, qOpts({warned: true}));
assert.deepStrictEqual(quietRun(st, 172000, 350000, 1000), [], 'warning restarted the clock');
assert.strictEqual(quietRun(st, 351000, 351000, 1000).length, 1, '3 minutes after the warning');
st = liveNarrState();   // bad data resets; a frame gap over 3s is not one healthy stretch
quietRun(st, 0, 170000, 1000);
liveQuietReset(st);
assert.deepStrictEqual(quietRun(st, 171000, 350000, 1000), [], 'bad data restarted the clock');
assert.strictEqual(quietRun(st, 351000, 351000, 1000).length, 1);
st = liveNarrState();
quietRun(st, 0, 170000, 1000);
assert.deepStrictEqual(quietRun(st, 174000, 353000, 1000), [], 'gap over 3s restarted the clock');
assert.strictEqual(quietRun(st, 354000, 354000, 1000).length, 1);
st = liveNarrState();   // a car staying in a warning zone resets the clock every frame, announced or not
const quietFrame = (st, boxes, t, over) => {   // models liveNarrateFrame: narrate, then the quiet check
  const fresh = liveNarrate(st, boxes, t);
  return liveQuietFrame(st, t, qOpts(Object.assign({warned: !!fresh.length}, over || {})));
};
const quietWith = (st, boxes, from, to, over) => {
  const out = [];
  for (let t = from; t <= to; t += 1000) { const a = quietFrame(st, boxes, t, over); if (a) out.push(t); }
  return out;
};
assert.deepStrictEqual(quietWith(st, [car(0.5, 0.9)], 0, 240000), [],
  'car ahead for over 3 minutes: no quiet line');
assert.deepStrictEqual(quietWith(st, [], 241000, 419000), [], 'still silent until 3 minutes after it leaves');
assert.deepStrictEqual(quietWith(st, [], 420000, 420000), [420000], 'quiet line 3 minutes after the zone empties');
st = liveNarrState();   // smaller and top-row objects do not reset the clock
assert.deepStrictEqual(quietWith(st, [car(0.5, 0.9, 0.1)], 0, 179000), [], 'small car ahead: silent before 3 minutes');
assert.deepStrictEqual(quietWith(st, [car(0.5, 0.9, 0.1)], 180000, 180000), [180000],
  'small car ahead does not block the quiet line');
st = liveNarrState();
assert.deepStrictEqual(quietWith(st, [car(0.5, 0.2)], 0, 179000), [], 'top-row car: silent before 3 minutes');
assert.deepStrictEqual(quietWith(st, [car(0.5, 0.2)], 180000, 180000), [180000],
  'top-row car does not block the quiet line');
st = liveNarrState();   // a quiet line waiting on a busy voice is not spoken once a warning zone fills
quietWith(st, [], 0, 179000);
assert.strictEqual(quietFrame(st, [], 180000, {voiceFree: false}), null, 'quiet line held by busy voice');
assert.deepStrictEqual(quietWith(st, [car(0.5, 0.9)], 181000, 240000), [],
  'waiting quiet line not spoken while the car stays ahead');
assert.deepStrictEqual(quietWith(st, [], 241000, 419000), [], 'nor right after it leaves');
assert.deepStrictEqual(quietWith(st, [], 420000, 420000), [420000], 'only after 3 empty minutes');
assert.ok(/liveQuietReset\(LIVE\.narr\)/.test(html), 'bad data resets the quiet clock in the app');
assert.ok(/voiceFree:VOICE\.ok&&VOICE\.on&&!VOICE\.busy&&!VOICE\.q\.length&&!\(VOICE\.free>Date\.now\(\)\)&&!VOICE\.chat&&!LIVE\.pending/.test(html),
  'quiet line only into a free voice');
assert.ok(/moving:liveMoving\(\)/.test(html) && /g\.speed\|\|0\)>1/.test(html), 'quiet line needs GPS movement');

// --- trip announcement: heading, arrival, distance to go; nothing else; wordings vary
assert.ok(!/Route ready/.test(html), 'no Route ready');
const tripBlock = html.match(/\/\/ trip-announcement-begin[\s\S]*?\/\/ trip-announcement-end/);
assert.ok(tripBlock, 'trip announcement block present');
assert.ok(!/fmtDur/.test(tripBlock[0]), 'duration dropped from the announcement');
var ROUTE = {dest: 'Houston', left: {sec: 3600, m: 16093, live: true}};
var IMP = true;
var fmtDist = (m, imp) => imp ? (m / 1609.344).toFixed(1) + ' mi' : Math.round(m / 1000) + ' km';
var etaText = (sec, sp) => sp ? 'at 4:05 PM' : '4:05 PM';
eval(tripBlock[0]);
let trip = tripLine();
assert.ok(/^(Heading to|We're headed to|On our way to) Houston\. /.test(trip), 'heading first: ' + trip);
assert.ok(/(You will arrive|Arrival|We should get there) at 4:05 PM\. /.test(trip), 'arrival second: ' + trip);
assert.ok(/(10\.0 mi to go|10\.0 mi left to go|That's 10\.0 mi to go)\.$/.test(trip), 'distance last: ' + trip);
assert.ok(!/min|hr|Route ready|If you left now/.test(trip), 'only the three facts: ' + trip);
const tripParts = [];
for (let i = 0; i < 12; i++) tripParts.push(tripLine().split('. ').map(x => x.replace(/\.$/, '')));
for (let part = 0; part < 3; part++)
  for (let i = 1; i < tripParts.length; i++)
    assert.notStrictEqual(tripParts[i][part].replace(/Houston|at 4:05 PM|10\.0 mi/g, ''),
      tripParts[i - 1][part].replace(/Houston|at 4:05 PM|10\.0 mi/g, ''),
      'part ' + part + ' never repeats the last wording');
ROUTE.left.live = false;
trip = tripLine();
assert.ok(trip.startsWith('Route preview, not live. '), 'preview notice first: ' + trip);
assert.ok(!/If you left now/.test(trip), 'preview still only the three facts');
ROUTE = null;
assert.strictEqual(tripLine(), '', 'no route, no announcement');

// --- a skipped warning that matters comes up again while it is still there
const frameNow = (boxes, t) => { LIVE.tCapture = t; const f = liveNarrate(LIVE.narr, boxes, t);
  if (f.length) { liveSpeak(f[0], t); f.slice(1).forEach(a => liveOwe(LIVE.narr, a, t)); } return f; };   // models liveNarrateFrame
const freeVoice = () => { VOICE.busy = false; VOICE.curRoad = false; VOICE.curRank = null; VOICE.q = []; };
const T = Date.now(), closeLeft = car(0.16, 0.9, 0.7, 'L'), walker = person(0.5, 0.9, 0.1, 'P');
LIVE.narr = liveNarrState(); LIVE.pending = null; voiceSetup(false, false, []); LIVE.narr = LIVE.narr || liveNarrState();
frameNow([closeLeft, walker], T); assert.strictEqual(spokenTexts.length, 1, 'one sentence at a time'); assert.ok(/very close/i.test(spokenTexts[0]));
freeVoice(); frameNow([closeLeft, walker], T + 1000);
assert.strictEqual(spokenTexts.length, 2); assert.ok(/person/i.test(spokenTexts[1]), 'the person ahead is said next: ' + spokenTexts);
freeVoice(); for (let k = 2; k < 9; k++) { frameNow([closeLeft, walker], T + k * 1000); freeVoice(); }
assert.strictEqual(spokenTexts.length, 2, 'and only once');
LIVE.narr = liveNarrState(); LIVE.pending = null; voiceSetup(false, false, []);   // gone in between: not said late
frameNow([closeLeft, walker], T); freeVoice(); frameNow([closeLeft], T + 1000); frameNow([closeLeft], T + 2000);
assert.strictEqual(spokenTexts.length, 1, 'the person is gone, nothing is said');
LIVE.narr = liveNarrState(); LIVE.pending = null; voiceSetup(false, false, []);   // an ordinary car beside us is still dropped, not nagged about
frameNow([walker, car(0.16, 0.9, 0.2, 'c')], T); freeVoice(); frameNow([walker, car(0.16, 0.9, 0.2, 'c')], T + 1000);
assert.strictEqual(spokenTexts.length, 1);
LIVE.narr = liveNarrState(); LIVE.pending = null; voiceSetup(true, false, []);   // a long turn callout: the person waits, then is said
frameNow([walker], T); LIVE.pending.expires = 0; LIVE.tCapture = Date.now(); LIVE.connected = true; LIVE.error = false; LIVE.on = true; liveTick();
assert.strictEqual(spokenTexts.length, 0); freeVoice(); frameNow([walker], LIVE.tCapture + 1000);
assert.ok(/person/i.test(spokenTexts[0] || ''), 'said once the voice is free');
assert.ok(html.includes("'lower_priority',LIVE.tCapture);liveOwe(LIVE.narr,a,LIVE.tCapture)"), 'wired in the app');
assert.ok(/var LIVE_QUIET=false;/.test(html) && html.includes('LIVE_QUIET&&liveQuietFrame('), 'Trae never says the road is quiet');

// ---- the corridor's names. A box may carry one word: which lane it stands in
{const at = (o, a, side) => ({...o, lane: {at: a, side: side || null}}), go = (boxes) => { const s = liveNarrState(); return liveNarrate(s, boxes, 0); };
 const V = (cx, id = 'v1', w = .3, h = .2) => ({kind: 'vehicle', label: 'Vehicle', state: 'confirmed', id, conf: .8, unknown: false, x: cx - w / 2, y: .7 - h, w, h});
 let a = go([at(V(.55), 'next', 'right')])[0]; assert.strictEqual(a.zone, 'right', 'middle of the picture, but in the lane beside us'); assert.strictEqual(a.text, 'Heads up, vehicle one lane over on your right.'); assert.strictEqual(a.level, 'info');
 a = go([at(V(.25), 'own')])[0]; assert.strictEqual(a.zone, 'ahead', 'on a bend our lane is not in the middle'); assert(/your lane/.test(a.text)); assert.strictEqual(a.level, 'caution');
 a = go([at(V(.2), 'next', 'left'), at(V(.3, 'v2'), 'next', 'left')])[0]; assert.strictEqual(a.text, 'Heads up, two vehicles in the lane to your left.');
 a = go([at(V(.2), 'next', 'left'), at(V(.3, 'v2'), 'beside', 'left')])[0]; assert.strictEqual(a.where, null, 'not true for both: not said'); assert(!/lane/.test(a.text));
 a = go([V(.5)])[0]; assert(!a.where && !/lane/.test(a.text), 'no word from the corridor: the old sentence');
 a = go([at(V(.9), 'far', 'right'), at(V(.5, 'v2'), 'own')]); assert(/your lane/.test(a[0].text) && a[1].where === 'far', 'far off comes last');
 a = go([at(V(.8, 'v1', .5, .4), 'far', 'right')])[0]; assert(a.tier === 'very_close' && !a.where, 'huge in the picture is not far away');
 const s = liveNarrState(); liveNarrate(s, [at(V(.45), 'next', 'left')], 0); assert.strictEqual(liveNarrate(s, [V(.45)], 1000).length, 0, 'one unsure look does not turn it into "ahead"');
 for (const where of ['own', 'next', 'beside', 'far']) for (const zone of where === 'own' ? ['ahead'] : ['left', 'right']) for (const type of ['single', 'group', 'very_close', 'group_very_close']) for (const label of ['vehicle', 'person']) for (const count of [2, 3, 7]) for (const shape of [0, 1, 2]) {
  const kind = label === 'person' ? 'person' : 'vehicle', x = livePhrase({where, zone, type, label, vcLabel: label, kind, count, groupLabel: label === 'person' ? 'people' : 'vehicles'}, shape);
  assert(x && !/undefined|safe|clear/.test(x), x); if (zone !== 'ahead') assert(x.includes(zone) && !x.includes(zone === 'left' ? 'right side' : 'left'), x); if (kind === 'person') assert(!/parked/.test(x), x); if (type.includes('very_close') && !x.includes('right up on')) assert(/very close/i.test(x), x); }
}
console.log('test_live_narration: ok');
