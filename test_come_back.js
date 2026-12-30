// The map returns to the car while driving, and only then.
const assert=require('assert'),h=require('fs').readFileSync(__dirname+'/index.html','utf8'),f=eval('('+h.match(/function comeBack\(o\)\{.*\}/)[0]+')');
const o=x=>f(Object.assign({now:1e6,last:1e6-13000,held:0,follow:false,trip:true,driving:true,card:false},x));
assert(o());assert(!o({last:1e6-12900}),'not before 13 seconds');assert(!o({held:1}),'never under a finger');assert(!o({driving:false}),'at a stop it stays where it was put');
assert(!o({trip:false}),'only on a trip');assert(!o({card:true}),'not while a card is being read');assert(!o({follow:true}));
// one button, two looks: close to the car, or the whole trip from door to door
const cut=n=>{const i=h.indexOf('function '+n+'(');let d=0,j=h.indexOf('{',i);for(;;j++){if(h[j]==='{')d++;if(h[j]==='}'&&!--d)break}return eval('('+h.slice(i,j+1)+')')},T=cut('tapShowsAll'),fit=cut('fitAll');
const t=x=>T(Object.assign({trip:true,whole:0,follow:true,zoom:15},x));assert(t(),'close to the car: all of it');assert(!t({whole:1})&&!t({whole:2}),'all of it: back to the car');assert(!t({zoom:11}),'zoomed out by hand: back in');assert(!t({follow:false}),'moved away: back to the car first');assert(!t({trip:false}),'no trip, nothing to show');
const px=(p,v,w,H)=>{const m=q=>{const s=Math.sin(q[0]*Math.PI/180);return[q[1]/360+.5,.5-Math.log((1+s)/(1-s))/4/Math.PI]},a=m(p),c=m([v.center[1],v.center[0]]),k=512*2**v.zoom;return[w/2+(a[0]-c[0])*k,H/2+(a[1]-c[1])*k]};
for(const L of [[[29.68,-95.43],[29.68,-95.46],[29.83,-95.50]],[[29.76,-95.37],[32.78,-96.8]],[[52.5,13.4],[48.1,11.6]],[[29.7600,-95.3700],[29.7601,-95.3701]],[[34,-118],[40.7,-74]]]){const b=[34,111,359,560],v=fit(L,393,760,b);L.forEach(p=>{const q=px(p,v,393,760);assert(q[0]>=b[0]-.5&&q[0]<=b[2]+.5&&q[1]>=b[1]-.5&&q[1]<=b[3]+.5,JSON.stringify([p,q,v]))});assert(v.zoom<=15)}
assert(/if\(WHOLE===1\)return;if\(coming/.test(h),'nothing pulls the whole trip away');
// there: the trip ends by itself, once the car has come to rest
const over=eval('('+h.match(/function tripOver\(o\)\{.*\}/)[0].replace('{','{var REST=28000,ENOUGH=144000;')+')'),q=x=>over(Object.assign({now:1e6,at:1e6-28000,moved:0,onward:false},x));
assert(h.includes('var REST=28000,ENOUGH=144000;'));assert(q(),'28 seconds at rest');assert(!q({at:1e6-27000}),'not a second earlier');assert(!q({at:0}),'not before he is there');
assert(!q({at:1e6-60000,moved:1e6-5000}),'still looking for a parking spot: not yet');assert(q({at:1e6-144000,moved:1e6}),'but not forever');assert(q({at:1e6-9e6}),'a phone that slept for hours ends it at once');
assert(!q({at:1e6-9e6,onward:true}),'a stop on the way: the trip goes on from there');assert(/onward:function\(\)\{return !!after\}/.test(require('fs').readFileSync(__dirname+'/trae.js','utf8')));
{const s=require('fs').readFileSync(__dirname+'/sponsor.js','utf8'),n=k=>+s.match(new RegExp(k+'=([0-9]+)'))[1];assert(28000>n('PARKED')+n('SEEN')&&28000<n('PARKED')+n('STAY'),'the sponsor is seen, and leaves together with the trip card')}
console.log('come back: ok');
