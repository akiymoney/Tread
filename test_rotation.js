const fs=require('fs'),assert=require('assert');
const s=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('mapui.css','utf8'),mjs=fs.readFileSync('mapui.js','utf8');
// One up (TREAD_ONE_UP_SPEC): extract the real held()/upFor() from index.html.
const mh=s.match(/function held\(x,y\)\{[\s\S]*?return d\}/);
const mu=s.match(/function upFor\(dd,a\)\{[^}]+\}/);
assert(mh&&mu,'held/upFor found in index.html');
let d=0,ios=false;
eval(mh[0]);eval(mu[0]);
// Gravity vectors (Android signs) for each held orientation.
const vec={0:[0,9.8],90:[9.8,0],180:[0,-9.8],270:[-9.8,0]};
// All 16 combinations of d and a, Android and iOS signs.
for(const dd of[0,90,180,270])for(const a of[0,90,180,270]){
  ios=false;d=0;assert.strictEqual(held(...vec[dd]),dd,'android d='+dd);
  ios=true;d=0;assert.strictEqual(held(-vec[dd][0],-vec[dd][1]),dd,'ios d='+dd);
  assert.strictEqual(upFor(dd,a),(dd-a+360)%360,'U d='+dd+' a='+a);
}
// Browser already turned the page: U=0, nothing turns twice.
for(const dd of[0,90,180,270])assert.strictEqual(upFor(dd,dd),0);
// Flat or in between (no axis beats the other by 1.4x): keep the last d.
ios=false;d=90;
assert.strictEqual(held(0,0),90,'flat keeps last');
assert.strictEqual(held(1,1),90,'diagonal keeps last');
assert.strictEqual(held(7,6),90,'ratio under 1.4 keeps last');
assert.strictEqual(held(0,9.8),0,'clear axis changes d');
d=270;assert.strictEqual(held(6,7),270,'ratio under 1.4 keeps last (270)');
// Detector frame rotates (360-U), manual still adds; video never rotates.
assert(s.includes('autoRot=(360-U)%360;var r=rot=(autoRot+manualRot)%360'),'detector rotate (360-U)+manual');
assert(!s.includes('autoRotation'),'old autoRotation replaced');
assert(s.includes("v.style.transform=''"),'video transform cleared, never rotated');
assert(!/#nvmap[^{]*\{[^}]*transform/.test(css),'map canvas never CSS-rotated');
// Map: bearing -U, place labels text-rotate U; road labels follow their line.
assert(s.includes('map._gl.setBearing(-U)'),'map setBearing(-U)');
assert(s.includes("setLayoutProperty('label-place','text-rotate',U)"),'place labels text-rotate U');
assert(s.includes("var a=BIRD||U?'viewport':'auto'")&&s.includes("setLayoutProperty('label-road','text-rotate',U)"),'road names: along the road from above, straight like signs from behind the car and whenever the phone is sideways');
{const c=fs.readFileSync(__dirname+'/mapui.css','utf8'),a=/#nvrc::after\{[^}]*\}/.exec(c)[0];assert(!/rotate/.test(a)&&/#nvrc i\{--a:calc\(var\(--north/.test(c),'compass: the arrow stands still, the letters turn')}
assert(s.includes('roll:-U'),'behind the car the map tilts toward the driver, also with the screen locked upright');
// Pin and destination marker rotate U, pivot at the tip.
assert(s.includes('U=window.TreadUp?TreadUp.get():0,kind=')&&s.includes('if(!nav)turn=U;'),'pin rotates U');
assert(s.includes('rotation:window.TreadUp?TreadUp.get():0'),'destination marker rotates U at creation');
assert(s.includes('l._marker.setRotation(U)'),'destination marker follows U changes');
// One driver sheet: controls inside #driver, video/map outside, only sheet turns.
const drv=s.slice(s.indexOf('id="driver"'),s.indexOf('</main>'));
for(const id of ['nv-rec','nv-live-badge','nvtg','nvpanel','dock','pn-tools','nvmsg'])assert(drv.includes('id="'+id+'"'),id+' inside #driver');
for(const id of ['nvmap','nv-live-v','nv-live-c'])assert(!drv.includes('id="'+id+'"'),id+' outside #driver');
assert(css.includes('#driver{position:absolute;inset:0;z-index:10;pointer-events:none;container-type:size;container-name:driver}'),'sheet pass-through container');
assert(css.includes('html[data-up="90"] #driver{transform:translate(-50%,-50%) rotate(90deg)}'),'sheet rotates 90');
assert(css.includes('width:100dvh;height:100dvw'),'sideways sheet swaps size');
assert(!/data-up[^}]*#(nvpanel|nv-live-badge|nvtg|dock)/.test(css),'no per-element One-Up rules left');
assert(mjs.includes("getElementById('driver')"),'info sheet appended to #driver');
// Inside the sheet: container queries/units, pnFit measures the sheet.
assert(css.includes('@container driver (max-width:609px)'),'container queries inside sheet');
assert(s.includes("var drv=$('#driver'),dk=$('#dock')"),'pnFit measures #driver');
assert(s.includes("document.addEventListener('tread:up',pnFit)"),'pnFit runs on tread:up');
// One place, both views, no camera needed; redraw on change.
assert(s.includes("document.dispatchEvent(new CustomEvent('tread:up'"),'up change dispatched');
assert(s.includes("document.addEventListener('tread:up',applyUpMap)"),'map listens');
assert(s.includes("document.addEventListener('tread:up',function(){draw()})"),'live redraws at once');
// U=0 identical: every One-Up CSS rule is scoped to data-up 90/180/270 or
// :not([data-up="0"]); no unscoped rule uses --up.
const oneUp=css.slice(css.indexOf('ONE UP'));
for(const line of oneUp.split('\n')){
  if(!line.includes('--up')&&!/rotate\((90|180|270)deg\)/.test(line))continue;
  assert(/data-up/.test(line),'unscoped One-Up rule would change U=0: '+line);
}
// The real thing, played through: a phone, its gravity, its own turning, its memory.
const src=s.slice(s.indexOf('(function(){\nvar WAIT=987'),s.indexOf('</script>',s.indexOf('var WAIT=987')));
function phone(store,a0){const on={},w={t:0,a:a0||0,ups:[],store:store||{}},el={dataset:{},style:{setProperty(){}}},scr={orientation:{get angle(){return w.a},addEventListener(){}}};
  const win={screen:scr,addEventListener(k,f){(on[k]=on[k]||[]).push(f)}};
  new Function('window','screen','document','navigator','localStorage','performance','CustomEvent',src)(win,scr,{documentElement:el,addEventListener(){},dispatchEvent(e){w.ups.push(e.detail.up)}},{userAgent:'Android'},
    {getItem:k=>k in w.store?w.store[k]:null,setItem(k,v){w.store[k]=String(v)},removeItem(k){delete w.store[k]}},{now:()=>w.t},function(n,o){this.detail=o.detail});
  w.up=win.TreadUp;w.hold=(v,ms)=>{for(let i=0;i<ms/16;i++){w.t+=16;on.devicemotion.forEach(f=>f({accelerationIncludingGravity:{x:v[0],y:v[1]}}))}};w.turn=a=>{w.a=a;on.resize.forEach(f=>f())};return w}
{const p=phone();p.hold(vec[0],500);p.ups.length=0;
  for(let i=0;i<20;i++){p.hold(vec[90],600);p.hold(vec[0],300);p.hold(vec[270],600);p.hold([.5,.1],300);p.hold(vec[0],200)}
  assert.deepStrictEqual(p.ups,[],'walking: swings under a second turn nothing');
  p.hold([2.5,.3],5000);assert.strictEqual(p.up.get(),0,'lying nearly flat: nothing to go by');
  p.hold(vec[180],5000);assert.strictEqual(p.up.get(),0,'never upside down');assert.strictEqual(p.up.cam(),180,'the camera still knows');
  p.hold(vec[90],900);assert.strictEqual(p.up.get(),0);p.hold(vec[90],200);assert.strictEqual(p.up.get(),90,'held for a second: it turns');
  p.up.lock(true);p.hold(vec[0],3000);assert.deepStrictEqual([p.up.get(),p.up.cam()],[90,0],'locked: the screen stays, the camera goes by the phone');
  const q=phone(p.store);q.hold(vec[0],3000);assert(q.up.locked()&&q.up.get()===90,'still locked the next time');
  q.up.lock(false);assert.strictEqual(q.up.get(),0,'unlocked: right away the way it is held');assert(!('tread-still'in q.store))}
{const p=phone();p.hold(vec[0],300);p.ups.length=0;p.hold(vec[90],500);p.turn(90);p.hold(vec[90],3000);assert.deepStrictEqual(p.ups,[],'the phone turned the page itself: nothing turns twice');
  p.turn(0);p.hold(vec[0],2000);p.up.lock(true);p.turn(90);p.hold(vec[90],2000);assert.strictEqual(p.up.get(),270,'locked, and the phone turns the page: turned back')}
{const p=phone();p.hold(vec[270],16);assert.strictEqual(p.up.get(),270,'opened sideways')}
console.log('test_rotation: ok (one up, 16 combos, ios signs, flat keeps last)');
