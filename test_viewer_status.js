// Viewer status tests: Trae service state, warning badge, dock indicator and critical perimeter, driven through the page's own code.
// Dev-only check, not part of the app. Needs Node 18+ and jsdom (declared in package.json):  npm install  then  npm test
// (or: node test_viewer_status.js [path/to/index.html])
// It runs index.html in jsdom with a no-op canvas, so it checks logic and DOM state only. It is NOT a real-browser or real-device test.
const fs=require('fs'),path=require('path');
let JSDOM;try{({JSDOM}=require('jsdom'))}catch(e){console.error('jsdom is not installed. Run "npm install" in the repository root, then "npm test".');process.exit(2)}
const file=process.argv[2]||path.join(__dirname,'index.html');
const html=fs.readFileSync(file,'utf8').replace(/<script src="[^"]*leaflet[^"]*"><\/script>/,'');
let fails=0,n=0;const ok=(c,m)=>{n++;console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function make(fetchOk){
  return new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',beforeParse(w){
    const ctx=new Proxy({},{get:(t,k)=>k==='measureText'?()=>({width:50}):k==='createLinearGradient'?()=>({addColorStop(){}}):k==='getImageData'?()=>({data:[0,0,0,0]}):()=>{},set:()=>true});
    w.HTMLCanvasElement.prototype.getContext=()=>ctx;
    w.fetch=fetchOk?()=>Promise.resolve({ok:true,status:200,json:()=>Promise.resolve({speak:false,scene:{}})}):()=>Promise.reject(new Error('offline'));
    w.__off=0;const rn=w.Date.now.bind(w.Date);w.Date.now=()=>rn()+w.__off;
    w.matchMedia=w.matchMedia||(()=>({matches:false}));w.console.error=()=>{};
  }}).window;
}
async function load(w){   // a detection file makes Trae start monitoring (or fail, with fetch down)
  const f=new w.File(['x'],'r.json'),t=JSON.stringify({version:1,source:'render',fps:10,frames:[{corridor:[],path:{source:'fallback',conf:0},boxes:[]}]});
  f.text=()=>Promise.resolve(t);Object.defineProperty(w.document.querySelector('#fj'),'files',{value:[f],configurable:true});
  w.document.querySelector('#fj').dispatchEvent(new w.Event('change'));await sleep(1500);
}
const snap=w=>{const q=s=>w.document.querySelector(s),p=q('#trs'),b=q('#trw');return{svc:p.dataset.svc,s:p.dataset.s,svcText:q('#trst').textContent,badge:b.hidden?null:b.textContent,phase:b.hidden?null:b.dataset.p,dk:q('#dk-trae').dataset.s,dkp:q('#dk-trae').dataset.p,red:q('#nvstage').getAttribute('data-trae'),notice:!q('#aie').hidden}};
const tick=async(w,off)=>{w.__off=off;await sleep(900)};
(async()=>{
  console.log('-- service up');
  let w=make(true);await sleep(150);await load(w);let s=snap(w);
  ok(s.svc==='ok'&&s.svcText==='Monitoring'&&s.badge===null&&s.s==='ok'&&s.red===null&&!s.notice,'monitoring: service ok, no badge, no perimeter');
  w.TreadAI.say('caution','c1');await tick(w,0);s=snap(w);
  ok(s.svcText==='Monitoring'&&s.badge==='Caution'&&s.phase==='new'&&s.s==='caution'&&s.dk==='caution'&&s.dkp==='new'&&s.red===null,'caution: service still Monitoring, new Caution badge, dock mirrors it, no perimeter');
  await tick(w,9000);s=snap(w);
  ok(s.badge==='Recent caution'&&s.phase==='held'&&s.dkp==='held'&&s.svcText==='Monitoring','caution after 8 s: "Recent caution", held');
  await tick(w,26000);s=snap(w);
  ok(s.badge===null&&s.s==='ok'&&s.dk==='ok'&&s.dkp===undefined,'caution expires after 25 s: back to plain Monitoring');
  w.__off=0;w.TreadAI.say('critical','k1');await tick(w,0);s=snap(w);
  ok(s.badge==='Critical'&&s.s==='critical'&&s.dk==='critical'&&s.red==='critical','critical: badge, dock and red perimeter together');
  w.TreadAI.say('caution','c2');await tick(w,5000);s=snap(w);
  ok(s.badge==='Critical'&&s.s==='critical'&&s.red==='critical','a later caution does NOT downgrade an active critical');
  await tick(w,20000);s=snap(w);
  ok(s.badge==='Recent critical'&&s.s==='critical'&&s.red==='critical','the critical is still shown, as recent, 20 s in (the caution did not shorten its hold)');
  await tick(w,33000);s=snap(w);
  ok(s.badge==='Recent critical'&&s.s==='critical','still held at about 35 s (inside the 40 s hold)');
  await tick(w,41000);s=snap(w);
  ok(s.badge===null&&s.s==='ok'&&s.red===null,'critical expires after 40 s, nothing left over from the caution');
  w.__off=0;w.TreadAI.say('critical','k2');await tick(w,0);
  w.__off=30000;w.TreadAI.say('critical','k3');await tick(w,30000);await tick(w,60000);s=snap(w);
  ok(s.badge==='Recent critical'&&s.s==='critical','a repeated critical refreshes its own hold (still shown at +60 s; the first one alone would have expired at +40 s)');
  w.close();
  console.log('-- service down');
  w=make(false);await sleep(150);await load(w);s=snap(w);
  ok(s.svc==='off'&&s.svcText==='Unavailable'&&s.s==='off'&&s.dk==='off'&&s.notice&&s.badge===null&&s.red===null,'unavailable: ring state, notice shown, no badge, no perimeter, never "ok"');
  w.TreadAI.say('caution','c3');await tick(w,0);s=snap(w);
  ok(s.svc==='off'&&s.svcText==='Unavailable'&&s.s==='off'&&s.badge==='Caution'&&s.red===null,'unavailable while a caution is active: still Unavailable, caution shown as its own badge');
  w.TreadAI.say('critical','k4');await tick(w,0);s=snap(w);
  ok(s.svc==='off'&&s.s==='off'&&s.badge==='Critical'&&s.red===null&&s.dk==='off','unavailable while a critical is active: service not shown as healthy, no perimeter drawn');
  w.close();
  console.log(fails?`\n${fails} of ${n} FAILED`:`\nall ${n} passed`);process.exit(fails?1:0);
})().catch(e=>{console.error('ERR',e);process.exit(2)});
