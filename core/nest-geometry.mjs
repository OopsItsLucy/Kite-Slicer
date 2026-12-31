// Geometric primitives for plate nesting, independent of the scene and DOM.
// Coordinates are in millimetres. Paths are closed implicitly. Their winding
// distinguishes outside contours from through-holes.
import {backend} from './solid.mjs'
import {rect,corners,box,exclusions} from './bed.mjs'

const EPS=1e-8,rad=Math.PI/180
export const bounds=paths=>box(paths.flat())
export const translate=(paths,x,y)=>paths.map(path=>path.map(([u,v])=>[u+x,v+y]))
export function rotate(paths,angle){
 if(!angle)return paths
 const s=Math.sin(angle*rad),c=Math.cos(angle*rad)
 return paths.map(p=>p.map(([x,y])=>[c*x-s*y,s*x+c*y]))
}
export function signed(p){
 let area=0
 for(let i=0,j=p.length-1;i<p.length;j=i++)area+=p[j][0]*p[i][1]-p[i][0]*p[j][1]
 return area*.5
}
export const area=paths=>paths.reduce((sum,p)=>sum+signed(p),0)
const ccw=p=>signed(p)>=0?p:p.slice().reverse()
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
const isConvex=p=>p.length>2&&p.every((q,i)=>cross(q,p[(i+1)%p.length],p[(i+2)%p.length])>=-EPS)

export function hull(points){
 const sorted=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 const half=order=>{
  let out=[]
  for(let p of order){
   while(out.length>=2&&cross(out.at(-2),out.at(-1),p)<=EPS)out.pop()
   out.push(p)
  }
  out.pop()
  return out
 }
 return [...half(sorted),...half(sorted.reverse())]
}
// Merge adjacent triangles when their union is still convex. No hole may be
// bridged across. Keeping concavities is what permits interlocking L shapes.
function decompose(lib,paths){
 if(paths.every(isConvex))return paths
 const vertices=paths.flat()
 const triangles=lib.triangulate(paths,1e-7)
 const ids=new Map(vertices.map((p,i)=>[p,i]))
 let pieces=triangles.map(t=>ccw(t.map(i=>vertices[i]))).filter(t=>signed(t)>EPS)
 for(let pass=0;pass<12;pass++){
  const edges=new Map(),skip=new Set(),merged=[]
  for(let [i,p] of pieces.entries()){
   for(let j=0;j<p.length;j++){
    const a=ids.get(p[j]),b=ids.get(p[(j+1)%p.length])
    const idx=edges.get(b+':'+a)
    if(idx!=null&&!skip.has(idx)){
     const q=pieces[idx]
     const joint=hull([...p,...q])
     if(Math.abs(signed(joint)-signed(p)-signed(q))<1e-6){
      merged.push(joint);skip.add(i);skip.add(idx)
      break
     }
    }
    edges.set(a+':'+b,i)
   }
  }
  if(!merged.length)break
  pieces=[...pieces.filter((_,i)=>!skip.has(i)),...merged]
 }
 if(!pieces.length||Math.abs(area(paths)-area(pieces))>Math.max(.00005,area(paths)*1e-6))throw Error('Umriss kann nicht zuverlässig zerlegt werden.')
 return pieces
}
// Minkowski sum of two convex, counter-clockwise contours. Sorting their edge
// directions avoids a Cartesian product for densely tessellated cylinders.
function convexSum(a,b){
 if(a.length*b.length<48)return hull(a.flatMap(([x,y])=>b.map(([u,v])=>[x+u,y+v])))
 const edges=[]
 const start=p=>{
  let bottom=0
  for(let i=0;i<p.length;i++){
   const [x,y]=p[i],q=p[(i+1)%p.length]
   if(y<p[bottom][1]||y===p[bottom][1]&&x<p[bottom][0])bottom=i
   const dx=q[0]-x,dy=q[1]-y
   if(dx||dy){
    const t=Math.atan2(dy,dx)
    edges.push([t<0?t+Math.PI*2:t,dx,dy])
   }
  }
  return p[bottom]
 }
 const [ax,ay]=start(a),[bx,by]=start(b)
 let x=ax+bx,y=ay+by
 const out=[]
 for(const [,dx,dy] of edges.sort((a,b)=>a[0]-b[0])){
  out.push([x,y]);x+=dx;y+=dy
 }
 return hull(out)
}
// Tangent polygon around the requested clearance. Its flats exactly match
// the horizontal, vertical and diagonal gaps and it encloses the full disk.
function disk(radius){
 const n=24,r=radius/Math.cos(Math.PI/n)
 return Array.from({length:n},(_,i)=>[r*Math.cos(Math.PI*(2*i+1)/n),r*Math.sin(Math.PI*(2*i+1)/n)])
}
const snap=x=>Math.round(x*1e5)
function contourKey(path){
 let start=0
 const list=path.map(([x,y])=>[snap(x),snap(y)])
 for(let [i,p] of list.entries())if(p[0]<list[start][0]||p[0]===list[start][0]&&p[1]<list[start][1])start=i
 return list.slice(start).concat(list.slice(0,start)).map(p=>p.join(',')).join(' ')
}
export const signature=paths=>paths.map(contourKey).sort().join('|')

export async function geometry(){
 const lib=await backend(),C=lib.CrossSection
 let sequence=0,usedPairHull=false
 // All embind objects are released immediately. No native handles escape a
 // worker task or survive cancellation.
 const extract=solid=>{try{return solid.toPolygons()}finally{solid.delete()}}
 const join=paths=>paths.length?extract(C.nonZero(paths)):[]
 function operation(a,b,method){
  if(!a.length||!b.length)return method==='subtract'?a:[]
  const x=C.nonZero(a),y=C.nonZero(b)
  try{return extract(x[method](y))}finally{x.delete();y.delete()}
 }
 const difference=(a,b)=>operation(a,b,'subtract')
 const intersection=(a,b)=>operation(a,b,'intersect')
 function compress(paths,tolerance,grow=false){
  const c=C.nonZero(paths)
  try{
   const s=c.simplify(tolerance)
   if(!grow)return extract(s)
   try{return extract(s.offset(tolerance*1.1,'Round',2,16))}finally{s.delete()}
  }finally{c.delete()}
 }
 // Union the projection of all non-vertical triangles, not just the first
 // layer or vertices. This also handles open meshes and inverted winding.
 function project(meshes){
  let chunks=[],batch=[],minZ=Infinity,maxZ=-Infinity
  const flush=()=>{if(batch.length)chunks.push(...join(batch));batch=[]}
  for(const p of meshes){
   if(!p?.length||p.length%9)throw Error('Unvollständiges Dreiecksnetz.')
   for(let i=0;i<p.length;i+=9){
    for(let k=i+2;k<i+9;k+=3){minZ=Math.min(minZ,p[k]);maxZ=Math.max(maxZ,p[k])}
    const a=[p[i],p[i+1]],b=[p[i+3],p[i+4]],c=[p[i+6],p[i+7]]
    const d=cross(a,b,c)
    if(!Number.isFinite(d)||!Number.isFinite(minZ+maxZ))throw Error('Ungültige Koordinaten im Bauteil.')
    if(Math.abs(d)<EPS)continue
    batch.push(d>0?[a,b,c]:[a,c,b])
    if(batch.length>=4096)flush()
   }
  }
  flush()
  const world=join(chunks)
  if(!world.length||area(world)<.00001)throw Error('Das Bauteil hat keinen druckbaren XY-Umriss.')
  const b=bounds(world),cx=(b.minX+b.maxX)/2,cy=(b.minY+b.maxY)/2
  return {paths:translate(world,-cx,-cy),cx,cy,minZ,maxZ}
 }
 // Preserve the exact projection for verification. A simplified search outline
 // is accepted only if it covers the source. Otherwise retain the source or
 // use its outer hull for a particularly complex outline.
 function shape(paths){
  const exact=paths
  let reduced=false,outer=false
  if(paths.flat().length>180){
   // Chords of a convex bore are always inside it. Decimating just those
   // edges keeps a complex gear usable as a container for a smaller part.
   const slimmer=paths.map(p=>signed(p)<0&&p.length>48&&isConvex(ccw(p))?
    Array.from({length:48},(_,i)=>p[Math.floor(i*p.length/48)]):p)
   if(slimmer.some((path,i)=>path!==paths[i])&&area(difference(exact,slimmer))<1e-6){
    paths=slimmer;reduced=true
   }
   for(const tolerance of [.012,.05,.18,.4]){
    if(paths.flat().length<=180)break
    const shorter=compress(exact,tolerance,true)
    if(!shorter.length||shorter.flat().length>=paths.flat().length)continue
    if(area(difference(exact,shorter))>1e-6)continue
    paths=shorter;reduced=true
    if(paths.flat().length<=180)break
   }
  }
  const cover=hull(paths.flat())
  let pieces
  if(paths.flat().length<=720){
   try{pieces=decompose(lib,paths)}catch{pieces=null}
  }
  if(!pieces?.length||pieces.length>220){
   // Retain genuine through-holes when an extremely detailed outside
   // boundary needs a convex envelope. Exact coverage is verified again
   // to prevent dropping islands located inside a nested contour.
   const openings=paths.filter(p=>signed(p)<-.01&&p.length<=96).sort((a,b)=>signed(a)-signed(b)).slice(0,8)
   let safe=[cover],replacement=[cover]
   if(openings.length){
    const contained=difference(safe,openings.map(ccw))
    if(contained.flat().length<=720&&area(difference(exact,contained))<=1e-6){
     try{
      const parts=decompose(lib,contained)
      if(parts.length<=220){safe=contained;replacement=parts}
     }catch{}
    }
   }
   paths=safe;pieces=replacement;outer=true
  }
  const limits=bounds(paths)
  const cavities=paths.filter(p=>signed(p)<0).map(path=>bounds([path]))
  return {uid:++sequence,exact,paths,cover,pieces,cavities,limits,reduced,outer,area:area(exact)}
 }
 const offsets=new Map()
 function forbidden(a,b,gap=0){
  // Any intersection corresponds to a translation in A + (-B).
  const cacheKey=a.uid+':'+b.uid+':'+snap(gap)
  if(offsets.has(cacheKey))return offsets.get(cacheKey)
  const ab=a.pieces.length*b.pieces.length
  let lhs=a.pieces,rhs=b.pieces
  if(ab>400){
   // Keep the side with a usable opening detailed. A conservative envelope
   // of the other is enough to limit the cost of very dense pairs.
   const canHold=(p,q)=>p.cavities.some(b=>b.w>=q.limits.w&&b.d>=q.limits.d)
   const aFirst=canHold(a,b),bFirst=canHold(b,a)
   if(aFirst!==bFirst?bFirst:lhs.length>=rhs.length)lhs=[a.cover]
   else rhs=[b.cover]
   usedPairHull=true
  }
  const radius=gap>0?disk(gap):null
  const reflected=rhs.map(path=>path.map(([x,y])=>[-x,-y]))
  const sums=[]
  for(const p of lhs){
   const outline=radius?convexSum(p,radius):p
   for(const q of reflected)sums.push(convexSum(outline,q))
  }
  // Union small batches first. Overlapping all sums in a single sweep can
  // generate quadratically many intersections for rings and toothed parts.
  let groups=sums.map(path=>[path])
  while(groups.length>24){
   const next=[]
   for(let i=0;i<groups.length;i+=24)next.push(join(groups.slice(i,i+24).flat()))
   groups=next
  }
  const result=groups.length===1?groups[0]:join(groups.flat())
  if(offsets.size>=1800)offsets.delete(offsets.keys().next().value)
  offsets.set(cacheKey,result)
  return result
 }
 function turn(source,angle){
  if(!angle)return source
  const paths=rotate(source.paths,angle)
  const cavities=paths.filter(p=>signed(p)<0).map(path=>bounds([path]))
  return {uid:++sequence,paths,cover:rotate([source.cover],angle)[0],pieces:rotate(source.pieces,angle),cavities,limits:bounds(paths),area:source.area}
 }
 return {project,shape,turn,forbidden,join,difference,intersection,compress,get usedPairHull(){return usedPairHull}}
}

// Clip a translation polygon by the half-plane normal · t >= limit.
function clip(polygon,nx,ny,limit){
 const out=[]
 for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
  const [x,y]=polygon[j],[u,v]=polygon[i]
  const d=nx*x+ny*y-limit,e=nx*u+ny*v-limit
  if((d>=0)!==(e>=0)){
   const f=d/(d-e)
   out.push([x+(u-x)*f,y+(v-y)*f])
  }
  if(e>=0)out.push([u,v])
 }
 return out
}
export function workSurface(kernel,bed,n){
 const frame=corners(rect(bed.minX,bed.minY,bed.maxX-bed.minX,bed.maxY-bed.minY))
 const border=bed.rectangle?frame:ccw(bed.area)
 const blocked=exclusions(bed,n).map(ccw)
 const usable=kernel.difference([border],blocked)
 if(area(usable)<1)throw Error('Auf der Druckplatte ist keine nutzbare Fläche frei.')
 const convex=isConvex(border)
 const masks=convex?blocked:kernel.difference([frame],usable)
 const obstacles=convex?masks.map(path=>[path]):masks.length?[masks]:[]
 return {frame,border,blocked,usable,obstacles,convex,area:area(usable),bed}
}
export function fittingRegion(surface,shape,margin){
 const {bed,convex,border}=surface
 const b=shape.limits
 const minX=bed.minX+margin-b.minX,minY=bed.minY+margin-b.minY
 const maxX=bed.maxX-margin-b.maxX,maxY=bed.maxY-margin-b.maxY
 if(maxX<minX-.00001||maxY<minY-.00001)return []
 // Keep a narrow strip for a dimensionally exact fit. The final placement
 // test below uses the original (unexpanded) bed dimensions.
 const slack=.00002
 let allowed=corners(rect(minX-slack,minY-slack,maxX-minX+2*slack,maxY-minY+2*slack))
 if(convex&&!bed.rectangle)for(let i=0,j=border.length-1;i<border.length;j=i++){
  const a=border[j],b=border[i]
  const nx=a[1]-b[1],ny=b[0]-a[0],length=Math.hypot(nx,ny)
  if(length<1e-8)continue
  let min=Infinity
  for(const [x,y] of shape.cover)min=Math.min(min,x*nx+y*ny)
  allowed=clip(allowed,nx,ny,a[0]*nx+a[1]*ny+length*(margin-slack)-min)
  if(!allowed.length)break
 }
 return allowed.length>=3?[allowed]:[]
}
