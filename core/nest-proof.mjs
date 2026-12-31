// An optimizer can legitimately interlock parts whose bounding rectangles
// overlap. Suppress that one broad-phase warning only while the exact checked
// geometry is still present. No proof is serialized into project data.
const proofs=new WeakMap()
const parameters=m=>[m.id,m.group,m.role,m.printable,...m.position,...m.rotation,...m.scale]
export function rememberPlacement(plate,serial){
 const vertices=new Map(),values=[]
 let total=0
 proofs.delete(plate)
 for(const m of plate.models){
  values.push(parameters(m))
  if(vertices.has(m.points))continue
  total+=m.points.byteLength
  // Keep the usual warning for very large plates instead of retaining a
  // second full copy of the scene in memory.
  if(total>24*1024**2)return false
  vertices.set(m.points,m.points.slice())
 }
 proofs.set(plate,{serial,values,vertices,meshes:plate.models.map(m=>m.points)})
 return true
}
export function placementVerified(plate,serial){
 const proof=proofs.get(plate)
 if(!proof)return false
 const stale=()=>{proofs.delete(plate);return false}
 if(serial!==proof.serial||plate.models.length!==proof.values.length)return stale()
 for(const [i,m] of plate.models.entries()){
  const values=parameters(m)
  if(m.points!==proof.meshes[i]||values.some((x,k)=>x!==proof.values[i][k]))return stale()
 }
 for(const [points,copy] of proof.vertices){
  if(points.length!==copy.length)return stale()
  for(let i=0;i<points.length;i++)if(points[i]!==copy[i])return stale()
 }
 return true
}
