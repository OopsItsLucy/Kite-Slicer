import {backend,asPoints} from './solid.mjs'

// A flat stepped mounting plate, two through-holes and a small loose foot.
// Every connected item is a separate printable part for the collision study.
export async function earsSample(cx=110,cy=110){
 const m=await backend()
 const refs=[]
 const keep=solid=>{refs.push(solid);return solid}
 try{
  const path=[[-41,-25],[17,-25],[30,-12],[30,4],[12,4],[12,25],[-41,25]]
  const section=keep(new m.CrossSection(path))
  let shape=section
  for(const [x,y,r] of [[-28,-12,4],[-28,12,4],[7,-10,5]]){
   const cutter=keep(keep(m.CrossSection.circle(r,64)).translate([x,y]))
   shape=keep(shape.subtract(cutter))
  }
  const main=keep(keep(shape.extrude(2.4)).translate([cx,cy,0]))
  const foot=keep(keep(m.Manifold.cylinder(6,4.2,4.2,40)).translate([cx+36,cy+18,0]))
  return [{name:'Winkelplatte',points:asPoints(main)},{name:'Distanzfuß',points:asPoints(foot)}]
 }finally{for(const r of refs.reverse())r.delete()}
}
