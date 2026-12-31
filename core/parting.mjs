// An oriented section in millimetres. U,V span the cutting plane. The unit
// normal N points from the negative half (A) to the positive half (B).
import {extent,facets} from './inspect.mjs'
const rad=Math.PI/180
const axes=[[[0,1,0],[0,0,1],[1,0,0]],[[-1,0,0],[0,0,1],[0,1,0]],[[1,0,0],[0,1,0],[0,0,1]]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const add=(a,b,c=1)=>a.map((x,i)=>x+b[i]*c)
const turn=(a,b,deg)=>{
 const c=Math.cos(deg*rad),s=Math.sin(deg*rad)
 return [a.map((x,i)=>x*c-b[i]*s),b.map((y,i)=>y*c+a[i]*s)]
}
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x))
const finite=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b
export function cutAxes(axis=2,a=0,b=0){
 if(!Number.isInteger(axis)||!axes[axis]||!finite(a,-89.9,89.9)||!finite(b,-89.9,89.9))throw Error('Achse und Winkel der Schnittebene prüfen.')
 const [U,V,N]=axes[axis]
 const [u,w]=turn(U,N,a),[v,n]=turn(V,w,b)
 return {axis,a,b,u,v,n}
}
function limits(p,{u,v,n},center){
 let lo=Infinity,hi=-Infinity,minU=lo,maxU=hi,minV=lo,maxV=hi
 for(let k=0;k<p.length;k+=3){
  const x=p[k]-center[0],y=p[k+1]-center[1],z=p[k+2]-center[2]
  const du=x*u[0]+y*u[1]+z*u[2],dv=x*v[0]+y*v[1]+z*v[2],d=x*n[0]+y*n[1]+z*n[2]
  minU=Math.min(minU,du);maxU=Math.max(maxU,du)
  minV=Math.min(minV,dv);maxV=Math.max(maxV,dv)
  lo=Math.min(lo,d);hi=Math.max(hi,d)
 }
 if(!Number.isFinite(hi-lo)||hi-lo<.005)throw Error('Das Bauteil ist in Schnittrichtung zu flach.')
 return {lo,hi,minU,maxU,minV,maxV}
}
export function cutFrame(p,{axis=2,a=0,b=0,at=.5}={}){
 const basis=cutAxes(axis,a,b)
 const box=extent(p),center=[box.x,box.y,box.z]
 const range=limits(p,basis,center)
 if(!finite(at,.00001,.99999))throw Error('Schnittebene innerhalb des Modells platzieren.')
 const distance=at*(range.hi-range.lo)
 const origin=add(center,basis.n,range.lo+distance)
 return {...basis,...range,at,center,distance,origin}
}
export function toLocal({u,v,n,origin:o}){
 // Column-major transform as expected by the manifold backend.
 return [u[0],v[0],n[0],0,u[1],v[1],n[1],0,u[2],v[2],n[2],0,-dot(u,o),-dot(v,o),-dot(n,o),1]
}
export function fromLocal(p,{origin:o,u,v,n}){
 const out=new Float32Array(p.length)
 for(let i=0;i<p.length;i+=3)for(let k=0;k<3;k++)out[i+k]=o[k]+u[k]*p[i]+v[k]*p[i+1]+n[k]*p[i+2]
 return out
}
export function faceDown(points,invert=false){
 const result=points.slice()
 if(invert)for(let i=0;i<points.length;i+=3){result[i+1]*=-1;result[i+2]*=-1}
 return result
}
// Fraction of the area of a triangle below a plane, using the three sorted
// signed distances. Integrating a linear function gives two quadratic pieces.
export function belowFraction(lo,mid,hi,d){
 if(d<=lo)return 0
 if(d>=hi)return 1
 if(d<=mid)return (d-lo)**2/((mid-lo)*(hi-lo))
 return 1-(hi-d)**2/((hi-mid)*(hi-lo))
}
function guessFits(sx,sy,h,bed){
 if(!bed)return true
 const gap=3
 const w=bed.W-gap,d=bed.D-gap
 return h<=bed.H&&(bed.circle?Math.hypot(sx,sy)<=Math.min(w,d):sx<=w&&sy<=d||sx<=d&&sy<=w)
}
export function suggestCuts(p,{angle=48,bed=null,objective='support'}={},progress=()=>{}){
 if(!p?.length||p.length%9||p.length>18000000||!finite(angle,0,90))throw Error('Modell und Überhangwinkel prüfen.')
 const f=facets(p),bb=f.b,center=[bb.x,bb.y,bb.z]
 const threshold=Math.sin(angle*rad)
 const choices=[]
 const up=f.volume>=0?1:-1
 const sample=Math.max(1,Math.ceil(f.n/220000))
 const normals=[]
 for(let axis=0;axis<3;axis++)for(const [a,b] of [[0,0],[22.5,0],[-22.5,0],[0,22.5],[0,-22.5],[45,0],[22.5,22.5],[22.5,-22.5],[-22.5,22.5],[-22.5,-22.5]])normals.push(cutAxes(axis,a,b))
 const out=[]
 let before=0
 for(let i=0;i<f.n;i++){
  const k=9*i
  if(f.normals[i*3+2]*up< -threshold&&Math.max(p[k+2],p[k+5],p[k+8])>bb.minZ+.018)before+=f.area[i]
 }
 for(const [j,frame] of normals.entries()){
  const {u,v,n,axis,a,b}=frame
  const {lo,hi,minU,maxU,minV,maxV}=limits(p,frame,center)
  const span=hi-lo,w=maxU-minU,d=maxV-minV
  const candidates=[.5,.4,.6,.3,.7,.2,.8].map(at=>({at,level:lo+at*span,area:0,risk:0,coplanar:0}))
  for(let i=0;i<f.n;i+=sample){
   const ix=(sample>1?Math.min(f.n-1,i+((i/sample*7919+67)%sample)):i)
   const k=ix*9,t=3*ix
   const area=f.area[ix]*sample
   if(!area)continue
   const nz=(f.normals[t]*n[0]+f.normals[t+1]*n[1]+f.normals[t+2]*n[2])*up
   const shift=dot(center,n)
   const s=p[k]*n[0]+p[k+1]*n[1]+p[k+2]*n[2]-shift
   const t1=p[k+3]*n[0]+p[k+4]*n[1]+p[k+5]*n[2]-shift
   const t2=p[k+6]*n[0]+p[k+7]*n[1]+p[k+8]*n[2]-shift
   const low=Math.min(s,t1,t2),high=Math.max(s,t1,t2),mid=clamp(s+t1+t2-low-high,low,high)
   for(const c of candidates){
    if(low>=c.level-.016&&high<=c.level+.016){c.coplanar+=area;continue}
    const frac=belowFraction(low,mid,high,c.level)
    // Projected area of the planar cap from the closed shell's signed flux.
    c.area-=nz*area*frac
    if(nz>threshold)c.risk+=frac*area
    else if(nz< -threshold)c.risk+=(1-frac)*area
   }
  }
  for(const {at,area,risk,coplanar} of candidates){
   if(area<Math.max(.1,f.surface*.00025)||area>w*d*1.04||coplanar>Math.max(area*.1,.5))continue
   const h=Math.max(at,1-at)*span
   const fits=guessFits(w,d,h,bed)
   const adhesion=clamp(area/Math.max(1,w*d),.005,1)
   const balance=Math.abs(at-.5)
   const score=risk/Math.max(1,f.surface)*(objective==='height'?.85:18)+.012/Math.sqrt(adhesion)+balance*.11+
    (objective==='height'?.52:.018)*h/(bb.w+bb.d+bb.h)+((a||b) ? .004 : 0)+(fits?0:3)
   out.push({axis,a,b,at,area,risk,h,w,d,fits,score})
  }
  progress((j+1)/normals.length)
 }
 for(const c of out.sort((x,y)=>x.score-y.score)){
  if(choices.some(x=>x.axis===c.axis&&x.a===c.a&&x.b===c.b&&Math.abs(x.at-c.at)<.29))continue
  choices.push(c)
  if(choices.length===8)break
 }
 if(!choices.length)throw Error('Keine geeignete Trennebene gefunden. Schnitt von Hand platzieren.')
 return {choices,before,sampled:sample>1,examined:normals.length*7}
}
