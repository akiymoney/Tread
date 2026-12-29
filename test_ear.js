// Talking to Trae: what he makes of his name and of a yes, and the promises around the microphone.
const assert=require('assert'),fs=require('fs'),E=require('./ear.js'),T=require('./trae.js'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
for(const [a,b] of [['Hey tray take me home','take me home'],['Trey, any gas around','any gas around'],['ok Trae','' ],['take the tree road home','take the tree road home'],['  what time   is it ','what time is it']])assert.strictEqual(E.tidy(a),b,a);
for(const s of['yes','Yeah','yes please','sure, go there','Okay, let’s go','take me there','that one','go','yes stop there','Ja'])assert.strictEqual(E.reply(s),'yes',s);
for(const s of['no','nope','never mind','No thanks'])assert.strictEqual(E.reply(s),'no',s);for(const s of['next','another one','no, the next one','something else'])assert.strictEqual(E.reply(s),'next',s);
assert.strictEqual(E.reply('the second one'),1);assert.strictEqual(E.reply('first'),0);for(const s of['','take me home','go to starbucks','no traffic today','yes or no'])assert.strictEqual(E.reply(s),'',s);
for(const [s,k] of [['any gas around','gas'],['is there any coffee nearby','coffee'],['where can I get coffee','coffee'],['I’m hungry','food'],['we’re low on gas','gas'],['I need to pee','restroom'],['find parking close by','parking']]){const p=T.parse(s);assert(p&&p.do==='list'&&p.kind===k,s+' '+JSON.stringify(p))}
const e=r('ear.js'),j=r('trae.js'),m=r('mapui.js'),h=r('index.html');
assert(!/getUserMedia|MediaRecorder|fetch\(|sendBeacon|localStorage/.test(e)&&/continuous=false/.test(e),'one press, words only, nothing kept');
assert((j.match(/\btalk\(\)/g)||[]).length===3&&!/setInterval\([^)]*listen/.test(j),'only a press starts it');assert(/Talking to Trae/.test(m)&&/only after you press him/.test(m),'people are told');
assert(/VOICE\.held\)\{if\(hurry!==true&&!VOICE\.q\[0\]\.now\)return/.test(h),'a turn right here or a warning is said even while he listens');
assert(r('main.py').indexOf('_read("ear.js")')<r('main.py').indexOf('_read("trae.js")'));
console.log('ear: ok');
