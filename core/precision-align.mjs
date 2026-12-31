// Rigid transformations only. A preview is always computed from the original
// world anchors. Applying a second set of numbers never compounds a preview.
import {add,along,bounded,cross,dot,isVector,mul,norm,project,projectPlane,rad,sub,unit} from './precision-math.mjs'

const identity=()=>[[1,0,0],[0,1,0],[0,0,1]]
export const rotateVector=(rows,p)=>rows.map(r=>dot(r,p))
export const placePoint=(pose,p)=>add(rotateVector(pose.rows,p),pose.shift)
const product=(a,b)=>a.map(r=>[0,1,2].map(j=>r[0]*b[0][j]+r[1]*b[1][j]+r[2]*b[2][j]))
function tangent(normal){
 const seed=Math.abs(normal[0])<.9?[1,0,0]:[0,1,0]
 return unit(sub(seed,mul(normal,dot(normal,seed))))
}
export function rotation(direction,degrees){
 const [x,y,z]=unit(direction),theta=degrees*rad,s=Math.sin(theta),c=Math.cos(theta),t=1-c
 return [
  [c+x*x*t,x*y*t-z*s,x*z*t+y*s],
  [y*x*t+z*s,c+y*y*t,y*z*t-x*s],
  [z*x*t-y*s,z*y*t+x*s,c+z*z*t]
 ]
}
export function alignDirections(a,b){
 const u=unit(a),v=unit(b),axis=cross(u,v),length=norm(axis),cos=bounded(dot(u,v),-1,1)
 if(length<1e-12)return cos>0?identity():rotation(tangent(u),180)
 return rotation(axis,Math.atan2(length,cos)/rad)
}

const planes=new Set(['face','circle'])
const lines=new Set(['axis','circle','edge'])
export function referenceDirection(f,mode){
 if(!f)return null
 if(mode==='plane'||mode==='bed')return planes.has(f.kind)?f.normal:null
 if(mode==='axis')return lines.has(f.kind)?f.direction:null
 return f.kind==='face'?f.normal:lines.has(f.kind)?f.direction:null
}
export const needsReference=mode=>['plane','axis','point'].includes(mode)

export function precisionPlacement(a,b,settings={}){
 const {mode='plane',gap=0,turn=0,anchor='center',orientation=mode==='plane'?'opposed':'nearest',
  offsetU=0,offsetV=0,delta=[0,0,0],worldAxis=[0,0,1],bedCenter=null}=settings
 if(!['plane','axis','point','bed','world','rotate'].includes(mode))throw Error('Art der Ausrichtung wählen.')
 if(!['nearest','same','opposed'].includes(orientation)||!['center','hit','preserve'].includes(anchor))throw Error('Richtung und Bezugspunkt prüfen.')
 if(!isVector(delta)||![...delta,turn,gap,offsetU,offsetV].every(v=>Number.isFinite(v)&&Math.abs(v)<=100000))throw Error('Abstände und Drehung prüfen.')
 if(!a||!isVector(a.point))throw Error('Zuerst den Bezug am beweglichen Teil A wählen.')
 const useB=needsReference(mode)
 if(useB&&(!b||!isVector(b.point)))throw Error('Den festen Bezug an Teil B wählen.')
 if(useB&&a.id!=null&&a.id===b.id)throw Error('A und B müssen verschiedene Bauteile sein.')
 if(mode==='point'){
  const dest=add(b.point,delta)
  return {mode,rows:identity(),shift:sub(dest,a.point),source:a.point,target:b.point,actual:dest,angle:0}
 }
 const sourceDirection=referenceDirection(a,mode)
 const fixed=mode==='bed'?[0,0,1]:mode==='world'?worldAxis:mode==='rotate'?sourceDirection:referenceDirection(b,mode)
 if(!isVector(sourceDirection)||!isVector(fixed)){
  throw Error(mode==='plane'||mode==='bed'?'Eine Fläche oder einen Stirnkreis wählen.':'Eine passende Kante, Fläche oder Achse wählen.')
 }
 const n=unit(fixed),u=tangent(n),v=cross(n,u)
 const source=anchor==='hit'||mode==='rotate'?a.point:a.center||a.point
 let target
 if(mode==='bed'){
  if(bedCenter&&(!Number.isFinite(bedCenter[0])||!Number.isFinite(bedCenter[1])))throw Error('Bettmitte prüfen.')
  target=[bedCenter?.[0]??source[0],bedCenter?.[1]??source[1],0]
 }else if(!useB)target=source
 else if(anchor==='hit')target=b.point
 else if(anchor==='preserve')target=mode==='plane'?projectPlane(source,b.point,n):project(source,b.point,n)
 else target=b.center||b.point
 const flip=mode==='bed'||mode!=='rotate'&&(orientation==='opposed'||orientation==='nearest'&&dot(sourceDirection,n)<0)
 const final=flip?mul(n,-1):n
 const base=alignDirections(sourceDirection,final)
 const rows=product(rotation(n,turn),base)
 const actual=along(along(along(target,n,gap),u,offsetU),v,offsetV)
 const shift=sub(actual,rotateVector(rows,source))
 const angle=Math.acos(bounded((rows[0][0]+rows[1][1]+rows[2][2]-1)*.5,-1,1))/rad
 return {mode,rows,shift,source,target,actual,angle,normal:n,u,v,direction:final}
}

export function placedBounds(pose,meshes){
 const [a,b,c]=pose.rows,[X,Y,Z]=pose.shift
 let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity
 for(const p of meshes)for(let i=0;i<p.length;i+=3){
  const u=p[i],v=p[i+1],w=p[i+2]
  const x=X+a[0]*u+a[1]*v+a[2]*w,y=Y+b[0]*u+b[1]*v+b[2]*w,z=Z+c[0]*u+c[1]*v+c[2]*w
  minX=Math.min(minX,x);maxX=Math.max(maxX,x)
  minY=Math.min(minY,y);maxY=Math.max(maxY,y)
  minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z)
 }
 if(!Number.isFinite(minX+minY+minZ+maxX+maxY+maxZ))throw Error('Platzierung enthält ungültige Koordinaten.')
 return {minX,minY,minZ,maxX,maxY,maxZ,w:maxX-minX,d:maxY-minY,h:maxZ-minZ,x:(minX+maxX)*.5,y:(minY+maxY)*.5,z:(minZ+maxZ)*.5}
}

export function groundPlacement(pose,low){
 const shift=[0,0,-low]
 return {...pose,shift:add(pose.shift,shift),actual:add(pose.actual,shift),lift:-low}
}

// Keep the signed scale and the original STL intact. Generic matrix
// decomposition can move a reflection from one axis to another. The
// atan2 form is stable even very close to a vertical Y orientation.
export function modelTransform(pose,{position,rotation:angles}){
 if(!isVector(position)||!isVector(angles))throw Error('Modelltransformation prüfen.')
 const [x,y,z]=angles
 const local=product(product(rotation([1,0,0],x),rotation([0,1,0],y)),rotation([0,0,1],z))
 const [a,b,c]=product(pose.rows,local)
 const cy=Math.hypot(a[0],a[1]),ry=Math.atan2(a[2],cy)
 const rx=cy>1e-10?Math.atan2(-b[2],c[2]):Math.atan2(c[1],b[1])
 const rz=cy>1e-10?Math.atan2(-a[1],a[0]):0
 const unchanged=pose.rows.every((row,i)=>row.every((v,k)=>Math.abs(v-Number(i===k))<1e-12))
 return {position:placePoint(pose,position),rotation:unchanged?angles.slice():[rx/rad,ry/rad,rz/rad]}
}
