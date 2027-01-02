/* Trae's box: one small pill on the edge of the map. Tap it, say in your own words what you want, put the phone down.
   The common sentences, every address and most questions his book can answer (know.js) are understood right here. Only the rest is asked of the server (ask.py), as bare words, without where you are.
   While the car moves nobody types: the same pill becomes one press to talk (ear.js). He listens, answers out loud and, when he asked something, listens again.
   A phone that can't listen: then the pill is gone while the car moves. */
(function(root){
'use strict';
var KIND={gas:'gas( station)?s?|petrol|fuel',food:'food|restaurants?|something to eat|places? to eat|lunch|dinner|breakfast',parking:'parking( lot| garage| spot)?',coffee:'coffee( shop)?s?|caf[eé]s?',charging:'(ev |car )?(charger|charging( station)?)s?',
  restroom:'restrooms?|bathrooms?|toilets?',atm:'atms?|cash( machine)?',bank:'banks?',supermarket:'supermarkets?|grocery( store)?s?|groceries',pharmacy:'pharmac(y|ies)|drug ?stores?',hospital:'hospitals?|emergency room|er',hotel:'hotels?|motels?',
  carwash:'car ?wash(es)?',mechanic:'mechanics?|auto repair( shop)?|car repair( shop)?|garage',park:'parks?',mall:'malls?|shopping (mall|center)s?',police:'police( station)?',post:'post office',airport:'airports?',rest:'rest ?(?:areas?|stops?)|places? to rest|welcome centers?|service plazas?',camping:'camping|camp ?(?:grounds?|sites?)|rv parks?|places? to camp'};
var SAY={gas:'Gas',food:'Food',parking:'Parking',coffee:'Coffee',charging:'Charging',restroom:'Restroom',atm:'ATM',bank:'Bank',supermarket:'Groceries',pharmacy:'Pharmacy',hospital:'Hospital',hotel:'Hotel',carwash:'Car wash',mechanic:'Mechanic',park:'Park',mall:'Mall',police:'Police station',post:'Post office',airport:'Airport',rest:'Rest stop',camping:'Campground'};
var STAY={airport:1,hospital:1,hotel:1,camping:1};                                 // these are where a trip ends, the others are stops on the way
var FAST=5.8,CALM=3400,ASKS=3;                                           // m/s: 13 mph; ms the car has to stand before the pill is back; how many to choose from
function kind(t){for(var k in KIND)if(new RegExp('^('+KIND[k]+')$','i').test(t))return k;return''}
var GO=/^(?:(?:i (?:want|need|would like|have)|i'd like|let'?s|we need) to (?:go|get|drive|head)|(?:please )?(?:take|bring|drive|get|guide|navigate) (?:me|us)|go|drive|navigate|head|directions?|route|let'?s go)(?: to| back)?(?: to)? /i,
    ROUTE=/^(?:(?:find|get|give|show|start|plan)(?: me)?|i need|what(?:'s| is))?(?: (?:the|a|my))?(?: (?:fast|fastest|quick|quickest|best|current|shortest|short))*(?: current)? ?(?:route|way|directions?) to /i,
    FIND=/^(?:find|show|where(?:'s| is| are)|any|is there(?: any(?:where)?)?|are there(?: any)?|where can (?:i|we) (?:get|find|buy|eat)|look for|search(?: for)?|i need|i want|need)(?: me)?(?: (?:a|an|the|some|any))? /i,
    NEAR=/^(?:the |a |an |some )?(?:nearest|closest|next) /i;
/* a sentence -> what to do, or null: then the server is asked */
function parse(s){
  var t=String(s||'').replace(/[“”"]/g,'').replace(/\s+/g,' ').trim().replace(/^(?:hey |ok |hi )?trae[,:]? /i,'').replace(/^(?:can|could|would) you (?:please )?|^please /i,'').replace(/[\s.!?,]*(?:please|thanks|thank you)?[\s.!?]*$/i,''),l=t.toLowerCase(),m;
  if(!t)return null;
  if(/^(?:stop|cancel|end|clear|quit)(?: (?:the|this|my))?(?: (?:route|trip|navigation|drive|directions))?$/.test(l))return{do:'cancel'};
  if(/^(?:be |keep )?(?:quiet|silent|silence|mute|hush|shh+|shut up)(?: trae)?$|^stop talking$/.test(l))return{do:'quiet'};
  if(/^(?:unmute|speak|talk|talk to me|you can talk(?: again| now)?|speak up)$/.test(l))return{do:'talk'};
  if(/^(?:eta|say eta|(?:when|what time) (?:do|will|are|am|would) (?:we|i|you) .*(?:there|arrive|home|be there)|(?:how (?:long|far|much longer))(?: (?:is it|to go|left|until .*|till .*|do we have|now))?(?: left)?|are we there yet)$/.test(l))return{do:'eta'};
  if(/^(?:i'?m|i am|we'?re|we are) (?:so |really |very |getting )?(?:hungry|starving)$/.test(l.replace(/’/g,"'")))return{do:'list',kind:'food',nearest:true,stop:false};
  if(/^(?:i|we) (?:really )?(?:need|have|gotta|got) (?:to )?(?:pee|go to the (?:bathroom|restroom|toilet))$/.test(l))return{do:'list',kind:'restroom',nearest:true,stop:false};
  if(/(?:low on|out of|need(?: some| to get)?) (?:gas|fuel)$/.test(l))return{do:'list',kind:'gas',nearest:true,stop:false};
  if(/^(?:(?:take|use|find|show|give me|i want|switch to|change to|go) )?(?:the |a |on the )?(?:free|toll[- ]?free) (?:way|route|road|one)$|^(?:(?:go|drive|find a way|a way|route|a route|find a route) )?(?:avoid|avoiding|no|without|skip)(?: the| any| all)? tolls?(?: roads?)?$/.test(l))return{do:'free'};
  if(/^(?:(?:is|are) there |does (?:this|the|my|our) (?:way|route|trip) have |do (?:we|i) (?:have to |need to )?(?:pay|have) |will (?:we|i) (?:have to )?pay )?(?:any |a |some )?tolls?(?: roads?)?(?: (?:on|along) (?:the|this|my|our) (?:way|route|trip|road))?(?: ahead)?$/.test(l))return{do:'tolls'};
  m=/[.,;]?\s*(?:and |but |please )*(?:avoiding|avoid|without|with no|no)(?: the| any| all)? tolls?(?: roads?)?$/i.exec(t);if(m&&m.index>2){var w=parse(t.slice(0,m.index));if(w&&w.do==='go')w.free=true;return w&&w.do==='go'?w:null}
  if(/^(?:i(?:'m| am|'ve| have)? (?:just )?parked(?: (?:right )?here)?|(?:remember|save|mark|keep) (?:where (?:i|we)(?:'m| am)? parked|(?:this|my|our|the) (?:parking(?: spot| space)?|spot|car)))$/.test(l.replace(/’/g,"'")))return{do:'park'};
  if(/^(?:forget|delete|remove) (?:(?:where )?(?:i|we) parked|my (?:car|parking(?: spot)?))$/.test(l))return{do:'unpark'};
  if(/^(?:where(?:'s| is| did| have)? (?:(?:i|we) (?:left? |put )?(?:park(?:ed)?|my car|the car)(?: (?:my|the|our) car)?|(?:my|the|our) car)(?: parked)?|(?:(?:find|show me|locate) (?:my|the|our) car)|(?:(?:take|bring|walk|guide|lead) (?:me|us) |(?:go|walk|directions) )(?:back )?to (?:my|the|our) (?:parked )?car|i (?:can't|cannot|can’t) find my car|back to (?:my|the) car)$/.test(l.replace(/’/g,"'")))return{do:'car'};
  m=/^(?:is|are) (?:(it|they|this place|that place|the place)|(.{2,55}?)) (?:still |even )?open(?: (?:today|tonight|now|right now|yet|when (?:we|i) (?:get|arrive)(?: there)?))?$/i.exec(t)||/^(?:when|what time|how late|until when) (?:does|do|is|are) (?:(it|they|this place|that place|the place)|(.{2,55}?)) (?:open|close|open until|open till)(?: (?:today|tonight|up))?$/i.exec(t)||/^()(?:opening |business |store )?hours$/i.exec(t);
  if(m&&!/^(?:there|any|anything|something|the road|the way|traffic|the (?:freeway|highway|bridge|border))\b/i.test(m[2]||''))return{do:'open',place:(m[2]||'').replace(/^(?:the|a) /i,'')};
  var r=t.replace(/[.,;]?\s*(?:and |then |and then )?(?:please )?(?:start|begin|go|start (?:it|the route|driving|now)|start it now)$/i,'')||t,stop=/ (?:on the way|along the way|first|on my route|on our way)$/i.test(r),go=false,near=false,show=false;
  r=r.replace(/ (?:on the way|along the way|first|on my route|on our way)$/i,'').replace(/[\s.,;]+$/,'');
  if(ROUTE.test(r)){r=r.replace(ROUTE,'');go=true}else if(GO.test(r+' ')&&GO.test(r)){r=r.replace(GO,'');go=true}
  else if(FIND.test(r)){r=r.replace(FIND,'');show=true}
  if(/ (?:near me|nearby|close by|close to me|around here|around|near here|right now)$/i.test(r)){r=r.replace(/ (?:near me|nearby|close by|close to me|around here|around|near here|right now)$/i,'');near=true}
  if(NEAR.test(r)){r=r.replace(NEAR,'');near=true;if(show){show=false;go=true}}
  r=r.replace(/^(?:the|a|an|some|my|to) /i,'').trim();
  if(/^home$/i.test(r)||/^(?:nach hause|à la maison|a casa|回家)$/i.test(l))return{do:'go',place:'home',stop:stop};
  if(/^(?:work|the office|office|job)$/i.test(r)||/^(?:zur arbeit|au travail|al trabajo|去上班)$/i.test(l))return{do:'go',place:'work',stop:stop};
  var k=kind(r);if(k)return{do:go||stop?'go':'list',kind:k,nearest:near||!STAY[k],stop:stop};
  if(/^\d+[a-z]?\s+\S*[^\d\s]/i.test(r)&&r.length<89&&!/\b(?:minutes?|hours?|miles?|km|dollars?|people)\b/i.test(r))return{do:'go',place:r,stop:stop};
  if(go&&r.length>1&&r.length<55&&!/\b(?:and|then|but|with|without|avoid|after|before|via|where|somewhere|something)\b|[,;?]/i.test(r))return{do:'go',place:r,nearest:near,stop:stop};
  return null}
function words(s){return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g,'').split(/[^\p{L}\p{N}]+/u).filter(Boolean)}
/* a place this phone already knows, by its name: the bakery you went to last week */
function mine(q,P){var W=words(q);if(!W.length||W.join('').length<3)return null;return(P.recent||[]).filter(function(p){var N=words(p.label.split(',')[0]);return W.every(function(w){return N.some(function(n){return n===w||w.length>3&&n.indexOf(w)===0})})})[0]||null}
/* one clear answer, or the few it could be. far(p) = meters */
function pick(L,q,near,far){
  L=L.filter(function(p,i){return !L.slice(0,i).some(function(o){return o.label.split(',')[0]===p.label.split(',')[0]&&Math.abs(o.lat-p.lat)<.002&&Math.abs(o.lon-p.lon)<.002})});if(L.length<2)return L;      // the same place twice
  var by=L.slice().sort(function(a,b){return far(a)-far(b)});if(near)return by.slice(0,1);
  var W=words(q).join(' '),same=by.filter(function(p){return words(p.label.split(',')[0]).join(' ')===W});
  if(L[0].sure)return[L[0]];      // the town of that name (maps.js put it first)
  if(W&&same.length===1&&(same[0]===L[0]||far(same[0])<48280))return same;                // it is called exactly that, and only one is
  if(W&&same.length>1&&far(same[0])<48280&&far(same[1])>5*far(same[0]))return same.slice(0,1);
  var top=L[0],C=[top].concat(by.filter(function(p){return p!==top})).slice(0,ASKS);return C.sort(function(a,b){return far(a)-far(b)})}
/* a stop: the first one along the road still ahead, within 1.5 km of it. None there: simply the closest */
function onWay(L,rt,along,far){
  var best=null,RAD=Math.PI/180;L.forEach(function(p){var k=Math.cos(p.lat*RAD);for(var i=0;i<rt.pts.length;i++){if(rt.cum[i]<along+300)continue;var d=111195*Math.hypot(rt.pts[i][0]-p.lat,(rt.pts[i][1]-p.lon)*k);if(d<1500){if(!best||rt.cum[i]+3*d<best.s)best={s:rt.cum[i]+3*d,p:p};}}});
  return best?[best.p]:L.slice().sort(function(a,b){return far(a)-far(b)}).slice(0,1)}
var api={parse:parse,kind:kind,mine:mine,pick:pick,onWay:onWay,KIND:KIND,SAY:SAY};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
if(root.TREAD_CARDS||!root.TreadNav||!document.getElementById('driver'))return;

var N=TreadNav,host=document.getElementById('driver'),wrap=document.createElement('div'),turn=0,shutT=0,after=null,wants=null,calm=0,last=null,voice=false,offer=null,quiz=null,mark=null,sent=null,took=null,nofee=false,soft=false,V=root.TreadReports,outs=0,again=0,E=root.TreadEar||{can:function(){return false},drop:function(){}};
wrap.id='trae';wrap.innerHTML='<button type="button" id="traepill" aria-label="Ask Trae" aria-expanded="false"><span>Trae</span><svg class="mic" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/></svg></button><form id="traebox" role="dialog" aria-label="Ask Trae" hidden autocomplete="off"><p id="traesay" aria-live="polite"></p><div id="traelist"></div><div class="tr"><input id="traein" type="text" maxlength="144" enterkeyhint="send" placeholder="Ask Trae" aria-label="Ask Trae"><button type="submit" aria-label="Send"><svg class="send" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V5M5.500 11.500L12 5l6.500 6.500"/></svg><svg class="mic" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/></svg></button></div></form>';
host.appendChild(wrap);
var pill=wrap.firstChild,box=wrap.lastChild,line=box.querySelector('p'),list=box.querySelector('#traelist'),inp=box.querySelector('input'),key=box.querySelector('.tr button');
function put(t){line.textContent=t;fit()}
function say(t){list.textContent='';put(t)}
function ears(){wrap.classList.toggle('ears',E.can());key.setAttribute('aria-label',E.can()&&!inp.value?wrap.classList.contains('hearing')?'Done talking':'Talk to Trae':'Send')}
/* ---- talking ---- */
function bubble(){box.hidden=false;pill.setAttribute('aria-expanded','true');void box.offsetWidth;wrap.classList.add('open')}
/* an answer. Talked to, he says it too. ask: he asked something, so he listens again */
function out(t,ask,keep){
  if(!keep)say(t);else put(t);if(!voice)return;
  var me=turn,n=++outs;clearTimeout(shutT);shutT=setTimeout(shut,34000);
  TreadAI.answer(t,function(){if(me!==turn||n!==outs)return;if(ask)return listen(false);clearTimeout(shutT);shutT=setTimeout(shut,ask===null?13000:2100)})}
function talk(gently){                                                   // the press. gently: he only opened the box
  if(E.on())return E.enough();clearTimeout(shutT);soft=gently===true;if(soft)greet();if(soft)wants=quiz=null;else if(!wrap.classList.contains('open'))offer=wants=quiz=null;turn++;voice=true;again=0;mark=V&&V.here();inp.blur();bubble();listen(true)}
function listen(byHand){
  var me=turn,gentle=soft;soft=false;clearTimeout(shutT);shutT=setTimeout(shut,34000);
  if(!TreadAI.hold(first))return first();
  wrap.classList.add('hearing');ears();if(!offer&&!wants&&!quiz)say('One second…');
  function stop(){wrap.classList.remove('hearing');ears()}
  function first(){                                                      // the road comes first: he says that, then he listens again
    E.drop();stop();if(me!==turn)return;if(!offer&&!wants&&!quiz)say('One second…');if(again++>2)return done('Press me and say it again.');
    (function wait(n){if(me!==turn)return;if(TreadAI.idle()||n>55)listen(false);else setTimeout(function(){wait(n+1)},200)})(0)}
  E.hear({lang:root.TreadTongue?TreadTongue.about[TreadTongue.lang()].tag:'en-US',open:function(){if(me===turn&&!offer&&!wants&&!quiz)say('Listening…')},part:function(t){if(me===turn)put('“'+t+'”')},
    done:function(t,alts){stop();if(me!==turn)return;TreadAI.free();if(!t)return nothing('nothing');kept('voice');if(!wants)t=E.best(t,alts,function(x){return offer&&E.reply(x)!==''||quiz&&sure(x)!==null||again1(x)||V&&V.said(x)||TreadKnow.parse(x)||parse(x)});put('“'+t+'”');heard(t)},
    fail:function(k){stop();if(me!==turn)return;TreadAI.free();nothing(k)}},byHand,gentle);
  function nothing(k){
    if(gentle&&k==='nothing'){voice=false;TreadAI.free(true);greet();clearTimeout(shutT);return}      // nothing said: the box is simply openif(k==='nothing'&&(offer||wants||quiz)&&!byHand){shutT=setTimeout(shut,8000);return}
    say(k==='blocked'?byHand?'The microphone is off for Treadrive on this phone.':'Press me and say it.':k==='network'?'I can’t hear you without a signal.':'I didn’t hear anything.');clearTimeout(shutT);shutT=setTimeout(shut,k==='blocked'?5500:2100)}}
/* yes or no to a question of his (reports.js) */
function sure(t){var r=E.reply(t),l=E.tidy(t).toLowerCase().replace(/[^a-z' ]/g,'').trim();
  if(r==='no'||/^(?:no|nope|nah)\b|\b(?:gone|cleared|not (?:there|anymore|any more)|(?:it'?s|it is) (?:clear|fixed|open|working))\b/.test(l))return false;
  return r==='yes'||/^(?:yes|yeah|yep|yup)\b|^(?:it(?:'?s| is)|still|they(?:'re| are))(?: still)?(?: (?:there|here|closed|out))?$|^tell (?:them|everyone|everybody)$/.test(l)?true:null}
function choose(q,f,W){quiz=f;out(q,true);list.textContent='';var two=document.createElement('div');two.className='yn';list.appendChild(two);[[W?W[0]:'Yes',true],[W?W[1]:'No',false]].forEach(function(x){var b=document.createElement('button');b.type='button';b.textContent=x[0];b.onclick=function(){var g=quiz;hands();quiz=g;settle(x[1])};two.appendChild(b)});fit()}
function settle(yes){var f=quiz,me=turn;quiz=null;if(!f)return;Promise.resolve(f(yes)).then(function(t){if(me===turn){if(voice)out(t);else done(t,2100)}})}
/* he saw something. He shares: it goes out right away, and a no takes it back. He doesn't, or it was the server's guess: Trae asks, and only a yes tells the others */
function report(a,unsure){
  var h=mark||V.here(),me=turn;mark=null;if(!h)return out('I need your location for that.');
  if(a.gone)return V.clear(a,h).then(function(t){if(me===turn)out(t)});
  if(V.shares()&&!unsure){say('One moment…');return V.tell(a,h).then(function(id){if(me!==turn)return;sent={id:id,t:Date.now()};out(V.ASK[a.kind]+' '+V.TELLS);
      if(!voice){var b=document.createElement('button');b.type='button';b.textContent='Undo';b.onclick=function(){turn++;undo()};list.appendChild(b);fit();clearTimeout(shutT);shutT=setTimeout(shut,8000)}},function(e){if(me===turn)out(e&&e.message==='usa'?V.USA:V.FAILED)})}
  choose(V.ASK[a.kind]+' '+V.ASKS,function(yes){return yes?V.tell(a,h).then(function(){return V.SENT},function(e){return e&&e.message==='usa'?V.USA:V.FAILED}):'Okay.'})}
/* stop: there first, then on to where we were going (the sponsor's card, sponsor.js) */
root.TreadTalk={stop:function(p){var on=N.dest();if(on&&Math.abs(on.lat-p.lat)<1e-4&&Math.abs(on.lon-p.lon)<1e-4)return Promise.resolve(true);return N.begin(p).then(function(ok){if(ok)after=on?{stop:p,p:on,at:null}:null;return ok})},onward:function(){return !!after},free:function(){return !wrap.classList.contains('open')&&E.can()&&!document.getElementById('nvstage').classList.contains('road')&&!document.querySelector('#dock.open,#nvpanel:focus-within')},
  ask:function(q,f){offer=wants=null;turn++;voice=true;again=0;bubble();choose(q,f)},
  card:function(q,f,W){offer=wants=null;turn++;voice=false;ears();bubble();choose(q,f,W);clearTimeout(shutT);shutT=setTimeout(shut,21000)}};   // the same question for a phone that may not listen: two buttons, and after 21 seconds it goes
/* a choice on the trip (hours.js, tolls.js, jams.js): he asks aloud and shows two buttons. He listens for the answer when the phone lets him and speaks English; with the camera on he only says it.
   calm: a good moment, nothing is being said and no turn is right ahead */
var mic=false;if(navigator.permissions&&navigator.permissions.query)navigator.permissions.query({name:'microphone'}).then(function(p){var f=function(){mic=p.state==='granted'};p.onchange=f;f()}).catch(function(){});
TreadTalk.calm=function(){var t=N.trip();return !TreadAI.speaking()&&TreadAI.idle()&&!wrap.classList.contains('open')&&!(t&&!t.arrived&&t.next!=null&&t.speed>2.5&&t.next/t.speed<13)};
TreadTalk.offer=function(l,t,q,W,f){
  function voice(s){if(l==='en')TreadAI.answer(s,function(){});else TreadAI.say('info',s,{now:true})}
  if(!q||document.getElementById('nvstage').classList.contains('road')||wrap.classList.contains('away'))return voice(t);
  var all=t+(l==='zh'?'':' ')+q;if(l==='en'&&mic&&TreadTalk.free()&&TreadAI.heard())return TreadTalk.ask(all,f);TreadTalk.card(all,f,W);voice(all)};
/* right after: "no" takes a report back, "another one" goes to the next place of that name */
function again1(t){var now=Date.now();return !quiz&&!offer&&(sent&&now-sent.t<89000&&(E.reply(t)==='no'||/\b(?:take (?:it|that) back|undo|not what i said|that'?s wrong|delete (?:it|that))\b/i.test(t))?'undo':took&&now-took.t<144000&&E.reply(t)==='next'?'next':'')}
function undo(){var s=sent;sent=null;if(s)V.undo(s.id).then(out,function(){out(V.FAILED)})}
function heard(t){
  var g=again1(t);if(g==='undo'){turn++;return undo()}
  if(g==='next'){var q=took.L[++took.i];if(!q){took=null;return out('That’s all I found.')}took.t=Date.now();turn++;return start(q,took.stop,after&&after.p)}
  if(quiz){var u=sure(t);if(u!==null)return settle(u);quiz=null}
  if(offer){var o=offer,r=E.reply(t),p=null;
    if(r==='yes')p=o.L[o.i];else if(r==='next')return propose(o.L,o.i+1,o.stop);else if(r==='no'){offer=null;return o.habit?out('Where to?',true):out('Okay.')}else if(typeof r==='number')p=o.L[r];
    else{var W=words(t);p=o.L.filter(function(x){var N=words(x.label);return W.length&&W.every(function(w){return N.indexOf(w)>=0})})[0]}
    offer=null;if(p){turn++;return start(p,o.stop)}}
  else if(!wants&&E.reply(t)==='no')return out('Okay.');
  take(t)}
/* one place at a time, closest first: "Want to go?" */
function propose(L,i,stop,lead){
  var p=L[i];if(!p){offer=null;return out('That’s all I found.')}
  offer={L:L,i:i,stop:stop};var d=N.far(p);out((lead?lead+' ':'')+(lead?'':i?'Next one: '+name(p)+(d?', '+d+' away':'')+'. ':L.length>1?name(p)+' is the closest'+(d?', '+d+' away':'')+'. ':name(p)+(d?', '+d+' away':'')+'. ')+(stop?'Want to stop there?':'Want to go?'),true,true)}
/* he opens the way you used him last: listening, or open and quiet. The keyboard waits until he taps the line to type. And when you go to the same place around this hour, he asks first */
function kept(v){try{if(v)localStorage.setItem('trae-talk',v);return localStorage.getItem('trae-talk')}catch(e){return''}}
function greet(){
  var g=!N.dest()&&root.TreadMemory&&TreadMemory.usual?TreadMemory.usual():null,P=N.places(),as='';if(g)['home','work'].forEach(function(k){var p=P[k];if(p&&Math.abs(p.lat-g.lat)<.002&&Math.abs(p.lon-g.lon)<.002)as=k});
  offer=g?{L:[g],i:0,stop:false,habit:true}:null;say(N.dest()?'What do you need?':g?(as==='home'?'Going home?':'To '+(as||name(g))+'?'):'Where to?');
  if(g){var b=document.createElement('button'),s=document.createElement('small');b.type='button';b.className='go';b.textContent='Let’s go';s.textContent=N.far(g);b.appendChild(s);b.onclick=function(){hands();start(g)};list.appendChild(b);fit()}}
function open(){if(kept()==='voice'&&E.can()){bubble();return talk(true)}clearTimeout(shutT);wants=quiz=null;voice=false;ears();greet();box.hidden=false;pill.setAttribute('aria-expanded','true');void box.offsetWidth;wrap.classList.add('open');fit()}
function shut(){clearTimeout(shutT);turn++;wants=offer=quiz=null;if(voice){E.drop();TreadAI.free(true);voice=false}wrap.classList.remove('hearing');wrap.classList.remove('open');pill.setAttribute('aria-expanded','false');inp.blur();inp.value='';shutT=setTimeout(function(){box.hidden=true},340)}
function done(t,ms){if(voice)return out(t);say(t);inp.blur();clearTimeout(shutT);shutT=setTimeout(shut,ms||2100)}
function fit(){var v=root.visualViewport,h=v?v.height+v.offsetTop:innerHeight,r=host.getBoundingClientRect();wrap.style.setProperty('--room',Math.round(Math.max(0,r.bottom-h))+'px')}      // stay above the keyboard
if(root.visualViewport)visualViewport.addEventListener('resize',fit);
function far(p){var m=N.meters(p);return m===null?0:m}
function name(p){return p.real==='your spot'?'Your spot':p.label.split(',')[0]}
function start(p,stop,then0){
  var me=turn,on=N.dest(),then=then0||stop&&on||null;say(name(p)+(then?' first, then '+name(then)+'.':'. On it.'));
  return N.begin(p,nofee).then(function(ok){if(ok)after=then?{stop:p,p:then,at:null}:null;if(me!==turn)return;if(ok){say(name(p)+(then?' first, then '+name(then)+'.':'. Have a good trip.'));inp.blur();clearTimeout(shutT);shutT=setTimeout(shut,1300)}else{var e=document.getElementById('nvmsg');out(e&&!e.hidden&&e.textContent||'I couldn’t start that route.')}})}
function show(L,t,stop){say(t);L.forEach(function(p){var b=document.createElement('button'),s=document.createElement('small');b.type='button';b.textContent=name(p);s.textContent=[p.label.split(',').slice(1,2).join().trim(),N.far(p)].filter(Boolean).join(' · ');b.appendChild(s);b.onclick=function(){hands();start(p,stop)};list.appendChild(b)});fit();if(voice)propose(L,0,stop)}
function hands(){inp.blur();offer=quiz=null;clearTimeout(shutT);if(voice){turn++;outs++;E.drop();wrap.classList.remove('hearing');TreadAI.free()}}   // a finger was faster than the answer
var AGAIN='I didn’t catch that. Say it one more time?';
function place(a){                                                       // go somewhere, or list what is there
  var me=turn,trip=N.dest(),stop=!!trip&&(a.stop||!!a.kind&&!STAY[a.kind]);
  if(a.place==='home'||a.place==='work'){var h=N.places()[a.place];if(h)return start(h,a.stop);wants={k:a.place};out('What’s your '+a.place+' address?',true);if(!voice)inp.focus();return}
  var known=a.place&&!a.kind&&mine(a.place,N.places());if(!known&&a.do==='go'&&a.place&&!a.kind&&root.TreadFamous)known=TreadFamous(a.place);if(known&&known.k==='lake')known=null;if(known&&a.do==='go')return start(known,a.stop);
  say('Looking…');
  return N.where().then(function(ok){if(!ok)throw new Error('say:I need your location for that.');return a.kind==='rest'?resting():a.kind?N.around(a.kind):N.find(a.place)}).then(function(L){if(me!==turn)return;
    if(a.kind)L=called(L,a.kind);
    if(!L.length&&a.guess)return out(AGAIN,true);
    if(!L.length)return out(a.kind?'I found none close by.':'I couldn’t find that. Try the full name or the address.');
    if(a.do==='list')return show(L.slice().sort(function(x,y){return far(x)-far(y)}).slice(0,ASKS),stop?'On which one do we stop?':'Closest ones:',stop);
    var r=stop&&a.kind?N.road():null,C=r?onWay(L,r.rt,r.along,far):pick(L,a.place||'',a.nearest,far);
    if(a.guess&&far(C[0])>233000&&words(name(C[0])).join(' ')!==words(a.place).join(' '))return out(AGAIN,true);      // misheard: not a trail in California that happens to have that word
    if(voice&&a.do==='go'&&C.length>1&&C.every(function(p){return name(p)===name(C[0])})){took={L:C,i:0,stop:stop,t:Date.now()};return start(C[0],stop)}      // "go to Starbucks": the closest one. "Another one" goes to the next
    return C.length===1?start(C[0],stop):show(C,'Which one?',stop)})
  .catch(function(e){if(me!==turn)return;var m=String(e&&e.message||'');out(m.indexOf('say:')===0?m.slice(4):'I can’t look right now. Try again in a moment.')})}
/* the rest stops, from the list the map already has. On a trip only the ones on our side, still ahead */
function resting(){
  var R=root.TreadFamous&&TreadFamous.rests||[],r=N.road(),L=R.map(function(a){return{label:a[0],lat:a[1],lon:a[2],side:a[4]}});if(!R.length)throw new Error('say:My list of rest stops isn’t here yet. It covers the highways of the United States.');
  if(r&&!r.arrived&&N.dest())L=TreadFamous.ahead(L,r.rt,r.along);else L=L.filter(function(p){return far(p)<233000}).sort(function(x,y){return far(x)-far(y)});
  if(!L.length)throw new Error(r&&N.dest()?'say:I know of no rest stop ahead on our side.':'say:None close by. My list covers the highways of the United States.');
  return L.slice(0,ASKS)}
/* a place without a name of its own is called what it is, and where: "Gas on Hempstead Road", never just the street */
function called(L,kind){return L.map(function(p){if(!p.bare)return p;var w=SAY[kind]||'Here',R=p.label.split(', ').slice(p.street?1:0).filter(function(x){return x!=='Unnamed place'});return Object.assign({},p,{label:[w+(p.street?' on '+p.street:'')].concat(R).join(', ')})})}
function act(a){
  if(a.way&&!N.dest())N.way(a.way);else if(a.way&&(a.do==='go')){N.end();N.way(a.way)}
  if(a.do==='go'||a.do==='list'){nofee=!!a.free;return place(a)}
  if(a.do==='open'&&root.TreadHours){var me=turn;say('Let me see…');return TreadHours.tell(a.place).then(function(x){if(me===turn)out(x)})}
  if(a.do==='car'&&root.TreadCar){var q=TreadCar.tell();return q.go?choose(q.text+' Want me to take you there?',function(yes){if(!yes)return'Okay.';return TreadCar.go().then(function(ok){return ok?'This way.':'I couldn’t start that route.'})}):out(q.text)}
  if(a.do==='park'&&root.TreadCar)return out(TreadCar.here());
  if(a.do==='unpark'&&root.TreadCar){TreadCar.forget();return out('Forgotten.')}
  if((a.do==='free'||a.do==='tolls')&&root.TreadTolls)return a.do==='free'?free():out(TreadTolls.tell(N),null);
  if(a.do==='cancel'){if(!N.dest())return out('No trip is running.');after=null;N.end();return done('Trip ended.')}
  if(a.do==='eta'){var f=N.facts();return N.dest()&&f&&f.remaining_trip?done(f.remaining_trip.replace(/, arrive /,'. We arrive at ')+'.',5000):out('No trip is running. Where to?',true)}
  if(a.do==='quiet'||a.do==='talk'){var v=TreadAI.heard(),b=document.getElementById('vb');if(a.do==='talk'){if(!v)TreadAI.on();return done('I’m back.')}if(v&&b)b.click();return done('Quiet it is.')}
  if(a.do==='report'&&V&&V.ASK[a.kind])return report(a,true);
  if(a.do==='know')return tell({know:a.about,place:a.place,when:a.when,trip:a.trip,up:a.up,q:a.place});
  if(a.friendly&&a.say)return out(a.say);
  return shrug(a.say,a.serious)}
function free(){var me=turn;if(!N.dest())return out('Where to? I’ll go without toll roads if you say “without tolls” at the end.');say('One moment…');return TreadTolls.take().then(function(t){if(me===turn)out(t)})}
/* a question his book can answer (know.js): in words, sometimes with a photo and the way there */
function shrug(t,serious){var me=turn;say('Let me see…');return TreadKnow.shrug(t,serious).then(function(x){if(me===turn)out(x)})}
function tell(q){var me=turn;say('Let me see…');TreadKnow.answer(q).then(function(r){if(me!==turn)return;if(!r)return shrug('');if(!voice||!r.go&&!r.list)out(r.text,r.kind?null:false);else say(r.text);
  if(r.photo&&/^\/api\/place\/[0-9a-f]+$/.test(r.photo.src)){var f=document.createElement('figure'),i=new Image(),c=document.createElement('a'),n=document.createElement('i');i.alt='';n.textContent=r.photo.by;c.append(n,' · '+r.photo.licence);c.target='_blank';c.rel='noopener noreferrer';if(/^https:\/\/commons\.wikimedia\.org\//.test(r.photo.link))c.href=r.photo.link;i.onerror=function(){f.remove()};i.src=r.photo.src;f.append(i,c);list.appendChild(f);inp.blur()}
  if(r.go){var b=document.createElement('button'),s=document.createElement('small');b.type='button';b.className='go';b.textContent='Take me there';s.textContent=N.far(r.go);b.appendChild(s);b.onclick=function(){hands();start(r.go)};list.appendChild(b);if(voice)propose([r.go],0,false,r.text)}
  if(r.list)return show(r.list,r.text);
  if(r.kind)N.where().then(function(ok){return ok?N.around(r.kind):[]}).then(function(L){L=called(L,r.kind);if(me===turn&&L.length){show(L.slice().sort(function(x,y){return far(x)-far(y)}).slice(0,ASKS),r.text);if(voice)put(r.text+' '+line.textContent)}}).catch(function(){});
  fit()})}
box.addEventListener('submit',function(e){e.preventDefault();var t=inp.value.trim();if(!t){if(E.can())talk();return}if(voice){E.drop();TreadAI.free(true);voice=false;wrap.classList.remove('hearing')}offer=quiz=mark=null;clearTimeout(shutT);inp.value='';ears();kept('type');take(t)});
inp.addEventListener('input',ears);
inp.addEventListener('focus',function(){if(!voice)return;var h=wrap.classList.contains('hearing');E.drop();TreadAI.free(true);voice=false;turn++;outs++;clearTimeout(shutT);wrap.classList.remove('hearing');ears();if(h)greet()});      // he would rather type
function take(t){var me=++turn,k0=TreadKnow.parse(t),r0=V&&!(k0&&k0.know==='danger')&&V.said(t);if(r0&&!wants)return report(r0,r0.unsure);if(k0){wants=null;return tell(k0)}var a=parse(t);
  if(wants&&a&&(a.do!=='go'||a.kind))wants=null;                         // he asked for an address and got another wish
  if(wants){var k=wants.k;wants=null;say('Looking…');N.where().then(function(){return N.find(t)}).then(function(L){if(me!==turn)return;if(!L[0]){wants={k:k};return out('I couldn’t find that address. Try adding the city.',true)}N.save(k,L[0]);return start(L[0])}).catch(function(){if(me===turn)out('I can’t look right now. Try again in a moment.')});return}
  if(a)return act(a);
  say('One moment…');TreadMaps.ask(t,!!N.dest()).catch(function(){return null}).then(function(a){if(me!==turn)return;if(voice&&a&&a.do==='go')a.guess=true;act(a||(t.length<34&&t.split(' ').length<5?{do:'go',place:t,guess:voice}:{do:'say',say:'I didn’t get that one. '+TreadKnow.HELP,serious:true}))})}
pill.addEventListener('click',function(){if(wrap.classList.contains('drive'))talk();else open()});ears();
document.addEventListener('pointerdown',function(e){if(wrap.classList.contains('open')&&!wrap.contains(e.target))shut()},true);
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&wrap.classList.contains('open')){shut();pill.focus()}});
var was=false;
/* moving? Some phones tell no speed: then two positions do */
function speed(){var g=N.gps(),v=g.speed;if(!g.pos||Date.now()-g.ts>30000)return 0;if(v==null&&last&&g.ts>last.t){var r=Math.PI/180;v=6371000*Math.hypot((g.pos[0]-last.p[0])*r,(g.pos[1]-last.p[1])*r*Math.cos(g.pos[0]*r))/Math.max(1,(g.ts-last.t)/1000);last.v=v}else if(v==null)v=last&&last.v||0;if(!last||g.ts>last.t)last={t:g.ts,p:g.pos.slice(),v:v||0};return(g.acc||0)>89?0:v||0}
setInterval(function(){
  var now=Date.now();if(speed()>FAST)calm=now;var away=now-calm<CALM;var on=away&&E.can(),gone=away&&!on;if(away&&!was&&wrap.classList.contains('open')&&!voice)shut();was=away;
  if(on!==wrap.classList.contains('drive')){wrap.classList.toggle('drive',on);pill.setAttribute('aria-label',on?'Talk to Trae':'Ask Trae')}if(gone!==wrap.classList.contains('away')){wrap.classList.toggle('away',gone);if(gone&&!wrap.classList.contains('hearing')&&wrap.classList.contains('open')&&!voice)shut()}
  if(!after)return;var r=N.road(),g=N.gps();                             // the stop is done and the car rolls again: on to where we were going
  if(!r){after=null;return}
  if(!after.at){var b=N.dest();if(b&&(Math.abs(b.lat-after.stop.lat)>1e-4||Math.abs(b.lon-after.stop.lon)>1e-4))after=null;else if(r.arrived)after.at=g.pos.slice()}
  else{var m=N.meters({lat:after.at[0],lon:after.at[1]});if(m!==null&&m>89){var p=after.p;after=null;N.begin(p,nofee)}}
},1000);
})(typeof window!=='undefined'?window:globalThis);
