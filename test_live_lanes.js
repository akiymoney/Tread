const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
assert(html.includes('LANES experimental'),'label');
assert(html.includes("m.type==='lanes'"),'separate lane message');
assert(html.includes('Date.now()-lastFrame.laneAt<=3000'),'3s stale clear');
assert(html.includes('laneBySeq'),'sidecar stash');
// lanes handler must not feed Trae
const seg=html.slice(html.indexOf("m.type==='lanes'"),html.indexOf("m.type==='lanes'")+900);
assert(!seg.includes('liveFrame'),'lanes never to Trae');
console.log('ok live lanes');
