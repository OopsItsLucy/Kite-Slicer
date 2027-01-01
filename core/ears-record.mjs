// Optional model metadata. A small frame made of facet centroids preserves
// contacts through in-plane rotations, mirrors, translations and new IDs.
// Geometry, a successful slice and an editor session are never read from it.
import {extent} from './inspect.mjs'
import {cut,earSettings,normalizeEar,earLimit,earShape,inEar} from './ears-shape.mjs'

const shapeSize=b=>[b.w,b.d,b.h,b.minZ].map(cut)
const stale=()=>Error('Haftohren und Modell passen nicht mehr zusammen. In „Haftohren setzen“ auf einer Kopie neu prüfen oder entfernen.')

function centroid(p,i){
 const k=i*9
 return [(p[k]+p[k+3]+p[k+6])/3,(p[k+1]+p[k+4]+p[k+7])/3,(p[k+2]+p[k+5]+p[k+8])/3]
}
function makeFrame(p,b){
 const n=p.length/9
 const at=i=>centroid(p,i)
 function far(score){
  let j=0,best=-Infinity
  for(let i=0;i<n;i++){
   const s=score(...at(i))
   if(s>best){best=s;j=i}
  }
  return j
 }
 const [x,y]=at(0)
 const a=far((u,v)=>(u-x)**2+(v-y)**2)
 const [ax,ay]=at(a)
 const c=far((u,v)=>Math.abs((u-x)*(ay-y)-(v-y)*(ax-x)))
 const picks=new Set([0,a,c,n-1])
 for(let i=1;i<9;i++)picks.add(Math.floor(i*n/9))
 return [...picks].map(i=>{
  const [u,v,w]=at(i)
  return [i,cut(u-b.x),cut(v-b.y),cut(w)]
 })
}
function frameValid(rec){
 return Number.isSafeInteger(rec.count)&&rec.count>=4&&rec.count<=2000000&&
  Array.isArray(rec.frame)&&rec.frame.length>=3&&rec.frame.length<=12&&rec.frame.every(f=>
   Array.isArray(f)&&f.length===4&&Number.isSafeInteger(f[0])&&f[0]>=0&&f[0]<rec.count&&
   f.slice(1).every(x=>Number.isFinite(x)&&Math.abs(x)<100000))
}
function orient(positions,rec){
 if(positions.length!==rec.count*9)throw stale()
 const [a,b,c]=rec.frame.map(([i,x,y])=>[x,y])
 const [A,B,C]=rec.frame.slice(0,3).map(([i])=>centroid(positions,i))
 const unit=(p,q)=>{
  const x=q[0]-p[0],y=q[1]-p[1],l=Math.hypot(x,y)
  if(!(l>.01))throw stale()
  return [x/l,y/l]
 }
 const [u,v]=unit(a,b),[U,V]=unit(A,B)
 const mirror=Math.sign((u*(c[1]-a[1])-v*(c[0]-a[0]))*(U*(C[1]-A[1])-V*(C[0]-A[0])))
 if(!mirror)throw stale()
 function vector(x,y){
  const dot=x*u+y*v,normal=(y*u-x*v)*mirror
  return [dot*U-normal*V,dot*V+normal*U]
 }
 function position(x,y){
  const [dx,dy]=vector(x-a[0],y-a[1])
  return [A[0]+dx,A[1]+dy]
 }
 for(const [i,x,y,z] of rec.frame){
  const [X,Y,Z]=centroid(positions,i),[t,w]=position(x,y)
  if(!(Math.hypot(X-t,Y-w,Z-z)<.003))throw stale()
 }
 return rec.points.map(p=>{
  const [x,y]=position(p.x,p.y),[nx,ny]=vector(p.nx,p.ny)
  return {...p,x:cut(x),y:cut(y),nx:cut(nx),ny:cut(ny),turn:p.turn*mirror}
 })
}

export function restoreEars(raw){
 if(!raw||raw.v!==1||!['native','geometry'].includes(raw.type)||!frameValid(raw)||
    !Array.isArray(raw.size)||raw.size.length!==4||!raw.size.every((x,i)=>Number.isFinite(x)&&x<100000&&x>=(i===3?-.002:.00001))||
    !Array.isArray(raw.points)||raw.points.length<1||raw.points.length>earLimit||
    !['line','first','nozzle'].every(k=>Number.isFinite(raw.profile?.[k])))return null
 try{
  const {nozzle,line,first}=earSettings(raw.profile)
  const profile={nozzle,line,first}
  const points=raw.points.map(p=>normalizeEar(p,profile))
  if(new Set(points.map(p=>p.id)).size!==points.length)return null
  if(raw.type==='native'){
   if(points.some(p=>p.kind!=='ear'))return null
  }else if(points.length!==1||points[0].kind==='ear'||Math.abs(raw.size[2]-first)>.002||Math.abs(raw.size[3])>.002)return null
  return {v:1,type:raw.type,profile,size:raw.size.map(cut),count:raw.count,frame:raw.frame.map(f=>f.map(cut)),points}
 }catch{return null}
}

export function earFields(model){
 const ears=restoreEars(model?.ears)
 return ears?{ears}:{}
}

export function saveEars(positions,points,profile,type='native'){
 const b=extent(positions)
 const out=restoreEars({v:1,type,profile,size:shapeSize(b),frame:makeFrame(positions,b),count:positions.length/9,
  points:points.map(p=>({...p,x:p.x-b.x,y:p.y-b.y}))})
 if(!out)throw Error('Die Lage der Haftohren lässt sich nicht speichern.')
 return out
}

export function placedEars(positions,data){
 const rec=restoreEars(data)
 if(!rec||!positions?.length||positions.length%9)throw stale()
 const bounds=extent(positions)
 if(shapeSize(bounds).some((n,i)=>!Number.isFinite(n)||i>=2&&Math.abs(n-rec.size[i])>.002))throw stale()
 const points=orient(positions,rec)
 if(rec.type==='geometry'){
  // Do not mistake unrelated replacement meshes for removable tabs.
  const s=earShape(points[0])
  for(let i=0;i<positions.length;i+=3){
   if(!inEar(positions[i],positions[i+1],s,.012))throw stale()
   const z=positions[i+2]
   if(Math.min(Math.abs(z),Math.abs(z-rec.profile.first))>.002)throw stale()
  }
 }
 return {...rec,bounds,points}
}
