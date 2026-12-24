// Detection failure must be visible, never an empty road / stale boxes.
const fs=require('fs');const html=fs.readFileSync('index.html','utf8');const assert=require('assert');
assert.ok(/detError=!!\(m\.detection_error/.test(html),'client reads error flag');
assert.ok(/lastFrame=detError\?null:m/.test(html),'stale boxes cleared on error');
assert.ok(/DETECTION UNAVAILABLE/.test(html),'badge shows unavailable');
assert.ok(/else if\(detError\)setBadge\('DETECTION UNAVAILABLE'/.test(html),'badge interval keeps it, not LIVE');
assert.ok(/error:detError\?'detection_failed':null/.test(html),'sidecar records error');
assert.ok(/not an empty road/.test(html),'diag explains');
console.log('test_detection_error: ok');
