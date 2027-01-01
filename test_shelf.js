// The shelf of the lane book: everybody reads, only this repository's own monthly run writes.
const fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert');
(async()=>{
 const f=path.join(os.tmpdir(),'shelf-'+process.pid+'.mjs');fs.copyFileSync(__dirname+'/worker/lanes.js',f);const W=(await import('file://'+f)).default;fs.unlinkSync(f);
 const S=new Map(),env={BOOK:{async get(k){const b=S.get(k);return b?{body:b,json:async()=>JSON.parse(new TextDecoder().decode(b))}:null},async put(k,b){S.set(k,b)},async list({prefix}){return{objects:[...S.keys()].filter(k=>k.startsWith(prefix)).sort().map(key=>({key}))}}}};
 const alg={name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},A=await crypto.subtle.generateKey(alg,true,['sign','verify']),B=await crypto.subtle.generateKey(alg,true,['sign','verify']);
 const jwk=await crypto.subtle.exportKey('jwk',A.publicKey);let asked=0;globalThis.fetch=async u=>{asked++;assert.strictEqual(u,'https://token.actions.githubusercontent.com/.well-known/jwks');return Response.json({keys:[{kid:'1',kty:'RSA',n:jwk.n,e:jwk.e}]})};
 const b64=x=>Buffer.from(x).toString('base64url'),now=()=>Math.floor(Date.now()/1000);
 const good=()=>({iss:'https://token.actions.githubusercontent.com',aud:'treadrive-lanes',exp:now()+300,nbf:now()-5,repository:'akiymoney/Tread',repository_owner_id:'65377317',ref:'refs/heads/main',workflow_ref:'akiymoney/Tread/.github/workflows/lanes.yml@refs/heads/main'});
 const pass=async(c,k=A,h={alg:'RS256',kid:'1'})=>{const t=b64(JSON.stringify(h))+'.'+b64(JSON.stringify(c));return t+'.'+b64(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',k.privateKey,new TextEncoder().encode(t))))};
 const go=(m,p,t,body)=>W.fetch(new Request('https://shelf.test'+p,{method:m,body,headers:t?{Authorization:'Bearer '+t}:{}}),env),sq='/usa/29.5_-95.5.json.gz';
 assert.strictEqual((await go('PUT',sq,null,'x')).status,403);assert.strictEqual((await go('GET',sq)).status,404);
 for(const [k,v] of [['iss','https://evil.test'],['aud','other'],['exp',now()-1],['nbf',now()+999],['repository','somebody/Tread'],['repository_owner_id','1'],['ref','refs/pull/1/merge'],['workflow_ref','akiymoney/Tread/.github/workflows/tests.yml@refs/heads/main']])assert.strictEqual((await go('PUT',sq,await pass({...good(),[k]:v}),'x')).status,403,k);
 assert.strictEqual((await go('PUT',sq,await pass(good(),B),'x')).status,403,'signed by somebody else');assert.strictEqual((await go('PUT',sq,await pass(good(),A,{alg:'none',kid:'1'}),'x')).status,403);assert.strictEqual(S.size,0);
 const t=await pass(good());assert.strictEqual((await go('PUT',sq,t,'arrows')).status,200);assert.strictEqual((await go('PUT','/usa/index.json',t,JSON.stringify({built:'2027-01-03 06:00',cells:['29.5_-95.5']}))).status,200);assert.strictEqual((await go('PUT','/america/index.json',t,JSON.stringify({built:'2027-01-02 06:00',cells:['29.5_-95.5','49.0_-97.5']}))).status,200);
 for(const p of ['/usa/../x.json.gz','/list/usa.json','/usa/x.json.gz','/index.json','/'])assert.strictEqual((await go('PUT',p,t,'x')).status,400,p);assert.strictEqual((await go('PUT',sq,t,'')).status,413);assert.strictEqual((await go('DELETE',sq,t)).status,405);
 assert.strictEqual(await (await go('GET',sq)).text(),'arrows');assert.deepStrictEqual(await (await go('GET','/index.json')).json(),{built:'2027-01-03 06:00',cells:{'29.5_-95.5':['america','usa'],'49.0_-97.5':['america']}});
 assert(/OpenStreetMap contributors/.test(await (await go('GET','/')).text()));assert(asked<=3);
 console.log('shelf: ok')})().catch(e=>{console.error(e);process.exit(1)});
