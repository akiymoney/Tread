// The map returns to the car while driving, and only then.
const assert=require('assert'),h=require('fs').readFileSync(__dirname+'/index.html','utf8'),f=eval('('+h.match(/function comeBack\(o\)\{.*\}/)[0]+')');
const o=x=>f(Object.assign({now:1e6,last:1e6-13000,held:0,follow:false,trip:true,driving:true,card:false},x));
assert(o());assert(!o({last:1e6-12900}),'not before 13 seconds');assert(!o({held:1}),'never under a finger');assert(!o({driving:false}),'at a stop it stays where it was put');
assert(!o({trip:false}),'only on a trip');assert(!o({card:true}),'not while a card is being read');assert(!o({follow:true}));
console.log('come back: ok');
