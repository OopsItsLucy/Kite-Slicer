// Synthetic right-handed solids. A positive axial section runs up the outer
// wall, over the end face, down the bore and across the other end face.
const {basis,add,mul,along}=require('../core/precision-math.mjs')

function revolved({
 segments=48,axis=[0,0,1],origin=[0,0,0],profile=[[14,-12],[14,12],[5,12],[3,10],[3,-12]],
 closed=true,span=2*Math.PI,phase=0,skip=()=>false,skew=0,mirror=false,eccentricity=1
}={}){
 const {u,v,n}=basis(axis)
 function vertex(j,i){
  const [radius,z]=profile[j%profile.length]
  const angle=phase+span*(i===segments&&span===2*Math.PI?0:i)/segments
  const x=radius*Math.cos(angle),y=radius*Math.sin(angle)*eccentricity
  const p=along(along(along(origin,n,z+skew*x),u,x),v,y)
  if(mirror)p[0]=2*origin[0]-p[0]
  return p
 }
 const list=[]
 const face=(a,b,c)=>list.push(...a,...(mirror?c:b),...(mirror?b:c))
 for(let j=0;j<profile.length-(closed?0:1);j++)for(let i=0;i<segments;i++){
  if(skip(j,i))continue
  const a=vertex(j,i),b=vertex(j,i+1),c=vertex(j+1,i+1),d=vertex(j+1,i)
  if(profile[j][0])face(a,b,c)
  if(profile[(j+1)%profile.length][0])face(a,c,d)
 }
 return new Float32Array(list)
}

function block({w=28,d=18,h=12,center=[0,0,6]}={}){
 const points=[]
 const xyz=[w,d,h]
 for(let i=0;i<3;i++)for(const side of [-1,1]){
  const n=[0,0,0]
  n[i]=side
  const {u,v}=basis(n)
  const span=a=>a.reduce((s,x,j)=>s+Math.abs(x*xyz[j]),0)
  const origin=along(center,n,xyz[i]*.5)
  const point=(x,y)=>add(add(origin,mul(u,x*span(u)*.5)),mul(v,y*span(v)*.5))
  const a=point(-1,-1),b=point(1,-1),c=point(1,1),e=point(-1,1)
  points.push(...a,...b,...c,...a,...c,...e)
 }
 return new Float32Array(points)
}
module.exports={block,revolved}
