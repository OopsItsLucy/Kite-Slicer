// Orthographic section drawings use the same dimensions as the mesh cutter.
import {fmt,h} from './base.mjs'
const mm=v=>fmt(v,2)+' mm'
const amber='#eba855',sky='#88abdb',mint='var(--accent)',ink='var(--text)',muted='var(--dim)'
const text=(x,y,s,color=ink,size=14,anchor='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-size="'+size+'" fill="'+color+'" font-weight="570">'+h(s)+'</text>'
const path=(d,c,w=1.6,line='',fill='none')=>'<path d="'+d+'" stroke="'+c+'" stroke-width="'+w+'" stroke-dasharray="'+line+'" fill="'+fill+'" stroke-linejoin="round"/>'
function roof(c,a){
 const {peak,rise,section}=a
 const x=260,y=322,scale=Math.min(153/c.radius,253/peak)
 const r=scale*c.radius
 const P=(u,v)=>[x+scale*u,y-scale*v].join(' ')
 const left=section.at(-1),right=section[2]
 const d='M'+P(...left)+' '+section.slice(2,-1).reverse().map(v=>'L'+P(...v)).join(' ')
 const beta=Math.atan2(right[1],right[0])
 const joinY=Math.sin(beta)*c.radius,joinX=Math.cos(beta)*c.radius
 const arc=d+' L'+P(joinX,joinY)+' A'+r+' '+r+' 0 0 0 '+P(-joinX,joinY)+' Z'
 const center=path('M'+(x-r-25)+' '+y+'h'+(2*r+50)+' M'+x+' '+(y-r-28)+'v'+(2*r+52),muted,1,'10 4 2 4')
 const lineY=y-peak*scale
 const rightX=x+r+51
 return center+
 '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+sky+'" fill-opacity=".08" stroke="'+sky+'" stroke-width="2.7"/>'+
 '<path d="'+arc+'" fill="'+mint+'" opacity=".22"/>'+
 path('M'+P(-joinX,joinY)+' A'+r+' '+r+' 0 0 1 '+P(joinX,joinY),amber,3,'5 4')+
 path(d,mint,3)+
 path('M'+x+' '+lineY+'H'+(rightX+8)+' M'+x+' '+(y-r)+'H'+(rightX+8)+' M'+rightX+' '+lineY+'V'+(y-r),muted,1.3,'4 3')+
 path('M'+(rightX-4)+' '+(lineY+3)+'l8 -6 M'+(rightX-4)+' '+(y-r+3)+'l8 -6',mint)+
 text(rightX+12,y-r-(rise*scale)/2+5,'+'+mm(rise),mint,14,'start')+
 text(x,y-20,'Ø '+mm(c.radius*2),ink,18)+text(x,y+26,'Freier Querschnitt',muted,13)+
 text(280,27,a.bridge>.001?'Kurze Brücke · '+mm(a.bridge):'Spitzes Dach',mint,15)+
 text(280,516,'Neigung '+fmt(Math.atan(a.scale)*180/Math.PI,0)+'° ab der Waagerechten',muted,14)
}
function recess(c,a){
 let html=''
 const size=112,slot=size*a.r/c.radius,small=size*c.inner/c.radius
 for(let j=0;j<2;j++){
  const cx=151+j*293,cy=252,r2=2*size
  html+='<g transform="translate('+cx+' '+cy+') rotate('+(-a.turn)+')">'+
  '<clipPath id="step-circle-'+j+'"><circle r="'+size+'"/></clipPath>'+
  '<circle r="'+size+'" fill="'+sky+'" fill-opacity=".14" stroke="'+sky+'" stroke-width="2"/>'+
  '<g clip-path="url(#step-circle-'+j+')">'
  for(let n=-size+2;n<size;n+=7){
   if(Math.abs(n)>slot+2)html+=path('M-'+size+' '+n+'h'+r2,mint,2.1)
   if(j===1&&Math.abs(n)>slot+2)html+=path('M'+n+' -'+size+'v'+r2,sky,1.8)
  }
  html+='<rect x="'+(j?-slot:-size)+'" y="-'+slot+'" width="'+(j?2*slot:r2)+'" height="'+2*slot+'" stroke="'+amber+'" stroke-width="1.7" fill="var(--rail)"/>'+
  '<circle r="'+small+'" stroke="'+sky+'" fill="none" stroke-width="2" stroke-dasharray="5 3"/></g></g>'+
  text(cx,88,'Schicht '+(a.firstLayer+j),ink,17)+text(cx,113,'Z '+mm(a.firstTop+(a.h2-a.h1)*j),muted,14)+
  text(cx,403,j?'Zweite Brücke':'Erste Brücke',j?sky:mint,16)+text(cx,429,j?'Quer zur ersten Lage':'In zwei Segmenten',muted,13)
 }
 return html+text(296,28,'Ansicht von unten · Prinzip der zwei Lagen',mint,16)+text(296,504,'Öffnung Ø '+mm(c.inner*2)+' · verbleibende Auflage ca. '+fmt(a.contact*100,0)+' %',ink,15)
}
export function sectionArt(c,row){
 if(!c||!row?.plan)return '<p class="hw-muted">Eine Öffnung mit passender Geometrie auswählen.</p>'
 const step=c.kind==='step'
 return '<svg viewBox="0 0 596 536" role="img" aria-label="'+(step?'Zweistufige Brücke für einen Schraubenkopf':'Geplanter Querschnitt der waagerechten Bohrung')+'">'+
 (step?recess(c,row.plan):roof(c,row.plan))+'</svg>'
}
