// Home and Work on the map: one tap goes, but never away from another trip by accident.
const assert=require('assert'),fs=require('fs'),B=require('./badges.js');
assert.strictEqual(B.tap('home',5000,'',false),'go');assert.strictEqual(B.tap('home',null,'',false),'go','the route itself waits for the position');
assert.strictEqual(B.tap('home',5000,'other',false),'ask');assert.strictEqual(B.tap('home',5000,'other',true),'go');assert.strictEqual(B.tap('work',5000,'home',false),'ask');
assert.strictEqual(B.tap('home',5000,'home',false),'','already on the way');assert.strictEqual(B.tap('home',5,'',false,3),'here');
assert.strictEqual(B.tap('home',40,'',false,3),'fix','a few houses off');assert.strictEqual(B.tap('home',40,'',true,3),'move');assert.strictEqual(B.tap('home',40,'',true,55),'here','never moved to a rough position');assert.strictEqual(B.tap('home',144,'',false,3),'go');
const j=fs.readFileSync('badges.js','utf8');assert(!/fetch\(|localStorage|sendBeacon/.test(j),'the two addresses go nowhere');
assert(fs.readFileSync('main.py','utf8').includes('_read("badges.js")')&&/\.to-piece \.dest/.test(fs.readFileSync('mapui.css','utf8'))&&fs.readFileSync('index.html','utf8').includes("classList.add('dest')"));
console.log('badges: ok');
