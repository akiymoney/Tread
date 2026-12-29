/* Drivers tell each other what they see (reports.py): a crash, a pothole, high water. You press Trae and say it, he asks once, and only a yes sends it: what, where, which way. Never who.
   Everybody ahead hears it as what it is, something a driver said. Once past it, a phone that shares is asked whether it is still there. Nothing here comes from the camera. */
(function(root){
'use strict';
var ROAD='(?: (?:in|on|across|all over|blocking|off) (?:the|my|our|this) (?:road|street|highway|freeway|lane|way|shoulder|left lane|right lane|middle|bridge|ramp|exit|left|right))*';
var KIND=[['police',/\b(?:police(?! station| department)|cops?|(?:state )?troopers?|sheriff|highway patrol|speed trap|patrol car)\b/],['light',/\b(?:(?:traffic|stop|red)[ -]?)?(?:lights?|signals?) (?:here )?(?:is|are|'s|looks?) (?:out|down|broken|dead|not working|off|flashing)\b|\b(?:traffic |stop )?(?:lights?|signals?) (?:isn't|aren't) (?:working|on)\b|\b(?:broken|dead) (?:traffic )?(?:light|signal)\b/],
 ['closed',/\b(?:road|street|lane|exit|ramp|bridge|highway|freeway) (?:is |'s |are )?(?:closed|blocked|shut)\b|\b(?:road|lane) ?(?:closure|block)\b|\bclosed (?:road|street|lane|exit|bridge)\b/],
 ['water',/\b(?:high water|flood(?:ed|ing|s|water)?|standing water|deep water|water (?:on|over|across) the (?:road|street|highway))\b/],
 ['crash',/\b(?:crash(?:ed)?|accidents?|wreck(?:s|ed)?|collision|fender bender|pile ?up)\b/],
 ['pothole',/\b(?:pot ?holes?|big hole|hole in the (?:road|street|lane))\b/],
 ['stalled',/\b(?:(?:stalled|broken[ -]?down|disabled|stranded|abandoned|parked|stopped) (?:car|truck|vehicle|van|bus|trailer|18[ -]?wheeler)|(?:car|truck|vehicle|van|bus|trailer|18[ -]?wheeler) (?:is |has )?(?:stalled|broken? down|broke down|stuck|stopped (?:in|on)))\b/],
 ['animal',/\b(?:dogs?|deer|cows?|cattle|horses?|hogs?|pigs?|goats?|animals?|coyotes?|alligators?|gators?)\b/],
 ['works',/\b(?:construction|road ?works?|roadwork)\b/],
 ['object',/\b(?:debris|(?:tree|branch|pole|power line|wires?|ladder|mattress|tires?|couch|sofa|box(?:es)?|trash|glass|metal|wood|something|object|stuff|furniture|cones?|nails?)(?: (?:is|are|lying|laying|down|fell|big|has|have|fallen))*(?: (?:in|on|across|down|over|blocking)\b.*(?:road|street|highway|freeway|lane|way|here)))\b/]];
/* what is not a report. Somebody else's story, another day, a wish: nothing. It is over, or was never there: nothing goes up, and what is up may come down. Not sure himself: then Trae asks, whatever the switch says */
var STORY=/\b(?:yesterday|last (?:night|week|month|year|time)|ago|used to|years?|months?|weeks?|tomorrow|imagine|pretend|if|unless|hope|hoping|wish|dream(?:ed|t)?|would|could|should|heard|told|said|says|friend|brother|sister|cousin|movie|story|song|joke|remember|forget|don'?t|do not|didn'?t|did not|never|avoid|hate|love|afraid|scared|worried)\b/,
    OVER=/\b(?:no|no more|none|nothing|not|isn'?t|aren'?t|ain'?t|gone|cleared|clear now|over|fixed|repaired|moved|removed|without|anymore|any more|open again|reopened)\b/,
    DOUBT=/\b(?:i think|i guess|i believe|i thought|maybe|perhaps|might|may|possibly|probably|not sure|unsure|looks like|seems?|sounds like|some kind of|was|were|had been)\b/;
/* a driver who tells, not one who asks: "there is a crash here", never "is there a crash" */
function said(s){
  var l=String(s||'').toLowerCase().replace(/[’‘]/g,"'").replace(/[.,!“”"]/g,' ').replace(/\s+/g,' ').trim().replace(/^(?:hey |ok |hi )?tra[ey]+ /,'').replace(/^please /,'').replace(/ (?:please|trae|trey)$/,''),i,k='',back;
  if(!l||/\?/.test(l)||l.split(' ').length>17||STORY.test(l)||/^(?:is|are|was|were|any|what|what's|where|where's|when|why|who|how|do|does|did|can|could|will|would|should|if|take|go|drive|navigate|bring|find|avoid|show|directions?|route|i want|i need|we need|call|get|help|i'd|let's|how's|tell me|play)\b/.test(l))return null;
  for(i=0;i<KIND.length&&!k;i++)if(KIND[i][1].test(l))k=KIND[i][0];if(!k)return null;
  back=/\b(?:other side|other direction|opposite (?:side|direction|lane)|oncoming|going the other way)\b/.test(l);
  var tells=/^(?:there(?:'s| is| are|'re)|(?:i|we) (?:just )?(?:see|saw|passed|got|have|hit|drove)|i'm (?:seeing|passing|looking at)|report|mark|warn|tell (?:them|everyone|everybody|the others|other drivers|people)|watch out|careful|heads up|it'?s|looks like|this|the|we(?:'re| are) (?:passing|behind))\b/.test(l),
      here=/\b(?:here|ahead|right there|up front|just passed|(?:on|over|across|blocking) (?:the|my|our) (?:road|highway|freeway|shoulder|left|right|street|lane)|in (?:the|my|our) (?:road|lane|street|way|middle|left lane|right lane)|other side)\b/.test(l),
      bare=/^(?:a )?speed trap$/.test(l)||l.split(' ').length<=(k==='animal'||k==='police'?0:4);                                     // "big pothole", "crash right here"
  var dead=k==='light'?l.replace(/\b(?:is|are|isn'?t|aren'?t|not)(?: not)? (?:working|on)\b/g,''):l,doubt=DOUBT.test(l),over=OVER.test(dead.replace(/\bnot sure\b/g,'').replace(/\b(?:all )?over (?=the|my|our|this)/g,''));
  if(over)return doubt||!/\b(?:no|no more|gone|cleared|fixed|repaired|moved|removed|anymore|any more|reopened|open again|not there|isn'?t there)\b/.test(l)?null:{do:'report',kind:k,back:back,gone:true};
  var yes=tells&&(here||l.split(' ').length<=9)&&!(k==='animal'&&!here)||here||bare||doubt;
  return yes?{do:'report',kind:k,back:back,unsure:doubt}:null}
var NAME={police:'police',crash:'crash',object:'object',stalled:'car',pothole:'pothole',closed:'closure',water:'water',animal:'animal',light:'light',works:'construction'};
var ASK={police:'Police, right here.',crash:'A crash, right here.',object:'Something on the road, right here.',stalled:'A stopped vehicle, right here.',pothole:'A pothole, right here.',closed:'The road is closed here.',water:'High water, right here.',animal:'An animal on the road, right here.',light:'The traffic light is out.',works:'Construction, right here.'};
var STILL={police:'Are the police still there?',crash:'Is that crash still there?',object:'Is that still on the road?',stalled:'Is that vehicle still there?',pothole:'Is that pothole still there?',closed:'Is the road still closed?',water:'Is the water still there?',animal:'Is that animal still there?',light:'Is that light still out?',works:'Is that construction still there?'};
var ASKS='Should I tell the other drivers?',TELLS='I’m telling the others.',BACK='Okay, I took it back.',SENT='Done. Thanks for looking out.',USA='I only pass on police reports in the United States.',FAILED='I couldn’t send it. Try again in a moment.',KEPT='Good to know. I’ll keep it up.',GONE='Got it. Thanks.';
var LABEL={police:'Police',crash:'Crash',object:'Object on the road',stalled:'Stopped vehicle',pothole:'Pothole',closed:'Road closed',water:'High water',animal:'Animal on the road',light:'Traffic light out',works:'Construction'};
/* one sentence, always with who says so. The English ones are also in chatter.py, for his voice */
var W={en:{one:'A driver reported ',more:'Drivers reported ',d:', {x} ahead',end:'.',police:'police',crash:'a crash',object:'something on the road',stalled:'a stopped vehicle',pothole:'a pothole',closed:'the road closed',water:'high water',animal:'an animal on the road',light:'a traffic light out',works:'construction'},
  de:{one:'Ein Fahrer meldet {d}',more:'Mehrere Fahrer melden {d}',d:'in {x} ',end:'.',police:'Polizei',crash:'einen Unfall',object:'einen Gegenstand auf der Straße',stalled:'ein stehendes Fahrzeug',pothole:'ein Schlagloch',closed:'eine gesperrte Straße',water:'Wasser auf der Straße',animal:'ein Tier auf der Straße',light:'eine ausgefallene Ampel',works:'eine Baustelle'},
  fr:{one:'Un conducteur signale ',more:'Des conducteurs signalent ',d:' dans {x}',end:'.',police:'la police',crash:'un accident',object:'un objet sur la route',stalled:'un véhicule arrêté',pothole:'un nid-de-poule',closed:'une route fermée',water:'de l’eau sur la route',animal:'un animal sur la route',light:'un feu en panne',works:'des travaux'},
  es:{one:'Un conductor avisa de ',more:'Varios conductores avisan de ',d:' a {x}',end:'.',police:'policía',crash:'un accidente',object:'un objeto en la vía',stalled:'un vehículo detenido',pothole:'un bache',closed:'una calle cerrada',water:'agua en la vía',animal:'un animal en la vía',light:'un semáforo averiado',works:'obras'},
  zh:{one:'{d}有司机报告',more:'{d}多位司机报告',d:'前方{x}，',end:'。',police:'有警察',crash:'交通事故',object:'路上有障碍物',stalled:'有停驶车辆',pothole:'路面有坑',closed:'道路封闭',water:'路面积水',animal:'路上有动物',light:'红绿灯故障',works:'道路施工'}};
function say(r,d,l,far){var T=W[l]||W.en,x=d>89?T.d.replace('{x}',far):'',a=r.n>1?T.more:T.one;return a.indexOf('{d}')>=0?a.replace('{d}',x)+T[r.kind]+T.end:a+T[r.kind]+x+T.end}
/* ---- where it lies for this car: meters ahead (behind: negative), or null when it is none of our business ---- */
var K=Math.PI/180;
function km(a,b){return 6371000*Math.hypot((b[0]-a[0])*K,(b[1]-a[1])*K*Math.cos(a[0]*K))}
function dir(a,b){return(Math.atan2((b[1]-a[1])*Math.cos(a[0]*K),b[0]-a[0])/K+360)%360}
function turn(a,b){if(a==null||b==null)return 0;var d=Math.abs(a-b)%360;return Math.min(d,360-d)}
function on(rt,r,along){                                                                 // on the route, and running our way there
  var at=along(rt,[r.lat,r.lon]);if(at==null)return null;var i=0;while(i<rt.cum.length-2&&rt.cum[i+1]<at)i++;return turn(r.way,dir(rt.pts[i],rt.pts[i+1]))<=60?at:null}
function free(r,g){var p=[r.lat,r.lon],d=km(g.pos,p);if(d>1600||turn(r.way,g.heading)>45)return null;var off=turn(dir(g.pos,p),g.heading);return off<=(d<233?45:21)?d:off>=135&&d<610?-d:null}      // no route: what is in front of the car, on this road or close to it
function lead(v){return Math.min(1600,Math.max(377,(v||0)*34))}                            // half a minute's warning
function tiles(p){var o=[],s={};[[-.03,-.03],[-.03,.03],[.03,-.03],[.03,.03]].forEach(function(q){var t=(Math.floor((p[0]+q[0])*10+1e-9)/10).toFixed(1)+','+(Math.floor((p[1]+q[1])*10+1e-9)/10).toFixed(1);if(!s[t]){s[t]=1;o.push(t)}});return o}
var api={said:said,say:say,on:on,free:free,lead:lead,tiles:tiles,NAME:NAME,ASK:ASK,STILL:STILL,ASKS:ASKS,TELLS:TELLS,BACK:BACK,SENT:SENT,USA:USA,FAILED:FAILED,KEPT:KEPT,GONE:GONE,W:W,LABEL:LABEL};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
root.TreadReports=api;if(root.TREAD_CARDS||!root.TreadNav||!root.TreadMaps)return;

var N=TreadNav,M=TreadMaps,all=[],at=0,sig='',told={},asked={},mic=false,pins={};
/* where the car is the moment he is pressed: talking takes a few seconds, and at 70 mph that is a long way */
api.here=function(){var g=N.gps();return g.pos&&Date.now()-g.ts<13000&&!(g.acc>89)?{lat:g.pos[0],lon:g.pos[1],way:g.speed>2.5&&g.heading!=null&&isFinite(g.heading)?Math.round(g.heading):null}:null};
api.tell=function(a,h){return M.report({kind:a.kind,lat:h.lat,lon:h.lon,way:h.way==null?null:a.back?(h.way+180)%360:h.way}).then(function(j){asked[j.id]=told[j.id]=1;at=0;return j.id})};
/* he says it is gone: the one of that kind close to him, if there is one */
api.clear=function(a,h){var L=all.filter(function(x){return x.kind===a.kind&&km([h.lat,h.lon],[x.lat,x.lon])<=987}).sort(function(x,y){return km([h.lat,h.lon],[x.lat,x.lon])-km([h.lat,h.lon],[y.lat,y.lon])}),x=L[0];if(!x)return Promise.resolve('Okay.');
  asked[x.id]=told[x.id]=1;all=all.filter(function(y){return y!==x});draw();return M.reportStill({id:x.id,here:false}).then(function(){return GONE},function(){return FAILED})};
/* he shares: then what he says goes out right away, and a no takes it back */
api.shares=function(){try{return localStorage.getItem('tread-tell')==='yes'}catch(e){return false}};
api.undo=function(id){all=all.filter(function(y){return y.id!==id});draw();return M.reportStill({id:id,here:false,undo:true}).then(function(r){if(!r.ok)throw 0;return BACK})};
if(navigator.permissions&&navigator.permissions.query)navigator.permissions.query({name:'microphone'}).then(function(p){var f=function(){mic=p.state==='granted'};p.onchange=f;f()}).catch(function(){});
function fetchNew(g,r){
  var t=r&&!r.arrived&&root.TreadDrivers?TreadDrivers.tiles(r.rt,r.along):[],now=Date.now();if(g.pos)t=tiles(g.pos).concat(t).filter(function(x,i,A){return A.indexOf(x)===i}).slice(0,34);
  var s=t.join();if(!t.length||now-at<(s!==sig?13000:89000))return;at=now;sig=s;M.reports(t).then(function(L){all=L.filter(function(x){return LABEL[x.kind]});draw()}).catch(function(){})}
function speak(r,d){
  var T=root.TreadTongue,l=T&&T.other(),imp=N.miles(),far=l?T.dist(l,d,imp,true):N.dist(d),text=say(r,d,l||'en',far),o={front:true};
  if(l||!TreadAI.heard()){TreadAI.say('caution',text,o);return}
  Promise.race([M.trae({kind:'report',what:r.kind,n:r.n,m:Math.round(d),imp:imp}).then(function(x){if(x.status!==200)throw 0;return x.json()}),new Promise(function(_,no){setTimeout(no,3400)})]).then(function(j){
    var s=atob(j.sound||''),u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);TreadAI.say('caution',j.text,{front:true,sound:s?u.buffer:null})},function(){TreadAI.say('caution',text,o)})}
setInterval(function(){
  var g=N.gps(),r=N.road(),fresh=g.pos&&Date.now()-g.ts<13000&&!(g.acc>89);if(!document.hidden||g.speed>2.5)fetchNew(fresh?g:{},r);if(!fresh||!all.length||r&&r.way!=='car')return;
  var v=g.speed||0,way=r&&r.live&&!r.off&&!r.arrived;
  all.forEach(function(x){
    if(told[x.id]&&asked[x.id])return;var d=way?on(r.rt,x,TreadTraffic.along):null;d=way?d===null?null:d-r.along:v>3&&g.heading!=null&&isFinite(g.heading)?free(x,g):null;if(d===null)return;
    if(d>0&&!told[x.id]&&d<=lead(v)&&v>1.5){if(x.mine){told[x.id]=asked[x.id]=1;return}if(!TreadAI.quiet()&&d>lead(v)/2&&TreadAI.heard())return;told[x.id]=Date.now();speak(x,d);return}
    if(d<-55&&d>-610&&told[x.id]&&!asked[x.id])still(x,v)})},1000);
/* just past it: is it still there? Only somebody who shares, only where he can answer without a finger, and never right before a turn */
function still(x,v){
  var t=N.trip(),yes='';try{yes=localStorage.getItem('tread-tell')}catch(e){}
  if(yes!=='yes'||!mic||!root.TreadTalk||!TreadTalk.free()||!TreadAI.quiet()||t&&!t.arrived&&t.next!=null&&t.next/Math.max(8,v)<13)return;
  asked[x.id]=1;TreadTalk.ask(STILL[x.kind],function(here){M.reportStill({id:x.id,here:here}).catch(function(){});if(!here){all=all.filter(function(y){return y!==x});draw()}return here?KEPT:GONE})}
/* on the map: one small amber sign for all of them. A tap says what, and that a driver said so */
function ago(m){return m<2?'just now':m<55?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' days ago'}
function draw(){
  var q=root.__treadGL,m=q&&q.map,keep={};if(!m||!root.maplibregl)return;
  if(m.getZoom()>=11)all.forEach(function(x){keep[x.id]=1;var p=pins[x.id];
    if(!p){var e=document.createElement('button'),s=document.createElement('span');e.type='button';e.className='rep';e.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.500L22 20.500H2z"/><path d="M12 10v5M12 17.600v.1"/></svg>';e.appendChild(s);
      e.addEventListener('click',function(v){v.stopPropagation();e.classList.toggle('ask');clearTimeout(e._t);e._t=setTimeout(function(){e.classList.remove('ask')},8000)});
      p=pins[x.id]={e:e,s:s,m:new maplibregl.Marker({element:e,anchor:'center'}).setLngLat([x.lon,x.lat]).addTo(m)}}
    p.s.textContent=LABEL[x.kind]+' · '+(x.n>1?x.n+' drivers':'1 driver')+', '+ago(x.ago);p.e.setAttribute('aria-label',p.s.textContent);p.m.setRotation(root.TreadUp?TreadUp.get():0)});
  for(var id in pins)if(!keep[id]){pins[id].m.remove();delete pins[id]}}
setInterval(function(){if(!document.hidden)draw()},1300);
})(typeof window!=='undefined'?window:globalThis);
