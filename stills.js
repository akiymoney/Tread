/* Still pictures that teach BaYou, from a drive that is being recorded. Clean camera picture, no boxes, no place, no name.
   Only after a yes, asked once before the first recording. Each one leaves in the background right after it was taken; without a signal it waits on this phone for the next one. */
(function(root){
var MARKS=[1,2,3,5,8,13,21];      // minutes into the drive. Nothing before the first one
function due(s,secs,speed){       // s:{i:0}. Standing still: wait, or let this one go when the next is here. speed null: not known
  while(s.i<MARKS.length-1&&secs>=MARKS[s.i+1]*60)s.i++;
  if(s.i>=MARKS.length||secs<MARKS[s.i]*60||(speed!=null&&speed<1.5))return 0;
  return MARKS[s.i++]}
if(typeof module!=='undefined'&&module.exports){module.exports={due:due,MARKS:MARKS};return}
if(root.TREAD_CARDS)return;

var MOST=34,OLD=13*864e5,on=null,drive=null,card=null,answer=null,busy=false;
function said(v){try{if(v!==undefined)localStorage.setItem('tread-teach',v);return localStorage.getItem('tread-teach')||''}catch(e){return v||'no'}}   // no place to remember it: never ask again and again, never send
function ready(){return on||(on=fetch('/api/stills').then(function(r){return r.json()}).then(function(j){return!!j.on}).catch(function(){on=null;return false}))}
function box(mode,f){return new Promise(function(ok,no){var r=indexedDB.open('tread-stills',1);r.onupgradeneeded=function(){r.result.createObjectStore('q',{keyPath:'name'})};r.onerror=function(){no(r.error)};
  r.onsuccess=function(){var d=r.result,t=d.transaction('q',mode),q=f(t.objectStore('q'));t.oncomplete=function(){d.close();ok(q&&q.result)};t.onerror=t.onabort=function(){d.close();no(t.error)}}})}
function keep(name,blob){return box('readwrite',function(s){return s.put({name:name,at:Date.now(),blob:blob})}).then(function(){return box('readonly',function(s){return s.getAll()})}).then(function(all){
  var gone=all.sort(function(a,b){return b.at-a.at}).slice(MOST);return gone.length&&box('readwrite',function(s){gone.forEach(function(x){s.delete(x.name)})})})}
function drop(name){return box('readwrite',function(s){return s.delete(name)})}
function send(){   // one after the other. No signal or a busy server: they stay here for the next time
  if(busy||said()!=='yes'||navigator.onLine===false)return Promise.resolve();busy=true;
  return ready().then(function(yes){if(!yes)return;return box('readonly',function(s){return s.getAll()}).then(function(all){
    return all.reduce(function(p,x){return p.then(function(go){if(!go||said()!=='yes')return false;if(Date.now()-x.at>OLD)return drop(x.name).then(function(){return true});
      return TreadMaps.still(x.blob,x.name).then(function(r){if(r.ok||r.status===400||r.status===413)return drop(x.name).then(function(){return true});return false})})},Promise.resolve(true))})}).catch(function(){}).then(function(){busy=false})}

function close(go){if(!card||card.hidden)return;card.hidden=true;var f=answer;answer=null;if(f)f(!!go)}
function ask(){   // true: go on and record. false: he closed the card
  if(said())return Promise.resolve(true);
  return Promise.race([ready(),new Promise(function(r){setTimeout(r,3000,false)})]).then(function(yes){if(!yes||said())return true;
    if(!card){card=document.createElement('div');card.id='teach';card.className='nvlist';card.setAttribute('role','dialog');card.setAttribute('aria-label','Help BaYou learn the road');
      card.innerHTML='<b>Help BaYou learn the road?</b><p>While you record, Treadrive takes a still picture from time to time and uses it to train its road vision. Sent without your name or GPS location. A picture can show other cars, people, faces and license plates. Your video stays on your phone.</p><div><button type="button" data-a="yes">Yes</button><button type="button" data-a="no">No, just record</button></div><small>You can change this behind ⓘ.</small>';
      card.onclick=function(e){var a=e.target.dataset&&e.target.dataset.a;if(!a)return;choose(a);close(true)};(document.getElementById('driver')||document.body).appendChild(card)}
    card.hidden=false;return new Promise(function(r){answer=r})})}
function choose(a){said(a);if(a!=='yes')box('readwrite',function(s){return s.clear()}).catch(function(){});label()}
document.addEventListener('pointerdown',function(e){if(card&&!card.hidden&&!(e.target.closest&&e.target.closest('#teach,#nv-rec')))close()},true);
document.addEventListener('keydown',function(e){if(e.key==='Escape')close()});

function label(){var b=document.getElementById('nvteach'),p=b&&b.closest('p');if(!b)return;ready().then(function(yes){p.hidden=!yes});var y=said()==='yes';b.textContent=y?'Sharing on':'Sharing off';b.setAttribute('aria-pressed',String(y))}
var b=document.getElementById('nvteach');if(b){b.onclick=function(){choose(said()==='yes'?'no':'yes')};label()}

root.TreadStills={ask:ask,close:close,asking:function(){return!!(card&&!card.hidden)},
  begin:function(){drive={i:0,id:Array.from(crypto.getRandomValues(new Uint8Array(4)),function(v){return('0'+v.toString(16)).slice(-2)}).join('')}},
  tick:function(secs,speed,take){if(!drive||said()!=='yes')return;var m=due(drive,secs,speed),id=drive.id;if(!m)return;   // take(): the clean picture
    Promise.resolve().then(take).then(function(blob){if(blob&&said()==='yes')return keep(id+'-'+('0'+m).slice(-2),blob).then(send)}).catch(function(){})},
  end:function(){drive=null;setTimeout(send,3000)}};
setTimeout(send,8000);root.addEventListener('online',function(){setTimeout(send,3000)});
})(typeof window!=='undefined'?window:globalThis);
