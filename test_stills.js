// Teaching pictures: when one is taken, and that nothing goes out without a yes.
const assert=require('assert'),fs=require('fs'),S=require('./stills.js'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const run=(secs,speed)=>{const s={i:0},out=[];for(let t=0;t<=secs;t+=.5){const m=S.due(s,t,speed?speed(t):13);if(m)out.push([m,t])}return out};
assert.deepStrictEqual(run(59.9),[],'nothing before the first minute');assert.deepStrictEqual(run(60),[[1,60]]);
assert.deepStrictEqual(run(3600).map(x=>x[0]),[1,2,3,5,8,13,21]);assert(run(3600).every(x=>x[1]===x[0]*60));
assert.deepStrictEqual(run(400,t=>t<90?0:13),[[1,90],[2,120],[3,180],[5,300]],'red light: when the car moves again');
assert.deepStrictEqual(run(400,t=>t<200?0:13),[[3,200],[5,300]],'a long stop: one picture, not three');
assert.deepStrictEqual(run(200,()=>null).map(x=>x[0]),[1,2,3],'speed not known: at the mark');assert.deepStrictEqual(run(3600,()=>0),[],'parked');
const s=r('stills.js'),h=r('index.html');
assert(/if\(busy\|\|said\(\)!=='yes'/.test(s)&&s.includes('blob).then(send)')&&/if\(!drive\|\|said\(\)!=='yes'\)return;var m=due/.test(s),'no yes: not taken and not sent; with a yes each one leaves right after it was taken');
assert(/if\(a!=='yes'\)box\('readwrite',function\(s\)\{return s\.clear\(\)\}\)/.test(s),'turning it off throws the waiting ones away');
const card=s.match(/innerHTML='([^']*)'/)[1];assert(/still picture/.test(card)&&/train/.test(card)&&/No, just record/.test(card)&&!/\d|regular/.test(card),'says what and why, not how many');
const pic=h.slice(h.indexOf(' function cleanPic('),h.indexOf(' var onPhone={};'));assert(/drawImage\(v,/.test(pic)&&!/drawImage\((cv|comp)/.test(pic.replace('document.createElement','')),'camera only');
assert(!/gps|lat|lon|speed/i.test(s.slice(s.indexOf('function send'),s.indexOf('function close')).replace(/latest/g,'')));
assert(r('main.py').includes('_read("stills.js")')&&r('mapui.js').includes('id="nvteach"'));
assert(/function flat\(\)\{return\{bearing:-\(window\.TreadUp/.test(h)&&/function northUp\(\)\{BIRD=0;if\(map&&map\._gl\)map\._gl\.jumpTo\(flat\(\)\)/.test(h)&&/function near\(\)\{WHOLE=0;BIRD=0;follow=true;/.test(h),'centering the map also turns it north up');
console.log('stills: ok');
