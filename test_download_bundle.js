// Behavioral test of zipStore + downloadLatest bundle extracted from index.html.
const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync('index.html','utf8');
function extract(name){const m=html.match(new RegExp(' function '+name+'\\([\\s\\S]*?\\n'));assert(m,name+' present');return eval('('+m[0].trim().replace(new RegExp('^function '+name),'function')+')')}
const crc32=extract('crc32'),zipStore=extract('zipStore'),framesDoc=extract('framesDoc');
function unzip(buf){const entries=[];let off=0;while(buf.readUInt32LE(off)===0x04034b50){assert.strictEqual(buf.readUInt16LE(off+6),0x0800,'local utf8 flag');assert.strictEqual(buf.readUInt16LE(off+8),0,'local method stored');const crc=buf.readUInt32LE(off+14),size=buf.readUInt32LE(off+18),nl=buf.readUInt16LE(off+26),xl=buf.readUInt16LE(off+28);const name=buf.toString('utf8',off+30,off+30+nl);const data=buf.subarray(off+30+nl+xl,off+30+nl+xl+size);entries.push({name,data,crc});off+=30+nl+xl+size}
 assert.strictEqual(buf.readUInt32LE(off),0x02014b50,'central directory');let coff=off;for(let i=0;i<entries.length;i++){assert.strictEqual(buf.readUInt32LE(coff),0x02014b50,'central sig');assert.strictEqual(buf.readUInt16LE(coff+8),0x0800,'central utf8 flag');assert.strictEqual(buf.readUInt16LE(coff+10),0,'central method stored');coff+=46+buf.readUInt16LE(coff+28)+buf.readUInt16LE(coff+30)+buf.readUInt16LE(coff+32)}const eocd=buf.length-22;assert.strictEqual(buf.readUInt32LE(eocd),0x06054b50,'eocd');assert.strictEqual(buf.readUInt16LE(eocd+10),entries.length,'entry count');return entries}
(async()=>{
 const sidecar={detector_commit:'abc',frames:[1,2]},sideStr=JSON.stringify(sidecar,null,1);
 const doc=await framesDoc({sidecar,frames:undefined}); // no-frames older record
 assert.deepStrictEqual(doc.frames,[]);
 const framesStr=JSON.stringify(doc);
 const video=new Uint8Array([0,1,2,250,251]);const zip=zipStore([{name:'rec.mp4',data:video},{name:'rec.json',data:sideStr},{name:'rec.frames.json',data:framesStr}]);
 const buf=Buffer.from(await zip.arrayBuffer()),entries=unzip(buf);
 assert.deepStrictEqual(entries.map(e=>e.name),['rec.mp4','rec.json','rec.frames.json']);assert.deepStrictEqual([...entries[0].data],[...video],'video byte-for-byte');
 entries.forEach(e=>assert.strictEqual(crc32(new Uint8Array(e.data)),e.crc,'crc '+e.name));
 assert.strictEqual(entries[1].data.toString(),sideStr,'sidecar byte-for-byte');
 assert.deepStrictEqual(JSON.parse(entries[1].data.toString()),sidecar);
 assert.deepStrictEqual(JSON.parse(entries[2].data.toString()),doc);
 assert(html.includes("a.download=r.name+'.zip'"),'single zip name');
 assert(html.includes("alertRec('Download bundle failed: '"),'zip failure visible');
 const dl=html.match(/ function downloadLatest\(\)\{[\s\S]*?\n/)[0];
 assert.strictEqual((dl.match(/a\.click\(\)/g)||[]).length,1,'exactly one download');
 console.log('test_download_bundle: all passed');
})().catch(e=>{console.error(e);process.exit(1)});
