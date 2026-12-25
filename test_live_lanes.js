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
// lane display style: drawBox language, paint colors, seen solid vs guessed dashed
assert(html.includes("l.color==='yellow'?'#ffd23e'"),'gold yellow');
assert(html.includes("l.color==='white'?'#7ee7ff'"),'ice cyan white');
assert(html.includes("'#c8d4e0'"),'neutral unknown');
assert(!html.includes('#3dff7a'),'old green gone');
const laneSeg=html.slice(html.indexOf('Lane style matches drawBox'),html.indexOf('futuristic boxes'));
assert(laneSeg.includes("'#030a12'"),'dark rim');
assert(laneSeg.includes('setLineDash(seen?[]:'),'dashed guessed');
assert(laneSeg.includes('laneNode'),'diamond nodes');
assert(!laneSeg.includes('.shadowBlur'),'no shadowBlur');
console.log('ok lane style');
