/* BaYou-X, the page: the clock, the eyes, the buttons. */
(function(){
'use strict';
var B=BX,C=TreadCorridor,W=B.W,N=B.LANES,A=B.A,$=function(i){return document.getElementById(i)},cl=B.clamp,over=$('over'),xo=over.getContext('2d'),glc=$('gl'),D=null;
var detectMode=/[?&]detect(?:&|$)/.test(location.search);   // /admin/toy?detect: the detection screen, and the toy never starts
if(!detectMode){try{D=BXDraw(glc)}catch(e){$('tag').textContent='This phone can\u2019t draw the road: '+e.message.slice(0,80);return}}
var set={fps:10,paint:'mixed',snd:true},w,e,d,r,Q,next,keys={},cam,shake=0,gen=0;
var real={on:false,how:'',eyes:null,gpu:null,busy:false,ms:0,n:0};                        // the real BaYou-Light. how: on this phone, or on the server
function fresh(seed){gen++;w=B.World({seed:seed||1+Math.random()*9999|0,paint:set.paint});e=BXPretend(5);d=BXDriver();r=B.Referee(w);Q=[];next=0;real.busy=false;cam={h:w.me.h,y:0}}
// ---- the eyes. Pretend ones answer at once; real ones look at the drawn picture and take as long as they take
async function see(px){
 if(real.how==='phone'){var a=await real.eyes.run(px);return {lanes:BXEyes.trace(TreadLight.mask(a[1],real.eyes.outs[1]),192,168)}}
 var c=see.c||(see.c=document.createElement('canvas'));c.width=640;c.height=360;c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer),640,360),0,0);
 var j=await new Promise(function(f){c.toBlob(f,'image/jpeg',.9)}),q=await fetch('/api/x/look',{method:'POST',headers:{'Content-Type':'image/jpeg'},body:j});if(!q.ok)throw Error('The server could not look ('+q.status+')');return q.json()}
function look(){var t=w.t,g=gen,t0=performance.now(),late=set.fps?1/set.fps:0,item={t:t,at:t+late,s:null},fake=e.look(w);next=set.fps?t+1/set.fps:t;
 if(!real.on){item.s=fake;Q.push(item);return}
 real.busy=true;Q.push(item);see(D.look(w)).then(function(s){if(g!==gen)return;s.boxes=fake.boxes;item.s=s;var ms=performance.now()-t0;real.ms=real.n++<2?ms:real.ms+(ms-real.ms)*.15;real.busy=false},function(err){if(g!==gen)return;real.on=false;real.busy=false;item.s=fake;tell('Back to pretend eyes. '+err.message);lab()})}
function waiting(){return real.on&&set.fps&&Q.length&&!Q[0].s&&w.t>=Q[0].at-1e-6}       // the toy clock stands still until the look is in
function tick(dt){if(waiting())return false;var t=w.t;
 while(Q.length&&Q[0].s&&Q[0].at<=t+1e-6){var q=Q.shift();d.see(q.s.lanes,q.s.boxes,q.t)}
 if(t>=next-1e-6&&!(real.on&&real.busy))look();
 var cmd=d.drive(t,dt,w.me.v,w.me.yaw,w.me.dp);
 if(d.mode==='you'){var k=(keys.r?1:0)-(keys.l?1:0),v=w.me.v;cmd={wheel:k*cl(3.2/Math.max(20,v*v),.004,.09)*(B.LB+B.US*B.LB*v*v),gas:keys.g?.8:0,brake:keys.b?.55:0}}
 w.step(dt,cmd);r.step(dt,d.mode);
 if((d.mode==='beep'||d.mode==='stop')&&t>beepAt&&w.me.v>.3){beep(beepAt%1>.5?880:1175,.16);beepAt=t+.3}
 if(r.crash>bump){bump=r.crash;shake=.5;beep(110,.35)}if(r.crash<bump)bump=r.crash;return true}
// ---- pictures
function mark(c){var m=new D.Mesh(),p=d.path();if(!p||d.mode==='you')return m;var me=w.me,k=Math.cos(me.h),s=Math.sin(me.h),at=function(z){for(var i=0;i<p.length-1;i++)if(p[i][1]<=z&&p[i+1][1]>z)return p[i][0]+(p[i+1][0]-p[i][0])*(z-p[i][1])/(p[i+1][1]-p[i][1]);return null};
 var G=function(x,z){return [me.x-c.x+x*k+z*s,.03,me.z-c.z-x*s+z*k]},col=d.mode!=='auto'?[1,.42,.33]:d.tight?[1,.77,.42]:[.25,.88,1];
 for(var i=0;i<Math.min(13,d.free);i++){var z=2.4+d.chev*(i+.35),x=at(z);if(x===null)continue;var L=Math.min(5,d.chev*.3),t=1.7,a0=.89-i*.047,a1=a0-.047;   // one light over the whole row, and wings that fade out at the tips
  [-1,1].forEach(function(q){var A=G(x,z+L),P=G(x,z+L-t),Q=G(x+q*1.15,z-t),R=G(x+q*1.15,z);m.quad(A,P,Q,R,col,10,[0,0,a1],[0,0,a0],[0,0,0],[0,0,0])})}return m}
var scale=Math.min(1.75,window.devicePixelRatio||1),slow=0;
function draw(){var sb=$('stage').getBoundingClientRect(),eb=$('eye').getBoundingClientRect(),cw=Math.round(sb.width*scale),ch=Math.round(sb.height*scale);if(glc.width!==cw||glc.height!==ch){glc.width=cw;glc.height=ch}
 var ex=Math.round((eb.left-sb.left)*scale),ew=Math.round(eb.width*scale),eh=Math.round(eb.height*scale),ey=ch-Math.round((eb.top-sb.top)*scale)-eh,tall=eb.width>sb.width*.9,m=w.me;
 var vh=tall?ch-eh:ch,as=cw/vh,back=as<1.2?11.6:10.4,j=shake>0?Math.sin(shake*70)*.12*shake:0;
 var c={x:m.x-Math.sin(cam.h)*back+j,z:m.z-Math.cos(cam.h)*back,h:cam.h,y:4+m.heave*.3,pitch:.03-m.pitch*.25,roll:m.roll*.3,f:Math.min(1.1,as*1.15),vy:as<1.2?.36:.33};D.show(w,c,[0,0,cw,vh],{car:true,mark:mark(c)});
 var asp=ew/eh,dc=D.dash(w,asp);if(asp>16/9+.01){}D.show(w,dc,[ex,ey,ew,eh],null);
 var k=Math.min(2,window.devicePixelRatio||1),ow=Math.round(eb.width*k),oh=Math.round(eb.height*k);if(over.width!==ow||over.height!==oh){over.width=ow;over.height=oh}xo.clearRect(0,0,ow,oh);
 var map=function(u,y){return [ow/2+(u-.5)*A*oh,y*oh]},sc=oh/720*1.25,bx=d.boxes||[];if(d.cor&&d.mode!=='stop')C.drawCorridor(xo,map,d.cor,bx,sc);bx.forEach(function(b){C.drawBox(xo,map,b,d.cor,sc)})}
function text(n,s){if(n.textContent!==s)n.textContent=s}
var told='',toldAt=0,note='',noteAt=-1e9,rate=1;function tell(s){note=s;noteAt=performance.now()}
function words(){var m=d.mode,b,s,t=performance.now()/1000;
 if(m==='you'){b='You are driving';s=d.conf>.6?'BaYou-X sees the lane':'BaYou-X has no lane'}
 else if(m==='auto'){var a=d.want;b=w.me.v<.3&&d.gap?'Stopped, waiting':d.blind>0?'No fresh paint':d.gap&&d.tight&&a<-.8?'Braking':a<-.7?'Easing off':d.gap&&d.gap<w.me.v*3.2?'Following':'Holding the lane';s=d.free+(d.free===13?'+':'')+(d.free===1?' chevron':' chevrons')+' free, lane '+Math.round(d.conf*100)+'%'}
 else if(m==='beep'){b=d.why==='lane'?'Lane lost':'Lane blocked';s=d.why==='lane'?'Slowing down':'It can\u2019t go around by itself yet'}else{b=w.me.v<.3?'Stopped':'Stopping';s='Nobody took the wheel'}
 if(b!==told&&(t-toldAt>.8||m!=='auto')){told=b;toldAt=t;text($('doing').firstChild,b)}text($('doing').lastChild,s);text($('mph').firstChild,''+Math.round(w.me.v*B.MPH));
 var al=m==='beep'||m==='stop';$('alarm').hidden=!al;if(al)text($('alarm').lastChild,d.why==='blocked'?'Something is blocking the lane':m==='beep'?'BaYou-X lost the lane':'BaYou-X is stopping the car');$('pads').hidden=m!=='you';text($('wheel'),m==='you'?(d.conf>.6?'Give it to BaYou-X':'Find the lines first'):'Take the wheel');
 text($('s1'),r.auto.toFixed(1));text($('s2'),r.now===undefined?'\u2013':Math.round(Math.abs(r.now)*39.37)+' in');text($('s3'),''+d.handovers);text($('s4'),''+r.crash);
 var g=performance.now()-noteAt<9000?note:!real.on?'Pretend lines':'BaYou-Light is reading the road'+' \u00b7 '+Math.round(real.ms)+' ms a look'+(set.fps?rate<.97?' \u00b7 toy clock '+Math.round(rate*100)+'%':'':'');text($('tag'),g)}
// ---- sound
var ac=null,beepAt=0,bump=0;function wake(){if(detectMode)return;if(!ac&&set.snd)try{ac=new (window.AudioContext||window.webkitAudioContext)()}catch(_){}if(ac&&ac.state==='suspended')ac.resume()}
function beep(f,len){if(!ac||!set.snd)return;var o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;o.type='square';o.frequency.value=f;g.gain.setValueAtTime(.09,t);g.gain.exponentialRampToValueAtTime(.001,t+len);o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+len)}
// ---- opening the real eyes
async function file(say){var q=await fetch('/api/light',{cache:'no-cache'});if(!q.ok){var j={};try{j=await q.json()}catch(_){}throw {code:j.detail||q.status}}tell(say);return q.arrayBuffer()}
async function open(quiet){if(detectMode)return;$('real').disabled=true;try{
  var g=null;try{g=await BXEyes.device()}catch(err){}
  if(detectMode){if(g&&g.dev&&g.dev.destroy)g.dev.destroy();return}   // the detection screen took over while the chip was opening
  if(g){real.gpu=g;real.eyes=await BXEyes.load(g,await file('Getting BaYou-Light'));if(detectMode){freeEyes();return}real.how='phone';tell('BaYou-Light is reading the road');
   g.dev.lost.then(function(){if(real.on&&real.how==='phone'){real.on=false;gen++;real.busy=false;Q=[];tell('The graphics chip let go. Tap for real eyes again');lab()}})}
  else{real.how='server';tell('This browser has no graphics engine for BaYou, the server looks instead');await see(D.look(w)).catch(function(x){throw /401/.test(x.message)?{pass:true}:x})}
  if(detectMode)return;real.on=true;real.n=0;real.busy=false;gen++;Q=[];next=w.t}
 catch(err){real.on=false;if(err.pass){if(quiet!==true){$('ask').hidden=false;$('pw').focus()}}else tell('Real eyes would not open: '+(err.code||err.message))}
 if(detectMode)return;$('real').disabled=false;lab()}
$('real').onclick=function(){if(real.on){real.on=false;gen++;Q=[];real.busy=false;next=w.t;lab()}else open()};
var askRetry=null,askWhy=$('why').textContent;
$('no').onclick=function(){$('ask').hidden=true;$('why').className='';$('why').textContent=askWhy;if(askRetry){askRetry=null;detectStatus({kind:'error',text:'Log in to run detection on your video.',retry:'upload'})}};
$('ask').firstChild.onsubmit=async function(ev){ev.preventDefault();var q=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:$('pw').value})}).catch(function(){return {status:0}});$('pw').value='';if(q.ok){$('ask').hidden=true;$('why').className='';$('why').textContent=askWhy;if(askRetry){var again=askRetry;askRetry=null;again()}else if(!detectMode)open()}else{$('why').className='bad';$('why').textContent=q.status===429?'Too many tries. Wait a minute.':q.status===401?'That is not the password.':'The server did not answer.'}};
// ---- buttons
function put(b,a,s){b.textContent='';b.append(a);var q=document.createElement('small');q.textContent=s;b.append(q)}
function menu(on){$('menu').className=on?'open':'';put($('fab'),on?'\u00d7':'+','menu');$('fab').setAttribute('aria-expanded',String(on))}
// the four instruments: the live view's own cards, in a frame that has no camera, map or GPS. They open here, over the toy
var cardShow,cardEnsure,cardName,cardFrame;
(function(){var cards=null,card='',tall=0;
function frame(){if(cards)return;cards=document.createElement('iframe');cards.id='cards';cards.title='Instruments';cards.src='/?cards';cards.onload=function(){cards.ready=!!cards.contentWindow.TreadCards;if(cards.ready&&detectMode)cards.contentWindow.TreadCards.detect(true);if(card)show(card);detectFrameReady()};document.body.appendChild(cards)}
function show(k){frame();card=k;[].forEach.call(document.querySelectorAll('[data-card]'),function(b){b.setAttribute('aria-expanded',String(b.dataset.card===k))});if(!k)cards.className='';if(cards.ready){sit();cards.contentWindow.TreadCards.show(k)}}
function sit(){   // 5px above the arch, right edges in line; on a low screen beside the arch instead
 if(!cards||!card)return;var s=cards.style,wide=card==='perc'||card==='tools'?610:377;
 if(detectMode){   // over the top of the video, so the road and all the circles stay in sight. On a low screen: between the circles
  var f=$('fab').getBoundingClientRect(),over=f.bottom-191,low2=over-47<233,w=Math.min(wide,low2?f.right-191-89:innerWidth-16),top=low2?8:47,h=Math.min(tall||233,(low2?innerHeight-8:over)-top);
  s.width=w+'px';s.left=(low2?89:Math.round((innerWidth-w)/2))+'px';s.height=h+'px';s.top=top+'px';return}
 var m=$('menu').getBoundingClientRect(),up=m.bottom-191,side=up-8<233&&m.right>610;
 var right=side?m.right-191:m.right,low=side?innerHeight-8:up;s.width=Math.min(wide,right-8)+'px';s.left=right-Math.min(wide,right-8)+'px';s.height=Math.min(tall||233,low-8)+'px';s.top=low-Math.min(tall||233,low-8)+'px'}
window.BXCard=function(h){if(!h){if(card&&cards.ready)show('');return}tall=h;sit();if(card)cards.className='on'};   // a frame still loading reports no height: that must not close the card it is about to open
window.addEventListener('resize',function(){sit();detectDraw()});
$('fab').onclick=function(){var on=$('menu').className!=='open';if(card)show('');menu(on);if(on)frame()};
$('menu').addEventListener('click',function(ev){var b=ev.target.closest('[data-card]');if(!b)return;if(b.dataset.card==='play'&&card!=='play'&&!playPressed())return;show(card===b.dataset.card?'':b.dataset.card)});
document.addEventListener('pointerdown',function(ev){if(cards&&cards.ready)cards.contentWindow.TreadCards.wake();   // a tap on this page lets Trae speak in the frame
 if($('menu').contains(ev.target))return;if(ev.target.closest&&ev.target.closest('#detectback,#detectdummy,#detectmsg,#ask'))return;if(card)show('');else menu(false)});
cardShow=show;cardEnsure=frame;cardName=function(){return card};cardFrame=function(){return cards}})();
// ---- the detection screen: one big picture, the cards over it, and the toy's memory given back first
var detectBusy=false,detectDone=false,detectRetry='',detectPic=null,detectResume=null,detectWantPlay=false,loopId=0;
function detectJob(){try{return sessionStorage.getItem('tread_detect_job')||''}catch(e){return ''}}
function freeEyes(){real.on=false;real.busy=false;if(real.eyes&&real.eyes.free)try{real.eyes.free()}catch(e){}real.eyes=null;if(real.gpu&&real.gpu.dev&&real.gpu.dev.destroy)try{real.gpu.dev.destroy()}catch(e){}real.gpu=null}
function freeToy(){   // in the tap on Choose File, before the picker opens: loop, sound, BaYou-Light and WebGL all let go
 gen++;Q=[];if(loopId)cancelAnimationFrame(loopId);loopId=0;set.snd=false;if(ac){try{ac.close()}catch(e){}ac=null}
 freeEyes();
 if(D&&D.gl){var lose=D.gl.getExtension&&D.gl.getExtension('WEBGL_lose_context');if(lose)lose.loseContext()}D=null;
 glc.width=glc.height=1;over.width=over.height=1}
function detectStatus(s){   // what the cards frame reports: uploading, waiting, analyzing, done, or a plain error with a way back
 detectBusy=s.kind==='uploading'||s.kind==='queued'||s.kind==='running';detectRetry=s.retry||'';
 if(s.kind==='done'){detectDone=true;$('detectmsg').hidden=true;var chip=$('detectengine');chip.textContent=s.engine||'';chip.hidden=!s.engine;if(detectWantPlay){detectWantPlay=false;menu(true);cardShow('play')}return}
 $('detecttext').textContent=s.text||'';$('detectmsg').hidden=!s.text;$('detectretry').hidden=!s.retry}
function detectDraw(){var c=$('detectpic'),k=Math.min(2,window.devicePixelRatio||1),w=Math.round(innerWidth*k),h=Math.round(innerHeight*k);
 if(c.width!==w||c.height!==h){c.width=w;c.height=h}
 var x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,w,h);
 if(detectPic&&detectPic.width){var sc=Math.min(w/detectPic.width,h/detectPic.height),pw=Math.round(detectPic.width*sc),ph=Math.round(detectPic.height*sc);x.drawImage(detectPic,Math.round((w-pw)/2),Math.round((h-ph)/2),pw,ph)}}   // the whole picture, never cropped or stretched
function frameCards(){var f=cardFrame();return f&&f.ready?f.contentWindow.TreadCards:null}
function detectFrameReady(){var tc=frameCards();if(!tc)return;tc.detect(true);if(detectResume){var id=detectResume;detectResume=null;tc.resume(id)}}
function enterDetect(push){detectMode=true;document.documentElement.className='detect';$('detect').appendChild($('menu'));menu(false);detectDraw();
 if(push)try{history.pushState({bxDetect:1},'', '/admin/toy?detect')}catch(e){}}
function resumeJob(){var id=detectJob();if(!id)return false;detectStatus({kind:'loading',text:'Loading your video\u2026'});detectResume=id;cardEnsure();detectFrameReady();return true}
function playPressed(){   // Playback in the menu, from the toy or from the detection screen
 if(detectMode){if(detectDone){var tc=frameCards();if(tc)tc.play();return true}detectStatus({kind:'error',text:'No video yet. Open Tools to add one.',retry:'pick'});return false}
 if(detectJob()){freeToy();enterDetect(true);detectWantPlay=true;resumeJob();return false}
 tell('No video yet. Open Tools to add one.');return false}
window.BXDetectPick=function(){if(detectMode)return;freeToy();enterDetect(true);var tc=frameCards();if(tc)tc.detect(true);cardShow('tools')};   // the tap on Choose File, before the picker
window.BXDetectFrame=function(pic){detectPic=pic;detectDraw()};
window.BXDetectStatus=detectStatus;
window.BXDetectJob=function(id){try{if(id)sessionStorage.setItem('tread_detect_job',id);else sessionStorage.removeItem('tread_detect_job')}catch(e){}};
window.BXDetectToolsClosed=function(){if(cardName())cardShow('');menu(false)};
window.BXDetectLogin=function(again){askRetry=again;$('why').className='';$('why').textContent='Log in to run detection on your video. That is only for you.';$('ask').hidden=false;$('pw').focus()};
$('detectretry').onclick=function(){var tc=frameCards();
 if(detectRetry==='upload'&&tc)tc.retryUpload();
 else if(detectRetry==='poll')resumeJob();
 else{menu(true);cardShow('tools');detectStatus({kind:'error',text:'Pick your video again.'})}};
function leaveDetect(fromPop){if(detectBusy&&!confirm('Your video is still being analyzed. Leave the detection screen?')){if(fromPop)try{history.pushState({bxDetect:1},'', '/admin/toy?detect')}catch(e){}return}
 var tc=frameCards();if(tc)tc.stop();detectPic=null;location.replace('/admin/toy')}   // fresh, like the first login; the page behind is already dark
$('detectback').onclick=function(){leaveDetect(false)};
addEventListener('popstate',function(){if(detectMode)leaveDetect(true)});
function startDetect(){enterDetect(false);try{history.replaceState({bxDetect:1},'', '/admin/toy?detect');history.pushState({bxDetect:1},'', '/admin/toy?detect')}catch(e){}   // the phone's back button lands here too
 if(!resumeJob()){detectStatus({kind:'error',text:'Pick your video again.'});menu(true);cardShow('tools')}}
function lab(){put($('fps'),set.fps?set.fps+(set.fps===1?' look':' looks'):'Real clock',set.fps?'a second':'full speed');put($('paint'),{good:'Good',mixed:'Mixed',bad:'Bad'}[set.paint],'paint');put($('road'),'New road','now '+w.seed);put($('snd'),'Sound',set.snd?'on':'off');menu($('menu').className==='open');$('real').hidden=!window.BX_SERVER;text($('real'),real.on?'Pretend lines':'Use real eyes')}
$('wheel').onclick=function(){if(d.mode!=='you')d.mode='you';else if(d.conf>.6){d.mode='auto';keys={}}};
$('cut').onclick=function(){if(!w.cutIn())tell('No room to cut you off right now')};$('brk').onclick=function(){if(!w.brakeCheck())tell('Not now, something is in the way')};$('block').onclick=function(){if(!w.block())tell('Someone is already right in front of you')};$('road').onclick=function(){var a=real.on;fresh(1+Math.random()*9999|0);real.on=a;lab()};
$('fps').onclick=function(){var o=real.on?[10,5,2,0]:[10,5,2,1];set.fps=o[(o.indexOf(set.fps)+1)%o.length];next=w.t;lab()};
$('paint').onclick=function(){set.paint={mixed:'bad',bad:'good',good:'mixed'}[set.paint];w.paint=set.paint;lab()};$('snd').onclick=function(){set.snd=!set.snd;wake();lab()};
document.addEventListener('pointerdown',wake);
[].forEach.call(document.querySelectorAll('#pads button'),function(b){var k=b.dataset.k,off=function(){keys[k]=false};b.addEventListener('pointerdown',function(ev){keys[k]=true;try{b.setPointerCapture(ev.pointerId)}catch(_){}});['pointerup','pointercancel','lostpointercapture'].forEach(function(n){b.addEventListener(n,off)});b.addEventListener('contextmenu',function(ev){ev.preventDefault()})});
var KEY={ArrowLeft:'l',ArrowRight:'r',ArrowUp:'g',ArrowDown:'b',a:'l',d:'r',w:'g',s:'b'};
addEventListener('keydown',function(ev){if(detectMode)return;var k=KEY[ev.key];if(k&&ev.target.tagName!=='INPUT'){ev.preventDefault();if(d.mode!=='you')d.mode='you';keys[k]=true}});addEventListener('keyup',function(ev){var k=KEY[ev.key];if(k)keys[k]=false});addEventListener('blur',function(){keys={}});
if(detectMode)startDetect();else{fresh();lab();if(window.BX_SERVER)open(true)}   // already signed in on this phone: the real eyes start by itself
var last=0,acc=0,T=window.BXT={stop:false,fresh:fresh,set:set,real:real,open:open,draw:function(){draw();words()},get:function(){return {w:w,d:d,r:r}},   // for the tests: run the toy as fast as this machine can
 run:async function(s,each){var end=w.t+s;while(w.t<end-1e-6){if(tick(1/60)){cam.h+=(w.me.h-cam.h)*.14;if(each)each()}else await new Promise(function(f){setTimeout(f,0)})}}};
function loop(n){if(detectMode)return;loopId=requestAnimationFrame(loop);if(T.stop)return;var ms=n-last,dt=Math.min(.1,ms/1000||0);last=n;
 if(document.visibilityState==='visible'&&ms<500){slow+=(ms-slow)*.03;if(slow>38&&scale>.8){scale=Math.max(.8,scale*.85);slow=20}}                       // a slower phone gets fewer dots, not fewer pictures
 var want=real.on&&set.fps?cl(1000/set.fps/Math.max(1,real.ms*1.08),.02,1):1;rate+=(want-rate)*.1;acc+=dt*rate;var did=0;while(acc>=1/60){if(!tick(1/60)){acc=0;break}acc-=1/60;did++}
 cam.h+=(w.me.h-cam.h)*(1-Math.pow(.86,did));shake=Math.max(0,shake-dt);draw();words()}
if(!detectMode)loopId=requestAnimationFrame(loop)})();
