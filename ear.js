/* Trae's ear. It listens only after a press, and only until you stop talking. The phone's own speech service turns the sound into words; the sound never comes to this server.
   A phone without one: can() is false, and nothing on the screen promises it. */
(function(root){
'use strict';
var LONG=13000,DEAF=6000;                                                 // ms: the longest one press listens; how long it waits for a first word
/* what a phone makes of his name */
function tidy(s){return String(s||'').replace(/\s+/g,' ').trim().replace(/^(?:hey|hi|ok|okay|hello)[, ]+(?:trae|tray|trey|tre|trade|tree|troy|dre|dray|train|try)\b[, ]*/i,'').replace(/^(?:trae|trey)\b[, ]*/i,'').trim()}
/* he asked "Want to go?": yes, no, next, or which one (0, 1, 2). Anything else is a new wish: '' */
function reply(s){
  var l=tidy(s).toLowerCase().replace(/[.,!?’']/g,'').replace(/ ?\b(?:please|thanks|thank you|trae|trey)$/,'').trim(),m;
  if(/^(?:(?:yes|yeah|yep|yup|sure|ok|okay|alright|all right|ja|oui|s[ií]) ?)*(?:go|go there|lets go|do it|take me(?: there)?|that one|this one|sounds good|perfect|start|start it|stop there|please|id like that|the closest(?: one)?|closest)?$/.test(l)&&l)return'yes';
  if(/^(?:no ?)?(?:the )?(?:next|next one|another|another one|other one|something else|what else|a different one|anything else)$/.test(l))return'next';
  if(/^(?:no|nope|nah|no thanks|never ?mind|cancel|stop|forget it|not now|nein|non)$/.test(l))return'no';
  m=/^(?:the |number )?(first|second|third|one|two|three|1|2|3)(?: one)?$/.exec(l);return m?{first:0,one:0,1:0,second:1,two:1,2:1,third:2,three:2,3:2}[m[1]]:''}
/* the phone is not sure what it heard and has a few guesses: the first one that makes sense to him (ok) */
function best(t,alts,ok){return[t].concat(alts||[]).filter(function(x){return x&&ok(x)})[0]||t}
/* a sentence can come in several pieces, each with its own guesses: the whole sentence again with one piece changed at a time */
function others(R){var A=[],i,j;function first(k){return R[k][0].transcript}for(i=0;i<R.length;i++)for(j=1;j<R[i].length&&A.length<13;j++)A.push(tidy(Array.prototype.map.call(R,function(p,k){return k===i?p[j].transcript:first(k)}).join(' ')));return A}
var api={others:others,best:best,tidy:tidy,reply:reply};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
var R=root.SpeechRecognition||root.webkitSpeechRecognition,off=false,now=null;
function sound(kind){try{if(navigator.audioSession)navigator.audioSession.type=kind}catch(e){}}   // iPhone: ears and voice are two settings
api.can=function(){return !!R&&!off};
/* o: lang, open() once the microphone is really on, part(words so far), done(words, what else it could have been), fail(why). byHand: a finger asked for it. once: no second try when nothing was said */
api.hear=function(o,byHand,once){
  api.drop();var r,me=now={},text='',alts=[],t=0,over=false,on=false,tries=once?1:0;
  function open(){if(!on&&!over&&!me.gone){on=true;if(o.open)o.open()}}
  function end(why){if(over)return;
    if(why==='nothing'&&byHand&&!tries&&!me.enough&&!me.gone){tries=1;clearTimeout(t);setTimeout(start,144);return}   // some phones give up before the first word: once more, by itself
    over=true;clearTimeout(t);if(now===me)now=null;sound('playback');if(me.gone)return;if(why)o.fail(tries&&!once&&why==='blocked'?'nothing':why);else o.done(tidy(text),alts)}
  function start(){if(me.gone||over)return;if(me.enough){end('nothing');return}
  try{var q=r=new R();me.r=r;r.onstart=function(){setTimeout(open,987)};r.onaudiostart=open;sound('play-and-record');r.lang=o.lang||'en-US';r.interimResults=true;r.continuous=false;r.maxAlternatives=5;
    r.onresult=function(e){if(q!==r)return;open();text='';for(var i=0;i<e.results.length;i++)text+=e.results[i][0].transcript+' ';text=text.trim();alts=others(e.results);if(!me.gone&&!over&&text){clearTimeout(t);t=setTimeout(function(){api.enough()},LONG);o.part(text)}};
    r.onerror=function(e){if(q!==r)return;q.bad=1;var k=e.error;if((!tries||once)&&(k==='not-allowed'||k==='service-not-allowed')&&byHand)off=true;if(text&&k!=='not-allowed')end();else end(k==='no-speech'||k==='aborted'?'nothing':k==='network'?'network':k==='not-allowed'||k==='service-not-allowed'||k==='audio-capture'?'blocked':'nothing')};
    r.onend=function(){if(q!==r||q.bad&&tries&&!once)return;end(text?'':'nothing')};
    t=setTimeout(function(){api.enough()},DEAF+3000);r.start()}
  catch(e){end('blocked')}}
  start()};
/* that was all: take what was said */
api.enough=function(){var m=now;if(!m||!m.r)return;m.enough=true;try{m.r.stop()}catch(e){}setTimeout(function(){if(now===m)try{m.r.onend()}catch(e){}},1300)};
api.drop=function(){var m=now;if(!m)return;m.gone=true;now=null;try{m.r.abort()}catch(e){}sound('playback')};
api.on=function(){return !!now};
root.TreadEar=api;
})(typeof window!=='undefined'?window:globalThis);
