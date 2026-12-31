// Local frame and spatially indexed intersections for applying a 2D design.
// Distances use the model's world units (mm). The cylindrical coordinate uses
// arc length and casts a radial ray, also for faceted polygonal cylinders.
import {extent} from './inspect.mjs'
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const minus=(a,b)=>a.map((v,i)=>v-b[i])
const unit=a=>{
 const len=Math.hypot(...a)
 if(!(len>1e-8))throw Error('Bitte eine andere Fläche wählen.')
 return a.map(x=>x/len)
}
const vector=v=>v?.length===3&&v.every(Number.isFinite)
export function basis(origin,normal){
 if(!vector(normal)||!vector(origin))throw Error('Keine Bezugsfläche verfügbar.')
 const n=unit(normal)
 const u=unit(Math.abs(n[2])<.94?cross([0,0,1],n):cross([0,1,0],n))
 const v=unit(cross(n,u))
 return {origin:[...origin],u,v,n}
}
const directions={top:[0,0,1],bottom:[0,0,-1],front:[0,-1,0],back:[0,1,0],left:[-1,0,0],right:[1,0,0]}
export function localFrame(p,face='top',hit){
 if(face==='picked')return basis(hit?.point,hit?.normal)
 if(!Object.hasOwn(directions,face))throw Error('Bitte eine Fläche wählen.')
 const b=extent(p),f=basis([b.x,b.y,b.z],directions[face])
 const ray=heightField(p,f,{x0:-.01,x1:.01,y0:-.01,y1:.01})
 const h=ray(0,0,false)
 if(!Number.isFinite(h))throw Error('In der Mitte gibt es keine Fläche. Am Modell einen Punkt wählen.')
 f.origin=f.origin.map((x,i)=>x+f.n[i]*h)
 return f
}
export function aroundZ(p,f,value=0){
 const b=extent(p)
 if(Math.abs(f.n[2])>.44)throw Error('Für den Runddruck eine senkrechte Außenseite wählen.')
 const inferred=[f.origin[0]-b.x,f.origin[1]-b.y,0]
 const radius=value>0?value:Math.hypot(...inferred)
 if(!(radius>=1&&radius<=2000))throw Error('Zylinderradius prüfen.')
 const axis=value>0?[f.n[0],f.n[1],0]:inferred
 return {...basis(f.origin,axis),radius}
}
const inside=(s,t)=>s>=-2e-6&&t>=-2e-6&&s+t<=1.000002
export function heightField(p,f,box){
 const {origin,u,v,n,radius:R}=f
 const x0=box.x0-.002,y0=box.y0-.002,x1=box.x1+.002,y1=box.y1+.002
 if(R&&(Math.max(Math.abs(x0),Math.abs(x1))>R*(Math.PI-.04)))throw Error('Das Motiv verdeckt die Rückseite. Breite, Versatz oder Radius prüfen.')
 const w=x1-x0,h=y1-y0
 const nx=Math.min(128,Math.max(1,Math.ceil(w/2))),ny=Math.min(128,Math.max(1,Math.ceil(h/2)))
 const ix=x=>Math.min(nx-1,Math.max(0,Math.floor((x-x0)/w*nx)))
 const iy=y=>Math.min(ny-1,Math.max(0,Math.floor((y-y0)/h*ny)))
 const bins=Array.from({length:nx*ny},()=>[])
 let entries=0
 const project=i=>{
  const x=p[i]-origin[0],y=p[i+1]-origin[1],z=p[i+2]-origin[2]
  return [x*u[0]+y*u[1]+z*u[2],x*v[0]+y*v[1]+z*v[2],x*n[0]+y*n[1]+z*n[2]]
 }
 const coord=a=>R?Math.atan2(a[0],a[2]+R)*R:a[0]
 for(let i=0;i<p.length;i+=9){
  const A=project(i),B=project(i+3),C=project(i+6)
  const low=Math.min(A[1],B[1],C[1]),high=Math.max(A[1],B[1],C[1])
  if(high<y0||low>y1)continue
  const xa=coord(A),xb=coord(B),xc=coord(C)
  let left=Math.min(xa,xb,xc),right=Math.max(xa,xb,xc)
  if(R&&right-left>Math.PI*R){left=x0;right=x1}
  if(left>x1||right<x0)continue
  const a=minus(B,A),b=minus(C,A),normal=cross(a,b)
  const aa=dot(a,a),ab=dot(a,b),bb=dot(b,b),den=dot(normal,normal)
  if(den<1e-18||!R&&normal[2]<=1e-10)continue
  const tri={A,a,b,normal,aa,ab,bb,den,k:dot(normal,A)+(R?R*normal[2]:0)}
  for(let y=iy(low),last=iy(high);y<=last;y++)for(let x=ix(left),max=ix(right);x<=max;x++){
   if(++entries>9000000)throw Error('Oberfläche zu komplex. Ausschnitt verkleinern oder Netz vereinfachen.')
   bins[x+nx*y].push(tri)
  }
 }
 return (x,y,closest=true)=>{
  const s=R?Math.sin(x/R):0,c=R?Math.cos(x/R):1
  let best=null
  for(const t of bins[ix(x)+nx*iy(y)]){
   const {A,a,b,normal,aa,ab,bb,den,k}=t
   const divisor=normal[0]*s+normal[2]*c
   if(divisor<1e-10)continue
   const z=(k-y*normal[1]-(R?0:x*normal[0]))/divisor
   if(R&&z<=0)continue
   const dx=(R?z*s:x)-A[0],dy=y-A[1],dz=(R?z*c-R:z)-A[2]
   const da=dx*a[0]+dy*a[1]+dz*a[2],db=dx*b[0]+dy*b[1]+dz*b[2]
   if(!inside((da*bb-db*ab)/den,(db*aa-da*ab)/den))continue
   const level=R?z-R:z
   if(best==null||(closest?Math.abs(level)<Math.abs(best):level>best))best=level
  }
  return best
 }
}
export function warpSurface(keep,solid,points,frame,box,shape,accuracy=.75){
 const {origin,u,v,n,radius:R}=frame
 const follow=shape!=='flat'
 const cast=follow?heightField(points,frame,box):null
 let low=Infinity,high=-Infinity,missing=0,dense=solid
 if(follow){
  if(!(accuracy>=.15&&accuracy<=4))throw Error('Auflösung der Projektion prüfen.')
  const burden=Math.max((box.x1-box.x0)*(box.y1-box.y0),1)/(accuracy*accuracy)
  if(burden>145000)throw Error('Ausschnitt zu groß für diese Auflösung. Projektion vergröbern.')
  if(solid.numTri()>280000)throw Error('Motiv vor dem Anlegen vereinfachen.')
  dense=keep(solid.refineToLength(accuracy))
  if(dense.numTri()>1200000)throw Error('Motiv zum Anlegen zu komplex. Auflösung ändern.')
 }
 const result=keep(dense.warpBatch((data,count)=>{
  for(let i=0;i<count*3;i+=3){
   const x=data[i],y=data[i+1]
   const level=cast?cast(x,y):0
   if(level==null){missing++;continue}
   low=Math.min(low,level);high=Math.max(high,level)
   const z=level+data[i+2]
   const dx=R?(R+z)*Math.sin(x/R):x
   const dz=R?(R+z)*Math.cos(x/R)-R:z
   for(let j=0;j<3;j++)data[i+j]=origin[j]+u[j]*dx+v[j]*y+n[j]*dz
  }
 }))
 if(missing)throw Error('Das Motiv ragt über die Oberfläche hinaus. Breite verkleinern oder Position ändern.')
 if(result.status()!=='NoError'||result.isEmpty())throw Error('Motiv konnte nicht geschlossen auf die Fläche gelegt werden.')
 return {result,low,high}
}
