// Fit complete cylindrical belts in world-space triangle soups. The generator
// directions must be parallel, there must be exactly two closed perimeters,
// and both rims must make a complete turn on one fitted circular section.
// In particular, a round counterbore mouth does not by itself imply a bore.
import {add,along,basis,canonical,dot,leastSquares,mean,mul,norm,sub,triplet,unit} from './precision-math.mjs'
import {boundaryLoops,nextEdge,precisionIndex} from './precision-index.mjs'

const turn=2*Math.PI
function parameters({minSegments=12,tolerance}={}){
 if(!Number.isInteger(minSegments)||minSegments<6||minSegments>10000)throw Error('Mindestens sechs Kreissegmente wählen.')
 if(tolerance!=null&&(!Number.isFinite(tolerance)||tolerance<=0||tolerance>1))throw Error('Kreistoleranz prüfen.')
 return {minSegments,tolerance}
}

// Keep the original ordered polygon in the result. Remove only straight
// intermediate edge splits from the fit, so that a CAD tessellator adding a
// midpoint on an existing chord does not change the estimated CAD diameter.
function fitVertices(ring){
 const samples=[]
 for(let i=0;i<ring.length;i++){
  const a=ring[(i+ring.length-1)%ring.length],b=ring[i],c=ring[(i+1)%ring.length]
  const x=b[0]-a[0],y=b[1]-a[1],u=c[0]-b[0],v=c[1]-b[1]
  const d=x*u+y*v
  if(d>0&&Math.abs(x*v-y*u)<d*.00035)continue
  samples.push(b)
 }
 return samples
}

function turnOf(samples,cx,cy,minSegments){
 let total=0,winding=0,minRadius=Infinity,maxAngle=0
 for(let i=0;i<samples.length;i++){
  const a=samples[i],b=samples[(i+1)%samples.length]
  const x=a[0]-cx,y=a[1]-cy,u=b[0]-cx,v=b[1]-cy
  const cross=x*v-y*u,angle=Math.atan2(cross,x*u+y*v)
  if(Math.abs(angle)<1e-8||winding&&angle*winding<0)return null
  winding=Math.sign(angle)
  total+=angle
  maxAngle=Math.max(maxAngle,Math.abs(angle))
  minRadius=Math.min(minRadius,Math.abs(cross)/Math.hypot(u-x,v-y))
 }
 if(Math.abs(Math.abs(total)-turn)>1e-5||maxAngle>Math.min(Math.PI*.5,turn*1.8/minSegments))return null
 return {winding,minRadius,maxAngle}
}

function fitRings(loops,direction,options,precision){
 const {minSegments,tolerance}=options
 const axis=canonical(direction),{u,v}=basis(axis)
 const origin=mean(loops[0].points)
 const samples=[],all=[]
 for(const loop of loops){
  if(loop.points.length<minSegments)return null
  const projected=loop.points.map(p=>{
   const d=sub(p,origin)
   return [dot(d,u),dot(d,v),dot(d,axis)]
  })
  const corners=fitVertices(projected)
  if(corners.length<minSegments)return null
  samples.push({loop,corners,projected})
  for(const p of corners)all.push(p)
 }
 const fit=leastSquares(all.map(([x,y])=>[x,y,x*x+y*y]))
 if(!fit)return null
 const cx=fit[0]*.5,cy=fit[1]*.5
 let radius=0
 for(const [x,y] of all)radius+=Math.hypot(x-cx,y-cy)
 radius/=all.length
 const limit=tolerance??Math.max(precision*3,.00015,.0003*radius)
 if(!Number.isFinite(radius)||radius<Math.max(precision*4,.001)||limit>=radius*.08)return null
 let rms=0,maxError=0,maxRadius=0,minRadius=Infinity,segments=Infinity
 for(const [x,y] of all){
  const r=Math.hypot(x-cx,y-cy)
  maxError=Math.max(maxError,Math.abs(r-radius))
  if(maxError>limit)return null
  rms+=(r-radius)**2
  maxRadius=Math.max(maxRadius,r)
 }
 const relative=along(along(origin,u,cx),v,cy)
 const rings=[]
 for(const {loop,corners,projected} of samples){
  const arc=turnOf(corners,cx,cy,minSegments)
  if(!arc)return null
  const plane=leastSquares(projected.map(([x,y,z])=>[x-cx,y-cy,z]))
  if(!plane)return null
  const [a,b,z0]=plane
  const raw=add(axis,add(mul(u,-a),mul(v,-b)))
  const scale=norm(raw)
  let planeError=0,axialError=0
  for(const [x,y,z] of projected){
   planeError=Math.max(planeError,Math.abs(z-z0-a*(x-cx)-b*(y-cy))/scale)
   axialError=Math.max(axialError,Math.abs(z-z0))
  }
  rings.push({...loop,center:along(relative,axis,z0),normal:unit(raw),
   planar:planeError<=limit,perpendicular:axialError<=limit,planeError,axialError,
   winding:arc.winding,segments:corners.length})
  segments=Math.min(segments,corners.length)
  minRadius=Math.min(minRadius,arc.minRadius)
 }
 rings.sort((a,b)=>dot(sub(a.center,b.center),axis))
 return {axis,rings,radius,segments,minRadius,maxRadius,maxError,rms:Math.sqrt(rms/all.length),tolerance:limit}
}

export function fitCircularRim(points,normal,options={}){
 const limits=parameters(options)
 if(points.length<limits.minSegments)return null
 const fit=fitRings([{points}],normal,limits,options.precision??.00003)
 if(!fit?.rings[0].perpendicular)return null
 const {rings,...rest}=fit
 return {...rest,...rings[0],normal:unit(normal)}
}

function hinge(points,e){
 const i=3*e,j=3*nextEdge(e)
 return [points[j]-points[i],points[j+1]-points[i+1],points[j+2]-points[i+2]]
}
function normalDot(normals,f,g){
 const a=3*f,b=3*g
 return normals[a]*normals[b]+normals[a+1]*normals[b+1]+normals[a+2]*normals[b+2]
}

function inspectBelt(points,index,roots,members,stamp,direction,params){
 const {plane,twin,first,next,boundary,after,normals}=index
 const edgeList=[],faceList=[]
 for(const root of roots){
  for(let f=first[root];f>=0;f=next[f])faceList.push(f)
  for(let e=boundary[root];e>=0;e=after[e]){
   const t=twin[e]
   if(t<0||members[plane[(t/3)|0]]!==stamp)edgeList.push(e)
  }
 }
 if(edgeList.length<2*params.minSegments)return null
 const loops=boundaryLoops(points,index,edgeList)
 if(loops?.length!==2)return null
 const fit=fitRings(loops,direction,params,index.tolerance)
 if(!fit)return null
 const {rings,axis,radius,minRadius,tolerance}=fit
 if(rings[0].winding===rings[1].winding)return null
 const start=rings[0].center,end=rings[1].center,length=dot(sub(end,start),axis)
 if(length<=index.tolerance*2)return null
 let sense=0
 const a=axis[0],b=axis[1],c=axis[2]
 for(const f of faceList){
  const normal=triplet(normals,f)
  if(Math.abs(dot(axis,normal))>.003)return null
  let nx=0,ny=0,nz=0
  for(let k=9*f;k<9*f+9;k+=3){
   const x=points[k]-start[0],y=points[k+1]-start[1],z=points[k+2]-start[2]
   const s=x*a+y*b+z*c,dx=x-a*s,dy=y-b*s,dz=z-c*s
   const r=Math.hypot(dx,dy,dz)
   if(r<minRadius-tolerance||r>radius+tolerance)return null
   nx+=dx;ny+=dy;nz+=dz
  }
  const orientation=nx*normal[0]+ny*normal[1]+nz*normal[2]
  if(Math.abs(orientation)<2.1*radius||sense&&sense*orientation<0)return null
  sense=Math.sign(orientation)
 }
 rings[0].normal=mul(rings[0].normal,-1)
 const faces=Uint32Array.from(faceList).sort()
 return {...fit,start,end,center:along(start,axis,length*.5),length,inner:sense<0,faces,
  complete:true,missingArcs:[],perpendicularEnds:rings.every(r=>r.perpendicular),
  closed:rings.every(r=>r.neighbors.every(f=>f>=0))}
}

export function findCylinders(points,options={}){
 const params=parameters(options)
 const index=options.index??precisionIndex(points,options)
 const {n,plane,twin,boundary,after,normals}=index
 const seen=new Uint8Array(3*n),members=new Int32Array(n)
 const queue=new Int32Array(n),results=[]
 const minCos=Math.cos(Math.min(Math.PI*.48,turn*1.85/params.minSegments))
 for(let i=0;i<twin.length;i++){
  const t=twin[i]
  if(t<i||seen[i])continue
  const source=plane[(i/3)|0],other=plane[(t/3)|0]
  if(source===other||source<0||other<0)continue
  const turnCos=normalDot(normals,source,other)
  if(turnCos<minCos||turnCos>.9999999)continue
  const d=hinge(points,i),length=norm(d)
  if(length<index.tolerance)continue
  const axis=mul(d,1/length)
  if(Math.abs(dot(triplet(normals,source),axis))>.003||Math.abs(dot(triplet(normals,other),axis))>.003)continue
  const stamp=i+1
  let count=1
  queue[0]=source;members[source]=stamp
  const total=[0,0,0]
  for(let j=0;j<count;j++){
   const root=queue[j]
   for(let e=boundary[root];e>=0;e=after[e]){
    const across=twin[e]
    if(across<0)continue
    const target=plane[(across/3)|0]
    if(target<0||normalDot(normals,root,target)<minCos)continue
    const v=hinge(points,e),axial=dot(v,axis)
    if(Math.abs(axial)<.99996*norm(v)||Math.abs(dot(triplet(normals,target),axis))>.003)continue
    seen[e]=seen[across]=1
    if(e<across)for(let k=0;k<3;k++)total[k]+=axial<0?-v[k]:v[k]
    if(members[target]===stamp)continue
    members[target]=stamp
    queue[count++]=target
   }
  }
  if(count<params.minSegments||norm(total)<index.tolerance)continue
  const belt=inspectBelt(points,index,queue.subarray(0,count),members,stamp,total,params)
  if(belt)results.push(belt)
 }
 return results.sort((a,b)=>a.faces[0]-b.faces[0])
}
