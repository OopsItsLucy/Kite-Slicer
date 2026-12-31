import {KEEP,SPLIT} from './paint-masks.mjs'

// A cell is assigned to the filament occupying most of its source area.
// Unlike interpolation of RGB colours, this never invents another filament
// at a sharp edge. Transparent and deliberately skipped pixels retain paint.
export function materialGrid({indexed,mapping,width,height,pitch}){
 const {width:w,height:h,indices}=indexed||{}
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>4000000||indices?.length!==w*h||
 !Array.isArray(mapping)||!mapping.length||mapping.length>12||mapping.some(n=>!Number.isInteger(n)||n<KEEP||n>32))throw Error('Bild und zugeordnete Farben prüfen.')
 if(![width,height,pitch].every(Number.isFinite)||width<=0||height<=0||pitch<.05||pitch>10)throw Error('Raster und Motivgröße prüfen.')
 const cols=Math.max(1,Math.min(w,384,Math.round(width/pitch)))
 const rows=Math.max(1,Math.min(h,384,Math.round(height/pitch)))
 const cells=new Int8Array(rows*cols),votes=new Float64Array(34)
 for(let y=0;y<rows;y++){
  const y0=y*h/rows,y1=(y+1)*h/rows
  for(let x=0;x<cols;x++){
   const x0=x*w/cols,x1=(x+1)*w/cols
   votes.fill(0)
   for(let j=Math.floor(y0);j<Math.ceil(y1);j++){
    const dy=Math.min(j+1,y1)-Math.max(j,y0)
    for(let i=Math.floor(x0);i<Math.ceil(x1);i++){
     const code=indices[j*w+i]
     const mark=code===255?KEEP:mapping[code]
     if(mark==null)throw Error('Dem Bild fehlt eine Farbzuordnung.')
     votes[mark+1]+=dy*(Math.min(i+1,x1)-Math.max(i,x0))
    }
   }
   let winner=0
   for(let j=1;j<votes.length;j++)if(votes[j]>votes[winner])winner=j
   cells[y*cols+x]=winner-1
  }
 }
 return {cols,rows,cells}
}

// Two integral images tell whether all cells touched by a triangle's bounding
// box have the same mark (zero variance). Only mixed boxes are subdivided.
export function rasterStencil(options){
 const {width,height,x,y,rotation=0}=options
 const {cols,rows,cells}=materialGrid(options)
 const stride=cols+1,N=stride*(rows+1),sum=new Uint32Array(N),squared=new Uint32Array(N)
 for(let j=0;j<rows;j++){
  let a=0,b=0
  for(let i=0;i<cols;i++){
   const k=cells[j*cols+i]+1,index=(j+1)*stride+i+1
   a+=k;b+=k*k
   sum[index]=sum[index-stride]+a;squared[index]=squared[index-stride]+b
  }
 }
 const angle=rotation*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle)
 const dx=(Math.abs(c)*width+Math.abs(s)*height)/2,dy=(Math.abs(s)*width+Math.abs(c)*height)/2
 const U=p=>cols*(.5+((p[0]-x)*c+(p[1]-y)*s)/width)
 const V=p=>rows*(.5+((p[0]-x)*s-(p[1]-y)*c)/height)
 function sample(p){
  const u=U(p),v=V(p)
  if(u<0||u>cols||v<0||v>rows)return KEEP
  return cells[Math.min(cols-1,Math.floor(u))+cols*Math.min(rows-1,Math.floor(v))]
 }
 function classify(v){
  const a=U(v[0]),b=U(v[1]),d=U(v[2]),e=V(v[0]),f=V(v[1]),g=V(v[2])
  const x0=Math.min(a,b,d),x1=Math.max(a,b,d),y0=Math.min(e,f,g),y1=Math.max(e,f,g)
  if(x1<0||y1<0||x0>cols||y0>rows)return KEEP
  const i=Math.max(0,Math.min(cols-1,Math.floor(x0))),j=Math.max(0,Math.min(rows-1,Math.floor(y0)))
  const right=Math.max(i+1,Math.min(cols,Math.ceil(x1))),bottom=Math.max(j+1,Math.min(rows,Math.ceil(y1)))
  const p=j*stride+i,q=j*stride+right,r=bottom*stride+i,t=bottom*stride+right
  const total=sum[t]-sum[q]-sum[r]+sum[p]
  if(!total)return KEEP
  if(x0<0||x1>cols||y0<0||y1>rows)return SPLIT
  const n=(bottom-j)*(right-i),sq=squared[t]-squared[q]-squared[r]+squared[p]
  return n*sq===total**2?total/n-1:SPLIT
 }
 return {root:{x0:x-dx,x1:x+dx,y0:y-dy,y1:y+dy},sample,classify,cols,rows}
}
