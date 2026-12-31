import {findCylinders,fitCircularRim} from './precision-cylinders.mjs'
import {boundaryLoops,nextEdge,previousEdge,precisionIndex} from './precision-index.mjs'
import {along,bounded,canonical,distance,dot,midpoint,mul,norm,norm2,projectPlane,sub,triplet,unit} from './precision-math.mjs'

// Enrich the reusable mesh index with certified circular features. Do this
// once per model. The same arrays serve both the hover and confirmation paths.
export function precisionFeatures(points,options={}){
 const index=precisionIndex(points,options)
 const {n,normals,first,boundary,after,twin,tolerance}=index
 const minSegments=options.minSegments??12
 const cylinders=findCylinders(points,{...options,index,minSegments})
 const cylinderAt=new Int32Array(n).fill(-1)
 const circleAt=new Int32Array(n*3).fill(-1),circles=[]
 function register(info,edges){
  const k=circles.length
  circles.push(info)
  for(const e of edges){
   circleAt[e]=k
   if(twin[e]>=0)circleAt[twin[e]]=k
  }
  return k
 }
 for(const [id,c] of cylinders.entries()){
  for(const face of c.faces)cylinderAt[face]=id
  for(const [end,ring] of c.rings.entries()){
   if(!ring.perpendicular)continue
   const {radius,maxError,rms,minRadius,maxRadius,inner}=c
   const {center,normal,segments,edges}=ring
   ring.circle=register({radius,maxError,rms,minRadius,maxRadius,segments,inner,center,normal,
    face:Math.floor(edges[0]/3),cylinder:id,end},edges)
  }
 }
 for(let root=0;root<n;root++){
  if(first[root]<0||boundary[root]<0)continue
  let eligible=0
  for(let e=boundary[root];e>=0;e=after[e])if(circleAt[e]<0)eligible++
  if(eligible<minSegments)continue
  const edges=[]
  for(let e=boundary[root];e>=0;e=after[e])edges.push(e)
  const loops=boundaryLoops(points,index,edges)
  if(!loops)continue
  const normal=triplet(normals,root)
  for(const loop of loops){
   if(loop.edges.length<minSegments||loop.edges.some(e=>circleAt[e]>=0))continue
   const fit=fitCircularRim(loop.points,normal,{minSegments,tolerance:options.tolerance,precision:tolerance})
   if(!fit)continue
   const {radius,maxError,rms,minRadius,maxRadius,segments,center}=fit
   register({radius,maxError,rms,minRadius,maxRadius,segments,center,normal:unit(normal),
    face:root,cylinder:-1,end:-1},loop.edges)
  }
 }
 return {...index,circles,cylinders,cylinderAt,circleAt}
}

// A large laser-cut panel can have thousands of triangles on the same
// plane. Cache the last few queries while a pointer travels across it.
const planesByIndex=new WeakMap()
export function faceInfo(points,index,face){
 const root=index.plane[face]
 if(!(root>=0))return null
 let cache=planesByIndex.get(index)
 if(cache?.has(root))return cache.get(root)
 if(!cache){cache=new Map();planesByIndex.set(index,cache)}
 const sum=[0,0,0]
 let area=0,count=0,error=0
 const origin=triplet(points,root*3),normal=unit(triplet(index.normals,root))
 for(let i=index.first[root];i>=0;i=index.next[i]){
  const weight=index.area[i]
  for(let j=9*i;j<9*i+9;j+=3){
   const x=points[j],y=points[j+1],z=points[j+2]
   sum[0]+=weight*x;sum[1]+=weight*y;sum[2]+=weight*z
   error=Math.max(error,Math.abs((x-origin[0])*normal[0]+(y-origin[1])*normal[1]+(z-origin[2])*normal[2]))
  }
  count++;area+=weight
 }
 const info={root,area,count,normal,error,center:projectPlane(mul(sum,1/(3*area)),origin,normal)}
 if(cache.size>=80)cache.delete(cache.keys().next().value)
 cache.set(root,info)
 return info
}

function adjacentBoundary(index,e,forward){
 const root=index.plane[(e/3)|0]
 const step=forward?nextEdge:previousEdge
 let q=step(e)
 for(let n=0;n<index.n;n++){
  const t=index.twin[q]
  if(t<0||index.plane[(t/3)|0]!==root)return q
  q=step(t)
 }
 return -1
}

export function fullEdge(points,index,e){
 const base=triplet(points,e),end=triplet(points,nextEdge(e))
 const direction=unit(sub(end,base))
 function follow(forward){
  let current=e
  for(let i=0;i<index.n*3;i++){
   const k=adjacentBoundary(index,current,forward)
   if(k===e||k<0)break
   const p=triplet(points,k),q=triplet(points,nextEdge(k)),segment=sub(q,p)
   if(dot(segment,direction)<norm(segment)*.999999)break
   const d=sub(forward?q:p,base)
   if(norm2(d)-dot(d,direction)**2>(index.tolerance*2)**2)break
   current=k
  }
  return triplet(points,forward?nextEdge(current):current)
 }
 let a=follow(false),b=follow(true)
 const axis=canonical(sub(b,a))
 if(dot(sub(b,a),axis)<0)[a,b]=[b,a]
 return {a,b,center:midpoint(a,b),length:distance(a,b),direction:axis}
}

function edgePick(part,face,point){
 const {points,index}=part
 const root=index.plane[face]
 let edge=-1,corner=-1,edge2=Infinity,corner2=Infinity
 for(let e=index.boundary[root];e>=0;e=index.after[e]){
  const i=3*e,j=3*nextEdge(e)
  const dx=points[j]-points[i],dy=points[j+1]-points[i+1],dz=points[j+2]-points[i+2]
  const x=point[0]-points[i],y=point[1]-points[i+1],z=point[2]-points[i+2]
  const d=x*x+y*y+z*z
  if(d<corner2){corner=e;corner2=d}
  const dd=dx*dx+dy*dy+dz*dz
  if(!dd)continue
  const t=bounded((x*dx+y*dy+z*dz)/dd,0,1)
  const r=(x-dx*t)**2+(y-dy*t)**2+(z-dz*t)**2
  if(r<edge2){edge=e;edge2=r}
 }
 return {edge,corner,edge2,corner2}
}

export function cylinderFeature(part,k,end=-1){
 const c=part.index.cylinders[k]
 if(!c)return null
 if(end!==-1){
  const rim=c.rings[end]
  return rim?.circle==null?null:circleFeature(part,rim.circle)
 }
 const {axis,center,start,end:finish,length,radius,segments,maxError,rms,minRadius,maxRadius,inner,perpendicularEnds}=c
 return {id:part.id,kind:'axis',cylinder:k,face:c.faces[0],point:center,center,direction:axis,a:start,b:finish,
  length,radius,minRadius,maxRadius,segments,maxError,rms,inner,perpendicularEnds}
}

export function circleFeature(part,k){
 const c=part.index.circles[k]
 if(!c)return null
 const length=c.cylinder>=0?part.index.cylinders[c.cylinder].length:null
 return {id:part.id,kind:'circle',circle:k,...c,point:c.center,direction:c.normal,length}
}

function bestCircle(part,face,point){
 const {circleAt,circles,cylinderAt,cylinders,plane,boundary,after}=part.index
 const ids=new Set(),wall=cylinderAt[face]
 if(wall>=0)for(const ring of cylinders[wall].rings)if(ring.circle!=null)ids.add(ring.circle)
 for(let e=boundary[plane[face]];e>=0;e=after[e])if(circleAt[e]>=0)ids.add(circleAt[e])
 let best=Infinity,selected=-1
 for(const i of ids){
  const c=circles[i],d=sub(point,c.center)
  const h=dot(d,c.normal),r=Math.sqrt(Math.max(0,norm2(d)-h*h))
  const error=Math.hypot(r-c.radius,h)
  if(error<best){best=error;selected=i}
 }
 return selected<0?null:{id:selected,distance:best,cylinder:circles[selected].cylinder}
}

export function snapFeature(part,{face,point},mode='auto',radius=.5){
 const {id,index,points}=part
 if(!(index.plane[face]>=0))return null
 const basic={id,face,point}
 if(mode==='point')return {...basic,kind:'point',normal:unit(triplet(index.normals,face))}
 const auto=mode==='auto'
 if(auto||mode==='circle'||mode==='axis'){
  const rim=bestCircle(part,face,point)
  if(mode==='circle')return rim?circleFeature(part,rim.id):null
  if(auto&&rim&&rim.distance<=radius)return circleFeature(part,rim.id)
  const wall=index.cylinderAt[face]
  if(wall>=0)return cylinderFeature(part,wall)
  if(mode==='axis')return rim&&rim.cylinder>=0?cylinderFeature(part,rim.cylinder):null
 }
 if(auto||['vertex','edge','mid'].includes(mode)){
  const {edge,corner,corner2,edge2}=edgePick(part,face,point)
  if(corner>=0&&(mode==='vertex'||auto&&corner2<=radius*radius)){
   return {...basic,kind:'vertex',point:triplet(points,corner),vertex:index.idx[corner]}
  }
  if(edge>=0&&(mode==='edge'||mode==='mid'||auto&&edge2<=radius*radius)){
   const line=fullEdge(points,index,edge)
   if(mode==='mid'||auto&&distance(point,line.center)<=radius){
    return {...basic,...line,kind:'mid',edge,point:line.center}
   }
   const t=bounded(dot(sub(point,line.a),line.direction),0,line.length)
   return {...basic,...line,kind:'edge',edge,point:along(line.a,line.direction,t)}
  }
  if(!auto)return null
 }
 if(!auto&&mode!=='face'&&mode!=='center')return null
 const info=faceInfo(points,index,face)
 if(mode==='center')return {...basic,...info,kind:'face',point:info.center,centroid:true}
 return {...basic,...info,kind:'face',point:projectPlane(point,info.center,info.normal)}
}
