// The sponsor's card: who is on it, until when, and never while driving.
const assert=require('assert'),fs=require('fs'),S=require('./sponsor.js'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const pic=(n,l)=>({src:'/api/sponsors/'+n+'.webp',link:l||''}),A={name:'A',link:'https://a.example',pics:[pic('a1'),pic('a2')],until:'2027-01-31'},one=o=>S.running([Object.assign({},A,o)],'2027-01-01').length;
assert.strictEqual(S.running([A],'2027-01-31').length,1,'its last day counts');assert.strictEqual(S.running([A],'2027-02-01').length,0,'then it is gone');
assert(one({})&&one({link:''})&&!one({link:'javascript:alert(1)'})&&!one({link:'http://c.example'})&&!one({name:''})&&!one({pics:[]})&&!one({pics:[pic('a',"javascript:1")]})&&!one({pics:[{src:'https://else.example/x.webp'}]}),'https, a name and our own pictures, or not at all');
assert.deepStrictEqual(S.running(undefined,'2027-01-01'),[]);assert.deepStrictEqual(S.running([null],'2027-01-01'),[]);
assert.deepStrictEqual([0,7999,8000,16000,23999].map(t=>S.turn(3,t)),[0,0,1,2,2],'8 seconds each');assert.strictEqual(S.turn(1,23999),0,'one alone stays');
{const c=[0,0,0,0],f=[0,0,0];for(let i=0;i<40000;i++){c[S.draw(4)]++;const o=S.shuffle(3);assert.deepStrictEqual(o.slice().sort(),[0,1,2],'every picture once');f[o[0]]++}
assert(c.every(x=>x>9300&&x<10700)&&f.every(x=>x>12600&&x<14100),'the same chance for every campaign, and for every picture to open: '+c+' '+f)}
assert.strictEqual(S.draw(3,()=>1),2,'never past the end');assert.deepStrictEqual(S.shuffle(1),[0]);
const q=o=>S.quiet(Object.assign({road:false,busy:false,trip:false,arrived:false,now:1e6,fix:1e6,moved:-1e12},o));
assert(q({}));assert(!q({road:true}),'not on the camera');assert(!q({busy:true}));assert(!q({moved:1e6-54000}),'not in a moving car');assert(q({moved:1e6-55000}));
assert(!q({fix:0}),'no position, no card');assert(!q({fix:1e6-55000}),'nor an old one');
let m={};const g=(la,sp,acc)=>S.motion(m,{pos:[la,-95.4],speed:sp,acc:acc||5});
assert(!S.motion({},null)&&!g(29.7,0)&&!g(29.7002,0),'22 m is wobble');assert(g(29.7006,0),'67 m without a speed is driving');assert(!g(29.7006,0)&&g(29.7006,9));
assert(!g(29.7014,0,80),'89 m is wobble when the position is that rough');
m={};assert(!g(29.7,0,200)&&!g(29.7018,0,5)&&!g(29.7018,0,5),'200 m in the rough, then exact: a jump, not a drive');assert(g(29.7026,0,5),'and from there it counts again');
assert(!q({end:true,moved:1e6-4000})&&q({end:true,moved:1e6-5000}),'arrived: 5 seconds of standing is parked');
const k={},A1={},T=(o)=>Object.assign({id:A1,live:true,arrived:false},o),mo=(t,roll)=>S.moment(k,t,!!roll),seen=()=>{k.wait=''};
assert.strictEqual(mo(null),'','no trip, no card');assert.strictEqual(mo(T({live:false})),'','a route only looked at is no trip');assert.strictEqual(mo(T()),'start');seen();assert.strictEqual(mo(T()),'','once');
assert.strictEqual(mo(T(),true),'','not while driving');assert.strictEqual(mo(T()),'stop','the next stop');seen();assert.strictEqual(mo(T()),'','once per stop');
mo(T(),true);assert.strictEqual(mo(T({arrived:true})),'stop','and on arrival');assert.strictEqual(mo(null),'','the route ends: gone');
const A2={};assert.strictEqual(mo({id:A2,live:true}),'start','the next trip');assert.strictEqual(mo({id:A2,live:true},true),'','set off before it showed: at the next stop then');assert.strictEqual(mo({id:A2,live:true}),'stop');
S.moment(k,null,false,true);assert.strictEqual(mo({id:A2,live:true}),'start','the same place again is a new trip');assert.strictEqual(mo(null),'','no trip, no card');assert.strictEqual(mo({id:A2,live:true}),'start','off the route for a moment: what was waiting still is');
mo({id:A2,live:true},true);mo({id:A2,live:true});mo(null);assert.strictEqual(mo({id:A2,live:true}),'stop','the same at a stop');
{const h=r('index.html');assert(h.includes('n-G.ts<21000')&&h.includes('navigator.geolocation.getCurrentPosition(function(p){if(G.watch!=null)onPos(p)},function(){}'),'a phone that lies still is asked where it is')}
{const v=/:root\[data-theme="dark"\]\{(.*?)\}/.exec(r('index.html'))[1];assert(r('mapui.css').includes('#m-nav:has(#nvstage.road){'+v+';'),'camera view has the night colors of the page')}
const s=r('sponsor.js');assert(/#sponsor\{[^}]*width:calc\(min\(377px,100% - 178px\)\*\.89\)/.test(r('mapui.css')),'89% of the trip card');assert(s.includes('STAY=24000,AFTER=5000')&&s.includes('var EACH=8000')&&s.includes('var GAP=55000')&&s.includes('due=now+(now>=till?GAP:AFTER)'));assert(s.includes('var all=BOARD')&&s.includes("label.textContent='Ad'"),'nobody on it: it advertises itself. Who paid is always marked');assert(/body:not\(\[data-route\]\) #sponsor/.test(r('mapui.css')),'never without the trip card');assert(s.includes('noopener noreferrer sponsored'));assert(!/sendBeacon|speak|innerHTML/.test(s)&&s.split('fetch(').length===3&&s.includes("fetch('/api/sponsors')")&&s.includes('body:JSON.stringify({id:cur.id,what:what})'),'silent, and all it sends is which card was seen or tapped');
{const H=[29.7604,-95.3698],here={name:'h',area:{lat:29.7604,lon:-95.3698,miles:21}},all={name:'a'},far=(m)=>[29.7604+m*1609.344/111195,-95.3698],n=p=>S.local([here,all],p).map(x=>x.name).join('');
assert.strictEqual(n(H),'ha');assert.strictEqual(n(far(20.9)),'ha');assert.strictEqual(n(far(21.1)),'a','21 miles and not further');assert.strictEqual(n([50.06,8.36]),'a','not in Germany');assert.strictEqual(n(null),'a','no position: only what is for everywhere')}
assert(/body\[data-route\]\.sponsored #m-nav \.nvsum\{translate:0 -60px\}/.test(r('mapui.css')),'the trip card makes room: 55 and 5');assert(r('main.py').includes('_read("sponsor.js")'));
const h=r('index.html'),c=r('mapui.css');
assert(h.includes('Turn your phone sideways for lane and vehicle detection.')&&h.includes('Please keep your eyes on the road.')&&!h.includes('Turn the phone sideways for lanes'),'one note, not on the recording');
assert(h.includes("$('#nvtg').innerHTML=road?PINB:CAMERA"),'back to the map: the marker itself');assert(/#nvtg \.pinb\{width:13px;height:21px;[^}]*stroke-width:1\.8;color:var\(--ink\)/.test(c));
const mu=r('mapui.js');assert(mu.includes("navigator.wakeLock.request('screen')")&&/want=!document\.hidden&&\(!!document\.body\.dataset\.route/.test(mu),'the screen stays on while there is a route');
const ad=r('advertise.html');assert(r('main.py').includes('@app.get("/advertise")')&&s.includes("link:'/advertise'")&&ad.includes('mailto:info@treadrive.com')&&!/(src|href)="https?:/.test(ad),'the empty place leads to the page for businesses, and that page loads nothing from anyone else');
assert(/:has\(#nvstage\.road\) \.pills \.trs\{position:absolute;left:50%/.test(r('mapui.css')),'Trae stands in the middle in camera view');
{const c=fs.readFileSync(__dirname+'/mapui.css','utf8'),s=fs.readFileSync(__dirname+'/sponsor.js','utf8');assert(!/#dock\.open\)[^{,]*(?:\.nvsum|#sponsor)/.test(c)&&!s.includes('#dock.open')&&/#dock\.open\{z-index:7\}/.test(c),'opening the places never hides the trip card or an ad: the arc lies over them')}
{const st=o=>Object.assign({kind:'story',offer:'Free cookie',color:'#ff8a5c',act:'go',to:{lat:29.7,lon:-95.4,name:'1 Main St'}},o),n=(o,p)=>one(Object.assign({pics:[pic('a1')],story:st(o)},p));
assert(n({})&&n({act:'call',phone:'+17135550100'})&&n({act:'order'})&&one({story:{kind:'order'}}));
assert(!n({offer:''})&&!n({color:'red'})&&!n({color:'#fff;x'})&&!n({act:'toString'})&&!n({to:null})&&!n({act:'call',phone:'javascript:1'})&&!n({act:'call'})&&!n({act:'book'},{link:''})&&!one({story:{kind:'x'}}),'a story that can not be told is not shown');
const once=()=>0;assert.deepStrictEqual(S.plays({story:{kind:'order'}},3,once),[0,1,2],'an order of their own is kept');assert.deepStrictEqual(S.plays({story:st({})},3,once),[0,1,2],'photo, offer, button');assert.notDeepStrictEqual(S.plays({},3,once),[0,1,2],'none set: by chance');
const L=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
for(let r=0;r<256;r+=15)for(let g=0;g<256;g+=15)for(let b=0;b<256;b+=15){const h='#'+[r,g,b].map(x=>x.toString(16).padStart(2,'0')).join(''),a=L(h),i=L(S.ink(h)),k=(Math.max(a,i)+.05)/(Math.min(a,i)+.05);assert(k>=4.3,'readable on every color: '+h+' '+k)}
const s=r('sponsor.js'),d=r('banners/desk.html');assert(s.includes("tell('go')")&&s.includes('TreadTalk.stop(p)')&&/stop:function\(p\)\{var on=N\.dest\(\)/.test(r('trae.js')),'the shop first, then on to where we were going');for(const k in S.ACTS)assert(d.includes('<option value="'+k+'">'+S.ACTS[k][0]+'<'),k)}
console.log('sponsor: ok');
