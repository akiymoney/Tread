/* Is it open when we get there? The map knows the hours of many places, in every country ("Mo-Fr 08:00-18:00; Sa 09:00-13:00"). They are read right here, against the clock at the place, and he says something only when the door would be shut, or nearly.
   Hours he can't read for certain count as unknown, and about unknown hours he says nothing. He never says that a place is open, only what its hours say. */
(function(root){
'use strict';
var DAY=1440,WEEK=7*DAY,SHORT=21,D=['mo','tu','we','th','fr','sa','su'];     // minutes; closing this soon after we arrive is worth a word
/* the written hours -> [[from, to]] in minutes of the week, Monday 0:00 = 0, or null when a piece of it is not clear */
function read(s){
  s=String(s||'').trim().toLowerCase().replace(/[–—]/g,'-').replace(/\s*-\s*/g,'-').replace(/\s+/g,' ');if(!s)return null;if(s==='24/7')return[[0,WEEK]];
  var days=[[],[],[],[],[],[],[]],seen=false,R=s.split(/;/),i,k;
  for(i=0;i<R.length;i++){
    var r=R[i].trim().replace(/,\s+/g,',');if(!r)continue;if(/\|\||"|sunrise|sunset|dawn|dusk|week|\+|easter|\d{4}|\[|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec/.test(r))return null;
    /* "mo-fr 08:00-12:00,sa 09:00-10:00": a comma and a new day begin another rule, added to the first */
    var P=r.split(/,(?=(?:mo|tu|we|th|fr|sa|su|ph|sh)\b[^,]*(?:,(?:mo|tu|we|th|fr|sa|su|ph|sh)[^ ]*)* (?:\d|off|closed))/),last='',clean={};
    /* but "sa,su 09:00-12:00" is one rule with two days: pieces without a time belong to the next one */
    for(k=0;k<P.length;k++){last=last?last+','+P[k]:P[k];if(!/\d\d?:\d\d|off|closed|24\/7/.test(last))continue;
      var m=/^((?:mo|tu|we|th|fr|sa|su|ph|sh)(?:[-,:]?(?:mo|tu|we|th|fr|sa|su|ph|sh))*:?)? ?(.*)$/.exec(last);last='';if(!m)return null;
      var w=m[1]?m[1].replace(/:$/,'').split(','):['mo-su'],t=m[2].trim(),on=[],j;
      for(j=0;j<w.length;j++){if(w[j]==='ph'||w[j]==='sh')continue;var q=w[j].split('-'),a=D.indexOf(q[0]),b=q.length>1?D.indexOf(q[1]):a;if(a<0||b<0||q.length>2)return null;for(var x=a;;x=(x+1)%7){on.push(x);if(x===b)break}}
      if(!on.length)continue;                                            // only public or school holidays: we have no calendar of those
      var T=[];if(t!=='off'&&t!=='closed'){if(t==='24/7'||t==='00:00-24:00'||t==='0:00-24:00')T=[[0,DAY]];else{var H=t.split(',');for(j=0;j<H.length;j++){var h=/^(\d\d?):(\d\d)-(\d\d?):(\d\d)$/.exec(H[j].trim());if(!h)return null;var f=+h[1]*60+ +h[2],e=+h[3]*60+ +h[4];if(f>DAY||e>2*DAY||+h[2]>59||+h[4]>59)return null;if(e<=f)e+=DAY;T.push([f,e])}}}
      on.forEach(function(d){if(!clean[d]){clean[d]=1;days[d]=[]}days[d]=days[d].concat(T)});seen=true}
    if(last)return null}
  if(!seen)return null;var out=[];days.forEach(function(L,d){L.forEach(function(p){out.push([d*DAY+p[0],d*DAY+p[1]])})});
  out.sort(function(a,b){return a[0]-b[0]});var J=[];out.forEach(function(p){var l=J[J.length-1];if(l&&p[0]<=l[1])l[1]=Math.max(l[1],p[1]);else J.push(p.slice())});
  if(J.length>1&&J[0][0]===0&&J[J.length-1][1]===WEEK)J[J.length-1][1]+=J.shift()[1];else if(J.length>1&&J[0][0]+WEEK<=J[J.length-1][1]){J[J.length-1][1]=Math.max(J[J.length-1][1],J[0][1]+WEEK);J.shift()}
  return J}
/* m: a minute of the week. {open, till: minutes until the door shuts (Infinity: never), next: minutes until it opens (null: never)} */
function at(J,m){
  if(J.length===1&&J[0][1]-J[0][0]>=WEEK)return{open:true,till:Infinity,next:0};var n=null,i,p;
  for(i=0;i<J.length;i++){p=J[i];if(m>=p[0]&&m<p[1])return{open:true,till:p[1]-m,next:0};if(m+WEEK>=p[0]&&m+WEEK<p[1])return{open:true,till:p[1]-m-WEEK,next:0};var d=((p[0]-m)%WEEK+WEEK)%WEEK;if(n===null||d<n)n=d}
  return{open:false,till:0,next:n}}
/* the minute of the week at the place */
function minute(ms,zone){var o={weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'},P={};if(zone)o.timeZone=zone;new Intl.DateTimeFormat('en-US',o).formatToParts(new Date(ms)).forEach(function(p){P[p.type]=p.value});return D.indexOf(P.weekday.slice(0,2).toLowerCase())*DAY+ +P.hour*60+ +P.minute}
/* what is worth a word: null, or {k: late | short | early | shut, m: the minute of the week it is about, n: minutes} */
function verdict(J,now,min){
  var a=(now+min)%WEEK,s=at(J,a),n=at(J,now);if(s.open)return s.till<=SHORT?{k:'short',m:(a+s.till)%WEEK,n:Math.max(1,Math.round(s.till))}:null;
  if(s.next===null)return{k:'shut',m:null};if(n.open&&n.till<=min)return{k:'late',m:(now+n.till)%WEEK,n:Math.round(min-n.till)};
  return s.next<=DAY/3?{k:'early',m:(a+s.next)%WEEK,n:Math.round(s.next)}:{k:'shut',m:(a+s.next)%WEEK}}
var W={
 en:{late:'{p} closes at {t}, before we get there.',short:'{p} closes at {t}, {n} after we get there.',early:'{p} opens at {t}, {n} after we get there.',shut:'{p} is listed as closed when we get there. It opens {d} at {t}.',never:'{p} is listed as closed when we get there.',ask:'Still want to go?',yes:'Yes',no:'No',stay:'Okay, on we go.',end:'Okay. Trip ended.',m:['1 minute','{n} minutes'],h:'{h} hr {n} min',tag:'en-US'},
 de:{late:'{p} schließt um {t}, bevor wir da sind.',short:'{p} schließt um {t}, {n} nach unserer Ankunft.',early:'{p} öffnet um {t}, {n} nach unserer Ankunft.',shut:'{p} hat bei unserer Ankunft laut Karte geschlossen. Geöffnet wird {d} um {t}.',never:'{p} hat bei unserer Ankunft laut Karte geschlossen.',ask:'Trotzdem hinfahren?',yes:'Ja',no:'Nein',stay:'Gut, weiter geht’s.',end:'Gut. Fahrt beendet.',m:['eine Minute','{n} Minuten'],h:'{h} Std. {n} Min.',tag:'de-DE'},
 fr:{late:'{p} ferme à {t}, avant notre arrivée.',short:'{p} ferme à {t}, {n} après notre arrivée.',early:'{p} ouvre à {t}, {n} après notre arrivée.',shut:'{p} est indiqué fermé à notre arrivée. Ouverture {d} à {t}.',never:'{p} est indiqué fermé à notre arrivée.',ask:'On y va quand même ?',yes:'Oui',no:'Non',stay:'D’accord, on continue.',end:'D’accord. Trajet terminé.',m:['1 minute','{n} minutes'],h:'{h} h {n} min',tag:'fr-FR'},
 es:{late:'{p} cierra a las {t}, antes de que lleguemos.',short:'{p} cierra a las {t}, {n} después de llegar.',early:'{p} abre a las {t}, {n} después de llegar.',shut:'{p} figura como cerrado a nuestra llegada. Abre el {d} a las {t}.',never:'{p} figura como cerrado a nuestra llegada.',ask:'¿Vamos de todos modos?',yes:'Sí',no:'No',stay:'De acuerdo, seguimos.',end:'De acuerdo. Viaje terminado.',m:['1 minuto','{n} minutos'],h:'{h} h {n} min',tag:'es-US'},
 zh:{late:'{p}{t}关门，我们到之前就关了。',short:'{p}{t}关门，就在我们到达{n}后。',early:'{p}{t}开门，在我们到达{n}后。',shut:'我们到达时{p}显示已关门。{d}{t}开门。',never:'我们到达时{p}显示已关门。',ask:'还要去吗？',yes:'去',no:'不去',stay:'好的，继续走。',end:'好的，行程结束。',m:['1分钟','{n}分钟'],h:'{h}小时{n}分钟',tag:'zh-CN'}};
function words(l){return W[l]||W.en}
function date(m){return new Date(Date.UTC(2024,0,1)+m*60000)}                // January 1, 2024 was a Monday
function clock(m,l){return date(m).toLocaleTimeString(words(l).tag,{hour:'numeric',minute:'2-digit',timeZone:'UTC'}).replace(/[\u202f\u00a0]/g,' ').replace(':00 ',' ')}
function day(m,l){return date(m).toLocaleDateString(words(l).tag,{weekday:'long',timeZone:'UTC'})}
function span(n,T){return n<60?T.m[n===1?0:1].replace('{n}',n):T.h.replace('{h}',Math.floor(n/60)).replace('{n}',n%60)}
function say(v,name,l){var T=words(l);return T[v.m===null?'never':v.k].replace('{p}',function(){return name}).replace('{t}',v.m===null?'':clock(v.m,l)).replace('{d}',v.m===null?'':day(v.m,l)).replace('{n}',v.n==null?'':span(Math.max(1,v.n),T))}
/* "is it open?" */
function answer(J,now,name){
  var s=at(J,now);if(s.till===Infinity)return name+' is listed as open around the clock.';
  if(s.open)return'By its listed hours, '+name+' is open until '+clock((now+s.till)%WEEK)+'.';if(s.next===null)return'By its listed hours, '+name+' is closed.';
  var o=(now+s.next)%WEEK,same=Math.floor(o/DAY)===Math.floor(now/DAY)&&s.next<DAY;return'By its listed hours, '+name+' is closed right now. It opens '+(same?'':s.next<2*DAY&&(Math.floor(now/DAY)+1)%7===Math.floor(o/DAY)?'tomorrow ':day(o)+' ')+'at '+clock(o)+'.'}
/* the two days on which the hours are wrong almost everywhere */
function feast(d){var k=(d.getMonth()+1)+'-'+d.getDate();return k==='1-1'||k==='12-25'}
var api={read:read,at:at,minute:minute,verdict:verdict,say:say,answer:answer,feast:feast,W:W};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
root.TreadHours=api;api.first=function(){return false};if(root.TREAD_CARDS||!root.TreadNav||!root.TreadMaps||!document.getElementById('driver'))return;
var N=TreadNav,M=TreadMaps,now=null,mic=false,HOLI=' It’s a holiday, so call ahead.';
if(navigator.permissions&&navigator.permissions.query)navigator.permissions.query({name:'microphone'}).then(function(p){var f=function(){mic=p.state==='granted'};p.onchange=f;f()}).catch(function(){});
function lang(){return root.TreadTongue&&TreadTongue.other()||'en'}
function title(p){return String(p.label||'').split(',')[0].trim()}
/* a place with a name, not a house number, not Home, Work or the parked car */
function named(p){var t=title(p),P=N.places();return t.length>1&&!/^\d+\w?\s/.test(t)&&t!=='My car'&&![P.home,P.work].some(function(h){return h&&Math.abs(h.lat-p.lat)<1e-3&&Math.abs(h.lon-p.lon)<1e-3})}
function look(p){return M.hours(title(p),p).then(function(o){var J=o&&read(o.hours);return J?{J:J,zone:o.zone||undefined}:null})}
/* until this is settled the toll question waits */
api.first=function(g){return !!now&&now.g===g&&now.st<2&&Date.now()-now.at<13000};
api.tell=function(place){
  var dest=N.goal(),P=place?N.where().then(function(ok){return N.find(place)}).then(function(L){return L.slice().sort(function(a,b){var x=N.meters(a),y=N.meters(b);return(x===null?0:x)-(y===null?0:y)})[0]}):Promise.resolve(dest);
  return P.then(function(p){if(!p)return place?'I couldn’t find that place.':'Which place? Ask me “is Starbucks open?”';return look(p).then(function(h){return h?answer(h.J,minute(Date.now(),h.zone),title(p))+(feast(new Date())?HOLI:''):'I don’t know the hours of '+title(p)+'.'})}).catch(function(){return'I can’t look right now. Try again in a moment.'})};
function ask(t){
  var l=lang(),T=words(l),A=root.TreadAI,K=root.TreadTalk,box=document.getElementById('trae'),goal=now.g;
  function done(yes){if(yes)return T.stay;if(N.goal()===goal)N.end();return T.end}
  function voice(s){if(l==='en')A.answer(s,function(){});else A.say('info',s,{now:true})}
  if(!K||document.getElementById('nvstage').classList.contains('road')||box.classList.contains('away'))return voice(t);
  var q=t+(l==='zh'?'':' ')+T.ask;if(l==='en'&&mic&&K.free()&&A.heard())return K.ask(q,done);K.card(q,done,[T.yes,T.no]);voice(q)}
setInterval(function(){
  var g=N.goal(),t=N.trip(),A=root.TreadAI;if(!g){now=null;return}if(!now||now.g!==g){now={g:g,st:0,at:Date.now()};if(!named(g))now.st=3}
  if(now.st===0){now.st=1;var q=now;look(g).then(function(h){q.h=h;q.st=h?1.5:3},function(){q.st=3})}
  if(now.st!==1.5&&now.st!==2||!t||!t.live||t.arrived)return;
  var v=verdict(now.h.J,minute(Date.now(),now.h.zone),Math.round(t.min));if(!v){now.st=2;return}         // 2: fine so far. A long delay can still change that, so he keeps an eye on it
  var box=document.getElementById('trae');if(Date.now()-now.at<3400||A.speaking()||!A.idle()||box&&box.classList.contains('open')||t.next!=null&&t.speed>2.5&&t.next/t.speed<13)return;
  now.st=3;ask(say(v,title(g),lang()))},987);
})(typeof window!=='undefined'?window:globalThis);
