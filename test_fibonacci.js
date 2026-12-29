// Not negotiable: every size in Trae's driving dock, the report sign and the QR screen is a Fibonacci number.
// Two exceptions, both about hands and not looks: 44 is the smallest area a thumb hits for sure, and the dock is 68 wide because 13 of it hide behind the rim, so 55 are seen.
const assert=require('assert'),fs=require('fs'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8'),F=new Set([0,1,2,3,5,8,13,21,34,55,89,144,233,377,610,987]);
const css=r('mapui.css').split('\n').filter(l=>/trae\.drive|trae\.hearing|^\.rep|\.yn/.test(l)).join('\n').replace('#traepill{width:68px','#traepill{width:55px'),qr=r('getapp.js').match(/st\.textContent='(.*?)';document/)[1];let n=0;
for(const [where,t] of [['dock and sign',css],['QR screen',qr]])for(const m of t.matchAll(/(?<![\w.#])(\d+(?:\.\d+)?)px/g)){const v=+m[1];n++;assert(F.has(v)||where==='dock and sign'&&v===44,where+': '+m[0]+' is not a Fibonacci number')}
assert(n>30);console.log('fibonacci: ok,',n,'sizes');
