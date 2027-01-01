// The map returns to the car while driving, and only then.
const assert=require('assert'),h=require('fs').readFileSync(__dirname+'/index.html','utf8'),f=eval('('+h.match(/function comeBack\(o\)\{.*\}/)[0]+')');
const o=x=>f(Object.assign({now:1e6,last:1e6-13000,held:0,follow:false,trip:true,driving:true,card:false},x));
assert(o());assert(!o({last:1e6-12900}),'not before 13 seconds');assert(!o({held:1}),'never under a finger');assert(!o({driving:false}),'at a stop it stays where it was put');
assert(!o({trip:false}),'only on a trip');assert(!o({card:true}),'not while a card is being read');assert(!o({follow:true}));
// one button, three looks: from behind the car, from above, the whole trip from door to door
const cut=n=>{const i=h.indexOf('function '+n+'(');let d=0,j=h.indexOf('{',i);for(;;j++){if(h[j]==='{')d++;if(h[j]==='}'&&!--d)break}return eval('('+h.slice(i,j+1)+')')},T=cut('nextLook'),fit=cut('fitIn');
const t=x=>T(Object.assign({trip:true,look:'bird',follow:true,zoom:17,fly:true},x));assert.deepStrictEqual(['bird','near','whole'].map(look=>t({look})),['near','whole','bird'],'round and round');
assert.strictEqual(t({follow:false}),'bird','moved away: back to the look he had');assert.strictEqual(t({look:'near',follow:false}),'near');assert.strictEqual(t({look:'near',zoom:11}),'near','zoomed out by hand: back in');
assert.strictEqual(t({look:'whole',fly:false}),'near','no position, no flying');assert.strictEqual(t({trip:false,look:'whole'}),'near','no trip: just him');assert.strictEqual(t({look:'whole',moved:true}),'whole','slid away in the whole trip: first back to it');
const A=cut('across');assert(A(0)===377&&A(8)===377&&Math.round(A(29))===1597&&Math.round(A(60))===1597&&A(null)===377,'the faster, the more road: from one Fibonacci number to another');
{const z=cut('zoomFor'),wide=(q,px,lat)=>px*78271.517*Math.cos(lat*Math.PI/180)/2**q;for(const m of [377,1597])for(const lat of [29.7,52.5])assert(Math.abs(wide(z(m,441,lat),441,lat)-m)<1e-6,'so many metres across, on every phone and in every country')}
assert(h.includes('lookZoom(377)')&&h.includes('%180?1.618:1'));
{const low=(w,h,U,top,o)=>new Function('BIRD','$','document','window','TreadUp','return('+h0+')()')(o?0:1,()=>({offsetWidth:w,offsetHeight:h}),{querySelector:()=>({offsetWidth:top?263:0,offsetTop:top})},{TreadUp:1},{get:()=>U}),i0=h.indexOf('function low('),h0=h.slice(i0,h.indexOf('\nfunction slid(')),Y=(p,H)=>Math.round((H+p.top+p.right+p.left+p.bottom)/2);
assert.strictEqual(Y(low(441,893,0,759),893),595,'upright: two thirds down');assert.strictEqual(Y(low(893,441,0,287),441),294,'sideways too');const q=low(893,441,90,287);assert(q.right>0&&!q.top&&!q.left&&!q.bottom,'the screen locked upright, the phone on its side');
assert(Y(low(360,560,0,415),560)<=415-60-61,'a small phone: clear of the card, with the sponsor below it');assert.strictEqual(Y(low(441,893,0,759,1),893),447,'the flat close view: in the very middle')}
assert(h.includes('WHOLE===1&&ROUTE)whole()'),'turned, or done: put right');
assert(!/#dock\.open \[data-near="gas"\]\{transform:translate\(68px/.test(require('fs').readFileSync(__dirname+'/mapui.css','utf8')),'one arch, however the phone is held');
{const c=require('fs').readFileSync(__dirname+'/mapui.css','utf8'),z=q=>+c.match(new RegExp(q+'\\{[^}]*z-index:(\\d)'))[1],o=['\\}\\.mepin','\\.piece\\.sticker','\\.shoppin','#nvmap#nvmap \\.piece','\\.menav','\\.piece\\.ask'].map(z);assert.deepStrictEqual(o,[0,1,2,3,4,5],'bottom to top: him standing, stickers, shops, home and work, the arrow, an open card')}
{const src=h.slice(h.indexOf('window.TreadLast=')+17,h.indexOf('document.documentElement.dataset.theme=TreadLast')).trim().replace(/;$/,''),open=(kept,search)=>{const box=kept===undefined?{}:{'tread-last':kept};return[new Function('localStorage','location','return '+src)({getItem:k=>k in box?box[k]:null,setItem:(k,v)=>{box[k]=v}},{search:search||''}),box]};
let[a,box]=open();assert.strictEqual(a.at,null,'the first time: nothing kept');a.keep([29.76012,-95.37034]);assert.strictEqual(box['tread-last'],'[29.76,-95.37]','about a block, not the door');
assert.deepStrictEqual(open(box['tread-last'])[0].at,[29.76,-95.37]);for(const bad of['x','{}','[200,1]','["a","b"]','null'])assert.strictEqual(open(bad)[0].at,null,bad);
assert.strictEqual(open('[1,1]','?theme=night')[0].night(),true);assert.strictEqual(typeof open('[1,1]')[0].night(),'boolean');assert(h.includes("center:at?[at[1],at[0]]"),'the map opens where he was')}
assert(!h.includes('id="hello"')&&!h.includes('__treadGL,d=Date.now()-t0'),'the opening logo is the one of the phone, we draw none');
assert(h.includes("localStorage.getItem('tread-look')||(localStorage.getItem('tread-whole')==='1'?'whole':'bird')"),'who liked the whole trip keeps it');
const px=(p,v,w,H)=>{const m=q=>{const s=Math.sin(q[0]*Math.PI/180);return[q[1]/360+.5,.5-Math.log((1+s)/(1-s))/4/Math.PI]},a=m(p),c=m([v.center[1],v.center[0]]),k=512*2**v.zoom;return[w/2+(a[0]-c[0])*k,H/2+(a[1]-c[1])*k]};
for(const L of [[[29.68,-95.43],[29.68,-95.46],[29.83,-95.50]],[[29.76,-95.37],[32.78,-96.8]],[[52.5,13.4],[48.1,11.6]],[[29.7600,-95.3700],[29.7601,-95.3701]],[[34,-118],[40.7,-74]]]){const b=[34,111,359,560],v=fit(L,393,760,b);L.forEach(p=>{const q=px(p,v,393,760);assert(q[0]>=b[0]-.5&&q[0]<=b[2]+.5&&q[1]>=b[1]-.5&&q[1]<=b[3]+.5,JSON.stringify([p,q,v]))});assert(v.zoom<=15);const X=v.px.map(q=>q[0]),Y=v.px.map(q=>q[1]),e=[Math.min(...X)-3-b[0],b[2]-3-Math.max(...X),Math.min(...Y)-3-b[1],b[3]-3-Math.max(...Y)];assert(Math.abs(e[0]-e[1])<.1&&Math.abs(e[2]-e[3])<.1,'the same room left and right, above and below');assert(v.zoom===15||Math.min(e[0],e[2])<.5,'edge to edge')}
{const U=cut('under'),R=[[21,287,254,431]];assert(!U([[400,100],[300,300]],R)&&U([[100,100],[100,300]],R)&&U([[10,200],[600,420]],R),'the line runs under the card, also between two points')}
assert(h.includes('box=[21,')&&h.includes("w-55,end-21]"),'21 from the search bar, the edge, Trae and the card');
assert(/if\(WHOLE===1\)return;if\(coming/.test(h),'nothing pulls the whole trip away');
// there: the trip ends by itself, 3 seconds after he has said so
const over=eval('('+h.match(/function tripOver\(o\)\{.*\}/)[0].replace('{','{var STAY=3000,BACK=650;')+')'),q=x=>over(Object.assign({now:1e6,said:1e6-2350,onward:false},x));
assert(h.includes('var STAY=3000,BACK=650;')&&h.includes('setTimeout(function(){ending=null;if(ROUTE===R)stopNav(\'gently\')},document.hidden?0:BACK)'));assert(q(),'3 seconds with the way back');assert(!q({said:1e6-2300}),'not earlier');assert(!q({said:0}),'not while he is still saying it');
assert(q({said:1e6-9e6}),'a phone that slept for hours ends it at once');assert(!q({said:1e6-9e6,onward:true}),'a stop on the way: the trip goes on from there');assert(/onward:function\(\)\{return !!after\}/.test(require('fs').readFileSync(__dirname+'/trae.js','utf8')));
assert(/ROUTE\.hereAt=[^\n]*tell\(TreadNav\.trip\(\)\.to==='home'\?'You\\'re home\.':'You\\'ve arrived\.'/.test(h),'and he says so');
// a new route while driving: from where he was, through where he is. Never back the way he came
{const hav=(a,b)=>6371000*Math.hypot((a[0]-b[0])*Math.PI/180,(a[1]-b[1])*Math.PI/180*Math.cos(a[0]*Math.PI/180)),B=eval('('+h.match(/function behind\(T,p,now\)\{.*\}/)[0]+')'),T=[0,1,2,3,4,5,6].map(i=>[i*1000,[29.76+i*.0001,-95.37]]),p=[29.7606,-95.37];
assert.deepStrictEqual(B(T,p,6000),[29.7601,-95.37],'55 m back, on the road he really drove');assert.strictEqual(B(T,p,60000),null,'parked for a while: no direction');assert.strictEqual(B([],p,0),null);
assert(h.includes('routeOn(a,old.door||old.b,free).then'))
// just opened while rolling: the phone's own direction
const G0=eval('('+h.match(/function rolls\(g,now\)\{.*\}/)[0].replace(/RAD/g,'(Math.PI/180)')+')'),g=o=>G0(Object.assign({speed:9,heading:180,acc:8,ts:6000,pos:p},o),7000),k=g({});assert(k[0]>p[0]&&Math.abs(hav(k,p)-34)<1&&Math.abs(k[1]-p[1])<1e-9,'driving south: 34 m north of here');
assert(!g({speed:0})&&!g({heading:null})&&!g({acc:80})&&!g({ts:0}),'standing, no direction, a poor or an old position: as before')}
// rolling against the route: a route asked for while standing may point the wrong way
{const A=eval('('+h.match(/function against\(rt,l,g\)\{.*\}/)[0].replace(/RAD/g,'(Math.PI/180)')+')'),rt={pts:[[29.70,-95.37],[29.71,-95.37],[29.71,-95.36]]},g=(o,i)=>A(rt,{i:i||0},Object.assign({speed:9,heading:180,acc:8},o));
assert(g({})&&g({heading:190})&&g({heading:270},1),'north is the way, he drives south');assert(!g({heading:0})&&!g({heading:350})&&!g({heading:90})&&!g({heading:270})&&!g({heading:0},1),'with it, or turning: fine');assert(!g({speed:1})&&!g({heading:null})&&!g({acc:80}),'standing or unsure: nothing');
assert(h.indexOf('ROUTE.backAt>=2000&&hav(G.pos,ROUTE.from)>=21')>0&&h.indexOf('ROUTE.backAt>=2000')<h.indexOf('ROUTE.offAt=ROUTE.offAt||now'),'before waiting until he is off the route')}
console.log('come back: ok');
