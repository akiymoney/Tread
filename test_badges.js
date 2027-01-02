// Home and Work on the map: one tap goes, but never away from another trip by accident.
const assert=require('assert'),fs=require('fs'),B=require('./badges.js');
assert.strictEqual(B.tap('home',5000,'',false),'go');assert.strictEqual(B.tap('home',null,'',false),'go','the route itself waits for the position');
assert.strictEqual(B.tap('home',5000,'other',false),'ask');assert.strictEqual(B.tap('home',5000,'other',true),'go');assert.strictEqual(B.tap('work',5000,'home',false),'ask');
assert.strictEqual(B.tap('home',5000,'home',false),'','already on the way');assert.strictEqual(B.tap('home',5,'',false),'here');
assert.strictEqual(B.tap('home',40,'',false),'both','close by: go there, or move it here');assert.strictEqual(B.tap('work',132,'',false),'both','a big yard: the address is at the street');assert.strictEqual(B.tap('work',132,'',true),'shut','a second tap closes the question, it never chooses');
assert.strictEqual(B.tap('work',132,'work',false),'fix','on the way there only the move is left');assert.strictEqual(B.tap('home',132,'other',false),'ask','passing home on another trip: nothing is moved');assert.strictEqual(B.tap('home',132,'other',true),'go');assert.strictEqual(B.tap('home',377,'',false),'go');
const j=fs.readFileSync('badges.js','utf8');assert(!/fetch\(|localStorage|sendBeacon/.test(j),'the two addresses go nowhere');
assert(fs.readFileSync('main.py','utf8').includes('_read("badges.js")')&&/\.to-piece,\.to-sticker,\.to-shop,\.to-car,\.to-tack\) \.dest/.test(fs.readFileSync('mapui.css','utf8'))&&fs.readFileSync('index.html','utf8').includes("classList.add('dest')"));
assert(/g\.acc>SURE\)\{say\(o,'GPS not exact yet'\);return\}TreadNav\.movePlace/.test(j),'never moved to a rough position');
console.log('badges: ok');
