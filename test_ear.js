// Talking to Trae: what he makes of his name and of a yes, and the promises around the microphone.
const assert=require('assert'),fs=require('fs'),E=require('./ear.js'),T=require('./trae.js'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
for(const [a,b] of [['Hey tray take me home','take me home'],['Trey, any gas around','any gas around'],['ok Trae','' ],['take the tree road home','take the tree road home'],['  what time   is it ','what time is it']])assert.strictEqual(E.tidy(a),b,a);
for(const s of['yes','Yeah','yes please','sure, go there','Okay, let’s go','take me there','that one','go','yes stop there','Ja'])assert.strictEqual(E.reply(s),'yes',s);
for(const s of['no','nope','never mind','No thanks'])assert.strictEqual(E.reply(s),'no',s);for(const s of['next','another one','no, the next one','something else'])assert.strictEqual(E.reply(s),'next',s);
assert.strictEqual(E.reply('the second one'),1);assert.strictEqual(E.reply('first'),0);for(const s of['','take me home','go to starbucks','no traffic today','yes or no'])assert.strictEqual(E.reply(s),'',s);
for(const [s,k] of [['any gas around','gas'],['is there any coffee nearby','coffee'],['where can I get coffee','coffee'],['I’m hungry','food'],['we’re low on gas','gas'],['I need to pee','restroom'],['find parking close by','parking']]){const p=T.parse(s);assert(p&&p.do==='list'&&p.kind===k,s+' '+JSON.stringify(p))}
const e=r('ear.js'),j=r('trae.js'),m=r('mapui.js'),h=r('index.html');
assert(!/getUserMedia|MediaRecorder|fetch\(|sendBeacon|localStorage/.test(e)&&/continuous=false/.test(e),'one press, words only, nothing kept');
assert((j.match(/\btalk\((?:true)?\)/g)||[]).length===3&&!/setInterval\([^)]*listen/.test(j),'only a press starts it');assert(/Talking to Trae/.test(m)&&/only after you press him/.test(m),'people are told');
assert(/VOICE\.held\)\{if\(hurry!==true&&!VOICE\.q\[0\]\.now\)return/.test(h),'a turn right here or a warning is said even while he listens');
assert(r('main.py').indexOf('_read("ear.js")')<r('main.py').indexOf('_read("trae.js")'));
// just talking: answered right here, in sentences that are recorded
const K=require('./know.js'),L=r('voice/lines.txt').trim().split('\n'),pick=n=>(h.match(new RegExp('function '+n+'\\([\\s\\S]*?\\n'+(n==='spoken'?'':'}\\n')))||h.match(new RegExp('function '+n+'\\([^\\n]*')))[0];
for(const c in K.CHAT)for(const s of K.CHAT[c])assert(L.includes(s),'not in voice/lines.txt: '+s);
for(const [s,c] of [['how are you today','fine'],['Hey Trae, how are you?','fine'],['what’s up','fine'],['thank you','thanks'],['thanks Trae','thanks'],['who are you','who'],['tell me a joke','joke'],['I’m tired','tired'],['I had a rough day','rough'],['are you real','real'],['good morning','hey']]){const p=K.parse(s);assert(p&&p.know==='chat'&&p.about===c,s+' '+JSON.stringify(p))}
for(const s of ['how are the roads','take me home','what is up there','I had a heart attack','are you open on Sunday'])assert(!(K.parse(s)||{}).about,s);
const spoken=eval('('+h.match(/function spoken\(t\)\{.*\}/)[0]+')'),P=eval('('+h.match(/function vPieces\([\s\S]*?\n  return out\}/)[0]+')'),book={};L.forEach((x,i)=>book[x]=i+1);
const show=t=>P(spoken(t),book).map(x=>x.id?'#':x.say);
assert.deepStrictEqual(show('Shell is the closest, 0.3 mi away. Want to go?'),['Shell is the closest, 0.3 miles away.','#']);assert.deepStrictEqual(show('That’s all I found.'),['#']);assert.deepStrictEqual(show('I’m good. Fully charged and nowhere better to be.'),['#'],'two sentences recorded together');
assert.deepStrictEqual(show('12 Oak Lane is the closest, 4.1 mi away. Want to go?'),['Oak Lane is the closest, 4.1 miles away.','#'],'never a house number');
assert.deepStrictEqual(show('Big Bend: U.S. National park. 81° and clear. Windy, up to 25 mph.'),['Big Bend: U.S. National park. 81 degrees and clear. Windy, up to 25 miles an hour.'],'one breath');
assert.deepStrictEqual(show('You got me. That one isn’t in my book. But I do know this: sunset is at 5:31 PM.'),['#','#','But I do know this: sunset is at 5:31 PM.']);
assert.strictEqual(E.best("that's around",['bats around','any gas around'],x=>K.parse(x)||T.parse(x)),'any gas around','the guess that makes sense');assert.strictEqual(E.best('Miller Theatre',['miller theater'],x=>T.parse(x)),'Miller Theatre');assert(L.includes("I didn't catch that. Say it one more time?"));
{const p=(...a)=>a.map(t=>({transcript:t}));assert.deepStrictEqual(E.others([p('any','annie'),p('gas around','glass around')]),['annie gas around','any glass around'],'pieces');assert.deepStrictEqual(E.others([p('a','b','c')]),['b','c']);assert.deepStrictEqual(E.others([p('a')]),[])}
assert(/faces and license plates/.test(r('stills.js')),'people are told what a picture can show');
// the ear itself, with a pretend phone: one that gives up before the first word, and one that never hears anything
{const vm=require('vm'),run=script=>new Promise(ok=>{let n=0,log=[];const w={setTimeout,clearTimeout,navigator:{}};w.window=w;
  w.SpeechRecognition=function(){const me=this,go=script[n++];me.start=()=>setTimeout(()=>{me.onaudiostart();if(go)me.onresult({results:[[{transcript:go}]]});else me.onerror({error:'no-speech'});me.onend()},5);me.stop=me.abort=()=>{}};
  vm.runInNewContext(e,w);w.TreadEar.hear({open:()=>log.push('open'),part:()=>{},done:t=>ok(log.concat('done '+t,n)),fail:k=>ok(log.concat('fail '+k,n))},true)});
 Promise.all([run(['','any gas around']),run(['','']),run(['hey tray stop'])]).then(R=>{assert.deepStrictEqual(R,[['open','done any gas around',2],['open','fail nothing',2],['open','done stop',1]]);console.log('ear: ok')}).catch(x=>{console.error(x);process.exit(1)})}
assert(/place without a name of its own/.test(j)&&/bare:!p\.name/.test(h)&&h.includes("'You’re here'")&&/ROUTE\.here\)>233\)\{stopNav\(\)/.test(h));
