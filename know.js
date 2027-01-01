/* Trae's book. A question typed to him that one of the live feeds can answer (know.py), made into a sentence right here: weather anywhere and along the trip, storm warnings, airports, the sun, traffic, what a place is.
   Every number comes from its source, never from an AI. What he can't reach he says so. "I see no rain" is what the forecast says; he never says that a road is safe. */
(function(root){
'use strict';
var DAYS=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'],WET='rain|raining|rainy|snow|snowing|snowy|sleet|hail|fog|foggy|ic[ey]|wind|windy|storm|storms|storming|thunder|thunderstorms?|freez(?:e|ing)|hot|cold|warm|cool|sunny|cloudy|dry|wet|drizzle|nice(?: out(?:side)?)?';
function clean(s){return String(s||'').toLowerCase().replace(/[’‘]/g,"'").replace(/[“”"?!]/g,'').replace(/\s+/g,' ').replace(/^(?:hey |ok |hi )?trae[,:]? /,'').replace(/^(?:can|could|would) you (?:please )?|^please /,'').replace(/^(?:tell me|check|show me|do you know|give me|look up)(?: me)? (?!about)/,'').replace(/[\s.,]*(?:please|thanks|thank you)?[\s.,]*$/,'').trim()}
function when(t){var m=/\b(today|tonight|tomorrow|this (?:morning|afternoon|evening)|(?:on |this |next )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)|(?:this |the |on the )?weekend)\b/.exec(t);if(!m)return{t:t,when:''};
  return{t:t.replace(m[0],' ').replace(/\s+/g,' ').trim(),when:m[2]||(/weekend/.test(m[1])?'saturday':/morning|afternoon/.test(m[1])?'today':/evening/.test(m[1])?'tonight':m[1])}}
/* just talking. Answered right here, with sentences he recorded (voice/lines.txt) */
var CHAT={fine:["Doing great. I get to ride around all day with you.","I'm good. Fully charged and nowhere better to be.","Better now. It was a little quiet in here."],
  who:["I'm Trae. I ride along, I watch the road with you, and I try not to talk too much."],thanks:["Anytime.","That's what I'm here for."],hey:["Hey. Good to hear your voice.","Hey there. I'm all ears."],bye:["Take care. I'll be right here."],
  nice:["Careful. I could get used to that."],real:["I'm an AI. But my sense of direction is very real."],
  joke:["I would tell you a joke about the road, but it's a long one.","I used to get lost a lot. Then I became a map.","Why did the traffic light turn red? You would too, if you had to change in front of everybody."],
  kitt:["KITT could jump over trucks. I just tell you when to turn."],rough:["That sounds rough. I'm right here with you."],good:["Glad to hear it. Good days are even better with the windows down."],tired:["If you're tired, let's stop for a bit."]};
var TALK=[['fine',/^(?:how (?:are|r) (?:you|u|ya)(?: doing| feeling)?|how(?:'s| is) it going|how(?:'s| is) (?:your day|life|everything)(?: going)?|how(?:'ve| have) you been|how do you (?:do|feel)|how you doing|what'?s up|sup|you (?:good|ok|okay|alright))(?: today| tonight| this morning| buddy| man| my friend)?$/],
  ['who',/^(?:who are you|what(?:'s| is) your name|what are you|tell me about yourself)$/],['thanks',/^(?:ok |okay |great |perfect |cool |nice )?(?:thanks|thank you|thx|merci|danke|gracias)(?: (?:so much|a lot|very much|man|buddy|my friend|you))*$/],
  ['hey',/^(?:hey|hi|hello|yo|hey there|hi there|good (?:morning|afternoon|evening))(?: buddy| man| my friend)?$/],['bye',/^(?:bye|goodbye|good night|see you(?: later| tomorrow)?|talk to you later)$/],
  ['nice',/^(?:you(?:'re| are) (?:so |really |very |pretty |the )?(?:funny|great|awesome|amazing|cool|smart|the best|best|good|nice|sweet)|i (?:love|like) you|good (?:job|boy|bot)|well done|nice (?:job|work))$/],
  ['real',/^are you (?:a )?(?:real|human|person|robot|machine|ai|an ai|alive|a real person)$/],['joke',/^(?:(?:tell|give) me a(?:nother)? joke|(?:say|got) (?:something|anything) funny|make me laugh|another joke|do you know (?:a|any) jokes?|joke)$/],
  ['kitt',/\b(?:kitt|knight rider)\b/],['tired',/^(?:i'?m|i am|i feel) (?:so |really |very |getting |a (?:little|bit) )*(?:tired|sleepy|exhausted)$/],
  ['rough',/^(?:i(?:'m| am) (?:having|had)|i had|it'?s been|what) (?:a|an) (?:really |very |such )?(?:bad|rough|hard|tough|long|stressful) (?:day|week|morning|night)$|^i(?:'m| am) (?:so |really |very )?stressed(?: out)?$/],
  ['good',/^(?:i(?:'m| am) (?:doing )?(?:good|great|fine|well|happy)|i(?:'m| am) having a (?:good|great) day|(?:it'?s|what) a (?:good|great|beautiful) day)(?: today)?$/]];
function chat(s){var l=String(s||'').toLowerCase().replace(/[’‘]/g,"'").replace(/[^a-z' ]/g,' ').replace(/\s+/g,' ').trim().replace(/^(?:(?:hey|ok|hi|so|and|well) )?trae?y? (?=.)/,'').replace(/ (?:trae|trey)$/,'').replace(/^(?:hey|hi|hello|so|well) (?=(?:how|what|who|are|tell|you|i)\b)/,'').trim();
  for(var i=0;i<TALK.length;i++)if(TALK[i][1].test(l))return{know:'chat',about:TALK[i][0]};return null}
var DANGER=/\b(?:heart attack|stroke|can'?t breathe|not breathing|unconscious|overdos\w*|bleeding|been (?:shot|stabbed)|(?:had|in) (?:an? |a bad )?(?:accident|crash|wreck)|(?:call|need) (?:911|112|an ambulance)|(?:kill|hurt|harm) (?:myself|me|himself|herself)|suicid\w*|want to die|end my life)\b/;
var LONG=/\b(?:last (?:year|month|week|summer|winter)|(?:years?|months?|weeks?) ago|when i was)\b/;      // an accident long ago is a story. Everything else on that list stays an emergency, whenever it was
/* a sentence -> what to look up, or null: then somebody else has to understand it */
function parse(s){
  var l=clean(s),m;if(!l)return chat(s);if(DANGER.test(l)&&!(LONG.test(l)&&!DANGER.test(l.replace(/(?:had|in) (?:an? |a bad )?(?:accident|crash|wreck)/g,' '))))return{know:'danger',talk:/myself|suicid|want to die|end my life/.test(l)};
  if((m=chat(s)))return m;
  if(/^(?:help|what can (?:you|i) (?:do|ask)(?: you)?|what do you know|what else (?:can you do|do you know)|surprise me|tell me something(?: i don'?t know)?|tell me a fact|fun fact)$/.test(l))return{know:/surprise|something|fact/.test(l)?'fact':'help'};
  if(/^(?:what time is it|the time|time|what(?:'s| is) the time|what day is it|what(?:'s| is) (?:today'?s date|the date))$/.test(l))return{know:'time'};
  if(/^(?:(?:take|bring|drive|guide|navigate|get) (?:me|us)|go|drive|navigate|directions?|route|find|where(?:'s| is))\b/.test(l))return null;
  if(/\b(?:unesco|world heritage)\b/.test(l)){m=/ (?:in|near|around) (?!me\b|here\b|the (?:world|area)|by\b)([a-z].+)$/.exec(l);return{know:'heritage',place:m?m[1]:''}}
  var w=when(l),t=w.t;
  if(/\b(?:sunset|sunrise|sun(?:light)? (?:go(?:es)? down|set|sets|rise|rises|come up|comes up)|get(?:s|ting)? dark|go(?:es)? dark|is it dark|daylight left)\b/.test(t)){var up=/rise|come/.test(t);m=/ (?:in|at) ([a-z].+)$/.exec(t);return{know:'sun',up:up,place:m?m[1]:'',when:w.when}}
  if(/^(?:(?:are|is) there |do you see |see )?(?:any(?:thing)? |a |some )?(?:(?:blocked|closed|shut)(?: off)?(?: (?:roads?|streets?|lanes?))?|(?:road|lane|street) (?:closures?|closings?|blocks?|works?)|roadblocks?|closures?|roadworks?|construction|accidents?|crash(?:es)?|wrecks?|delays?|slow ?downs?)(?: (?:on|along) (?:the|this|my|our) (?:way|route|trip|road))?(?: ahead)?$/.test(t))return{know:'traffic',place:'',shut:/block|clos|shut/.test(t)};
  if(/\b(?:traffic|congestion|jams?)\b/.test(t)&&t.split(' ').length<=11){m=/\b(?:to|towards?|on (?:the|my) way to) (?:the |my )?([a-z0-9].+?)(?: (?:right )?now| today| tonight)?$/.exec(t);return{know:'traffic',place:m&&!/^(?:be|get|go|see)\b/.test(m[1])?m[1]:''}}
  if(/\b(?:flights?|airports?|planes?)\b/.test(t)&&/\b(?:delay(?:s|ed)?|late|on time|cancel\w*|held|status|running|how(?:'s| is| are)|any)\b/.test(t)||/\b(?:delay(?:s|ed)?|late)\b/.test(t)&&/\b(?:hobby|iah|hou|intercontinental|jfk|lax|dfw|o'hare)\b/.test(t))return{know:'airports',q:t};
  if(/\b(?:warnings?|alerts?|tornado(?:es)?|flood(?:s|ing|ed)?|hurricanes?)\b/.test(t)&&!/\bamber\b/.test(t)&&t.split(' ').length<=11)return{know:'warnings',q:t};
  var core=/\b(?:weather|forecast|temperatures?|umbrella|(?:rain ?coat|jacket)|degrees (?:is it|outside))\b/.test(t),ask=new RegExp("^(?:is|will|does|do|did|are|when(?: will| does| is)?|how|any)\\b.*\\b(?:"+WET+")\\b").test(t)||new RegExp('^(?:'+WET+')$').test(t);
  if(!core&&!ask)return null;
  var trip=/\b(?:on|along|for|during) (?:the|my|our) (?:way|route|road|trip|drive)\b|\b(?:when|by the time) (?:we|i) (?:arrive|get there)\b|\b(?:up )?ahead\b/.test(t),place='';
  t=t.replace(/\b(?:when|by the time) (?:we|i) (?:arrive|get there)\b/,' ').replace(/\s+/g,' ').trim();
  if(trip){m=/\b(?:way|route|road|trip|drive) to ([a-z0-9].+)$/.exec(t);place=m?m[1]:''}
  else if((m=/ (?:in|at|for|near|around|over) (?!general|the (?:next|coming|morning|afternoon|evening)|(?:an?|\d+|one|two|three) hours?)([a-z0-9].+)$/.exec(' '+t)))place=m[1];
  else if((m=/^(?:(?:what(?:'s| is)|how(?:'s| is)) )?(?:the )?(.+?)(?:'s)? (?:weather|forecast|temperature)(?: (?:like|look(?:ing)? like|now|right now|forecast))?$/.exec(t))&&!/^(?:what|how|is|will|the|current|local|a|any|my|our|today'?s|good|bad|whats|hows|outside|live|look|see|weather)\b/.test(m[1]))place=m[1];
  place=place.replace(/^(?:the|my) (?=home|house|work|office)/,'').replace(/\b(?:right now|now|today|like|here|there|outside|later|area|at the moment)\b/g,'').replace(/\s+/g,' ').replace(/[\s,.]+$/,'').trim();
  if(/^(?:house|my place)$/.test(place))place='home';if(/^(?:the )?office$/.test(place))place='work';
  if(place.length>55)return null;
  if(!core){var rest=t.replace(place?(' '+place):'\u0000','').replace(new RegExp('\\b(?:'+WET+'|is|will|does|do|did|are|when|how|any|it|there|going|gonna|to|be|get|getting|a|the|in|at|for|on|near|over|right|now|outside|here|today|today\'s|very|really|too|much|still|start|stop|next|coming|few|\\d+|one|two|three|hours?|expected|coming|later|soon|out|this|week|my|our|way|route|road|trip|drive|along|ahead|up)\\b','g'),'').replace(/[^\p{L}]+/gu,'');if(rest)return null}      // "is Hot Springs far" is about something else
  return{know:'weather',when:w.when,trip:trip,place:place}}

/* ---- numbers into words ---- */
var US=/^en-US/i.test(typeof navigator!=='undefined'&&navigator.language||'en-US'),WHAT={rain:'rain',fog:'fog',heavy:'heavy rain',thunder:'thunderstorms',snow:'snow',ice:'possible ice'};
function deg(c){return Math.round(US?c*9/5+32:c)+'°'}
function cap(s){return s.charAt(0).toUpperCase()+s.slice(1)}
function clock(ms){return new Date(ms).toLocaleTimeString(US?'en-US':undefined,{hour:'numeric',minute:'2-digit'}).replace(':00 ',' ')}
function about(ms){var r=600000;return clock(Math.round(ms/r)*r)}
function dist(m){var v=US?m/1609.344:m/1000;return(v<10?Math.max(1,Math.round(v)):Math.round(v/5)*5)+(US?v<1.5?' mile':' miles':' km')}
function span(ms){var n=Math.max(1,Math.round(ms/6e4));if(n<55)return(n<10?n:Math.round(n/5)*5)+(n===1?' minute':' minutes');var h=Math.round(n/30)/2;return h===1?'1 hour':(h%1?Math.floor(h)+'½':h)+' hours'}
/* here: clock times. Far away: "in about 3 hours", because the clock there is another one */
function at(ms,now,far){return ms-now<18e5?'within half an hour':far?'in about '+span(ms-now):'around '+about(ms)}
var ORDER=['','rain','fog','heavy','thunder','snow','ice'];
function worst(R){return R.reduce(function(a,r){return ORDER.indexOf(r[2])>ORDER.indexOf(a)?r[2]:a},'')}
/* one place, now and the next twelve hours. R: [start, degrees C, what, sky, wind, mm, hours] */
function here(R,name,now,far){
  var a=R[0],N=R.filter(function(r){return r[0]*1000<now+432e5}),t=deg(a[1])+(a[2]?' with '+WHAT[a[2]]:' and '+a[3])+(name?' in '+name:'')+' right now.',i,b=null;
  if(a[2]){for(i=1;i<N.length;i++)if(!N[i][2]){b=N[i];break}t+=b?' It should clear '+at(b[0]*1000,now,far)+'.':' It looks like it stays that way for hours.'}
  else{for(i=1;i<N.length;i++)if(N[i][2]){b=N[i];break}
    if(b){t+=' '+cap(WHAT[b[2]])+' expected '+at(b[0]*1000,now,far)+'.';var w=worst(N);if(ORDER.indexOf(w)>ORDER.indexOf(b[2]))t+=' Later '+WHAT[w]+'.'}
    else t+=N.some(function(r){return r[5]>=.2})?' Maybe a few drops, nothing more, for the next 12 hours.':' No rain or snow in sight for the next 12 hours.'}
  return t+windy(N)}
function windy(N){var w=Math.max.apply(null,N.map(function(r){return r[4]||0}));return w<11?'':' Windy, up to '+(US?Math.round(w*2.237/5)*5+' mph':Math.round(w*3.6/5)*5+' km/h')+'.'}
/* one day there. off: hours the clock there is ahead of UTC */
function day(R,name,which,now,off){
  var D=864e5,here0=Math.floor((now+off*36e5)/D)*D-off*36e5,a,b,word;
  if(which==='tonight'){a=Math.max(now,here0+18*36e5);b=here0+30*36e5;word='Tonight'}
  else if(which==='today'){a=now;b=here0+D;word='Rest of today'}
  else{var n=1;if(which!=='tomorrow'){n=(DAYS.indexOf(which)-new Date(now+off*36e5).getUTCDay()+7)%7||7}a=here0+n*D;b=a+D;word=cap(which)}
  var N=R.filter(function(r){return r[0]*1000+r[6]*36e5>a&&r[0]*1000<b});if(!N.length)return word+' is further than my forecast reaches.';
  if(which==='today'&&N.length<4)return here(R,name,now,Math.abs(off+new Date(now).getTimezoneOffset()/60)>1.5);
  var T=N.map(function(r){return r[1]}),lo=deg(Math.min.apply(null,T)),hi=deg(Math.max.apply(null,T)),bad=N.filter(function(r){return r[2]}),t=word+(name?' in '+name:'')+': '+(lo===hi?lo:lo+' to '+hi),S={},k;
  if(!bad.length){N.forEach(function(r){S[r[3]]=(S[r[3]]||0)+r[6]});k=Object.keys(S).sort(function(x,y){return S[y]-S[x]})[0];return t+', mostly '+k+'. '+(N.some(function(r){return r[5]>=.2})?'Maybe a few drops.':'No rain or snow expected.')+windy(N)}
  var w=worst(bad),f=bad.filter(function(r){return r[2]===w})[0],h=((Math.max(f[0]*1000,a)+off*36e5)%D)/36e5,P=h<5?'in the night':h<12?'in the morning':h<17?'in the afternoon':'in the evening';
  return t+'. '+cap(WHAT[w])+(f[6]>1?' likely, starting ':' expected, starting ')+P+'.'+windy(N)}
/* the whole trip: every point at the time the car is there. S: [{m: minutes from now, s: meters along}], R: [[start, degrees C, what, sky] or null] */
function trip(R,S,name,now,W){
  var seen=R.filter(Boolean);if(!seen.length)return'';
  var out=[],G=[],blind=R.length-seen.length,to=name?' on the way to '+name:' on the way';
  R.forEach(function(r,i){var k=r&&r[2]||'',g=G[G.length-1];if(!k)return;if(g&&g.k===k&&g.end===i-1)g.end=i;else G.push({k:k,at:i,end:i})});
  (W||[]).slice(0,2).forEach(function(w){out.push(w+'.')});
  if(!G.length)out.push('I see no rain, snow, fog or ice'+to+(blind?', as far as I can see':'')+'.');
  else{var B=G.length>3?G.slice().sort(function(a,b){return ORDER.indexOf(b.k)-ORDER.indexOf(a.k)||a.at-b.at}).slice(0,3).sort(function(a,b){return a.at-b.at}):G;
    B.forEach(function(g,n){var i=g.at,next=R[g.end+1]&&!R[g.end+1][2]?S[g.end+1]:null;
      if(i===0)out.push(cap(WHAT[g.k])+' where you are'+(next?', until about '+dist(next.s)+' in':g.end===R.length-1?', and all the way':'')+'.');
      else out.push((n?'Then ':'')+(n?WHAT[g.k]:cap(WHAT[g.k]))+' around '+about(now+S[i].m*6e4)+', '+dist(S[i].s)+' in.')})
    if(blind)out.push('I can’t see all of it.')}
  var a=R[0],z=R[R.length-1];
  if(a&&z&&S.length>1)out.push(deg(a[1])+' here, '+deg(z[1])+' when you arrive around '+about(now+S[S.length-1].m*6e4)+'.');
  return out.join(' ')}
/* points along a road: the start, the end, and evenly in between, 34 minutes apart or more */
function points(rt,from){
  var pace=rt.dur/Math.max(1,rt.total)/60,all=(rt.total-from)*pace,end=Math.min(700,all);if(!(pace>0))return[];
  var n=Math.min(13,Math.max(2,Math.ceil(end/34)+1)),out=[],k=0;
  for(var i=0;i<n;i++){var s=from+end*i/(n-1)/pace;while(k<rt.pts.length-2&&rt.cum[k+1]<s)k++;var u=Math.min(1,Math.max(0,(s-rt.cum[k])/Math.max(1,rt.cum[k+1]-rt.cum[k]))),p=rt.pts[k],q=rt.pts[k+1]||p;out.push({m:Math.round(end*i/(n-1)),s:s-from,lat:p[0]+(q[0]-p[0])*u,lon:p[1]+(q[1]-p[1])*u})}
  out.short=all>end+5;return out}
/* sunrise or sunset: the next one after now, or 0 */
function sun(f,now,lat,lon,up){var H=-.833,a=f(now,lat,lon).alt,step=6e5;for(var t=now+step;t<now+864e5+step;t+=step){var b=f(t,lat,lon).alt;if(up?a<H&&b>=H:a>=H&&b<H){var lo=t-step,hi=t;while(hi-lo>2e4){var mid=(lo+hi)/2,c=f(mid,lat,lon).alt;if(up?c<H:c>=H)lo=mid;else hi=mid}return hi}a=b}return 0}
/* which airports is he asking about? By code or by name, else the closest two within 144 km */
function ports(P,q,pos,km){
  var t=' '+String(q||'').toLowerCase().replace(/[^a-z' ]/g,' ').replace(/\s+/g,' ')+' ',L=P.filter(function(p){var N=p[1].toLowerCase().split(' '),last=N[N.length-1];return t.indexOf(' '+p[0].toLowerCase()+' ')>=0&&p[0]!=='DEN'||t.indexOf(' '+p[1].toLowerCase()+' ')>=0||N.length>1&&last.length>3&&!/^(?:city|worth|field|paul)$/.test(last)&&t.indexOf(' '+last+' ')>=0});
  if(!L.length&&/ houston /.test(t))L=P.filter(function(p){return/^Houston/.test(p[1])});if(L.length)return L.slice(0,3);
  if(!pos)return[];return P.map(function(p){return[km(pos,[p[2],p[3]]),p]}).filter(function(x){return x[0]<144000}).sort(function(a,b){return a[0]-b[0]}).slice(0,2).map(function(x){return x[1]})}
function flights(L,ok){
  if(!ok)return'I can’t reach the FAA right now. Try again in a moment.';if(!L.length)return'My airport book covers the big airports of the United States. Name one and I’ll look.';
  var late=L.filter(function(p){return p[4]}),fine=L.filter(function(p){return!p[4]}).map(function(p){return p[1]});
  return late.map(function(p){return p[4]}).concat(fine.length?['The FAA lists no big delays at '+(fine.length>1?fine.slice(0,-1).join(', ')+' or '+fine[fine.length-1]:fine[0])+' right now.']:[]).concat('Your own flight can still differ.').join(' ')}
var DUNNO=['That page isn’t in my book.','You got me. That one isn’t in my book.','Not my road, that one.'],HELP='Ask me about the weather anywhere or along your whole trip, storm warnings, late airports, sunset, traffic, World Heritage sites, or what a place is. I also find gas, food and parking, and take you there.';
/* on a trip: what is ahead, how far, and what it costs. The nearest two */
var IS={jam:'slow traffic',drivers:'slow traffic',one:'slow traffic',closed:'a closed road',crash:'an accident',works:'roadworks',lane:'a closed lane',breakdown:'a broken-down vehicle',water:'flooding',people:'people or animals on the road',object:'something lying on the road',wrongway:'a wrong-way driver'};
function onRoad(J,along,pace,ask){
  var L=(J||[]).filter(function(w){return w.end>along}).sort(function(a,b){return a.at-b.at}),S=L.filter(function(w){return w.what==='closed'});
  function where(w){return w.at-along>144?dist(w.at-along)+' ahead':'right where we are'}
  if(!L.length)return{n:0,text:ask==='shut'?'I know of no closed road on this trip. I keep listening.':'Nobody has reported a jam on this trip. I keep listening.'};
  if(ask==='far'){var f=S[0]||L[0],m=Math.round((f.at-along)*pace/60);return{n:1,text:cap(where(f))+(m>1?', about '+span(m*6e4)+' from here':'')+'.'}}
  var P=(ask==='shut'&&S.length?S:L).slice(0,2),late=P.reduce(function(s,w){return s+(w.what==='one'?0:w.min||0)},0),n=Math.round(late);
  return{n:P.length,text:(ask==='shut'&&!S.length?'I know of no closed road on this trip. But I see ':'I see ')+P.map(function(w){return(IS[w.what]||'something')+(w.road?' on '+w.road:'')+', '+where(w)}).join(', and ')+'.'+(n>=1?' It adds about '+n+(n===1?' minute.':' minutes.'):'')}}
var HOWFAR=/^(?:and |but |so |ok |okay )?(?:how far(?: (?:ahead|away|off|out|up|down)(?: (?:is (?:it|that|this)|the road))?| is (?:it|that|this)(?: (?:ahead|away|from (?:here|us|me)))?| in(?:to)?(?: the)? (?:trip|route|way|drive)(?: (?:is|are|was) (?:it|that|this|they))?)?|where(?: exactly)?(?: is (?:it|that|this))?|where'?s (?:it|that))$/;
var api={CHAT:CHAT,parse:parse,clean:clean,here:here,day:day,trip:trip,points:points,sun:sun,ports:ports,flights:flights,HELP:HELP,DUNNO:DUNNO,span:span,ahead:ahead,onRoad:onRoad,HOWFAR:HOWFAR};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
root.TreadKnow=api;if(root.TREAD_CARDS||!root.TreadNav||!root.TreadMaps)return;

var N=TreadNav,M=TreadMaps,turn=Math.floor(Math.random()*3),GONE='I can’t reach the forecast right now. Try again in a moment.';
function sq(p){var f=function(v){return(Math.floor(v*10+1e-9)/10).toFixed(1)};return f(p.lat)+','+f(p.lon)}
function me(){var g=N.gps();return g.pos?{lat:g.pos[0],lon:g.pos[1]}:null}
function name(p){return p.label.split(',')[0].trim()}
function mine(){return N.where().then(function(ok){var p=me();if(!ok||!p)throw new Error('say:I need your location for that.');return p})}
/* a place by its name: home, work, one he knows, or the search */
function find(q){var P=N.places();if(q==='home'||q==='work'){if(P[q])return Promise.resolve(Object.assign({},P[q],{as:q==='home'?'home':'work'}));throw new Error('say:I don’t know your '+q+' address yet. Say “take me '+(q==='home'?'home':'to work')+'” and I’ll ask for it.')}
  var f=root.TreadFamous&&TreadFamous(q);if(f)return Promise.resolve(f);
  return N.find(q).then(function(L){if(!L[0])throw new Error('say:I couldn’t find that place. Try adding the state or country.');return L[0]})}
function far(p){var a=me();return a?Math.abs(a.lon-p.lon)>11:false}
function weather(a){
  var on=N.dest(),r=N.road();
  if(!a.place&&on&&r&&!r.arrived&&!a.when)return along(r.rt,r.along,name(on));                                       // a trip is under way: the weather of the whole road
  if(a.trip&&a.place&&(!a.when||a.when==='today'))return mine().then(function(o){return find(a.place).then(function(p){return M.route(o,p,null,{way:'car'}).then(function(j){return along(road(j),0,p.as||name(p))})})});
  return(a.place?find(a.place):mine()).then(function(p){return M.know({about:'weather',stops:[[sq(p),0]]}).then(function(j){if(!j.rows)return GONE;
    var now=Date.now(),n=a.place?p.as?'':name(p):'',f=!!a.place&&far(p),off=f?Math.round(p.lon/15):-new Date(now).getTimezoneOffset()/60;return a.when?day(j.rows,n,a.when,now,off):here(j.rows,n,now,f)})})}
function road(j){var C=j.geometry.coordinates,pts=[],cum=[0];C.forEach(function(c,i){pts.push([c[1],c[0]]);if(i){var a=pts[i-1],b=pts[i],k=Math.PI/180;cum.push(cum[i-1]+6371000*Math.hypot((b[0]-a[0])*k,(b[1]-a[1])*k*Math.cos(a[0]*k)))}});return{pts:pts,cum:cum,total:cum[cum.length-1],dur:j.duration}}
/* every square the road ahead goes through */
function squares(rt,from){var out=[],seen={};for(var i=0;i<rt.pts.length-1&&out.length<233;i++){if(rt.cum[i+1]<from)continue;var p=rt.pts[i],q=rt.pts[i+1],n=Math.max(1,Math.ceil((rt.cum[i+1]-rt.cum[i])/3400));for(var k=0;k<n;k++){var t=sq({lat:p[0]+(q[0]-p[0])*k/n,lon:p[1]+(q[1]-p[1])*k/n});if(!seen[t]){seen[t]=1;out.push(t)}}}return out}
function along(rt,from,to){
  var S=points(rt,from),now=Date.now(),r0=N.road();if(!r0||r0.rt!==rt)r0=null;if(!S.length)return Promise.resolve(GONE);
  return Promise.all([M.know({about:'trip',stops:S.map(function(p){return[sq(p),p.m]})}),M.know({about:'warnings',tiles:squares(rt,from)}).catch(function(){return null})]).then(function(x){
    var W=(x[1]&&x[1].items||[]).map(function(i){return TreadFeeds.place(rt,i,from,'',now)}).filter(Boolean).sort(function(a,b){return a.at-b.at}).map(function(w){return w.short+(w.at-from>144?' '+dist(w.at-from)+' ahead':' where you are')});
    var rows=x[0].rows;if(r0)(r0.feeds||[]).forEach(function(f){var k=/^wx-(\w+)$/.exec(f.id);if(!k||f.at<=from||!rows)return;k=k[1];var i=0;while(i<S.length&&S[i].s<f.at-from)i++;if([i-1,i].some(function(j){return rows[j]&&rows[j][2]===k}))return;      // the card looked closer, and saw something between two of my points
      S.splice(i,0,{s:f.at-from,m:Math.round((f.at-from)*rt.dur/Math.max(1,rt.total)/60)});rows.splice(i,0,[0,null,k,''])});
    var t=trip(rows,S,to,now,W.filter(function(w,i){return W.indexOf(w)===i}));if(!t)return GONE;
    return S.short?t.replace(/ when you arrive around /,' by ')+' That’s the next 12 hours. The rest I’ll see on the way.':t})}
function warnings(){return mine().then(function(p){return M.know({about:'warnings',tiles:[sq(p)]}).then(function(j){
  if(!j.ok)return'I can’t reach the weather service right now. Try again in a moment.';
  if(!usa(p))return'My storm warnings cover the United States so far. I do know the forecast here: ask me about the weather.';
  var I=j.items.filter(function(i){return TreadFeeds.inside(i.area,p.lat,p.lon)}),say=function(L,d){return L.map(function(i){return i.say.en.replace('{d}',d)}).filter(function(s,i,A){return A.indexOf(s)===i}).slice(0,3).join(' ')};
  return I.length?say(I,' right here'):j.items.length?say(j.items,' close by'):'The National Weather Service has no storm or flood warning out for right here at the moment.'})})}
function usa(p){return p.lat>24.3&&p.lat<49.5&&p.lon>-125&&p.lon<-66.8||p.lat>51&&p.lon<-129.9||p.lat>18.8&&p.lat<22.4&&p.lon<-154.6&&p.lon>-160.5||p.lat>17.6&&p.lat<18.6&&p.lon>-67.4&&p.lon<-64.5}
function sunny(a){return(a.place?find(a.place):mine()).then(function(p){var now=Date.now(),from=a.when==='tomorrow'?now+864e5:now,t=sun(TreadFeeds.sun,from,p.lat,p.lon,a.up),w=a.up?'Sunrise':'Sunset',n=a.place&&!p.as?' in '+name(p):'';if(!t)return'The sun doesn’t '+(a.up?'come up':'go down')+n+' within a day right now.';
  return a.when==='tomorrow'?w+n+' tomorrow is '+(far(p)&&a.place?'in about '+span(t-now):'at '+clock(t))+'.':w+n+(a.place&&far(p)?' is in about '+span(t-now)+'.':' is at '+clock(t)+', in about '+span(t-now)+'.')})}
function airports(a){var p=me();return M.know({about:'airports'}).then(function(j){return flights(ports(j.ports,a.q,p?[p.lat,p.lon]:null,function(a,b){var k=Math.PI/180;return 6371000*Math.hypot((b[0]-a[0])*k,(b[1]-a[1])*k*Math.cos(a[0]*k))}),j.ok)})}
/* before a trip: how long it takes right now, and how much of that is traffic */
function ahead(min,jams,knows,to){var w=min<60?Math.max(1,Math.round(min))+(Math.round(min)===1?' minute':' minutes'):Math.floor(Math.round(min)/60)+' hr '+Math.round(min)%60+' min';
  if(!knows)return'I can’t see the traffic on that way. Without any, it’s about '+w+to+'.';
  var late=Math.round(jams.late),shut=jams.shut?' A road on the way is reported closed.':'';return(late>=1?'About '+w+to+'. Traffic adds about '+late+(late===1?' minute':' minutes')+' of that.':'About '+w+to+'. I see no jam reported on the way.')+shut}

var told=0;      // when he last told of something on the road: "how far ahead?" is about that
api.parse=function(s){return told&&Date.now()-told<89000&&N.dest()&&HOWFAR.test(clean(s))?{know:'traffic',place:'',far:true}:parse(s)};

function traffic(a){var r=N.road(),on=N.dest();
  if(a.place||!on||!r){if(!a.place)return Promise.resolve('Where to? Ask me “how’s the traffic to work?” and I’ll look.');
    var P=N.places(),own=a.place==='home'||a.place==='work';if(own&&!P[a.place])return Promise.resolve('I don’t know where '+a.place+' is yet. Say “take me '+(a.place==='work'?'to ':'')+a.place+'” once.');
    return N.where().then(function(ok){if(!ok)throw new Error('say:I need your location for that.');return own?P[a.place]:find(a.place)}).then(function(p){return N.plan(p).then(function(rt){
      var to=' to '+(own?a.place:name(p)),T=root.TreadTraffic;return T.look(rt,5500,0,true).then(function(J){var late=T.late(J,0);return ahead(rt.dur/60+late,{late:late,shut:J.some(function(w){return w.what==='closed'})},J.length||M.tomtom()||rt.roads&&rt.roads.length,to)},function(){return ahead(rt.dur/60,null,false,to)})})})}

  var s=onRoad(r.jams,r.along,r.rt.dur/Math.max(1,r.rt.total),a.far?'far':a.shut?'shut':'');told=s.n?Date.now():0;return Promise.resolve(s.text)}
/* what a place is, with its photo, and the way there */
function place(a){return find(a.place).then(function(p){var n=name(p),W=a.place.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(function(w){return w.length>2&&!/^(the|and|national|park|city)$/.test(w)}),L=p.label.toLowerCase();
  if(!W.some(function(w){return L.indexOf(w)>=0}))return null;
  var k=p.k||(/park|forest|mountain|canyon|wilderness/i.test(n)?'forest':/beach|seashore|island/i.test(n)?'beach':'');
  return M.place({name:n,k:k,lat:p.lat,lon:p.lon}).then(function(d){return d&&d.what?d:k?d:M.place({name:n,k:'downtown',lat:p.lat,lon:p.lon})}).then(function(d){return d&&(d.what||d.photo)?{text:n+': '+(d.what||'here it is')+'.',photo:d.photo,go:p.k==='lake'?null:p}:{text:n+' is on my map, but my book has no page on it.',go:p}})})}
/* the World Heritage sites closest to here, or to a place */
function heritage(a){return(a.place?find(a.place):mine()).then(function(p){var k=Math.cos(p.lat*Math.PI/180),d=function(s){return 111195*Math.hypot(s.lat-p.lat,((s.lon-p.lon+540)%360-180)*k)},L=(root.TreadFamous?TreadFamous.all:[]).filter(function(s){return s.heritage}).sort(function(x,y){return d(x)-d(y)}).slice(0,3);
  return L.length?{text:'The closest World Heritage sites'+(a.place&&!p.as?' to '+name(p):'')+':',list:L.map(function(s){return{label:s.name,lat:s.lat,lon:s.lon}})}:{text:'My list from UNESCO isn’t here yet. Try again in a moment.'}})}
/* something true, right now, that he does know. Another one each time */
function elsewhere(){var L=root.TreadFamous?TreadFamous.all:[],q=L[Math.floor(Math.random()*L.length)];if(!q)return Promise.resolve('');      // he doesn't know where we are: how it looks at one of the famous places
  return M.know({about:'weather',stops:[[sq(q),0]]}).then(function(j){var r=j.rows&&j.rows[0];return r?'it’s '+deg(r[1])+(r[2]?' with '+WHAT[r[2]]:' and '+r[3])+' at '+(/^(?:Texas Capitol|Washington Mon|Lincoln|Statue|Golden|Gateway|Space|White|United|Eiffel|Arc|Colosseum|Leaning|Acropolis|Great Pyramid|Sydney Opera|Burj|CN|Taj|San Jac|Great Salt|Salton|Rheinf|Triberger|Müritz|Steinh|Königss|Chiems|Bodens|Schwarz|Reichs|Brand)/.test(q.name)?'the ':'')+q.name+' right now.':''}).catch(function(){return''})}
function fact(){
  var p=me(),n=turn++;if(!p)return elsewhere();
  var A=[function(){return sunny({up:TreadFeeds.sun(Date.now(),p.lat,p.lon).alt<0}).then(function(t){return t.replace(/^S/,'s').replace(/ in about/,' in about')})},function(){return weather({}).then(function(t){return t===GONE?'':N.dest()?t:'it’s '+t.replace(/^(\S+)( right now\.| and| with)/,'$1$2')})},function(){return airports({q:''}).then(function(t){return/lists no|late|held/.test(t)&&!/^My|reach/.test(t)?t.replace(/ Your own.*$/,'').replace(/^The /,'the ').replace(/^Flights/,'flights').replace(/^Dep/,'dep').replace(/^Arr/,'arr'):''})}];
  return A[n%3]().then(function(t){return t||A[0]()}).catch(function(){return A[0]()}).catch(function(){return''})}
/* he doesn't know: he says so, and tells something he does know instead. Never when it is serious */
function shrug(said,serious){if(serious)return Promise.resolve(said||'That’s one for somebody who really knows. I only do roads.');return fact().then(function(t){return(said||DUNNO[turn%3])+(t?' But I do know this: '+t:'')})}
api.shrug=shrug;var nth={};
/* -> {text, photo, go, kind} */
api.answer=function(a){var k=a.know;return Promise.resolve().then(function(){
  if(k==='danger')return a.talk?{text:'Please don’t stay alone with this. Call or text 988 in the US, or your local emergency number. They are there right now.'}:{text:'Call 911 now, or the emergency number where you are.',kind:'hospital'};
  if(k==='chat'){var C=CHAT[a.about],n=nth[a.about]=((nth[a.about]===undefined?Math.floor(Math.random()*C.length):nth[a.about]+1)%C.length);return{text:C[n].replace(/'/g,'’'),kind:a.about==='tired'?'coffee':''}}
  if(k==='help')return HELP;if(k==='time')return'It’s '+clock(Date.now())+', '+new Date().toLocaleDateString(US?'en-US':undefined,{weekday:'long',month:'long',day:'numeric'})+'.';
  if(k==='fact')return fact().then(function(t){return t?cap(t):HELP});
  return k==='weather'?weather(a):k==='sun'?sunny(a):k==='traffic'?traffic(a):k==='airports'?airports(a):k==='warnings'?warnings():k==='heritage'?heritage(a):k==='place'?place(a):null})
  .then(function(t){return typeof t==='string'?{text:t}:t}).catch(function(e){var m=String(e&&e.message||'');return{text:m.indexOf('say:')===0?m.slice(4):m==='noroute'?'I found no road there.':'I can’t look right now. Try again in a moment.'}})};
})(typeof window!=='undefined'?window:globalThis);
