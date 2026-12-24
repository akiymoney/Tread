// Live classic lanes: same transform as boxes, guide reference only, 3s stale.
const fs=require('fs'),assert=require('assert');
const s=fs.readFileSync('index.html','utf8');
assert(s.includes('f.lanes.forEach'),'lanes drawn from frame.lanes');
assert(s.includes('Date.now()-lastResultAt<=3000'),'lanes clear after 3s stale');
assert(s.includes('[[1/3,1],[2/3,1],[.5,.5],[1/3,1]]'),'Rule-of-Thirds triangle tip y=0.50 base 1/3-2/3');
assert(s.includes('LANES UNAVAILABLE'),'failure shown, not empty road');
assert(s.includes("l.color==='yellow'"),'yellow/white drawn by colour');
// sidecar: segResult stores whole frame, so frame.lanes is saved automatically
assert(s.includes('frame:m.frame'),'sidecar stores frame incl. lanes');
// composite recording draws overlay canvas (lanes burned in)
assert(s.includes('cctx.drawImage(cv,'),'overlay canvas burned into recording');
console.log('test_live_lanes: ok');
