/* Download and Share, the same two pills everywhere: the info card, the banner and /download.
   Download: one tap and the phone's own window asks. Where a phone does not allow that, the pill still answers: one short line with the symbol to look for, nothing before the tap. */
(function(root){
'use strict';
var URL_='https://www.treadrive.com/download',WAIT=3000;
var SHARE='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg>',DOTS='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v.1M12 12v.1M12 19v.1" stroke-width="4"/></svg>';
/* what this phone can do. caged = the browser inside another app, which can not download: one tap leads out of it */
function kind(ua,touch,platform){var ip=/iPhone|iPad|iPod/.test(ua)||platform==='MacIntel'&&touch>1,cage=/FBAN|FBAV|Instagram|MicroMessenger|TikTok|musical_ly|Snapchat|; wv\)/.test(ua);return(ip?'ios':/Android/.test(ua)?'android':'desk')+(cage?'-caged':'')}
function out(k){return k==='android-caged'?'intent://www.treadrive.com/download#Intent;scheme=https;package=com.android.chrome;end':k==='ios-caged'?'x-safari-'+URL_:''}
function hint(k){return k.indexOf('ios')===0?(k==='ios'?'Tap '+SHARE+' then <b>Add to Home Screen</b>':'Open in <b>Safari</b>'):k==='android-caged'?'Open in <b>Chrome</b>':k==='android'?'Tap '+DOTS+' then <b>Install</b>':'Open <b>treadrive.com</b> on your phone'}
if(typeof module!=='undefined'){module.exports={kind:kind,out:out,hint:hint};return}
var ask=null,has=false,subs=[],K=kind(navigator.userAgent,navigator.maxTouchPoints,navigator.platform);
function inside(){return navigator.standalone===true||['standalone','fullscreen'].some(function(d){return root.matchMedia&&root.matchMedia('(display-mode: '+d+')').matches})}
function mem(v){try{var k=JSON.parse(localStorage.getItem('tread-install'))||{};if(v===undefined)return !!k.has;if(v)k.has=1;else delete k.has;localStorage.setItem('tread-install',JSON.stringify(k))}catch(e){}return !!v}
function set(v){has=v;mem(v);subs.forEach(function(f){f()})}
has=mem();if(inside())set(true);
root.addEventListener('beforeinstallprompt',function(e){e.preventDefault();ask=e;set(false)});           // the browser offers it, so it is not on this phone (any more)
root.addEventListener('appinstalled',function(){ask=null;set(true)});
if(navigator.getInstalledRelatedApps)navigator.getInstalledRelatedApps().then(function(l){if(l.length&&!ask)set(true);else if(!l.length&&K==='android'&&!inside())set(false)}).catch(function(){});
/* b = the pill, h = the line under it. Resolves to true when the phone's own window was shown */
function download(b,h){
 function prompt(){var q=ask;ask=null;h.hidden=true;q.prompt();return Promise.resolve(q.userChoice).then(function(){return true},function(){return true})}
 if(ask)return prompt();
 var go=out(K);function tell(){h.innerHTML=hint(K);h.hidden=false;return false}
 if(go){location.href=go;return new Promise(function(f){setTimeout(function(){f(tell())},1500)})}
 if(K==='ios'||!('onbeforeinstallprompt' in root))return Promise.resolve(tell());
 var was=b.textContent;b.disabled=true;b.textContent='One moment';                                      // the browser is sometimes a few seconds late with its offer
 return new Promise(function(f){var t0=Date.now(),t=setInterval(function(){if(!ask&&!has&&Date.now()-t0<WAIT)return;clearInterval(t);b.disabled=false;b.textContent=was;subs.forEach(function(s){s()});
  if(!ask){f(has?false:tell());return}try{prompt().then(f)}catch(e){f(tell())}},100)})}
function share(b){var was='Share',say=function(t){b.textContent=t;setTimeout(function(){b.textContent=was},3000)};
 if(navigator.share){navigator.share({title:'Treadrive',url:URL_}).catch(function(){});return}
 (navigator.clipboard?navigator.clipboard.writeText(URL_):Promise.reject()).then(function(){say('Link copied')},function(){say('treadrive.com/download')})}
root.TreadApp={inside:inside,has:function(){return has},download:download,share:share,change:function(f){subs.push(f);f()}};
})(typeof window!=='undefined'?window:globalThis);
