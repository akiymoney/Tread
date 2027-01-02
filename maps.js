/* Maps on the phone: near-to-far addresses, saved places, and "may I record here?".
   Saved places live in this phone's own storage and are never sent anywhere. */
(function(root){
'use strict';
var MAX=13,FEW=5,CLOSE=48280;      // a card shows 5 of at most 13. 48280 m is 30 miles

/* ---- addresses: nearest first, those within 30 miles. Farther ones only fill the card up to 5 when there are not enough close by.
        The search's own best match always stays, and among the 5 in sight,
        or typing "Dallas" in Houston would show five Dallas Streets and no Dallas ---- */
function near(items,far,open){      // open: the first one has no right to stay
  var seen={};items=items.filter(function(it){return seen[it.label]?false:(seen[it.label]=1)});
  if(!far||!items.length)return items.slice(0,MAX);
  var best=items[0],all=items.slice().sort(function(a,b){return far(a)-far(b)}),here=all.filter(function(it){return far(it)<=CLOSE});
  var out=here.length<FEW?all.slice(0,FEW):here.slice(0,MAX),at=out.indexOf(best);
  if(!open&&(at>=FEW||at<0)){if(at>0)out.splice(at,1);else if(out.length===MAX||here.length<FEW)out.pop();out.splice(FEW-1,0,best)}
  return out;
}

/* ---- "Austin", typed in Houston: he means the city, not the street around the corner. A town that is called exactly what was typed goes first.
        One close by wins ("Pasadena" in Houston is the one in Texas), else the one the whole world knows by that name: wide = the same search without a location, best known first.
        Not when it is a chain with two or more doors close by: then it is the shop. "Austin, TX" and "austin texas" count, "austin street" does not */
var STATE={};'al:alabama ak:alaska az:arizona ar:arkansas ca:california co:colorado ct:connecticut de:delaware dc:district of columbia fl:florida ga:georgia hi:hawaii id:idaho il:illinois in:indiana ia:iowa ks:kansas ky:kentucky la:louisiana me:maine md:maryland ma:massachusetts mi:michigan mn:minnesota ms:mississippi mo:missouri mt:montana ne:nebraska nv:nevada nh:new hampshire nj:new jersey nm:new mexico ny:new york nc:north carolina nd:north dakota oh:ohio ok:oklahoma or:oregon pa:pennsylvania ri:rhode island sc:south carolina sd:south dakota tn:tennessee tx:texas ut:utah vt:vermont va:virginia wa:washington wv:west virginia wi:wisconsin wy:wyoming ab:alberta bc:british columbia mb:manitoba nb:new brunswick nl:newfoundland and labrador ns:nova scotia on:ontario pe:prince edward island qc:quebec sk:saskatchewan uk:united kingdom us:united states usa:united states'.replace(/(\w+):([a-z ]+?)(?= \w+:|$)/g,function(_,k,v){STATE[k]=v.split(' ')});
function plain(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(function(w){return w==='st'?'saint':w})}
function named(q,it){
  var W=plain(q),N=plain(it.label.split(',')[0]),rest=W.slice(N.length),R=plain(it.label.split(',').slice(1).join(' ')+' '+(it.country||''));
  return !!N.length&&N.every(function(w,i){return W[i]===w})&&(!rest.length||rest.every(function(w){return(STATE[w]||[w]).every(function(x){return R.indexOf(x)>=0})}))}
function town(q,here,wide,far){
  var near1=far?here.filter(function(t){return t.town&&named(q,t)&&far(t)<=CLOSE}).sort(function(a,b){return far(a)-far(b)})[0]:null;if(near1)return near1;
  var t=wide.slice(0,3).filter(function(t){return t.town&&named(q,t)})[0];if(!t)return null;
  return far&&here.filter(function(p){return !p.town&&!p.land&&far(p)<=CLOSE&&named(q,p)}).length>1?null:t}
function first(t,L){return t?[Object.assign({},t,{sure:true})].concat(L.filter(function(p){return p.label!==t.label})).slice(0,MAX):L}

/* ---- "8036 par": a house number and the start of a street. The search takes such a number for the name of a road somewhere far away.
        So the street is looked up alone, close by, and gets the number back. want: the number still has to be found on that street */
function house(q){var m=/^\s*(\d+[A-Za-z]?)\s+(\S.*)$/.exec(q);return m?{n:m[1],street:m[2].trim()}:null}
function fits(typed,text){var W=String(text).toLowerCase().split(/[^\p{L}\p{N}]+/u);return typed.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).every(function(t){return W.some(function(w){return w.indexOf(t)===0})})}
function box(pos){var a=CLOSE/111195,b=a/Math.max(.2,Math.cos(pos[0]*Math.PI/180));return[pos[1]-b,pos[0]-a,pos[1]+b,pos[0]+a].map(function(v){return v.toFixed(3)}).join(',')}
function numbered(h,streets,onMap,whole,far){
  function add(it){return{label:h.n+' '+it.label,lat:it.lat,lon:it.lon,want:h.n}}
  var exact=whole.filter(function(it){return String(it.num||'').toLowerCase()===h.n.toLowerCase()&&fits(h.street,it.label)}),
      S=streets.filter(function(it){return fits(h.street,it.label.split(',')[0])}).sort(function(a,b){return far(a)-far(b)}).map(add),
      M=onMap.filter(function(it){return fits(h.street,it.label)}).sort(function(a,b){return far(a)-far(b)}).map(add).filter(function(it){return!S.some(function(s){return s.label.split(',')[0]===it.label})}),
      known=exact.map(function(it){return it.label}),rest=whole.filter(function(it){return exact.indexOf(it)<0&&fits(h.street,it.label)});
  S=S.filter(function(s){return!known.some(function(k){return k.indexOf(s.label.split(',')[0])>=0&&far({lat:s.lat,lon:s.lon})<=CLOSE})});
  return near(exact.concat(S,M,rest),far,true);
}

/* ---- saved places: home, work and the last 13 destinations, newest first ---- */
function places(store,far){
  var KEY='tread.places';
  function ok(p){return p&&typeof p.label==='string'&&isFinite(p.lat)&&isFinite(p.lon)}
  function read(){
    var j={};try{j=JSON.parse(store().getItem(KEY)||'{}')||{}}catch(e){}
    return{home:ok(j.home)?j.home:null,work:ok(j.work)?j.work:null,recent:(Array.isArray(j.recent)?j.recent:[]).filter(ok).slice(0,MAX),spots:(Array.isArray(j.spots)?j.spots:[]).filter(ok).slice(0,89)};
  }
  function write(j){try{store().setItem(KEY,JSON.stringify(j));return true}catch(e){return false}}
  function slim(p){var o={label:p.label,lat:+p.lat,lon:+p.lon};if(p.real)o.real=p.real;return o}   // real: the street, where he gave the spot a name of his own. That name stays on the phone
  function same(a,b){return a&&b&&(a.label===b.label||far([a.lat,a.lon],[b.lat,b.lon])<21)}
  return{
    all:read,
    add:function(p){var j=read();if(!ok(p)||same(p,j.home)||same(p,j.work))return;
      j.recent=[slim(p)].concat(j.recent.filter(function(q){return!same(p,q)})).slice(0,MAX);write(j)},
    set:function(what,p){var j=read();j[what]=ok(p)?slim(p):null;if(j[what])j.recent=j.recent.filter(function(q){return!same(p,q)});return write(j)},
    pin:function(p){var j=read();if(!ok(p))return false;var i=j.spots.findIndex(function(q){return q.lat===+p.lat&&q.lon===+p.lon});if(i<0)j.spots.unshift(slim(p));else j.spots[i]=slim(p);return write(j)},
    unpin:function(p){var j=read();j.spots=j.spots.filter(function(q){return q.lat!==p.lat||q.lon!==p.lon});return write(j)},
    drop:function(k){var j=read();if(k==='home'||k==='work')j[k]=null;else j.recent.splice(+k,1);write(j)}
  };
}

/* ---- recording: the server says whether this country allows it, and how far we may go before asking again (room) ----
   ask(pos,acc) gives a promise of {recording,why,room_m}; far(a,b) is in meters; now() in ms */
var EVERY_MS=300000,EVERY_M=5*1609.344,RETRY_MS=21000,FASTEST=50;   /* 50 m a second: no car goes farther than this while GPS is away */
function recRule(ask,far,now){
  var last=null,busy=false,tried=0;
  function keep(pos,r){last={pos:pos,at:now(),room:+r.room_m||0};return r}
  return{
    start:function(pos,acc){
      if(!pos)return Promise.resolve({ok:false,why:'Turn on location to record.'});
      return ask(pos,acc).then(function(r){keep(pos,r);tried=0;return{ok:r.recording==='full',why:r.why||''}},
        function(){return{ok:false,why:'I can’t check the recording rule here without a signal. Try again in a moment.'}});
    },
    /* call often while recording; stop(why) is called when it has to end */
    watch:function(g,stop){
      if(!last||busy||!g||!g.pos)return;
      var t=now(),moved=far(last.pos,g.pos)+FASTEST*Math.max(0,(t-(g.ts||t))/1000-5),out=moved>=last.room;
      if(!out&&moved<EVERY_M&&t-last.at<EVERY_MS)return;
      if(!out&&t-tried<RETRY_MS)return;
      busy=true;tried=t;
      return ask(g.pos,g.acc).then(function(r){busy=false;keep(g.pos,r);if(r.recording!=='full')stop(r.why||'Recording is off here.')},
        function(){busy=false;if(out)stop('No signal to check the recording rule this close to a border.')});
    }
  };
}

/* ---- coordinates, pasted or typed: "29.69042, -95.39268", "29.69042° N, 95.39268° W" or 29°41'25.5"N 95°23'33.7"W. Read right here, no search is asked. Anything else is an address ---- */
function coords(q){
  var P='([NSEW])?\\s*([-+−]?\\d{1,3}(?:\\.\\d+)?)\\s*(°)?\\s*(?:(\\d{1,2}(?:\\.\\d+)?)\\s*[\'’′]\\s*(?:(\\d{1,2}(?:\\.\\d+)?)\\s*(?:"|”|″|\'\'))?)?\\s*([NSEW])?',
      m=new RegExp('^\\s*\\(?\\s*'+P+'\\s*[,;\\s]\\s*'+P+'\\s*\\)?\\s*$','i').exec(String(q||''));if(!m)return null;
  function one(i){var w=(m[i]||m[i+5]||'').toUpperCase(),t=m[i+1].replace('−','-'),v=Math.abs(+t)+(+m[i+3]||0)/60+(+m[i+4]||0)/3600;return{w:w,v:t[0]==='-'||w==='S'||w==='W'?-v:v,ok:t.indexOf('.')>=0||!!m[i+2]}}
  var a=one(1),b=one(7);if(!a.ok||!b.ok||!!a.w!==!!b.w)return null;
  if(/[EW]/.test(a.w)){var c=a;a=b;b=c}if(a.w&&(!/[NS]/.test(a.w)||!/[EW]/.test(b.w)))return null;
  return Math.abs(a.v)<=90&&Math.abs(b.v)<=180?{lat:+a.v.toFixed(6),lon:+b.v.toFixed(6)}:null}

var api={coords:coords,near:near,town:town,first:first,house:house,box:box,numbered:numbered,places:places,recRule:recRule,MAX:MAX};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}

/* ---- our own server ---- */
function phone(){   /* a random number so the server can count routes for one phone. It says nothing about who you are */
  try{var k=localStorage.getItem('tread.phone');if(!k){k=Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2);localStorage.setItem('tread.phone',k)}return k}catch(e){return''}
}
function post(path,body,signal){return fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-Tread-Phone':phone()},body:JSON.stringify(body),signal:signal})}
api.place=function(p){return post('/api/place',{name:p.name,k:p.k,lat:p.lat,lon:p.lon}).then(function(r){return r.status===200?r.json():null})};   /* a public place: what it is and how it looks */
api.ask=function(text,trip){return post('/api/ask',{text:text,trip:trip}).then(function(r){return r.status===200?r.json():null})};   /* only what the phone does not understand by itself */
api.heritage=function(){return fetch('/api/heritage?2').then(function(r){if(!r.ok)throw 0;return r.json()})};   /* the World Heritage sites, the same list for everybody */
api.rests=function(){return fetch('/api/rests').then(function(r){if(!r.ok)throw 0;return r.json()})};   /* the rest stops along US highways, the same list for everybody */
api.know=function(q){return post('/api/know',q).then(answer)};   /* what the live feeds know: squares of map, never a position */
api.trae=function(facts){return post('/api/trae',facts)};   /* Trae's small talk */
api.still=function(blob,name){return fetch('/api/stills',{method:'POST',headers:{'Content-Type':'image/jpeg','X-Tread-Phone':phone(),'X-Still':name},body:blob})};   /* stills.js */
var mine=null,tt=null;
api.tomtom=function(trip){return trip?tt==='owner':!!tt};   /* is TomTom on? During a trip only on the owner's own phone (tomtom.py) */
api.jams=function(cells,trip){return post('/api/jams',{cells:cells,trip:trip!==false}).then(answer).then(function(j){return j.ahead})};   /* null: nobody knows */
api.own=function(){   /* does the server have its own directions? Asked once */
  return mine||(mine=fetch('/api/maps').then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(j){tt=j&&j.traffic||null;return!!(j&&j.directions)}).catch(function(){mine=null;return false}));
};
function answer(r){return r.json().catch(function(){return{}}).then(function(j){
  if(r.ok)return j;
  throw new Error(j.code==='noroute'||j.code==='usa'?j.code:r.status===429&&j.text?'say:'+j.text:'http')})}
api.route=function(a,b,signal,o){return post('/api/route',Object.assign({from:[a.lat,a.lon],to:[b.lat,b.lon]},o||{}),signal).then(answer)};   /* o: way (car, bike, foot) and via */
api.find=function(q,pos){return post('/api/find',{q:q,near:pos||null}).then(answer).then(function(j){return j.place})};
api.suggest=function(q,pos,signal){return post('/api/suggest',{q:q,near:pos||null},signal).then(answer).then(function(j){return j.places||[]})};   /* when the public search is out */
api.nearby=function(kind,pos){return post('/api/nearby',{kind:kind,near:pos}).then(answer).then(function(j){return j.places||[]})};
api.hours=function(name,p){return post('/api/hours',{name:name,at:[p.lat,p.lon]}).then(answer).then(function(j){return j.open})};   /* when a place is open (hours.js) */
api.turnlanes=function(turns){return post('/api/turnlanes',{turns:turns}).then(answer).then(function(j){return j.lanes})};   /* the lanes before these turns (turnlanes.js) */
api.traffic=function(roads){return post('/api/traffic',{roads:roads}).then(answer).then(function(j){return j.ahead||[]})};   /* names of motorways only */
api.drivers=function(tiles){return post('/api/drivers',{tiles:tiles}).then(answer).then(function(j){return j.ahead||[]})};   /* squares of map, never the route */
api.feeds=function(tiles,sky,stops){return post('/api/feeds',{tiles:tiles,sky:sky,stops:stops}).then(answer).then(function(j){return j.items||[]})};   /* the same squares. sky: the one where the sun stands low in front */
api.tell=function(p){return post('/api/drivers/tell',p).catch(function(){})};
api.reports=function(tiles){return post('/api/reports',{tiles:tiles}).then(answer).then(function(j){return j.items||[]})};   /* the same squares: what drivers reported there (reports.js) */
api.report=function(p){return post('/api/reports/tell',p).then(answer)};
api.reportStill=function(p){return post('/api/reports/still',p)};
api.askRule=function(pos,acc){return post('/api/recording-rule',{lat:pos[0],lon:pos[1],acc:acc||0}).then(answer)};
root.TreadMaps=api;
api.own().then(function(yes){if(!yes)return;document.body.dataset.near='1';      // gas, food and parking need our own service
  document.querySelectorAll('.rtby').forEach(function(e){e.textContent='Geoapify'});
  var at=document.getElementById('nvattr');if(!at)return;
  var l=document.createElement('a');l.href='https://www.geoapify.com/';l.target='_blank';l.rel='noopener';l.textContent='Powered by Geoapify';l.style.color='inherit';
  at.appendChild(document.createTextNode(' · '));at.appendChild(l);if(tt)at.appendChild(document.createTextNode(' · Traffic © TomTom'))});
})(typeof window!=='undefined'?window:globalThis);
