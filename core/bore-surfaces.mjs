// Select only faces which lie on a newly generated roof or bridge plane.
// Full vertex testing avoids flagging large adjacent coplanar faces.
function onSurface(p,i,c,plan){
 const {origin:o,u,v,n}=plan.frame
 const eps=.002
 const dot3=(a,x,y,z)=>a[0]*x+a[1]*y+a[2]*z
 for(let k=i;k<i+9;k+=3){
  const x=p[k]-o[0],y=p[k+1]-o[1],z=p[k+2]-o[2]
  const xu=Math.abs(dot3(u,x,y,z)),yv=dot3(v,x,y,z),zn=dot3(n,x,y,z)
  if(plan.kind==='roof'){
   if(zn< -eps||zn>c.length+eps||xu>plan.half+eps||yv<plan.y-eps)return false
   if(Math.abs(yv-Math.min(plan.peak,plan.tip-plan.scale*xu))>eps)return false
  }else{
   if(Math.hypot(xu,yv)>c.radius+eps||Math.abs(yv)>plan.r+eps||zn< -eps||zn>plan.h2+eps)return false
  }
 }
 return true
}
export function boreSurfaces(points,detected,result){
 if(!points||!result.ok)return null
 const c=detected.items.find(h=>h.id===result.id)
 const hits=[]
 for(let i=0;i<points.length;i+=9)if(onSurface(points,i,c,result.plan))hits.push(i)
 if(!hits.length)return null
 const out=new Float32Array(hits.length*9)
 for(const [j,i] of hits.entries())out.set(points.subarray(i,i+9),9*j)
 return out
}
export function boreOutline(c){
 const curve=c.profile
 const rings=[c.end]
 const axis=c.axis
 const xy=c.kind==='step'?[1,0,0]:[-axis[1],axis[0],0]
 const len=Math.hypot(...xy),u=xy.map(x=>x/len)
 const v=c.kind==='step'?[0,1,0]:[-axis[2]*u[1],axis[2]*u[0],axis[0]*u[1]-axis[1]*u[0]]
 const out=[]
 for(const origin of rings)for(let i=0;i<curve.length;i++){
  for(let idx of [i,(i+1)%curve.length]){
   const [x,y]=curve[idx]
   for(let j=0;j<3;j++)out.push(origin[j]+u[j]*x+v[j]*y)
  }
 }
 return Float32Array.from(out)
}
