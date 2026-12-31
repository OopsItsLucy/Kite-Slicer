// Double-precision geometry helpers. Public vectors are millimetres in world
// coordinates. Matrices use three row vectors, never an implicit scale.
export const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
export const mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s]
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
export const norm2=a=>dot(a,a)
export const norm=a=>Math.hypot(a[0],a[1],a[2])
export const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
export const midpoint=(a,b)=>mul(add(a,b),.5)
export const triplet=(src,i)=>[src[3*i],src[3*i+1],src[3*i+2]]
export const bounded=(n,a,b)=>Math.max(a,Math.min(b,n))
export const rad=Math.PI/180
export function unit(v){
 const length=norm(v)
 if(!Number.isFinite(length)||length<1e-12)throw Error('Keine eindeutige Richtung. Zwei verschiedene Punkte wählen.')
 return mul(v,1/length)
}
export function canonical(v){
 const n=unit(v),ax=n.map(Math.abs)
 const key=ax.findIndex(x=>Math.max(...ax)-x<1e-6)
 return n.map(x=>Math.abs(x)<1e-13?0:n[key]<0?-x:x)
}
export function basis(normal){
 const n=unit(normal)
 const axis=Math.abs(n[0])<.75?[1,0,0]:[0,1,0]
 const u=unit(cross(axis,n)),v=cross(n,u)
 return {u,v,n}
}
export const along=(origin,direction,length)=>add(origin,mul(direction,length))
export const angle=(a,b)=>Math.atan2(norm(cross(a,b)),dot(a,b))/rad
export const project=(point,origin,axis)=>along(origin,axis,dot(sub(point,origin),axis))
export const projectPlane=(point,origin,normal)=>along(point,normal,-dot(sub(point,origin),normal))
export const isVector=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)
export function mean(points){
 const sum=[0,0,0]
 for(const point of points)for(let k=0;k<3;k++)sum[k]+=point[k]
 return mul(sum,1/points.length)
}
export function leastSquares(points){
 // Fit z = a x + b y + c to [x,y,z] samples. Centring avoids the loss of
 // precision that would occur by squaring coordinates far from the origin.
 const center=mean(points)
 let xx=0,xy=0,yy=0,xz=0,yz=0
 for(const p of points){
  const x=p[0]-center[0],y=p[1]-center[1],z=p[2]-center[2]
  xx+=x*x;xy+=x*y;yy+=y*y;xz+=x*z;yz+=y*z
 }
 const determinant=xx*yy-xy*xy
 if(!(determinant>1e-12*(xx+yy)**2))return null
 const a=(xz*yy-yz*xy)/determinant,b=(yz*xx-xz*xy)/determinant
 return [a,b,center[2]-a*center[0]-b*center[1]]
}
