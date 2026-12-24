// Behavioral test of framesDoc export extracted from index.html.
const fs = require('fs'), assert = require('assert');
const html = fs.readFileSync('index.html', 'utf8');
const m = html.match(/ function framesDoc\(r\)\{[\s\S]*?\n/);
assert(m, 'framesDoc present');
const framesDoc = eval('(' + m[0].trim().replace(/^function framesDoc/, 'function') + ')');
(async () => {
  const rec = { sidecar: { detector_commit: 'abc123', drive_id: 'drive-1', segment: 2 },
    frames: [
      { seq: 2, t_capture: 2000, width: 360, height: 640, rotation: 0, blob: new Blob([new Uint8Array([255, 216, 2])]) },
      { seq: 1, t_capture: 1000, width: 360, height: 640, rotation: 90, blob: new Blob([new Uint8Array([255, 216, 1])]) },
    ] };
  const doc = await framesDoc(rec);
  assert.strictEqual(doc.format, 'tread-frames-v1');
  assert.strictEqual(doc.detector_commit, 'abc123');
  assert.strictEqual(doc.drive_id, 'drive-1');
  assert.strictEqual(doc.segment, 2);
  assert.deepStrictEqual(doc.frames.map(f => f.seq), [1, 2], 'seq order');
  assert.deepStrictEqual(Object.keys(doc.frames[0]),
    ['seq', 't_capture', 'width', 'height', 'rotation', 'jpeg_b64']);
  assert.deepStrictEqual([...Buffer.from(doc.frames[0].jpeg_b64, 'base64')], [255, 216, 1], 'exact bytes');
  const empty = await framesDoc({ sidecar: {}, frames: undefined }); // older record
  assert.deepStrictEqual(empty.frames, []);
  assert(html.includes('segRecordFrame(sendSeg,{seq:mySeq,t_capture:tc'), 'sent blob kept in sending segment (unless it closed during encoding)');
  assert(html.includes("'.frames.json'"), 'frames download name');
  console.log('test_frame_capture: all passed');
})().catch(e => { console.error(e); process.exit(1); });
