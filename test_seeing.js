// The little demo before the camera opens the first time. It may only show what the app can really do.
const assert=require('assert'),fs=require('fs'),S=require('./seeing.js'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8'),src=r('seeing.js'),h=r('index.html');
assert.strictEqual(S.say(3,true),'Your lane');assert.strictEqual(S.say(4.5,false),'The car ahead');assert.strictEqual(S.say(6,true),'Red light');assert.strictEqual(S.say(8,true),'Green light');assert.strictEqual(S.say(0,true),'');
for(let t=0;t<30;t+=.1)assert(!/light/i.test(S.say(t,false)),'no traffic light as long as the model knows none');
// we stop for red: no road is covered just before it turns green, and never backwards
for(let t=0;t<12;t+=.05)assert(S.way(t+.05,true)>=S.way(t,true)-1e-9);assert(S.way(S.GREEN,true)-S.way(S.GREEN-.4,true)<1e-9,'standing at red');assert(S.way(12,true)>S.way(S.GREEN,true)+2,'and on');assert.strictEqual(S.way(9,false),9);
assert(src.includes('C.drawCorridor(')&&src.includes('C.drawBox('),'lane and box come from the real drawing code');
assert(src.includes("document.body.dataset.route||(g.speed||0)>2.5)return false"),'never on a trip or while moving');
assert(/if\(ok\)mine\.style\.visibility=''/.test(src),'"stays on your phone" only where the phone does the looking');
for(const t of ['road detection','Keep your eyes on the road.'])assert(src.includes(t)&&h.includes(t),t);
assert(h.includes('TreadSeeing.first(turn)')&&r('main.py').includes('_read("seeing.js")')&&r('mapui.js').includes('id="nvsee"'));console.log('seeing: ok');
