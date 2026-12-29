const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
assert(html.includes('Turn your phone sideways for lane and vehicle detection.'),'label');
assert(html.includes("m.type==='lanes'"),'separate lane message');
assert(html.includes('Date.now()-L.t<=(L.engine?LANE_MAX:3000)')&&html.includes('LANE_MAX=8000'),'old lanes clear, measured from when the picture was taken');
assert(html.includes('lm.rot===meta.rot'),'lanes hidden after the phone is turned');
assert(html.includes('laneShow={seq:m.seq'),'newest lanes stay up between box results');
const mapui=fs.readFileSync(__dirname+'/mapui.js','utf8');
assert(!/L\.engine\+|CL\.engine\+/.test(html),'no model name on the road picture');assert(mapui.includes('id="mdl"')&&mapui.includes('TreadLight.running()')&&mapui.includes("fetch('/api/models'")&&!/BaYou-/.test(mapui.replace(/\/\*[\s\S]*?\*\//g,'')),'it is behind the info button, asked for and never typed in');
assert(mapui.includes('<p>aakiymoLabs</p>'),'who made it');assert(!html.includes('m-models'),'not in Perception any more');
{let at=null;const f=eval('('+html.match(/function laneSay\(ctx,t\)\{.*?ctx\.restore\(\)\}/)[0]+')');f({save(){},restore(){},measureText:()=>({width:9}),fillRect:(x,y)=>at=y,fillText(){}},'x');assert(at>=55,'below the LIVE badge')}
assert(html.includes('laneBySeq'),'sidecar stash');
// the lanes themselves never go to Trae: only one word per box does (lanePlaces), on a copy
const seg=html.slice(html.indexOf("m.type==='lanes'"),html.indexOf("m.type==='lanes'")+900);
assert(!seg.includes('liveFrame'),'lanes never to Trae');
assert(/function lanePlaces\(m\)/.test(html)&&html.includes('a.sh>a.sw)return m')&&html.includes('return p?Object.assign({},o,{lane:p}):o'),'an upright phone gets no lane words, and recordings keep their own boxes');
const lim=eval('('+html.match(/function laneLimit\(d\)\{.*?\}/)[0].replace('function laneLimit','function')+')');
assert(lim(700)===3000&&lim(3600)===8000&&lim(1500)===4000,'quick server: old lanes go sooner. Slow server: they may stay');
// BaYou-Light draws the boxes, and one switch hides them everywhere
{const src=html.slice(html.indexOf('var L={boxes'),html.indexOf('\n',html.indexOf('window.showsBox='))),f=new Function('window',src+'\n;return [window.showsBox,L]')({});
assert(f[0]({kind:'vehicle'})&&!f[0]({unknown:true})&&!f[0]({unk:true}),'vehicles show to start with');f[1].boxes=0;assert(!f[0]({kind:'vehicle'}),'the switch hides them');
assert.strictEqual(html.split('if(!window.showsBox(').length,4,'live view and both kinds of clip obey it');assert(html.includes('data-k="boxes" aria-pressed="true"'),'the button says so')}
console.log('ok live lanes');
assert(html.includes('<title>Treadrive</title>'),'tab name');assert(fs.readFileSync(__dirname+'/mapui.css','utf8').includes('#bd[data-s="sim"]{display:none!important}'),'no simulated label for a visitor');
{const css=fs.readFileSync(__dirname+'/mapui.css','utf8');assert(/#nv-cam,#nv-cam-ph\{right:auto;left:/.test(css)&&css.includes('#m-nav:has(#nvstage.road) #dock,'),'live view: start and download bottom left, no menu button')}
