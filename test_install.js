// When the app banner may ask, and when it comes back.
const assert=require('assert'),I=require('./install.js'),D=86400000,T=1e12;
const o=x=>Object.assign({inside:false,busy:false,route:false,now:T,free:T-60000,moved:T-60000},x),k={visits:2};
assert(I.may(k,o()));assert(!I.may({visits:1},o()),'not on the very first visit');assert(I.may({visits:1,arrived:1},o()),'but after the first trip');
assert(!I.may(k,o({inside:true})),'already opened as an app');assert(!I.may({visits:9,has:1},o()),'installed');
assert(!I.may(k,o({route:true}))&&!I.may(k,o({busy:true})),'never with a route or another card');
assert(!I.may(k,o({moved:T-5000}))&&!I.may(k,o({free:T-5000})),'never while driving, never at once');
const x=I.later(k,T,13);assert(!I.may(x,o({now:T+12*D,free:0,moved:0})),'the x holds');assert(I.may(x,o({now:T+13*D,free:0,moved:0})),'and people change their minds');
const G=require('./getapp.js'),A='Mozilla/5.0 (Linux; Android 16) Chrome/150';
assert.deepStrictEqual([G.kind(A,5,''),G.kind(A+' Instagram 300',5,''),G.kind('iPhone',5,''),G.kind('Macintosh',5,'MacIntel'),G.kind('Windows',0,'Win32')],['android','android-caged','ios','ios','desk']);
assert(G.out('android')===''&&/^intent:/.test(G.out('android-caged'))&&['ios','ios-caged','android','android-caged','desk'].every(k=>G.hint(k).replace(/<[^>]*>/g,'').length<44),'one short line');
// the code people scan: drawn from the rows it is stored in, whole, with its three corners
const eye=(X,Y)=>{for(let y=0;y<7;y++)for(let x=0;x<7;x++){const r=Math.max(Math.abs(x-3),Math.abs(y-3));if(G.dark(X+x,Y+y)!==(r===2?0:1))return false}return true};
assert(G.size===25&&eye(0,0)&&eye(18,0)&&eye(0,18)&&!eye(18,18),'three corners');
const on=Array.from({length:625},()=>0);G.code().replace(/M(\d+) (\d+)h(\d+)/g,(_,x,y,w)=>{for(let i=0;i<+w;i++)on[+y*25+ +x+i]=1});assert(on.every((v,i)=>v===G.dark(i%25,Math.floor(i/25))),'the drawing is the code');
assert.strictEqual(require('crypto').createHash('sha256').update(on.join('')).digest('hex').slice(0,16),'ffda63b807a12730','the code that was scanned and opened www.treadrive.com');
console.log('install: ok');
