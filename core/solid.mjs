import moduleFactory from '../lib/manifold/manifold.js'
import {extent,facets,topology} from './inspect.mjs'
let wasm
export async function backend(){
 if(!wasm)wasm=moduleFactory().then(m=>{m.setup();return m})
 return wasm
}
export function asPoints(solid){
 const status=solid.status()
 if(status!=='NoError')throw Error('Das Volumen ist nicht geschlossen · '+status)
 if(solid.isEmpty())return null
 const {triVerts,vertProperties,numProp}=solid.getMesh()
 const out=new Float32Array(triVerts.length*3)
 for(let j=0;j<triVerts.length;j++)for(let k=0;k<3;k++)out[j*3+k]=vertProperties[triVerts[j]*numProp+k]
 return out
}
function weld(p,tol=1e-5,repair=false){
 const vertices=[],faces=[],seen=new Set(),ids=new Map()
 for(let i=0;i<p.length;i+=9){
  let a=[]
  for(let j=i;j<i+9;j+=3){
   const key=Math.round(p[j]/tol)+','+Math.round(p[j+1]/tol)+','+Math.round(p[j+2]/tol)
   if(!ids.has(key)){ids.set(key,vertices.length/3);vertices.push(p[j],p[j+1],p[j+2])}
   a.push(ids.get(key))
  }
  if(a[0]===a[1]||a[1]===a[2]||a[2]===a[0])continue
  if(repair){
   const key=a.slice().sort((x,y)=>x-y).join(',')
   if(seen.has(key))continue
   seen.add(key)
  }
  faces.push(...a)
 }
 return {vertices,faces}
}
function normalizeWinding(vertices,faces,fill){
 // Orient connected faces by shared edges. A conservative planar patch can
 // close a small convex boundary loop. Large and non-planar holes are left open.
 const edges=new Map(),length=vertices.length/3+1
 const faceCount=faces.length/3
 const adjacency=Array.from({length:faceCount},()=>[])
 const pending=[]
 for(let i=0;i<faces.length;i++){
  const a=faces[i],b=faces[i%3===2?i-2:i+1]
  const k=Math.min(a,b)*length+Math.max(a,b),j=i/3|0
  if(!edges.has(k))edges.set(k,[a,b,j])
  else{
   const edge=edges.get(k)
   if(!edge)throw Error('Mehr als zwei Flächen teilen eine Kante. Netz vor dem Schneiden trennen.')
   const [c,d,r]=edge
   const flip=a===c
   adjacency[j].push([r,flip]);adjacency[r].push([j,flip]);edges.set(k,null)
  }
 }
 const state=new Int8Array(faceCount)
 for(let i=0;i<faceCount;i++){
  if(state[i])continue
  state[i]=1;let queue=[i]
  for(let j=0;j<queue.length;j++){
   const k=queue[j]
   for(let [other,flip] of adjacency[k]){
    if(state[other])continue
    state[other]=state[k]*(flip?-1:1);queue.push(other)
   }
  }
 }
 for(let i=0;i<faceCount;i++)if(state[i]<0)[faces[3*i+1],faces[3*i+2]]=[faces[3*i+2],faces[3*i+1]]
 if(fill>0){
  const next=new Map()
  for(let edge of edges.values())if(edge){
   const [a,b,i]=edge
   if(state[i]>0)next.set(b,a);else next.set(a,b)
  }
  const v=i=>[vertices[i*3],vertices[i*3+1],vertices[i*3+2]]
  while(next.size){
   const first=next.keys().next().value
   let current=first,loop=[]
   while(next.has(current)){
    loop.push(current);let prev=current;current=next.get(current);next.delete(prev)
    if(current===first)break
   }
   if(current!==first||loop.length<3||loop.length>1024)continue
   const coord=loop.map(v),b=extent(coord.flat())
   if(Math.max(b.w,b.d,b.h)>fill)continue
   const normal=[0,0,0]
   for(let i=0;i<loop.length;i++){
    const p=coord[i],q=coord[(i+1)%loop.length]
    for(let k=0;k<3;k++)normal[k]+=(p[(k+1)%3]-q[(k+1)%3])*(p[(k+2)%3]+q[(k+2)%3])
   }
   const len=Math.hypot(...normal)
   if(len<1e-7)continue
   const n=normal.map(v=>v/len)
   const d=p=>n[0]*p[0]+n[1]*p[1]+n[2]*p[2]
   if(coord.some(p=>Math.abs(d(p)-d(coord[0]))>.025))continue
   let convex=true
   for(let i=0;i<loop.length;i++){
    const p=coord[i],q=coord[(i+1)%loop.length],r=coord[(i+2)%loop.length]
    const cross=[0,1,2].map(k=>{
     const x=(k+1)%3,y=(k+2)%3
     return (q[x]-p[x])*(r[y]-q[y])-(q[y]-p[y])*(r[x]-q[x])
    })
    if(d(cross)<-1e-6)convex=false
   }
   if(convex)for(let i=1;i<loop.length-1;i++)faces.push(loop[0],loop[i],loop[i+1])
  }
 }
}
export function create(m,p,opts={}){
 const {vertices,faces}=weld(p,opts.repair?opts.tolerance||.0001:.00001,opts.repair)
 if(!faces.length)throw Error('Keine gültige Fläche.')
 if(opts.repair)normalizeWinding(vertices,faces,opts.holes??8)
 return createIndexed(m,{vertices:new Float32Array(vertices),faces:new Uint32Array(faces)})
}
export function createIndexed(m,{vertices,faces}){
 const mesh=new m.Mesh({numProp:3,vertProperties:vertices,triVerts:faces})
 let result
 try{result=new m.Manifold(mesh)}catch{
  try{mesh.merge();result=new m.Manifold(mesh)}catch{throw Error('Kein geschlossenes Volumen. Mit „Netz reparieren“ zuerst offene Kanten prüfen.')}
 }
 if(result.status()!=='NoError'){result.delete();throw Error('Das Modell ist nicht geschlossen. Reparatur oder vereinfachtes Netz versuchen.')}
 if(result.volume()<-.0001){
  result.delete()
  for(let i=0;i<faces.length;i+=3)[faces[i],faces[i+1]]=[faces[i+1],faces[i]]
  result=new m.Manifold(new m.Mesh({numProp:3,vertProperties:vertices,triVerts:faces}))
 }
 return result
}
export async function booleanOp(action,meshes,opts={}){
 if(!meshes.length)throw Error('Kein Modell ausgewählt.')
 const m=await backend()
 const all=[]
 const keep=solid=>{all.push(solid);return solid}
 try{
  const parts=meshes.map(p=>keep(create(m,p,{...opts,repair:action==='repair'})))
  let first=parts[0],results=[]
  if(['add','subtract','intersect'].includes(action)){
   if(parts.length<2)throw Error('Mindestens zwei Objekte auswählen.')
   for(let p of parts.slice(1))first=keep(first[action](p))
   results=[first]
  }else if(action==='cut'){
   const normal=[0,0,0];normal[opts.axis??2]=1
   const [upper,lower]=first.splitByPlane(normal,opts.value).map(keep)
   results=[lower,upper]
   if(opts.pin){
    const pin=opts.pin,r=Number(pin.diameter)/2,depth=Number(pin.depth),fit=Number(pin.fit)
    if(!(depth>.5&&r>.5&&fit>=0&&fit<r))throw Error('Maße des Verbinders prüfen.')
    const cylinder=(radius,span)=>{
     let s=keep(m.Manifold.cylinder(span,radius,radius,48,true))
     if(opts.axis===0)s=keep(s.rotate([0,90,0]))
     if(opts.axis===1)s=keep(s.rotate([90,0,0]))
     return keep(s.translate(pin.center))
    }
    const hole=cylinder(r+fit/2,depth*2+.6)
    results=results.map(s=>keep(s.subtract(hole)))
    const removed=lower.volume()+upper.volume()-results[0].volume()-results[1].volume()
    if(removed<hole.volume()*.98)throw Error('Der Verbinder liegt nicht vollständig im Bauteil. Position oder Durchmesser anpassen.')
    results.push(cylinder(r,depth*2))
   }
  }else if(action==='repair')results=[first]
  else if(action==='separate'){
   results=first.decompose().map(keep)
   if(results.length===1)throw Error('Das Modell besteht aus einem zusammenhängenden Körper.')
   if(results.length>400)throw Error('Mehr als 400 einzelne Körper. Einen kleineren Bereich auswählen.')
  }else if(action==='simplify')results=[keep(first.simplify(opts.tolerance??.04))]
  else if(action==='hull')results=[keep(first.hull())]
  else if(action==='drill'){
   const cylinder=keep(m.Manifold.cylinder(opts.length,opts.radius,opts.radius,64,true))
   const tool=keep(cylinder.translate(opts.position))
   results=[keep(first.subtract(tool))]
  }else throw Error('Unbekannte Geometrieoperation.')
  const output=results.map(asPoints).filter(Boolean)
  if(!output.length||action==='cut'&&output.length!==results.length)throw Error('Die Operation ergibt ein leeres Bauteil. Schnitt oder Überlappung prüfen.')
  return output
 }catch(e){
  if(e.message?.includes('Manifold'))throw Error('Das Bauteil ist nicht geschlossen. Offene Kanten prüfen.')
  throw e
 }finally{for(let obj of new Set(all))try{obj.delete()}catch{}}
}
