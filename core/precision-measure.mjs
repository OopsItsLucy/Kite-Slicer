import {add,along,angle,basis,bounded,cross,distance,dot,midpoint,mul,norm,norm2,projectPlane,rad,sub,unit} from './precision-math.mjs'

const parallel=1e-12
function ref(f){
 if(f.kind==='face'&&!f.centroid)return {shape:'plane',o:f.point,d:f.normal}
 if(f.kind==='edge')return {shape:'line',o:f.a,d:f.direction,lo:0,hi:f.length}
 if(f.kind==='axis')return {shape:'line',o:f.center,d:f.direction,lo:-Infinity,hi:Infinity}
 return {shape:'point',o:f.point}
}
const onLine=(line,t)=>along(line.o,line.d,bounded(t,line.lo,line.hi))
function foot(point,target){
 if(target.shape==='plane')return projectPlane(point,target.o,target.d)
 if(target.shape==='line')return onLine(target,dot(sub(point,target.o),target.d))
 return target.o
}

function twoLines(a,b){
 const w=sub(a.o,b.o),ab=dot(a.d,b.d),d=dot(w,a.d),e=dot(w,b.d)
 const denom=1-ab*ab
 let best=Infinity,ends=null
 function pair(p,q){
  const n=norm2(sub(p,q))
  if(n<best){best=n;ends=[p,q]}
 }
 if(denom>parallel){
  const x=(ab*e-d)/denom,y=(e-ab*d)/denom
  if(x>=a.lo&&x<=a.hi&&y>=b.lo&&y<=b.hi)pair(onLine(a,x),onLine(b,y))
 }
 // A constrained minimum lies either in the interior or on one of the
 // finite end planes. The parallel case is handled by the same candidates.
 for(const x of [a.lo,a.hi,0])if(Number.isFinite(x)){
  const p=onLine(a,x);pair(p,foot(p,b))
 }
 for(const y of [b.lo,b.hi,0])if(Number.isFinite(y)){
  const p=onLine(b,y);pair(foot(p,a),p)
 }
 return ends
}

function nearest(a,b){
 if(a.shape==='point')return [a.o,foot(a.o,b)]
 if(b.shape==='point')return [foot(b.o,a),b.o]
 if(a.shape==='line'&&b.shape==='line')return twoLines(a,b)
 if(a.shape==='plane'&&b.shape==='plane'){
  const c=dot(a.d,b.d),denom=1-c*c
  const p=midpoint(a.o,b.o)
  if(denom<parallel)return [foot(p,a),foot(p,b)]
  const x=dot(sub(a.o,p),a.d),y=dot(sub(b.o,p),b.d)
  const intersection=along(along(p,a.d,(x-y*c)/denom),b.d,(y-x*c)/denom)
  return [intersection,intersection]
 }
 if(a.shape==='plane')return nearest(b,a).reverse()
 const den=dot(a.d,b.d),relative=sub(b.o,a.o)
 const param=Math.abs(den)<1e-8?dot(relative,a.d):dot(relative,b.d)/den
 const p=onLine(a,param)
 return [p,foot(p,b)]
}

export function measurePair(a,b,{direct=false}={}){
 const A=ref(a),B=ref(b)
 const [from,to]=direct?[a.point,b.point]:nearest(A,B)
 const pair={
  from,to,distance:distance(from,to),delta:sub(to,from),direct:distance(a.point,b.point),
  reference:!direct&&(A.shape!=='point'||B.shape!=='point'),unbounded:!direct&&[a,b].some(f=>f.kind==='axis'||f.kind==='face'&&!f.centroid)
 }
 const normal=f=>f.kind==='face'?f.normal:['axis','edge','circle'].includes(f.kind)?f.direction:null
 const u=normal(a),v=normal(b)
 if(u&&v){
  const oriented=angle(u,v)
  const acute=Math.min(oriented,180-oriented)
  pair.oriented=oriented
  pair.angle=(a.kind==='face')!==(b.kind==='face')?90-acute:acute
  pair.parallel=acute<.0001
  if(a.radius&&b.radius){
   pair.diameterDifference=2*Math.abs(a.radius-b.radius)
   const lines=twoLines({shape:'line',o:a.point,d:u,lo:-Infinity,hi:Infinity},{shape:'line',o:b.point,d:v,lo:-Infinity,hi:Infinity})
   pair.axisDistance=distance(...lines)
   if(pair.parallel){
    pair.axial=Math.abs(dot(sub(b.point,a.point),u))
    pair.edgeGap=pair.axisDistance-a.radius-b.radius
   }
  }
 }
 return pair
}

export function measureThree(a,b,c){
 const A=a.point,B=b.point,C=c.point
 const u=sub(A,B),v=sub(C,B),w=cross(u,v)
 const ab=norm(u),bc=norm(v),ac=distance(A,C)
 if(Math.min(ab,bc,ac)<1e-7)throw Error('Für den Winkel drei verschiedene Messpunkte wählen.')
 const out={ab,bc,ac,angle:angle(u,v),area:norm(w)*.5,vertex:B}
 const q=norm2(w)
 if(q>1e-12*ab*ab*bc*bc){
  const shift=add(mul(cross(v,w),ab*ab),mul(cross(w,u),bc*bc))
  out.center=along(B,shift,.5/q)
  out.radius=distance(out.center,B)
  out.normal=unit(w)
  const d=unit(u),t=cross(out.normal,d),r=.28*Math.min(ab,bc)
  out.arc=Array.from({length:37},(_,i)=>{
   const a=out.angle*rad*i/36
   return along(along(B,d,Math.cos(a)*r),t,Math.sin(a)*r)
  })
 }
 return out
}

// Dependency-free Möller–Trumbore fallback. The interactive view can supply
// the same intersection records from the existing indirect mesh BVH.
export function rayHits(points,origin,direction,minimum=1e-7){
 const hits=[]
 const [ox,oy,oz]=origin,[dx,dy,dz]=direction
 for(let k=0;k<points.length;k+=9){
  const x=points[k],y=points[k+1],z=points[k+2]
  const ux=points[k+3]-x,uy=points[k+4]-y,uz=points[k+5]-z
  const vx=points[k+6]-x,vy=points[k+7]-y,vz=points[k+8]-z
  const px=dy*vz-dz*vy,py=dz*vx-dx*vz,pz=dx*vy-dy*vx
  const det=ux*px+uy*py+uz*pz
  if(Math.abs(det)<1e-13)continue
  const ax=ox-x,ay=oy-y,az=oz-z
  const u=(ax*px+ay*py+az*pz)/det
  if(u< -1e-8||u>1+1e-8)continue
  const qx=ay*uz-az*uy,qy=az*ux-ax*uz,qz=ax*uy-ay*ux
  const v=(dx*qx+dy*qy+dz*qz)/det
  if(v< -1e-8||u+v>1+1e-8)continue
  const time=(vx*qx+vy*qy+vz*qz)/det
  if(time>minimum)hits.push({faceIndex:k/9,distance:time})
 }
 return hits
}

export function wallThickness(part,feature,{cast,radius=0}={}){
 const {points,index}=part
 const origin=feature.point,face=feature.face
 if(!(index.plane[face]>=0))throw Error('Eine zusammenhängende Fläche wählen.')
 if(!Number.isFinite(radius)||radius<0||radius>1000)throw Error('Prüfradius wählen.')
 const normal=unit([index.normals[3*face],index.normals[3*face+1],index.normals[3*face+2]])
 const direction=mul(normal,-1)
 const eps=Math.max(1e-5,2*index.tolerance)
 const shoot=p=>(cast?cast(p,direction,eps):rayHits(points,p,direction,eps))
  .filter(h=>Number.isFinite(h.distance)&&h.distance>eps).sort((a,b)=>a.distance-b.distance)
 const facing=f=>index.normals[3*f]*direction[0]+index.normals[3*f+1]*direction[1]+index.normals[3*f+2]*direction[2]
 function sample(p){
  const hits=shoot(p)
  if(!hits.length)return null
  const hit=hits[0]
  if(facing(hit.faceIndex)<1e-5)return null
  for(const other of hits){
   if(other.distance>hit.distance+eps)break
   if(facing(other.faceIndex)<-1e-5)return null
  }
  return {from:p,to:along(p,direction,hit.distance),distance:hit.distance,exit:hit.faceIndex}
 }
 const first=sample(origin)
 if(!first)throw Error('Kein eindeutiger Austritt entlang der Flächennormalen. Weiter innen auf die Fläche klicken oder das Netz prüfen.')
 const samples=[first]
 if(radius>0){
  const {u,v}=basis(normal)
  for(let i=0;i<8;i++){
   const a=i*Math.PI*.25
   const p=along(along(origin,u,radius*Math.cos(a)),v,radius*Math.sin(a))
   const hit=shoot(along(p,normal,eps*6))[0]
   if(!hit||index.plane[hit.faceIndex]!==index.plane[face]||Math.abs(hit.distance-6*eps)>eps)continue
   const s=sample(along(p,direction,hit.distance-6*eps))
   if(s)samples.push(s)
  }
 }
 const values=samples.map(r=>r.distance)
 const unreliable=!!(index.open||index.nonmanifold||index.reverse||index.broken||index.volume<=0)
 return {...first,samples,minimum:Math.min(...values),maximum:Math.max(...values),unreliable}
}
