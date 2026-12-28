// The /admin detection screen: memory is given back in the tap on Choose File, the toy never
// starts on /admin/toy?detect, and the one big picture is the same picture the Playback card draws.
const fs = require('fs'), assert = require('assert');
const admin = fs.readFileSync('x/admin.html', 'utf8');
const app = fs.readFileSync('x/app.js', 'utf8');
const index = fs.readFileSync('index.html', 'utf8');
const main = fs.readFileSync('main.py', 'utf8');
const clip = fs.readFileSync('clip_lanes.py', 'utf8');

// the screen itself: black behind the whole picture, three 55px mint circles 21px from the
// edges, the dummy 13px above the back arrow, and the menu's own four-circle arc untouched
for (const id of ['detect', 'detectpic', 'detectengine', 'detectmsg', 'detectretry', 'detectback', 'detectdummy'])
  assert(admin.includes('id="' + id + '"'), id);
assert(admin.includes("document.documentElement.className='detect'"), 'detect class before first paint');
assert(/html\.detect #app\{display:none\}/.test(admin), 'toy hidden: both road pictures, scores, wheel, pads');
assert(/#detect\{[^}]*background:#000/.test(admin), 'black behind the video');
assert(/\.round\{[^}]*width:55px;height:55px/.test(admin) && /background:var\(--mint\)/.test(admin), '55px mint circles');
assert(admin.includes('left:calc(21px + env(safe-area-inset-left,0px));bottom:calc(21px + env(safe-area-inset-bottom,0px))'), 'back 21px + safe area');
assert(admin.includes('bottom:calc(89px + env(safe-area-inset-bottom,0px))'), 'dummy 13px above the back arrow (21+55+13)');
assert(admin.includes('right:calc(21px + env(safe-area-inset-right,0px));bottom:calc(21px + env(safe-area-inset-bottom,0px))'), 'menu bottom right 21px + safe area');
for (const t of ['translate(0,-131px)', 'translate(-66px,-114px)', 'translate(-114px,-66px)', 'translate(-131px,0)'])
  assert(admin.includes(t), 'same arc ' + t);
assert(!/detectdummy[^>]*onclick/.test(admin) && !app.includes("detectdummy')"), 'the dummy does nothing');

// opening /admin/toy?detect directly never starts the toy, WebGL or BaYou-Light
assert(app.includes("var detectMode=/[?&]detect(?:&|$)/.test(location.search)"), 'detect from the address');
assert(/if\(!detectMode\)\{try\{D=BXDraw\(glc\)\}/.test(app), 'no WebGL on the detection screen');
assert(app.includes('if(detectMode)startDetect();else{fresh();lab();if(window.BX_SERVER)open(true)}'), 'no toy, no real eyes');
assert(app.includes('if(!detectMode)loopId=requestAnimationFrame(loop)'), 'no toy loop');
assert(/async function open\(quiet\)\{if\(detectMode\)return/.test(app), 'eyes never open in detect');
assert(app.includes("detectStatus({kind:'error',text:'Pick your video again.'});menu(true);cardShow('tools')"), 'a restart lands light, Tools open, pick again');

// the tap on Choose File frees everything before the picker, and the frame stays alive
assert(index.includes("$('#du').addEventListener('click',function(){if(detectMode&&playing)setPlay(false);toParent('BXDetectPick')})"), 'freeing happens in the tap');
const pick = app.slice(app.indexOf('window.BXDetectPick'), app.indexOf('window.BXDetectFrame'));
assert(pick.indexOf('freeToy()') > -1 && pick.indexOf('freeToy()') < pick.indexOf('enterDetect(true)'), 'free first, then switch');
assert(pick.includes("history.pushState({bxDetect:1},'', '/admin/toy?detect')") || app.includes("history.pushState({bxDetect:1},'', '/admin/toy?detect')"), 'address changes, no reload');
assert(!/cards\.remove|removeChild\(cards/.test(app), 'the cards frame is kept, so the chosen file is not lost');
const free = app.slice(app.indexOf('function freeToy'), app.indexOf('function detectStatus'));
for (const s of ['cancelAnimationFrame(loopId)', 'ac.close()', 'freeEyes()', 'WEBGL_lose_context', 'loseContext()', 'glc.width=glc.height=1'])
  assert(free.includes(s), 'freeToy ' + s);
const eyes = app.slice(app.indexOf('function freeEyes'), app.indexOf('function freeToy'));
assert(eyes.includes('real.eyes.free()') && eyes.includes('real.gpu.dev.destroy()'), 'BaYou-Light and its graphics device are freed');

// the flow: Tools closes, plain status words, errors with a way back, autoplay muted looping
assert(index.includes("dStatus('uploading','Uploading…')"), 'Uploading');
assert(index.includes("dStatus('queued','Waiting in line…')"), 'Waiting in line');
assert(index.includes("dStatus('running','Analyzing '+Math.round((s.progress||0)*100)+'%')"), 'Analyzing 42%');
assert(index.includes("pnClose(false);toParent('BXDetectToolsClosed')"), 'Tools closes on Detect');
assert(index.includes("dStatus('error','Detection failed: '+s.message"), 'plain error');
assert(index.includes("'The server dropped this video. Pick your video again.'"), 'server dropped it, said plainly');
assert(admin.includes('id="detectretry"') && app.includes("$('detectretry').onclick"), 'retry');
assert(index.includes('v.muted=true') && index.includes('v.loop=true') && index.includes('detectAuto=true') && index.includes('setPlay(true)'), 'autoplays muted, looping');
assert(app.includes('Math.min(w/detectPic.width,h/detectPic.height)'), 'whole picture contained, never cropped or stretched');

// the job is remembered in the tab; a reload picks the same job up, finished or running
assert(app.includes("sessionStorage.setItem('tread_detect_job',id)"), 'job remembered in the tab');
assert(app.includes('function resumeJob()') && index.includes('resume:function(id){detectJobId=id;poll(id)}'), 'reload resumes the job');
assert(index.includes("toParent('BXDetectJob',null)"), 'a dropped job is forgotten');

// signed out: the password box on /admin itself, new words, and the same file carries on
assert(index.includes("!(window.TREAD_CARDS&&url==='/api/upload')"), 'no hidden login sheet in the cards frame for an upload');
assert(index.includes("toParent('BXDetectLogin',function(){startUpload()})"), 'login retries the same file');
assert(app.includes("$('why').textContent='Log in to run detection on your video. That is only for you.'"), 'words for this case');
assert(app.includes('if(askRetry){var again=askRetry;askRetry=null;again()}else if(!detectMode)open()'), 'after login: the upload, not the real eyes');

// which BaYou: the shared server code the live app uses, and the chip is the result's own engine
assert(main.includes('session = PerceptionSession()') && main.includes('clip_lanes.ClipLanes('), 'shared PerceptionSession + clip_lanes');
assert(main.includes('"lanes": road.about()') && clip.includes('self.engine = out.get("engine")'), 'engine travels in the result');
assert(index.includes('detectEngine=d.lanes&&d.lanes.engine||null'), 'chip from lanes.engine');
assert(app.includes("chip.textContent=s.engine||''"), 'chip shows what the result said');
assert(!app.includes('BaYou Light V1') && !admin.includes('BaYou Light V1'), 'no hard-coded version on the screen');

// Playback both ways, and the overlays are the same picture the card draws
assert(index.includes('paint();') || index.includes('window.TreadNav.onFrame(pro)'), 'one painted picture');
assert(index.includes("if(TreadLab.hasClip()&&parent.BXDetectFrame)try{parent.BXDetectFrame(c)}"), 'the same picture to the big canvas');
assert(index.includes("pic.style.display=detect?'none':''"), 'no second small video in the Playback card');
assert(app.includes("tell('No video yet. Open Tools to add one.')"), 'Playback from the toy with no video');
assert(app.includes('detectWantPlay=true;resumeJob()'), 'Playback from the toy with a finished video opens detection');
assert(app.includes("if(detectDone){var tc=frameCards();if(tc)tc.play();return true}"), 'Playback on the detection screen plays there');

// back: stops the video, asks once while work is running, loads /admin fresh; phone back too
const leave = app.slice(app.indexOf('function leaveDetect'), app.indexOf("$('detectback').onclick"));
assert(leave.includes('detectBusy&&!confirm('), 'asks once while uploading or analyzing');
assert(leave.includes('tc.stop()') && leave.includes("location.replace('/admin/toy')"), 'stops, then fresh /admin');
assert(app.includes("addEventListener('popstate',function(){if(detectMode)leaveDetect(true)})"), 'phone back the same');
assert(index.includes('stop:function(){clearTimeout(detectTimer)'), 'polling stops too');

console.log('test_detect: ok');
