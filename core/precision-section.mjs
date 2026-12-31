import {placePoint} from './precision-align.mjs'
import {triplet} from './precision-math.mjs'

// A half-open cut in world coordinates. An edge exactly on the plane belongs
// to the retained side. Reversing the view changes only which limiting area
// is reported at a step. Interior slices of a closed mesh agree either way.
export function precisionSection(points,{axis=2,level=0,reverse=false,pose=null,visit,limit=50000}={}){
 if(![0,1,2].includes(axis)||!Number.isFinite(level)||!points?.length||points.length%9)throw Error('Schnittebene prüfen.')
 const u=(axis+1)%3,v=(axis+2)%3,sign=reverse?-1:1
 const outgoing=new Map(),vertices=new Map(),edges=new Map()
 const row=pose?.rows[axis],shift=pose?.shift[axis]??0
 const epsilon=Math.max(1e-8,Math.abs(level)*1e-12)
 let duplicate=false,busy=false
 function distance(i){
  const coordinate=row?points[i]*row[0]+points[i+1]*row[1]+points[i+2]*row[2]+shift:points[i+axis]
  const h=sign*(coordinate-level)
  return Math.abs(h)<epsilon?0:h
 }
 function hit(a,b,da,db){
  // Always interpolate in the same direction across a shared edge.
  const A=triplet(points,a/3),B=triplet(points,b/3),t=da/(da-db)
  let p=db===0?B:[A[0]+t*(B[0]-A[0]),A[1]+t*(B[1]-A[1]),A[2]+t*(B[2]-A[2])]
  if(pose)p=placePoint(pose,p)
  p[axis]=level
  const key=Math.round(p[u]*1e6)+':'+Math.round(p[v]*1e6)
  if(!vertices.has(key))vertices.set(key,{point:p,id:vertices.size})
  return vertices.get(key)
 }
 function triangle(f){
  if(busy)return true
  const k=9*f,a=distance(k),b=distance(k+3),c=distance(k+6)
  if(Math.min(a,b,c)>=0||Math.max(a,b,c)<0)return false
  let start,end
  function intersect(i,j,x,y){
   if(x<0&&y>=0)end=hit(i,j,x,y)
   if(y<0&&x>=0)start=hit(j,i,y,x)
  }
  intersect(k,k+3,a,b);intersect(k+3,k+6,b,c);intersect(k+6,k,c,a)
  if(!start||!end||start===end)return false
  // Tangential edges with two incident retained triangles cancel.
  if(edges.delete(end.id+'_'+start.id))return false
  const key=start.id+'_'+end.id
  if(edges.has(key))duplicate=true
  edges.set(key,[start,end])
  busy=edges.size>limit
  return busy
 }
 if(visit)visit(triangle)
 else for(let f=0;f<points.length/9;f++)if(triangle(f))break
 if(busy)return {axis,level,reverse,busy:true,closed:false,lines:new Float32Array(),area:null,length:null,contours:null}
 const lines=new Float32Array(6*edges.size)
 let offset=0,closed=!duplicate,length=0,signed=0,contours=0,origin
 const incoming=new Set()
 for(const [a,b] of edges.values()){
  if(outgoing.has(a.id)||incoming.has(b.id))closed=false
  outgoing.set(a.id,b.id);incoming.add(b.id)
  const p=a.point,q=b.point
  origin??=p
  lines.set(p,offset);lines.set(q,offset+3);offset+=6
  length+=Math.hypot(p[u]-q[u],p[v]-q[v])
  signed+=(p[u]-origin[u])*(q[v]-origin[v])-(p[v]-origin[v])*(q[u]-origin[u])
 }
 if(closed)for(const first of outgoing.keys()){
  let current=first,count=0
  while(outgoing.has(current)){
   const next=outgoing.get(current)
   outgoing.delete(current)
   current=next
   count++
  }
  if(current!==first||count<3){closed=false;break}
  contours++
 }
 const area=.5*sign*signed
 if(edges.size&&area<=0)closed=false
 return {axis,level,reverse,lines,length,closed,contours:closed?contours:null,area:closed?area:null}
}

// Even–odd hatching of the actual contour segments. Voids stay unfilled.
// Bound the number of stripes for large plates and heavily zoomed views.
export function sectionHatches({axis,level,lines,closed},pitch=1){
 if(!lines?.length||!closed||!Number.isFinite(pitch)||pitch<=0)return new Float32Array()
 const u=(axis+1)%3,v=(axis+2)%3
 let min=Infinity,max=-Infinity
 for(let i=0;i<lines.length;i+=3){
  const t=lines[i+u]-lines[i+v]
  min=Math.min(min,t);max=Math.max(max,t)
 }
 const step=Math.max(Math.SQRT2*pitch,(max-min)/220)
 if(!step||max===min)return new Float32Array()
 const stripes=new Map()
 let hits=0
 for(let i=0;i<lines.length;i+=6){
  const x=lines[i+u],y=lines[i+v],X=lines[i+3+u],Y=lines[i+3+v]
  const a=x-y,b=X-Y,low=Math.min(a,b),high=Math.max(a,b)
  if(Math.abs(high-low)<1e-9)continue
  for(let k=Math.ceil(low/step);k*step<high;k++){
   if(++hits>150000)return new Float32Array()
   const point=x+(X-x)*(k*step-a)/(b-a)
   if(!stripes.has(k))stripes.set(k,[])
   stripes.get(k).push(point)
  }
 }
 const out=[]
 for(const [k,values] of stripes){
  if(values.length%2)continue
  values.sort((a,b)=>a-b)
  for(const x of values){
   const p=[]
   p[axis]=level;p[u]=x;p[v]=x-k*step
   out.push(p[0],p[1],p[2])
  }
 }
 return new Float32Array(out)
}
