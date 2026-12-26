// Detection failure must be visible, never an empty road / stale boxes.
const fs=require('fs');const html=fs.readFileSync('index.html','utf8');const assert=require('assert');
assert.ok(/detError=!!\(m\.detection_error/.test(html),'client reads error flag');
assert.ok(/lastFrame=detError\?null:m/.test(html),'stale boxes cleared on error');
assert.ok(/DETECTION UNAVAILABLE/.test(html),'badge shows unavailable');
assert.ok(/else if\(detError\)setBadge\('DETECTION UNAVAILABLE'/.test(html),'badge interval keeps it, not LIVE');
assert.ok(/error:detError\?'detection_failed':null/.test(html),'sidecar records error');
assert.ok(/not an empty road/.test(html),'diag explains');
assert.ok(/var btxt=recPaintsOverlay\(myMode\)\?recBanner\(\):null;if\(btxt\)\{var bh=/.test(html),'Burned recording burns warning banner (Raw skips it)');
assert.ok(/fillText\(btxt,comp\.width\/2,bh\/2\)/.test(html),'banner text burned into composite, upright after rotation restore');
assert.ok(/if\(!ws\|\|ws\.readyState!==1\)return 'NOT CONNECTED'/.test(html),'dropped connection burns NOT CONNECTED, same condition as UNAVAILABLE badge');
assert.ok(/age>=5\)return 'DETECTION STALE'/.test(html),'stale at badge threshold age>=5s');
assert.ok(/age===null\)return 'WAITING'/.test(html),'socket open before first result burns WAITING');
assert.ok(/if\(detError\)return 'DETECTION UNAVAILABLE'/.test(html),'detector error banner preserved');
assert.ok(/return null\}  \/\/ same thresholds/.test(html),'fresh result/reconnect clears banner');

// Behavioral: run the real recBanner() against each state.
const fnSrc=html.match(/function recBanner\(\)\{[^}]+\}/)[0];
function banner(state){const ws=state.ws,detError=!!state.detError,lastResultAt=state.lastResultAt||0;return eval('('+fnSrc.replace('function recBanner','function')+')')()}
assert.strictEqual(banner({ws:{readyState:1}}),'WAITING','open socket, no result yet');
assert.strictEqual(banner({ws:{readyState:1},lastResultAt:Date.now()}),null,'first/fresh result clears WAITING');
assert.strictEqual(banner({ws:{readyState:3}}),'NOT CONNECTED','closed socket outranks WAITING');
assert.strictEqual(banner({ws:{readyState:1},detError:true}),'DETECTION UNAVAILABLE','detector error outranks WAITING');
assert.strictEqual(banner({ws:{readyState:1},lastResultAt:Date.now()-6000}),'DETECTION STALE','stale after a result');
console.log('test_detection_error: ok');
