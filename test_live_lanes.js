// Live lanes phone helpers: guide triangle, 3s stale, sidecar attach.
const fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8');
const m = html.match(/\/\/ live-lanes-begin[\s\S]*?\/\/ live-lanes-end/);
if (!m) { console.error('live-lanes block missing'); process.exit(1); }
const { RULE_OF_THIRDS_GUIDE, laneStale, segLaneAttach } =
  new Function(m[0] + '\n;return {RULE_OF_THIRDS_GUIDE,laneStale,segLaneAttach}')();

function eq(a, b, msg) {
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    console.error('FAIL', msg, a, b); process.exit(1);
  }
}
// Guide: base middle third, tip y=0.50 (not 0.60), any resolution/orientation.
eq(RULE_OF_THIRDS_GUIDE, [[1 / 3, 1], [1 / 2, 1 / 2], [2 / 3, 1]], 'guide');
// Stale: fresh at 3s, cleared after.
eq(laneStale(1000, 4000), false, '3s fresh');
eq(laneStale(1000, 4001), true, 'stale after 3s');
eq(laneStale(0, 1000), true, 'no lanes is stale');
// Sidecar: lane arriving after box row attaches to that row.
let ctx = { side: [{ seq: 5, frame: { boxes: [] } }], laneBySeq: {} };
segLaneAttach(ctx, { seq: 5, lanes: [{ slot: 1, points: [[0.3, 1]] }],
                     lane_ms: 560, model: 'ufldv2_culane_res18' });
eq(ctx.side[0].lanes.lane_ms, 560, 'attach after row');
eq(ctx.side[0].lanes.lanes[0].slot, 1, 'attach slot');
// Sidecar: lane arriving before box row is held by seq.
ctx = { side: [], laneBySeq: {} };
segLaneAttach(ctx, { seq: 6, error: 'lanes_unavailable',
                     model: 'ufldv2_culane_res18' });
eq(ctx.laneBySeq[6].error, 'lanes_unavailable', 'hold before row');
// Wiring present: separate lanes message, banner, same-transform draw.
for (const needle of ["m.type==='lanes'", "'LANES UNAVAILABLE'",
                      'RULE_OF_THIRDS_GUIDE.forEach', 'laneOwner[m.seq]']) {
  if (!html.includes(needle)) { console.error('missing', needle); process.exit(1); }
}
console.log('test_live_lanes: all passed');
