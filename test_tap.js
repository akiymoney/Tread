// A finger on the bare map: a tap clears it, a press shows the spot, and what is saved stays on this phone.
const assert=require('assert'),fs=require('fs'),T=require('./tap.js'),M=require('./maps.js'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8'),src=r('tap.js');
// the street a spot is named after: the nearest line, also between two corners, and none when all are far
const L=[{n:'Main Street',pts:[[-95.37,29.70],[-95.37,29.80]]},{n:'Oak Street',pts:[[-95.36,29.70],[-95.36,29.80]]}];
assert.strictEqual(T.street(L,{lat:29.75,lon:-95.3703}),'Main Street');assert.strictEqual(T.street(L,{lat:29.75,lon:-95.3602}),'Oak Street');assert.strictEqual(T.street(L,{lat:29.75,lon:-95.365}),null,'nobody is told a street that is half a kilometer away');assert.strictEqual(T.street([],{lat:0,lon:0}),null);
// every button leaves over its nearest edge, and is really gone
assert.deepStrictEqual(T.out([169,13,224,68],393,830),[0,-89]);assert.deepStrictEqual(T.out([21,754,76,809],393,830),[-97,0]);assert.deepStrictEqual(T.out([365,360,393,450],393,830),[49,0]);assert.deepStrictEqual(T.out([8,8,42,42],393,830),[-63,0]);
assert.strictEqual(T.text({lat:29.7421423,lon:-95.3}),'29.74214, -95.30000');
// saved on this phone, next to home, work and the last places, and none of them loses the others
const box={},store=()=>({getItem:k=>box[k]||null,setItem:(k,v)=>{box[k]=v}}),far=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])*111195,S=M.places(store,far),P=(label,lat,lon)=>({label,lat,lon});
assert.deepStrictEqual(S.all().spots,[]);S.set('home',P('Home',1,1));assert(S.pin(P('Main Street',2,2)));S.pin(P('Main Street',3,3));S.add(P('Shop',4,4));
assert.deepStrictEqual(S.all().spots.map(p=>p.lat),[3,2],'two spots on one street are two spots');assert.strictEqual(S.all().home.label,'Home');S.unpin({lat:3,lon:3});assert.deepStrictEqual(S.all().spots.map(p=>p.lat),[2]);assert.strictEqual(S.all().recent[0].label,'Shop');
S.pin({label:'The Lee house',real:'Main Street',lat:2,lon:2});assert.deepStrictEqual(S.all().spots,[{label:'The Lee house',lat:2,lon:2,real:'Main Street'}],'a new name, the same spot');
assert(r('index.html').includes("{kind:'trip',to:R.b.real||R.dest,"),'the name he gave stays on the phone: Trae hears the street');
assert(!S.pin({label:'x',lat:NaN,lon:1}));assert(!M.places(()=>{throw new Error('blocked')},far).pin(P('x',1,1)),'says so when the phone keeps nothing');
assert(!/fetch\(|XMLHttp|sendBeacon/.test(src),'a spot is never sent anywhere');
const mine=src.match(/var MINE='(.*?)'/)[1];for(const k of ['sponsor','nvsum','nvattr'])assert(!mine.includes(k),k+' stays: paid for, needed for driving, or owed to the map');
assert(r('main.py').includes('_read("tap.js")'));console.log('tap: ok');
