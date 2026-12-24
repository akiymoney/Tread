// Behavioral test of in-flight segment pending logic extracted from index.html.
const fs = require('fs'), assert = require('assert');
const html = fs.readFileSync('index.html', 'utf8');
const m = html.match(/\/\/ seg-pending-begin[\s\S]*?\/\/ seg-pending-end/);
assert(m, 'seg pending block present');
eval(m[0]);
const msg = (seq, tc) => ({seq, t_capture: tc, processing_ms: 400, dropped: 0, frame: {boxes: [{label: 'Car'}]}});
(async () => {
  // Stop: preliminary save marks no_result; result arriving during wait replaces it.
  let ctx = segNew([], [], 1000);
  segSent(ctx, 5, 2000, {sw: 360, sh: 640, rot: 0});
  segMarkNoResult(ctx); // immediate save on stop (page close loses nothing)
  assert.strictEqual(ctx.side[0].error, 'no_result');
  assert.strictEqual(ctx.side[0].frame, null, 'not zero detections');
  const waited = segWait(ctx, 5000);
  assert.strictEqual(pendingOwner[5], ctx);
  delete pendingOwner[5];
  assert(segResult(ctx, msg(5, 2000), false));
  assert.strictEqual(await waited, true, 'wait resolves when pending drains');
  assert.strictEqual(ctx.side.length, 1);
  assert.strictEqual(ctx.side[0].error, null);
  assert.strictEqual(ctx.side[0].frame.boxes[0].label, 'Car');
  assert.strictEqual(ctx.side[0].t_video_ms, 1000);

  // Rollover: late result lands in the segment that sent it, not the next.
  const a = segNew([], [], 0), b = segNew([], [], 300000);
  segSent(a, 10, 299500, {}); segSent(b, 11, 300500, {});
  segMarkNoResult(a); // a saved at rollover while seq 10 in flight
  let owner = pendingOwner[11]; delete pendingOwner[11]; segResult(owner, msg(11, 300500), false);
  owner = pendingOwner[10]; delete pendingOwner[10]; segResult(owner, msg(10, 299500), false);
  assert.deepStrictEqual(a.side.map(r => r.seq), [10]);
  assert.deepStrictEqual(b.side.map(r => r.seq), [11]);
  assert.strictEqual(a.side[0].error, null, 'no_result row replaced in old segment');

  // Timeout: wait expires, frame kept marked no_result, late result ignored.
  ctx = segNew([], [], 0);
  segSent(ctx, 20, 5000, {});
  assert.strictEqual(await segWait(ctx, 20), false);
  segExpire(ctx);
  assert.strictEqual(ctx.side[0].error, 'no_result');
  assert.strictEqual(pendingOwner[20], undefined);
  assert.strictEqual(segResult(ctx, msg(20, 5000), false), false);

  // Wiring: save-immediately-then-update, 5s wait, download guard.
  assert(html.includes('segWait(mySegCtx,5000)'), '5s wait on stop/rollover');
  assert(html.includes('segMarkNoResult(mySegCtx)'), 'preliminary save marks pending');
  assert(html.includes('saveWaits>0'), 'download guarded while saving');
  assert(html.includes('var owner=pendingOwner[m.seq]'), 'result routed to sending segment');
  console.log('test_inflight: all passed');
})().catch(e => { console.error(e); process.exit(1); });
