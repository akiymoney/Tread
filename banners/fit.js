/* Every photo of a sponsor goes through here, on the owner's desk and on the sponsor's own page. p.img in, p.src out.
   card: any shape becomes 4:1, filled edge to edge (p.at = which part, 0 to 1), or whole (p.whole) with its own colors behind it. square: the logo on the map. */
window.Fit=(function(){'use strict';
var W=960,H=240,canvas=function(w,h){var c=document.createElement('canvas');c.width=w;c.height=h;return c};
/* artwork on a calm background that stands off-center is moved to the middle: how far, in parts of the width. Anything else, a photo for example, stays as it is */
function offset(i){const w=240,h=60,c=canvas(w,h),x=c.getContext('2d');x.drawImage(i,0,0,w,h);const d=x.getImageData(0,0,w,h).data,at=(a,b)=>(b*w+a)*4,far=(q,o)=>Math.abs(d[q]-o[0])+Math.abs(d[q+1]-o[1])+Math.abs(d[q+2]-o[2]),o=[...d.slice(at(1,30),at(1,30)+3)],on=[];
 for(let a=0;a<w;a++){let n=0;for(let b=0;b<h;b++)if(far(at(a,b),o)>144)n++;on.push(n)}
 const all=on.reduce((s,n)=>s+n,0),edge=L=>{let s=0;return L.findIndex(n=>(s+=n)>all*.013)},l=edge(on),r=edge([...on].reverse());   // a few sprinkles at the rim are not the artwork
 return !all||on.slice(0,3).concat(on.slice(-3)).some(n=>n)||l<5||r<5?0:(r-l)/2/w}
function card(p){const c=canvas(W,H),x=c.getContext('2d'),i=p.img,w=i.naturalWidth||i.width,h=i.naturalHeight||i.height,big=Math.max(W/w,H/h),s=p.whole?Math.min(W/w,H/h):big;
 x.imageSmoothingQuality='high';x.fillStyle='#fff';x.fillRect(0,0,W,H);
 if(p.whole){const t=canvas(16,4);t.getContext('2d').drawImage(i,(16-w*big/60)/2,(4-h*big/60)/2,w*big/60,h*big/60);x.drawImage(t,0,0,W,H)}
 if(p.off===undefined)p.off=offset(i);
 const m=p.whole?0:Math.round(p.off*W),y=p.whole?(H-h*s)/2:(H-h*s)*p.at;
 if(Math.abs(m)>=13){const e=m>0?0:w-3,g=Math.abs(m)+2;x.drawImage(i,e,0,3,h,m>0?0:W-g,y,g,h*s);x.drawImage(i,(W-w*s)/2+m,y,w*s,h*s)}else x.drawImage(i,(W-w*s)/2,y,w*s,h*s);p.src=c.toDataURL('image/png')}
/* whole on its own background, or filling the circle */
function square(l){const n=288,c=canvas(n,n),x=c.getContext('2d'),i=l.img,w=i.naturalWidth||i.width,h=i.naturalHeight||i.height,s=l.whole?n*.72/Math.max(w,h)*(Math.min(w,h)/Math.max(w,h)<.6?1.2:1):n/Math.min(w,h);
 x.imageSmoothingQuality='high';x.fillStyle='#fff';x.fillRect(0,0,n,n);
 if(l.whole){const t=canvas(1,1),y=t.getContext('2d');y.drawImage(i,0,0,Math.max(1,w*.03),Math.max(1,h*.03),0,0,1,1);const p=y.getImageData(0,0,1,1).data;if(p[3]>250){x.fillStyle='rgb('+p[0]+','+p[1]+','+p[2]+')';x.fillRect(0,0,n,n)}}   // the color of its own corner
 x.drawImage(i,(n-w*s)/2,(n-h*s)/2,w*s,h*s);l.src=c.toDataURL('image/png')}
/* a file somebody picked, ready for card. A banner fills the card, anything else is shown whole */
async function open(f){const i=new Image(),u=URL.createObjectURL(f);i.src=u;await i.decode();const w=i.naturalWidth,h=i.naturalHeight,r=w/h,s=1920/w;let img=i;if(s<1){img=canvas(1920,Math.max(1,Math.round(h*s)));img.getContext('2d').drawImage(i,0,0,img.width,img.height)}URL.revokeObjectURL(u);return{img,shape:r,whole:r<3||r>5.5,at:.5}}   // a phone's own photo is far bigger than any card
return{card:card,square:square,open:open}})();
