const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
assert(html.includes('LANES experimental'),'label');
assert(html.includes("m.type==='lanes'"),'separate lane message');
assert(html.includes('Date.now()-L.t<=(L.engine?LANE_MAX:3000)')&&html.includes('LANE_MAX=8000'),'old lanes clear, measured from when the picture was taken');
assert(html.includes('lm.rot===meta.rot'),'lanes hidden after the phone is turned');
assert(html.includes('laneShow={seq:m.seq'),'newest lanes stay up between box results');
assert(html.includes("L.engine+' experimental · '"),'BaYou names itself and its age');
assert(html.includes('laneBySeq'),'sidecar stash');
// lanes handler must not feed Trae
const seg=html.slice(html.indexOf("m.type==='lanes'"),html.indexOf("m.type==='lanes'")+900);
assert(!seg.includes('liveFrame'),'lanes never to Trae');
const lim=eval('('+html.match(/function laneLimit\(d\)\{.*?\}/)[0].replace('function laneLimit','function')+')');
assert(lim(700)===3000&&lim(3600)===8000&&lim(1500)===4000,'quick server: old lanes go sooner. Slow server: they may stay');
// YOLO's boxes are hidden until BaYou-Cx takes over, and one switch brings them back everywhere
{const src=html.slice(html.indexOf('var L={boxes'),html.indexOf('\n',html.indexOf('window.showsBox='))),f=new Function('window',src+'\n;return [window.showsBox,L]')({});
assert(!f[0]({kind:'vehicle'})&&!f[0]({unknown:true})&&!f[0]({unk:true}),'hidden to start with');f[1].boxes=1;assert(f[0]({kind:'vehicle'})&&!f[0]({unknown:true}),'the switch brings them back');
assert.strictEqual(html.split('if(!window.showsBox(').length,4,'live view and both kinds of clip obey it');assert(html.includes('data-k="boxes" aria-pressed="false"'),'the button says so')}
console.log('ok live lanes');
