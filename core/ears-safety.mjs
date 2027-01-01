import {bedCheck,within,corners} from './bed.mjs'

export function pointDistance(x,y,ax,ay,bx,by){
 const u=bx-ax,v=by-ay,d=u*u+v*v
 const f=d?Math.max(0,Math.min(1,((x-ax)*u+(y-ay)*v)/d)):0
 return Math.hypot(x-ax-f*u,y-ay-f*v)
}
export function lineDistance(ax,ay,bx,by,cx,cy,dx,dy){
 const u=bx-ax,v=by-ay,w=dx-cx,h=dy-cy,det=u*h-v*w
 if(Math.abs(det)>1e-12){
  const px=cx-ax,py=cy-ay,s=(px*h-py*w)/det,t=(px*v-py*u)/det
  if(s>=0&&s<=1&&t>=0&&t<=1)return 0
 }
 return Math.min(pointDistance(ax,ay,cx,cy,dx,dy),pointDistance(bx,by,cx,cy,dx,dy),
  pointDistance(cx,cy,ax,ay,bx,by),pointDistance(dx,dy,ax,ay,bx,by))
}
export function earCollision(s,x,y,X,Y,margin=0){
 if(pointDistance(s.cx,s.cy,x,y,X,Y)<s.r+margin)return true
 return s.kind==='tab'&&lineDistance(s.x,s.y,s.cx,s.cy,x,y,X,Y)<s.neck*.5+margin
}
export function mutualCollision(a,b,gap=0){
 const dist=Math.hypot(a.cx-b.cx,a.cy-b.cy)
 if(dist<a.r+b.r+gap)return true
 if(a.kind==='tab'&&pointDistance(b.cx,b.cy,a.x,a.y,a.cx,a.cy)<b.r+a.neck*.5+gap)return true
 if(b.kind==='tab'&&pointDistance(a.cx,a.cy,b.x,b.y,b.cx,b.cy)<a.r+b.neck*.5+gap)return true
 return a.kind==='tab'&&b.kind==='tab'&&lineDistance(a.x,a.y,a.cx,a.cy,b.x,b.y,b.cx,b.cy)<(a.neck+b.neck)*.5+gap
}
export function crossesBorder(s,poly,margin){
 for(let i=0,j=poly.length-1;i<poly.length;j=i++)
  if(earCollision(s,...poly[j],...poly[i],margin))return true
 return false
}
export function earOnBed(s,machine,tools,margin,tower=null){
 const check=bedCheck(machine,tools)
 if(check.point(s.cx,s.cy)||check.point(s.x,s.y)||crossesBorder(s,machine.rectangle?corners(machine):machine.area,margin))
  throw Error('Das Haftohr reicht über den nutzbaren Bettrand. Weiter innen setzen oder verkleinern.')
 for(const z of check.zones){
  if(crossesBorder(s,z.poly,margin)||within(s.cx,s.cy,z.poly))throw Error('Das Haftohr berührt einen Sperrbereich.')
 }
 if(tower){
  const box=corners(tower)
  if(crossesBorder(s,box,margin)||within(s.cx,s.cy,box))throw Error('Für den Spülturm mehr Abstand lassen.')
 }
}

// Recheck the contact directly on the mesh going to the native writer.
// This lightweight half-open slice is independent of the study's WASM heap.
export function sectionSegments(positions,z){
 const result=[]
 for(let i=0;i<positions.length;i+=9){
  const below=positions[i+2]<z
  if((positions[i+5]<z)===below&&(positions[i+8]<z)===below)continue
  let a,b
  for(let k=i;k<i+9;k+=3){
   const j=k===i+6?i:k+3
   const h=positions[k+2],H=positions[j+2]
   if((h<z)===(H<z))continue
   const t=(z-h)/(H-h)
   const x=positions[k]+(positions[j]-positions[k])*t
   const y=positions[k+1]+(positions[j+1]-positions[k+1])*t
   if(a==null){a=x;b=y}
   else if(Math.abs(x-a)+Math.abs(y-b)>1e-9)result.push([a,b,x,y])
  }
 }
 return result
}
function inside(x,y,segments){
 let parity=false
 for(const [a,b,c,d] of segments)
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)parity=!parity
 return parity
}
export function atRim(p,section,line){
 const step=Math.min(.08,line*.16)
 const x=p.nx*step,y=p.ny*step
 const material=(x,y)=>section.some(edges=>inside(x,y,edges))
 return section.some(edges=>edges.some(seg=>pointDistance(p.x,p.y,...seg)<.009))&&
  material(p.x-x,p.y-y)&&!material(p.x+x,p.y+y)
}
