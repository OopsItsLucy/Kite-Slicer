// A closed test body with a clear span and a projecting end. Faces are split
// at identical grid coordinates on the front and back to avoid T-junctions.
export function bracesSample({center=[0,0],height=22,width=16,span=36,shelf=16}={}){
 const x0=center[0]-(span+12+shelf)/2
 const X=[x0,x0+6,x0+6+span,x0+12+span,x0+12+span+shelf]
 const Y=[center[1]-width/2,center[1]+width/2],Z=[0,height,height+2.8]
 const occupied=(i,k)=>i>=0&&i<4&&(k===1||k===0&&(i===0||i===2))
 const out=[]
 const face=(a,b,c,d)=>out.push(...a,...b,...c,...a,...c,...d)
 for(let i=0;i<4;i++)for(let k=0;k<2;k++){
  if(!occupied(i,k))continue
  const p=(u,v,w)=>[X[i+u],Y[v],Z[k+w]]
  face(p(0,0,0),p(1,0,0),p(1,0,1),p(0,0,1))
  face(p(0,1,1),p(1,1,1),p(1,1,0),p(0,1,0))
  if(!occupied(i-1,k))face(p(0,0,0),p(0,0,1),p(0,1,1),p(0,1,0))
  if(!occupied(i+1,k))face(p(1,0,0),p(1,1,0),p(1,1,1),p(1,0,1))
  if(!occupied(i,k-1))face(p(0,0,0),p(0,1,0),p(1,1,0),p(1,0,0))
  if(!occupied(i,k+1))face(p(0,0,1),p(1,0,1),p(1,1,1),p(0,1,1))
 }
 return new Float32Array(out)
}
