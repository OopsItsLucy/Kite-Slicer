import {backend,create} from './solid.mjs'
import {precisionIndex,boundaryLoops} from './precision-index.mjs'
import {sub,add,dot,mul,cross,unit,triplet} from './precision-math.mjs'
import {latticeSettings} from './lattice-profile.mjs'

const tolerance=.001
export const latticeEpsilon=.006
export const latticeFacetLimit=320000
const near=(v,t)=>Math.abs(v)<t
const rootPoint=(source,index)=>triplet(source,3*index)
export function inFrame(frame,q){
 const r=sub(q,frame.origin)
 return [dot(frame.u,r),dot(frame.v,r),dot(frame.n,r)]
}
export function fromFrame(frame,x,y,z=0){
 const {origin,u,v,n}=frame
 return [0,1,2].map(i=>origin[i]+x*u[i]+y*v[i]+z*n[i])
}
export function frameMatrix({u,v,n,origin}){
 return [...u,0,...v,0,...n,0,...origin,1]
}
function inverseMatrix({u,v,n,origin}){
 return [u[0],v[0],n[0],0,u[1],v[1],n[1],0,u[2],v[2],n[2],0,
  -dot(u,origin),-dot(v,origin),-dot(n,origin),1]
}
function surface(points,index,face){
 let area=0,axis=[0,0,0]
 for(let j=index.first[face];j>=0;j=index.next[j]){
  area+=index.area[j]
  axis=add(axis,mul(triplet(index.normals,j),index.area[j]))
 }
 if(area<22)return null
 const normal=unit(axis)
 const standing=near(normal[2],3e-5)
 if(!standing&&Math.hypot(normal[0],normal[1])>=3e-5)return null
 const n=standing?unit([normal[0],normal[1],0]):[0,0,Math.sign(normal[2])]
 const u=unit(cross(standing?[0,0,1]:[0,1,0],n))
 const v=unit(cross(n,u))
 const seed=rootPoint(points,face)
 let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity
 let error=0
 for(let j=index.first[face];j>=0;j=index.next[j]){
  for(let k=3*j;k<3*j+3;k++){
   const r=sub(triplet(points,k),seed),a=dot(r,u),b=dot(r,v)
   error=Math.max(error,Math.abs(dot(r,n)))
   x=Math.min(x,a);y=Math.min(y,b);X=Math.max(X,a);Y=Math.max(Y,b)
  }
 }
 if(error>tolerance||Math.min(X-x,Y-y)<3.8)return null
 const edges=[]
 for(let e=index.boundary[face];e>=0;e=index.after[e])edges.push(e)
 const rings=boundaryLoops(points,index,edges)
 if(!rings?.length)return null
 const origin=add(seed,add(mul(u,(x+X)*.5),mul(v,(y+Y)*.5)))
 return {id:face,n,u,v,standing,area,w:X-x,h:Y-y,origin,error,loops:rings.map(r=>r.points)}
}
function mayPair(front,back,min){
 if(front===back||front.standing!==back.standing||dot(front.n,back.n)>-.99999999)return false
 const offset=sub(front.origin,back.origin)
 const t=dot(offset,front.n)
 if(!(t>=min-.0001&&t<=240))return false
 return Math.abs(dot(front.u,offset))<.5*(front.w+back.w)-3.5&&
  Math.abs(dot(front.v,offset))<.5*(front.h+back.h)-3.5
}

export function singleSolid(obj,keep){
 if(obj.status()!=='NoError'||obj.isEmpty()||!(obj.volume()>.01))
  throw Error('Kein eindeutiges geschlossenes Volumen. Modell auf Netzfehler prüfen.')
 const solids=obj.decompose().map(keep)
 if(solids.length!==1)
  throw Error('Für den Leichtbau einen einzelnen zusammenhängenden Körper wählen.')
}

export async function latticeSource(input,values={}){
 const settings=latticeSettings(values)
 if(!(input instanceof Float32Array)||!input.length||input.length%9||input.length>9*latticeFacetLimit)
  throw Error('Ein Dreiecksnetz mit höchstens 320.000 Flächen auswählen.')
 let points=input
 let index=precisionIndex(points,{planeTolerance:tolerance})
 const reversed=index.volume<0
 if(reversed){
  points=points.slice()
  for(let j=0;j<points.length;j+=9)for(let k=j;k<j+3;k++)[points[k],points[k+3]]=[points[k+3],points[k]]
  index=precisionIndex(points,{planeTolerance:tolerance})
 }
 if(index.broken||index.open||index.nonmanifold||index.reverse||index.volume<=.01)
  throw Error('Der Leichtbau braucht ein geschlossenes, durchgängig orientiertes Netz. Zuerst Netz reparieren.')
 const m=await backend()
 const refs=[],keep=r=>{refs.push(r);return r}
 try{
  const body=keep(create(m,points))
  singleSolid(body,keep)
  if(Math.abs(body.volume()-index.volume)>Math.max(.005,index.volume*.000002))
   throw Error('Quellvolumen uneindeutig. Netz reparieren und erneut öffnen.')
 }finally{for(const r of refs.reverse())r.delete()}
 const all=[]
 for(let i=0;i<index.n;i++)if(index.plane[i]===i){
  const s=surface(points,index,i)
  if(s)all.push(s)
 }
 if(all.length>2500)throw Error('Zu viele ebene Flächen. Einen kleineren Einzelkörper auswählen.')
 const min=({standing})=>standing?Math.max(.7,settings.line*2.35):Math.max(.65,settings.layer*3)
 const faces=all.filter(a=>all.some(b=>mayPair(a,b,min(a))))
 const rank=f=>f.area*(1+.055*(f.n[2]-.9*f.n[1]+.3*f.n[0]))
 faces.sort((a,b)=>rank(b)-rank(a)||a.id-b.id)
 if(!faces.length)throw Error('Keine zwei geeigneten Flächen gefunden. Eine Platte flach hinlegen oder eine ebene Wand genau senkrecht ausrichten.')
 return {points,reversed,settings,plane:index.plane,faces,volume:index.volume,bounds:index.b}
}
export function latticeSurfaces(source){
 const faces=source.faces.map(({id,n,area,standing,w,h})=>({id,n,area,standing,w,h}))
 return {faces,plane:source.plane,reversed:source.reversed,volume:source.volume}
}
function ringsIn(s,frame){
 return s.loops.map(loop=>loop.map(q=>inFrame(frame,q).slice(0,2)))
}
function crossSection(m,keep,face,frame){
 const section=keep(m.CrossSection.nonZero(ringsIn(face,frame)))
 if(Math.abs(section.area()-face.area)>Math.max(.005,face.area*.00001))
  throw Error('Die Umrisse der Fläche sind nicht eindeutig. Eine andere Fläche anklicken.')
 return section
}
function pairOptions(source,front,m,keep,frontMask){
 const list=[]
 const min=front.standing?Math.max(.7,source.settings.line*2.35):Math.max(.65,source.settings.layer*3)
 for(const face of source.faces)if(mayPair(front,face,min)){
  const depth=dot(sub(front.origin,face.origin),front.n)
  if(face.loops.some(loop=>loop.some(q=>Math.abs(dot(sub(front.origin,q),front.n)-depth)>tolerance)))continue
  const back=crossSection(m,keep,face,front)
  const common=keep(frontMask.intersect(back))
  const area=common.area()
  if(area>=18)list.push({id:face.id,depth,area,back,common})
 }
 return list.sort((a,b)=>b.area-a.area||a.depth-b.depth||a.id-b.id)
}

// Work in a right-handed local frame. Z = 0 on the selected face and
// Z = -depth on the opposite face. No vertex samples or raster masks are
// used to rule out internal voids, countersinks or rear-side protrusions.
export async function latticeField(source,frontId=source.faces[0].id,backId=null){
 const front=source.faces.find(s=>s.id===frontId)
 if(!front)throw Error('Eine ebene Fläche mit gegenüberliegender paralleler Rückseite wählen.')
 const m=await backend()
 const refs=[],keep=r=>{refs.push(r);return r}
 try{
  const mask=crossSection(m,keep,front,front)
  const pairs=pairOptions(source,front,m,keep,mask)
  const pair=backId==null?pairs[0]:pairs.find(p=>p.id===backId)
  if(!pair)throw Error('Die Rückseite hat keine genügend große gemeinsame Fläche. Eine andere Wand wählen.')
  const {depth,common,back}=pair
  const {id,u,v,n,origin,w,h,standing}=front
  const frame={id,u,v,n,origin,w,h,standing,depth,back:pair.id}
  const body=keep(keep(create(m,source.points)).transform(inverseMatrix(frame)))
  const eps=latticeEpsilon
  const slab=keep(keep(common.extrude(depth-2*eps)).translate([0,0,-depth+eps]))
  const hidden=keep(keep(slab.subtract(body)).project())
  const near=keep(keep(body.trimByPlane([0,0,1],eps)).project())
  const far=keep(keep(body.trimByPlane([0,0,-1],depth+eps)).project())
  const free=keep(keep(keep(common.subtract(hidden)).subtract(near)).subtract(far))
  const lost=keep(mask.subtract(free))
  if(free.area()<16)throw Error('Zwischen diesen Flächen bleibt kein zusammenhängendes Vollmaterial. Eine andere Wand wählen.')
  return {frame,settings:source.settings,
   choices:pairs.map(({id,depth,area})=>({id,depth,area})),
   front:mask.toPolygons(),back:back.toPolygons(),hidden:hidden.toPolygons(),
   free:free.toPolygons(),lost:lost.toPolygons(),area:mask.area(),available:free.area(),
   common:common.area(),voidArea:hidden.area(),blocked:lost.area()}
 }finally{for(const r of refs.reverse())r.delete()}
}
