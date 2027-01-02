/* The speed sign above the places button. On a trip it shows the posted limit, black on white. Faster than that, it shows how fast the car really goes, in red, until it is back at the limit.
   Where the limit is not known for sure (directions.py), it shows the driver's own speed. It never makes a sound, and nothing is kept or sent. By car only. */
(function(root){
'use strict';
var ROLLS=2.5,STAYS=89000;                                                // m/s: surely driving. How long the driver's own speed stays up while the car stands
/* the limit at this point of the way, 0: not known */
function limit(rt,along){var L=rt&&rt.limits,v=0;if(L)for(var i=0;i<L.at.length&&L.at[i][0]<=along;i++)v=L.at[i][1];return v}
/* what stands on the sign. q: {speed: m/s or null, limit, unit, us}. null: no sign */
function face(q){
  var v=q.speed==null?null:Math.round(q.speed*(q.unit==='mph'?2.236936:3.6)),over=!!q.limit&&v!==null&&v>q.limit;
  if(!q.limit&&v===null)return null;
  return{n:q.limit&&!over?q.limit:v,over:over,ring:!q.limit?'':q.us?'us':'eu',top:q.limit&&q.us?(over?'YOUR SPEED':'SPEED LIMIT'):'',low:!q.limit||over&&!q.us?q.unit:'',
    say:q.limit&&!over?'Speed limit '+q.limit:'Your speed '+v+' '+q.unit+(over?', the limit is '+q.limit:'')}}
var api={limit:limit,face:face};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
root.TreadSpeed=api;if(root.TREAD_CARDS||!root.TreadNav||!document.getElementById('dock'))return;
var N=TreadNav,e=document.createElement('div'),rolled=0,was='';e.id='nvlimit';e.hidden=true;e.setAttribute('role','img');
e.innerHTML='<small></small><b></b><i></i>';document.getElementById('dock').appendChild(e);                  // it goes where the places button goes
function look(){
  var g=N.gps(),r=N.road(),now=Date.now(),here=!!g.pos&&now-g.ts<5000&&!(g.acc>89),v=here?g.speed||0:null,car=!r||r.way==='car',on=!!r&&car&&r.live&&!r.off&&!r.arrived,L=on&&r.rt.limits;
  if(v>=ROLLS)rolled=now;var l=L?limit(r.rt,r.along):0,f=car&&(l||rolled&&now-rolled<STAYS)?face({speed:v,limit:l,unit:L?L.unit:N.miles()?'mph':'km/h',us:!!L&&L.us}):null,k=f?JSON.stringify(f):'';
  if(k===was)return;was=k;e.hidden=!f;if(!f)return;
  e.className=(f.ring?'sign '+f.ring:'')+(f.over?' over':'');e.children[0].textContent=f.top;e.children[1].textContent=f.n;e.children[2].textContent=f.low;e.setAttribute('aria-label',f.say)}
setInterval(look,610);look();
})(typeof window!=='undefined'?window:globalThis);
