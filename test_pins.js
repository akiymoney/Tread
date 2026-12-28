// Which shops stand on the map, and that a logo is never more than a quiet sign.
const assert=require('assert'),fs=require('fs'),P=require('./pins.js'),p=(x,y,far)=>({x,y,far});
assert.deepStrictEqual(P.choose([p(100,100,3),p(120,110,1),p(300,300,2)],390,700).map(q=>q.far),[1,2],'the closer one of two that would overlap');
assert.strictEqual(P.choose(Array.from({length:21},(_,i)=>p(30+i%5*70,30+(i/5|0)*70,i)),390,700).length,5,'never more than five');
assert.strictEqual(P.choose([p(5,100,1),p(100,699,1),p(-900,1e9,1)],390,700).length,0,'none cut off at the rim');
const s=x=>Object.assign({id:'a',name:'Shop',link:'',until:'',shop:{lat:29.7,lon:-95.4,name:'1 Main St',src:'/api/sponsors/0a.webp'}},x),n=x=>P.shops([s(x)],'2026-12-28').length;
assert(n({})===1&&n({shop:null})===0&&n({until:'2026-12-27'})===0&&n({until:'2026-12-28'})===1&&n({link:'javascript:x'})===0);
assert(n({shop:{lat:1,lon:2,name:'x',src:'https://evil.example/a.webp'}})===0&&P.shops(null,'').length===0);
const j=fs.readFileSync('pins.js','utf8'),css=fs.readFileSync('mapui.css','utf8'),g=fs.readFileSync('get.html','utf8'),m=fs.readFileSync('main.py','utf8');
assert(!/speak|tell\(txt|gps\(\)[^;]*body/.test(j)&&/'Ad'/.test(j));assert(!/shoppin[^}]*animation/.test(css),'it keeps still');
const body=j.match(/body:JSON\.stringify\((\{.*?\})\)/g);assert(body.length===1&&body[0]==='body:JSON.stringify({id:cur.id,what:what})','nothing about the driver is sent');
assert(m.includes('_read("sponsor.js"), _read("pins.js")')&&m.includes('@app.get("/get")'));
assert(g.includes('rel="manifest"')&&g.includes('og:image')&&!/src="http/.test(g));
console.log('pins: ok');
