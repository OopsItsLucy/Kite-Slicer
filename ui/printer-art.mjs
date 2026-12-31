// Compact, original vector diagrams for open-frame printers that have no
// distributable catalog photo. Projection is orthographic in bed coordinates.
const openFrames={
 'Anycubic Kobra Go':{post:8,beam:7,cap:5,spool:true,blue:true},
 'Anycubic Kobra 4':{post:13,beam:13,cap:11,spool:false,blue:false}
}
export function printerArt(e){
 const p=Object.hasOwn(openFrames,e.model)&&openFrames[e.model]
 if(!p)return ''
 const point=([x,y,z])=>(33+x*.94-y*.49).toFixed(1)+','+(119+x*.16+y*.27-z*.92).toFixed(1)
 const face=(pts,c)=>'<polygon points="'+pts.map(point).join(' ')+'" fill="'+c+'"/>'
 const line=(pts,c,w=1)=>'<polyline points="'+pts.map(point).join(' ')+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round"/>'
 const dark=['#313b47','#202830','#535f6a'],mid=['#54616e','#34404e','#818d95'],light=['#e0e3e7','#adb6bf','#fcfcff'],blue=['#3998d3','#2667a1','#84cced']
 const rail=p.blue?dark:light,head=p.blue?blue:dark
 function box(x,y,z,w,d,t,c=dark){
  let a=[x,y+d,z],b=[x+w,y+d,z],k=[x+w,y,z],i=[x,y,z+t],j=[x+w,y,z+t],l=[x,y+d,z+t],m=[x+w,y+d,z+t]
  return face([a,b,m,l],c[0])+face([b,k,j,m],c[1])+face([i,j,m,l],c[2])
 }
 let body=''
 for(let x of [6,91])for(let y of [2,76])body+=box(x,y,0,9,10,5)
 body+=box(3,0,5,101,88,p.cap+3,rail)
 if(!p.spool)body+=box(5,87,10,98,2,4,mid)
 else body+=box(15,86,6,54,4,10)+box(6,0,12,95,84,6)
 body+=box(37,0,16,31,93,4)+box(18,10,20,73,78,3,mid)
 body+=box(14,7,23,82,84,2,['#6d7476','#495059',p.blue?'#767b81':'#a59780'])
 for(let i=1;i<8;i++){
  body+=line([[14+i*10,8,25],[14+i*10,90,25]],'#ffffff4a',.4)
  body+=line([[15,8+i*10,25],[95,8+i*10,25]],'#ffffff4a',.4)
 }
 const top=p.spool?105:118
 for(let x of [0,108-p.post]){
  body+=box(x,31,12,p.post,13,top-12,rail)+box(x+2,44,21,p.post-4,1,top-24,mid)
  if(p.spool)body+=box(x+2,44,21,2,1.3,top-24)
 }
 body+=box(0,31,top,p.spool?108:110,13,p.beam,rail)
 if(p.spool){
  body+=box(32,34,top+p.beam,5,6,21)
  body+=box(34,34,top+22,29,6,6,mid)
  body+=box(44,23,top+14,19,27,22,blue)
  for(let x of [41,61])body+=box(x,20,top+10,3,33,30,dark)
 }
 body+='<path d="'+(p.spool?'M64,7 Q132,25 77,68':'M118,80 C140,6 51,9 71,61')+'" stroke="#8e99a5" stroke-width="2.6" fill="none"/>'
 body+=box(-3,44,72,115,8,p.beam,rail)+box(-2,52,75,113,2,3,mid)
 body+=box(48,49,61,24,16,24,head)+box(50,65,63,20,1,19)
 body+=box(56,54,56,8,7,5,mid)
 const centre=point([60,67,73])
 body+='<g transform="translate('+centre+')"><circle r="7" fill="#121a27"/><circle r="5.6" fill="none" stroke="#718094" stroke-width=".8"/><circle r="2" fill="#6a7584"/></g>'
 body+=box(104,65,8,27,19,8,mid)+box(104,66,15,27,18,3)+box(107,68,18,21,14,1,blue)
 body+=line([[110,71,19],[121,71,19]],'#fff',1.1)+line([[110,75,19],[117,75,19]],'#fff',1.1)
 return '<svg class="printer-art" width="100%" height="100%" viewBox="-14 -12 173 181" aria-hidden="true"><ellipse cx="70" cy="141" rx="66" ry="15" fill="#0002"/>'+body+'</svg>'
}
