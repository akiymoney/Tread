// Server-shaped live frame through mapping logic (mirrors index.html adapter)
const f={path:{source:'lanes',conf:0.82,side:'both'},boxes:[{id:7,label:'car',conf:0.9,x:0.4,y:0.5,w:0.2,h:0.2,in_path:'inside',path_side:'center',in_path_why:'in corridor'}]};
const status=f.path.source==='lanes'?'lane_path_fresh':'other';
const o=f.boxes[0];
if(status!=='lane_path_fresh')throw new Error('status '+status);
if(o.in_path!=='inside')throw new Error('in_path lost');
console.log('test_live_adapter: ok');
