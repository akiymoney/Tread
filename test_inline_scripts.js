const fs=require('fs'),vm=require('vm');
const html=fs.readFileSync('index.html','utf8');
const blocks=[...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
let bad=0;
blocks.forEach((b,i)=>{try{new vm.Script(b)}catch(e){bad++;console.error('script block',i,e.message)}});
if(bad)process.exit(1);
console.log('test_inline_scripts: ok',blocks.length,'blocks');
