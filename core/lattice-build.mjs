import {backend,create,asPoints} from './solid.mjs'
import {facets,topology} from './inspect.mjs'
import {latticeLimit,latticeGrid,rotateLattice} from './lattice-profile.mjs'
import {latticeSpacing} from './lattice-layout.mjs'
import {frameMatrix,singleSolid,latticeEpsilon} from './lattice-surfaces.mjs'

const closed=points=>{
 const {open,reverse,nonmanifold}=topology(points)
 const {volume,broken,b}=facets(points)
 if(open||reverse||nonmanifold||broken||!(volume>.01))
  throw Error('Die verbleibende Wand ist nicht geschlossen. Einen anderen Versatz wählen.')
 return {volume,b}
}
export async function latticeBuild(source,field,layout){
 const {frame}=field
 const grid=latticeGrid(layout.grid,source.settings,frame.standing)
 const cells=layout.cells.filter(c=>c.active)
 if(layout.issue||!cells.length||cells.length>latticeLimit||cells.length!==layout.count)
  throw Error(layout.issue||'Zuerst ein vollständiges Raster prüfen.')
 const ring=grid.outline.map(([u,v])=>rotateLattice(u,v,grid.turn))
 if(cells.some(c=>c.loop.length!==ring.length||c.loop.some(([x,y],i)=>
  !(Math.hypot(x-c.x-ring[i][0],y-c.y-ring[i][1])<.000001))))
  throw Error('Die Zellkonturen stimmen nicht mit der gewählten Form überein.')
 const spacing=latticeSpacing(cells,grid)
 if(spacing!==null&&spacing<grid.web-.00001)throw Error('Stegbreite unterschritten.')
 const {depth}=frame
 const m=await backend()
 const refs=[],keep=r=>{refs.push(r);return r}
 try{
  const cutter=keep(m.CrossSection.nonZero(cells.map(c=>c.loop)))
  const allowed=keep(m.CrossSection.nonZero(layout.allowed))
  if(keep(cutter.subtract(allowed)).area()>.000001||Math.abs(cutter.area()-grid.area*cells.length)>.00002)
   throw Error('Ein Durchbruch verlässt den erlaubten Bereich oder schneidet eine andere Zelle.')
  const base=keep(create(m,source.points)),matrix=frameMatrix(frame)
  const prism=(mask,delta)=>{
   const shape=keep(mask.extrude(depth+2*delta))
   return keep(keep(shape.translate([0,0,-depth-delta])).transform(matrix))
  }
  // Check real material in a continuous envelope, not just at cell centres.
  // The erosion of the allowed field includes a small reserve to contain
  // this circumscribed, round offset even at acute corners.
  const sides=96
  const halo=keep(cutter.offset(grid.rim/Math.cos(Math.PI/sides),'Round',2,sides))
  if(keep(halo.subtract(keep(m.CrossSection.nonZero(field.free)))).area()>.000001)
   throw Error('Der Randabstand zur Außenkante oder einer Schutzzone wurde unterschritten.')
  const region=prism(halo,-latticeEpsilon)
  const missing=keep(region.subtract(base))
  if(missing.status()!=='NoError'||!(Math.abs(missing.volume())<.00005))
   throw Error('Unter einer Zelle oder ihrem Rand liegt ein Hohlraum. Das Raster versetzen.')
  const blade=prism(cutter,latticeEpsilon)
  const result=keep(base.subtract(blade))
  singleSolid(result,keep)
  const points=asPoints(result)
  const {volume,b}=closed(points)
  const original=base.volume(),removed=original-volume,expected=depth*cutter.area()
  if(!(expected>.01)||Math.abs(removed-expected)>Math.max(.01,expected*.00005))
   throw Error('Abtragsvolumen passt nicht zur gewählten Wandstärke. Fläche und Rückseite prüfen.')
  if(['minX','minY','minZ','maxX','maxY','maxZ'].some(key=>Math.abs(b[key]-source.bounds[key])>.001))
   throw Error('Die äußeren Abmessungen würden sich ändern. Eine andere Fläche wählen.')
  return {points,original,volume,removed,expected,spacing,triangles:points.length/9}
 }finally{for(const r of refs.reverse())r.delete()}
}
