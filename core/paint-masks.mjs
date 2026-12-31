// Surface samplers work on world-space triangles, independent of the renderer.
// Non-negative values are native 3MF annotations. KEEP preserves old detail.
import { annotate, children, maskTree, vertexTriplet } from './annotations.mjs'
export const KEEP=-1, SPLIT=-2
const dist2=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const unit=t=>Math.max(0,Math.min(1,t))
function centroid([a,b,c]){return a.map((x,i)=>(x+b[i]+c[i])/3)}
function small([a,b,c],r){return Math.max(dist2(a,b),dist2(a,c),dist2(c,b))<=r*r}

export function paintTree(vertices,tree,sampler,resolution=.2){
 if(!(resolution>0&&Number.isFinite(resolution)))throw Error('Auflösung der Bemalung prüfen.')
 let visits=0
 function paint(v,node,depth){
  if(node===sampler.target)return node
  const leaf=typeof node==='number'
  if(sampler.protect&&leaf&&node!==0)return node
  if(++visits>700000)throw Error('Eine Fläche ist zu fein unterteilt. Gröbere Auflösung oder breitere Streifen wählen.')
  const action=sampler.classify(v)
  if(action===KEEP)return node
  if(action!==SPLIT&&(!sampler.protect||leaf))return action
  if(leaf&&(depth>=16||(sampler.small||small)(v,resolution))){
   const val=sampler.finish?sampler.finish(v):sampler.sample(centroid(v))
   return val===KEEP?node:val
  }
  const [splits,side]=leaf?sampler.divide?.(v)||[3,0]:[node.splits,node.side]
  const parts=children(v,splits,side).map((child,i)=>paint(child,leaf?node:node.parts[i],depth+1))
  if(parts.every(t=>t===parts[0]))return parts[0]
  if(!leaf&&parts.every((t,i)=>t===node.parts[i]))return node
  return {parts,splits,side}
 }
 return paint(vertices,tree,0)
}
export function paintFace(paint,kind,points,face,value,sampler=null,resolution=.2){
 const old=maskTree(paint,kind,face)
 if(!sampler&&old===value)return false
 const next=sampler?paintTree(vertexTriplet(points,face),old,sampler,resolution):value
 if(next===old)return false
 annotate(paint,kind,face,next)
 return true
}

function segmentDistance2(a,d,dd,p){
 const x=p[0]-a[0],y=p[1]-a[1],z=p[2]-a[2]
 const t=dd===0?0:unit((x*d[0]+y*d[1]+z*d[2])/dd)
 return (x-t*d[0])**2+(y-t*d[1])**2+(z-t*d[2])**2
}
function edgeDistance2(a,d,dd,b,c){
 const v=sub(c,b),r=sub(a,b),vv=dot(v,v),dv=dot(d,v),vr=dot(v,r),dr=dot(d,r)
 if(vv===0)return segmentDistance2(a,d,dd,b)
 const det=dd*vv-dv*dv
 let t=det>0?unit((dv*vr-dr*vv)/det):0,u=(dv*t+vr)/vv
 if(u<0){u=0;t=dd?unit(-dr/dd):0}
 else if(u>1){u=1;t=dd?unit((dv-dr)/dd):0}
 return (r[0]+t*d[0]-u*v[0])**2+(r[1]+t*d[1]-u*v[1])**2+(r[2]+t*d[2]-u*v[2])**2
}
// For an interior minimum, the segment either crosses the triangle plane
// or one of its endpoints projects inside. All other minima lie on an edge.
function touchesInterior(a,b,d,[p,q,r],rr){
 const u=sub(q,p),v=sub(r,p),s=sub(a,p),e=sub(b,p)
 const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
 const nn=dot(n,n),da=dot(n,s),db=dot(n,e)
 if(!nn)return false
 const t=da*db<0?da/(da-db):Math.abs(da)<Math.abs(db)?0:1
 if((da+(db-da)*t)**2>rr*nn)return false
 const w=[s[0]+t*d[0],s[1]+t*d[1],s[2]+t*d[2]]
 const wu=dot(w,u),wv=dot(w,v),uv=dot(u,v)
 const x=wu*dot(v,v)-wv*uv,y=wv*dot(u,u)-wu*uv
 return x>=0&&y>=0&&x+y<=nn
}
export function brushSampler(start,end,radius,value){
 const rr=radius*radius,d=sub(end,start),dd=dot(d,d)
 const min=start.map((x,i)=>Math.min(x,end[i])-radius)
 const max=start.map((x,i)=>Math.max(x,end[i])+radius)
 function inside(p){return segmentDistance2(start,d,dd,p)<=rr}
 return {
  target:value,
  sample:p=>inside(p)?value:KEEP,
  classify(v){
   for(let j=0;j<3;j++){
    if(Math.max(v[0][j],v[1][j],v[2][j])<min[j]||Math.min(v[0][j],v[1][j],v[2][j])>max[j])return KEEP
   }
   const hits=+inside(v[0]) + +inside(v[1]) + +inside(v[2])
   if(hits===3)return value
   if(hits>0||touchesInterior(start,end,d,v,rr))return SPLIT
   for(let j=0;j<3;j++)if(edgeDistance2(start,d,dd,v[j],v[(j+1)%3])<=rr)return SPLIT
   return KEEP
  }
 }
}

// All reflected copies are generated in build-plate coordinates. Reversing
// a normal component along with the stroke keeps front-face clipping correct.
export function mirroredStrokes(start,end,normal,center,axes=[]){
 const all=[{start,end,normal}]
 for(const axis of new Set(axes)){
  if(!Number.isInteger(axis)||axis<0||axis>2)throw Error('Spiegelachse prüfen.')
  const reflect=p=>p.map((x,i)=>i===axis?2*center[i]-x:x)
  for(const s of [...all])all.push({start:reflect(s.start),end:reflect(s.end),normal:s.normal.map((x,i)=>i===axis?-x:x)})
 }
 return all
}

export function bandLayout({lo,hi,pattern,repeat=1,reverse=false,fit=true}){
 if(!(Number.isFinite(lo)&&Number.isFinite(hi)&&hi-lo>=.01))throw Error('Anfang und Ende des Bereichs prüfen.')
 if(!Array.isArray(pattern)||!pattern.length||pattern.length>32||
 !Number.isInteger(repeat)||repeat<1||repeat*pattern.length>128)throw Error('Höchstens 32 Bänder im Muster und 128 Bänder insgesamt.')
 let length=0
 for(const {width,value} of pattern){
  if(!Number.isFinite(width)||width<=0||!Number.isInteger(value)||value<KEEP||value>32)throw Error('Bandbreiten und Markierungen prüfen.')
  length+=width
 }
 const scale=fit?(hi-lo)/(repeat*length):1
 const list=[]
 let offset=0
 for(let r=0;r<repeat;r++)for(let i=0;i<pattern.length;i++){
  const {width,value}=pattern[i],start=offset
  offset=Math.min(hi-lo,offset+width*scale)
  if(fit&&r===repeat-1&&i===pattern.length-1)offset=hi-lo
  if(offset-start<=1e-8)continue
  list.push({lo:reverse?hi-offset:lo+start,hi:reverse?hi-start:lo+offset,value})
 }
 if(reverse)list.reverse()
 return list
}

// Half-open intervals avoid gaps at shared borders. A horizontal face exactly
// at a boundary belongs to the band starting there. Non-horizontal triangles
// may include their boundary vertices without triggering extra subdivision.
export function bandSampler(intervals,axis=2){
 if(!intervals.length)throw Error('Kein Band im angegebenen Bereich.')
 const project=Array.isArray(axis)?p=>dot(p,axis):p=>p[axis]
 const list=[]
 for(const item of intervals){
  const last=list.at(-1)
  if(last&&item.value===last.value&&Math.abs(item.lo-last.hi)<1e-10)last.hi=item.hi
  else list.push({...item})
 }
 function firstAt(t){
  let lo=0,hi=list.length
  while(lo<hi){
   const mid=(lo+hi)>>1
   if(list[mid].hi<t)lo=mid+1
   else hi=mid
  }
  return lo
 }
 function valueAt(t){
  const k=firstAt(t)
  if(k===list.length||t<list[k].lo)return KEEP
  return list[k+1]?.lo===t?list[k+1].value:list[k].value
 }
 return {
  target:list.length===1?list[0].value:undefined,
  small(v,r){
   const a=project(v[0]),b=project(v[1]),c=project(v[2])
   return Math.max(a,b,c)-Math.min(a,b,c)<=r
  },
  // Two parallel vertices permit an exact line through the midpoints of
  // the other edges. This needs just three children and keeps lines straight.
  divide(v){
   const a=project(v[0]),b=project(v[1]),c=project(v[2])
   if(b===c)return [2,0]
   if(c===a)return [2,1]
   if(a===b)return [2,2]
   if(2*a===b+c)return [1,0]
   if(2*b===a+c)return [1,1]
   if(2*c===a+b)return [1,2]
   return [3,0]
  },
  finish(v){
   const a=project(v[0]),b=project(v[1]),c=project(v[2])
   return valueAt((Math.min(a,b,c)+Math.max(a,b,c))/2)
  },
  sample:p=>valueAt(project(p)),
  classify(v){
   const a=project(v[0]),b=project(v[1]),c=project(v[2])
   const low=Math.min(a,b,c),high=Math.max(a,b,c)
   if(low===high)return valueAt(low)
   let i=firstAt(low)
   if(list[i]?.hi===low)i++
   const band=list[i]
   if(!band||band.lo>=high)return KEEP
   return band.lo<=low&&band.hi>=high?band.value:SPLIT
  }
 }
}
