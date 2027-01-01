import {backend,asPoints} from './solid.mjs'

// A mounting plate with countersinks on one face, a rib on the other and a
// side drilling which is invisible in both planar outlines.
export async function latticeSample(cx=110,cy=110,standing=true){
 const m=await backend()
 const refs=[]
 const keep=r=>{refs.push(r);return r}
 try{
  let body=keep(m.Manifold.cube([92,56,4]))
  for(const x of [7,85])for(const y of [7,49]){
   const bore=keep(keep(m.Manifold.cylinder(7,2.4,2.4,36)).translate([x,y,-1]))
   const chamfer=keep(keep(m.Manifold.cylinder(1.6,4,2.4,36)).translate([x,y,0]))
   body=keep(body.subtract(bore))
   body=keep(body.subtract(chamfer))
  }
  const rib=keep(keep(m.Manifold.cube([10,14,4])).translate([76,16,4]))
  const channel=keep(keep(m.Manifold.cube([24,6,2])).translate([-1,26,1]))
  body=keep(keep(body.add(rib)).subtract(channel))
  // Front faces the operator when standing. Flat on the bed the smaller
  // holes and the rib are visible. Both orientations expose the same wall.
  if(standing)body=keep(keep(body.rotate([90,0,180])).translate([cx+46,cy-2,0]))
  else body=keep(body.translate([cx-46,cy-28,0]))
  return asPoints(body)
 }finally{for(const r of refs.reverse())r.delete()}
}
