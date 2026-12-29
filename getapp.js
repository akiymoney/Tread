/* Download and Share, the same two pills everywhere: the info card, the banner and /download.
   Download: one tap and the phone's own window asks. Where a phone does not allow that, the pill still answers: one short line with the symbol to look for, nothing before the tap.
   Share: a code that someone beside you points a camera at, and under it the way to send the link. */
(function(root){
'use strict';
var URL_='https://www.treadrive.com/download',WAIT=3000;
var SHARE='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg>',DOTS='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v.1M12 12v.1M12 19v.1" stroke-width="4"/></svg>';
/* what this phone can do. caged = the browser inside another app, which can not download: one tap leads out of it */
function kind(ua,touch,platform){var ip=/iPhone|iPad|iPod/.test(ua)||platform==='MacIntel'&&touch>1,cage=/FBAN|FBAV|Instagram|MicroMessenger|TikTok|musical_ly|Snapchat|; wv\)/.test(ua);return(ip?'ios':/Android/.test(ua)?'android':'desk')+(cage?'-caged':'')}
function out(k){return k==='android-caged'?'intent://www.treadrive.com/download#Intent;scheme=https;package=com.android.chrome;end':k==='ios-caged'?'x-safari-'+URL_:''}
function hint(k){return k.indexOf('ios')===0?(k==='ios'?'Tap '+SHARE+' then <b>Add to Home Screen</b>':'Open in <b>Safari</b>'):k==='android-caged'?'Open in <b>Chrome</b>':k==='android'?'Tap '+DOTS+' then <b>Install</b>':'Open <b>treadrive.com</b> on your phone'}
/* the code: https://www.treadrive.com, 25 x 25, one row = 7 hex digits. No code maker and no picture to load, so it is there without a signal too */
var N=25,CODE='1fc757f1048a41175b35d1754e5d175695d10533411fd557f001560017c7e7c18365a21de2ffb11033a11aebef7101c1aa11436fb169a4b11be3bf4001d9181fc8d57105411b175fff4175a25f175080d10465b91fd7c3f';
function dark(x,y){return parseInt(CODE.substr(y*7,7),16)>>(N-1-x)&1}
function code(){var d='',x,y,w;for(y=0;y<N;y++)for(x=0;x<N;x+=w||1){w=0;while(x+w<N&&dark(x+w,y))w++;if(w)d+='M'+x+' '+y+'h'+w+'v1h-'+w+'z'}return d}
if(typeof module!=='undefined'){module.exports={kind:kind,out:out,hint:hint,dark:dark,code:code,size:N};return}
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
function send(b){var was='Send link',say=function(t){b.textContent=t;setTimeout(function(){b.textContent=was},3000)};
 if(navigator.share){navigator.share({title:'Treadrive',url:URL_}).catch(function(){});return}
 (navigator.clipboard?navigator.clipboard.writeText(URL_):Promise.reject()).then(function(){say('Link copied')},function(){say('treadrive.com/download')})}
/* one tap, one code, as big as the screen allows. Any tap beside the pill closes it, and by itself after 89 seconds: it never stays over a map */
var card=null,shut=0;
function share(b){
 if(!root.HTMLDialogElement||!HTMLDialogElement.prototype.showModal){send(b);return}
 if(!card){var st=document.createElement('style');st.textContent='#tellqr{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;border:0;padding:21px;box-sizing:border-box;background:#0a1726;color:#e8f3fb;font:700 21px/1.3 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center;cursor:pointer}#tellqr[open]{display:flex;align-items:center;justify-content:center;gap:21px 34px;flex-flow:column}#tellqr>svg{display:block;box-sizing:border-box;width:min(100%,377px,61.8svh);height:auto;padding:min(8%,34px);border-radius:21px;background:#fff}#tellqr>div{display:grid;gap:21px;justify-items:center}#tellqr button{min-height:55px;padding:0 34px;border:0;border-radius:34px;background:none;color:inherit;box-shadow:inset 0 0 0 2px #1f3d56;font:inherit;font-size:17px;cursor:pointer}#tellqr button:focus-visible{outline:3px solid #3fe0ff;outline-offset:3px}@media(orientation:landscape) and (max-height:610px){#tellqr[open]{flex-flow:row}#tellqr>svg{width:min(50%,82svh);padding:21px}}';document.head.appendChild(st);
  card=document.createElement('dialog');card.id='tellqr';card.setAttribute('aria-label','Share Treadrive');card.innerHTML='<svg viewBox="0 0 '+N+' '+N+'" role="img" aria-label="Code that opens treadrive.com" shape-rendering="crispEdges"><path fill="#0a1726" d="'+code()+'"/></svg><div><span>treadrive.com</span><button type="button">Send link</button></div>';
  card.onclick=function(e){var s=e.target.closest('button');if(s)send(s);else card.close()};card.addEventListener('close',function(){clearTimeout(shut)});document.body.appendChild(card)}
 card.showModal();clearTimeout(shut);shut=setTimeout(function(){card.close()},89000)}
root.TreadApp={inside:inside,has:function(){return has},download:download,share:share,change:function(f){subs.push(f);f()}};
})(typeof window!=='undefined'?window:globalThis);
