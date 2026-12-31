/* The full cycle, three phones at once: a sponsor, the owner and a driver. From Create account to the card on the driver's map and back to the numbers
   on the sponsor's page. Real server, real database, real browser; Stripe, email and address search are stand-ins (run.py).
   PICS = folder with pictures to use (any jpg or png), else it paints three. SHOTS = folder for screenshots. */
const {chromium}=require(process.env.PLAYWRIGHT||'playwright'),assert=require('assert'),fs=require('fs'),path=require('path');
const U='http://localhost:8313',T='http://127.0.0.1:8314/test/',errs=[],done=[];
const ok=t=>{done.push(t);console.log('ok  '+t)};
(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROME||undefined}),UA='Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36';
async function phone(name,init){const c=await b.newContext({viewport:{width:412,height:840},isMobile:true,hasTouch:true,userAgent:UA,locale:'en-US',deviceScaleFactor:2});if(init)await c.addInitScript(init);
 await c.route(u=>u.hostname!=='localhost',r=>/checkout\.stripe\.com/.test(r.request().url())?r.fulfill({contentType:'text/html',body:'<h1>Stripe</h1>'}):r.abort());
 const p=await c.newPage();p.on('pageerror',e=>errs.push(name+': '+e.message));p.on('dialog',d=>{p.asked=d.message();d.accept()});
 const s=await c.newCDPSession(p);await s.send('WebAuthn.enable');await s.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
 p.view=v=>p.waitForFunction(v=>document.body.dataset.view===v,v);p.says=re=>p.waitForFunction(r=>[...document.querySelectorAll('.say,#msg')].some(e=>e.offsetParent&&new RegExp(r).test(e.textContent)),re.source);
 p.shot=n=>process.env.SHOTS?p.screenshot({path:path.join(process.env.SHOTS,n+'.png')}):0;return p}
/* emails go out side by side, in any order and a moment later: wait for the ones we mean */
const letter=async(to,re,n=1)=>{for(let k=0;k<55;k++){const l=(await test('look')).letters.filter(l=>l.to===to&&re.test(l.subject));if(l.length>=n)return l.at(-1);await new Promise(r=>setTimeout(r,200))}throw Error('no email to '+to+' '+re)};
const test=async q=>(await (await fetch(T+q)).json()),live=async()=>(await (await fetch(U+'/api/sponsors')).json()).sponsors.map(s=>s.name),sorry=async()=>console.log(errs);
/* three pictures */
let pics=process.env.PICS?fs.readdirSync(process.env.PICS).filter(f=>/\.(jpe?g|png)$/.test(f)).slice(0,3).map(f=>path.join(process.env.PICS,f)):null;
if(!pics){const p=await b.newPage({viewport:{width:960,height:240}});pics=[];for(const [i,[t,c]] of [['Corner Coffee','#ff8a5c'],['Open till 9','#ffd166'],['Our menu','#94d7c3']].entries()){await p.setContent('<body style="margin:0;height:240px;display:grid;place-items:center;font:800 89px sans-serif;background:'+c+'">'+t);const f=path.join(require('os').tmpdir(),'cycle'+i+'.png');await p.screenshot({path:f});pics.push(f)}await p.close()}

/* 1. the sponsor */
const s=await phone('sponsor');await s.goto(U+'/advertise');assert.equal(s.url(),U+'/campaigns');await s.tap('#new');await s.fill('#biz','Corner Coffee');await s.fill('#mail','owner@corner.example');await s.tap('#join .btn');await s.view('me');ok('account made, and the old link still leads there');
async function make(months){await s.tap('#first');await s.view('kind');await s.shot('kind');await s.tap('#kinds button:has-text("Trip card")');await s.view('camp');await s.setInputFiles('#file',pics);await s.waitForFunction(()=>document.querySelectorAll('.one').length===3);const t=(n,x)=>s.tap('#pics>div:nth-child('+n+') .pills button:has-text("'+x+'")');
 await t(1,'Route');await s.fill('#pics input','1200 Main Street');await s.tap('.list button');await t(2,'Call');await s.fill('#pics input[type=tel]','(713) 555-0100');await t(3,'Website');await s.fill('#pics input[type=url]','corner.example/menu');
 await s.tap('#next');await s.view('where');await s.setInputFiles('#logo',pics[0]);await s.waitForSelector('#dot img');await s.tap('#plans button:nth-child('+months+')')}
await make(1);await s.tap('#send');await s.waitForURL('**checkout.stripe.com/**');await s.goto(U+'/campaigns');await s.view('me');assert.match(await s.textContent('.camp'),/Not paid yet/);
let w=await test('look');assert.equal(w.bills.cs_1.amount_total,3400);assert.equal(w.letters.length,0);ok('walked away from paying: nothing happens, nobody is written to');

/* 2. the owner sees nothing yet */
const o=await phone('owner');await o.goto(U+'/admin/waiting');await o.fill('#pw','only-for-the-test');await o.tap('#loginbox button');await o.waitForSelector('#acts .text');assert.equal(await o.textContent('#head'),'Nobody is waiting.');ok('an unpaid campaign is not in the line');

/* 3. paid, twice tapped */
await s.tap('.camp .btn');await s.waitForURL('**/cs_2');assert.equal((await test('look')).bills.cs_1.status,'expired');await test('pay?bill=cs_2');await s.goto(U+'/campaigns?paid');await s.view('me');await s.says(/Paid\. Thank you/);ok('paid, and the first bill was closed');
await letter('info@treadrive.com',/is waiting/);await letter('owner@corner.example',/We have your campaign/);assert.equal((await test('look')).letters.length,2);

/* 4. ask for a change, changed, live */
await o.reload();await o.tap('.item');await o.waitForSelector('dl');assert.match(await o.textContent('dl'),/\$34, paid/);await o.tap('text=Ask for a change');await o.fill('textarea','The second one is hard to read');await o.tap('text=Send it back');await o.says(/Sent back/);
assert(!(await live()).includes('Corner Coffee'));await s.reload();await s.view('me');assert.match(await s.textContent('.word'),/hard to read/);await s.tap('.acts .text');await s.view('camp');await s.tap('#next');await s.view('where');assert(await s.isHidden('#plans'));await s.tap('#send');await s.view('me');assert.equal(Object.keys((await test('look')).bills).length,2);ok('changed without paying again');
await o.reload();await o.tap('.item');await o.waitForSelector('dl');await o.shot('owner');await o.tap('#acts .btn');await o.says(/is live/);assert((await live()).includes('Corner Coffee'));ok('live');

/* 5. a driver, 3 miles from the shop, starts a trip */
const drive=()=>{localStorage.setItem('trae-hello',Date.now());localStorage.setItem('tread-tell','no');window.LAT=29.80;const at=()=>({coords:{latitude:window.LAT,longitude:-95.37,accuracy:4,speed:0,heading:0},timestamp:Date.now()});navigator.geolocation.watchPosition=f=>{setTimeout(()=>f(at()),50);setInterval(()=>f(at()),1000);return 1};navigator.geolocation.getCurrentPosition=f=>f(at());Math.random=()=>.999}; // the draw is random: this driver always draws the last campaign
const d=await phone('driver',drive);await d.goto(U+'/');await d.waitForFunction(()=>window.TreadNav&&window.TreadNav.to);await d.waitForTimeout(1500);await d.evaluate(()=>TreadNav.to({lat:29.83,lon:-95.50,label:'Home base'}));
await d.waitForFunction(()=>document.body.dataset.route&&document.querySelector('#sponsor')?.classList.contains('up'),null,{timeout:60000});await d.waitForTimeout(1200);
const card=()=>d.evaluate(()=>{const a=document.querySelector('#sponsor');return{label:a.getAttribute('aria-label')||'',href:a.getAttribute('href'),up:a.classList.contains('up')}});
let k=await card();for(let n=0;n<8&&!/Corner Coffee/.test(k.label);n++){await d.waitForFunction(()=>!document.querySelector('#sponsor').classList.contains('up'),null,{timeout:60000});await d.waitForFunction(()=>document.querySelector('#sponsor').classList.contains('up'),null,{timeout:90000});await d.waitForTimeout(900);k=await card()}
assert.match(k.label,/Corner Coffee/);await d.shot('driver');ok('the card is on the driver’s phone: '+k.label);
const seen=new Set([k.href]);for(let n=0;n<34&&seen.size<3;n++){await d.waitForTimeout(700);const x=await card();if(x.up)seen.add(x.href)}assert.deepEqual([...seen].sort(),['#','https://corner.example/menu','tel:7135550100'].sort());ok('all three pictures took their turn, each with its own tap');
await d.waitForFunction(()=>{const a=document.querySelector('#sponsor');return a.classList.contains('up')&&a.getAttribute('href')==='#'},null,{timeout:150000});await d.waitForTimeout(700);await d.tap('#sponsor');await d.waitForFunction(()=>/Corner Coffee|1200 Main/.test((TreadNav.dest()||{}).label||''),null,{timeout:20000});await d.waitForTimeout(1500);await d.shot('driver_to_shop');ok('one tap, and the driver is on the way to the shop');

/* 6. the sponsor sees it */
await s.reload();await s.view('me');const n=(await s.locator('.did b').allTextContents()).map(Number);assert(n[0]>=1&&n[1]>=1&&n[2]>=1,n.join());await s.shot('sponsor');ok('and the sponsor sees it: '+n[0]+' seen, '+n[1]+' tapped, '+n[2]+' on their way');

/* 7. the last day passes */
const id=(await (await fetch(U+'/api/sponsors')).json()).sponsors.find(x=>x.name==='Corner Coffee').id;await test('over?id='+id);assert(!(await live()).includes('Corner Coffee'));await s.reload();await s.view('me');assert.match(await s.textContent('.camp'),/Ended/);ok('over: gone from every phone by itself');
await s.tap('.acts .text:has-text("Run it again")');await s.view('camp');assert.equal(await s.locator('.one').count(),3);await s.tap('#next');await s.view('where');await s.tap('#plans button:nth-child(3)');await s.tap('#send');await s.waitForURL('**/cs_3');assert.equal((await test('look')).bills.cs_3.amount_total,23300);ok('run it again, a year this time');

/* 8. paid and never came back; Stripe down for a while; turned down, money back */
await test('pay?bill=cs_3');await s.goto('about:blank');await test('down?is=yes');await o.reload();await o.waitForSelector('#acts .text');assert.equal(await o.textContent('#head'),'Nobody is waiting.');await test('down?is=no');await o.reload();await o.waitForSelector('.item');ok('Stripe was away: the line still opened, and found the payment later');
await o.tap('.item');await o.waitForSelector('dl');await o.tap('text=Turn it down');await o.fill('textarea','Not this time');await test('down?is=yes');await o.tap('#acts .btn');await o.says(/did not answer/);assert.deepEqual((await test('look')).back,{});await test('down?is=no');await o.tap('#acts .btn');await o.says(/Turned down/);w=await test('look');assert.deepEqual(Object.keys(w.back),['pi_cs_3']);assert.match((await letter('owner@corner.example',/can.t run/)).text,/\$233 is on its way back/);ok('turned down: nothing half done, then the money went back once');

/* 8b. a sticker alone: no pictures, no miles, and it is on the map, never on a card */
await s.goto(U+'/campaigns');await s.view('me');await s.tap('#first');await s.view('kind');await s.tap('#kinds button:has-text("Sticker")');await s.view('where');assert(await s.isHidden('#miles'));await s.tap('#send');await s.says(/Add your logo first/);
await s.setInputFiles('#logo',pics[0]);await s.waitForSelector('#dot img');await s.tap('#send');await s.says(/address/);await s.fill('#place input','1200 Main Street');await s.tap('#place .list button');await s.shot('sticker');
await s.tap('#plans button:nth-child(1)');await s.tap('#send');await s.waitForURL('**/cs_4');assert.equal((await test('look')).bills.cs_4.amount_total,1300);await test('pay?bill=cs_4');await o.reload();await o.tap('.item');await o.waitForSelector('dl');assert.match(await o.textContent('dl'),/Sticker/);await o.shot('owner_sticker');await o.tap('#acts .btn');await o.says(/is live/);
const pin=(await (await fetch(U+'/api/sponsors')).json()).sponsors.find(x=>x.name==='Corner Coffee');assert(pin.spot==='pin'&&!pin.pics.length&&pin.shop);ok('a sticker alone, $13: on the map, and no card');
await s.goto('about:blank');await s.goto(U+'/campaigns');await s.view('me');assert.match(await s.locator('.camp').first().textContent(),/Sticker.*\$13.*0times seen/);await s.shot('sponsor_sticker');

/* 9. the phone is lost */
const x=await phone('new phone');await x.goto(U+'/campaigns');await x.tap('#in');await x.waitForFunction(()=>!document.getElementById('help').hidden&&!document.getElementById('go').disabled);await x.tap('#help');await x.fill('#mail2','owner@corner.example');await x.tap('#ask .btn');await x.says(/on its way/);
const url=(await letter('owner@corner.example',/Your link/)).text.match(/#in=[\w-]+/)[0];await x.goto('about:blank');await x.goto(U+'/campaigns'+url);await x.view('link');await x.tap('#enter');await x.view('lost');await x.tap('#gone');await x.view('me');await s.goto(U+'/campaigns');await s.waitForFunction(()=>document.body.dataset.view==='about');await s.tap('#in');await s.says(/no account/);ok('a new phone is the key, the lost one is locked out');

/* 10. gone */
await x.tap('#del');await x.view('about');await o.goto(U+'/admin/waiting');await o.tap('text=Accounts');await o.waitForFunction(()=>/account/.test(document.getElementById('head').textContent));assert.equal(await o.textContent('#head'),'0 accounts.');ok('account deleted, nothing left');
assert.deepEqual(errs,[]);console.log('\nfull cycle: '+done.length+' of '+done.length);await b.close()})().catch(e=>{console.error('\nSTOPPED after: '+(done.at(-1)||'the start')+'\n'+String(e.stack).slice(0,900)+'\n'+errs.join('\n'));if(process.env.GITHUB_ACTIONS)console.log('::error title=full cycle stopped after '+(done.at(-1)||'the start').replace(/[:,\n]/g,' ')+'::'+String(e.message).slice(0,300).replace(/%/g,'%25').replace(/\n/g,'%0A'));process.exit(1)});
