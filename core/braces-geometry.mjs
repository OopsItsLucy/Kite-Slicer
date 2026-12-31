import {backend,create,asPoints} from './solid.mjs'
import {topology,extent} from './inspect.mjs'
import {bedCheck,expanded,touches} from './bed.mjs'
import {braceSettings,normalizeBraces} from './braces-profile.mjs'
import {contactLayer,headAxis,segmentDistance} from './braces-motion.mjs'
import {treeFrames,loft} from './braces-shapes.mjs'

const dispose=items=>{for(const s of items)try{s.delete()}catch{}}
function closed(points,name){
 const {open,nonmanifold,reverse}=topology(points)
 if(open||nonmanifold||reverse)throw Error(name+' hat offene oder widersprüchliche Kanten. Zuerst das Netz reparieren.')
}
function checkBed(test,p){
 for(let i=0;i<p.length;i+=9){
  let problem=test.triangle(p,i)
  for(let j=i;j<i+9&&!problem;j+=3)problem=test.point(p[j],p[j+1],p[j+2])
  if(problem)throw Error(problem+' · Fuß verschieben oder verkleinern.')
 }
}
function gapTo(a,b,max=3){
 // minGap is a surface distance. Intersect separately to catch complete
 // containment in a second component as well as a cut through a wall.
 const d=a.minGap(b,max)
 if(!Number.isFinite(d)||d<.0001)return 0
 const overlap=a.intersect(b)
 try{return overlap.status()==='NoError'&&overlap.isEmpty()?d:0}
 finally{overlap.delete()}
}
function solidTree(m,tree,keep){
 let solid=null
 for(const {frames} of tree.pieces){
  const piece=keep(create(m,loft(frames)))
  solid=solid?keep(solid.add(piece)):piece
 }
 if(tree.cavity){
  const inner=keep(create(m,loft(tree.cavity)))
  solid=keep(solid.subtract(inner))
 }
 if(solid.status()!=='NoError'||solid.isEmpty()||!(solid.volume()>0))throw Error('Stamm konnte nicht geschlossen werden.')
 const bodies=solid.decompose().map(keep)
 if(bodies.length!==1)throw Error('Der Stamm ist nicht durchgehend verbunden.')
 return solid
}
function tipClearance(tips,line){
 for(const [i,t] of tips.entries())for(let j=0;j<i;j++){
  const u=tips[j],distance=segmentDistance(headAxis(t),headAxis(u))-t.head.r-u.head.r
  if(distance<line*.75&&Math.min(t.topZ,u.topZ)>Math.max(t.neckZ,u.neckZ)-line)
   throw Error('Die Auflagen '+u.id+' und '+t.id+' liegen zu nahe zusammen. Länge oder Position ändern.')
 }
}

export async function createBraceContext(models,bed,toolCount=1){
 if(!Array.isArray(models)||!models.length)throw Error('Ein geschlossenes Druckteil auswählen.')
 const triangles=models.reduce((sum,row)=>sum+(row.points?.length||0)/9,0)
 if(!triangles||triangles>500000)throw Error('Für die Stützen höchstens 500.000 Dreiecke auswählen.')
 if(!bed||![bed.minX,bed.minY,bed.maxX,bed.maxY,bed.H].every(Number.isFinite))throw Error('Bauraum prüfen.')
 const m=await backend(),test=bedCheck(bed,toolCount),sources=[]
 try{
  for(const [i,row] of models.entries()){
   const p=row.points
   if(!p?.length||p.length%9||!p.every(Number.isFinite))throw Error('Ungültige Modellgeometrie.')
   closed(p,row.name||'Teil '+(i+1))
   const solid=create(m,p)
   sources.push({solid,b:extent(p),id:row.id??i,name:row.name||'Teil '+(i+1)})
   if(!(solid.volume()>.00001))throw Error('Das Bauteil hat kein geschlossenes Volumen.')
  }
 }catch(e){dispose(sources.map(t=>t.solid));throw e}
 let closedContext=false
 function underside(x,y){
  if(closedContext)throw Error('Stützenstudie ist geschlossen.')
  if(![x,y].every(Number.isFinite))return null
  let hit=null
  for(const s of sources){
   const b=s.b
   if(x<b.minX||x>b.maxX||y<b.minY||y>b.maxY)continue
   const h=s.solid.rayCast([x,y,-1],[x,y,Math.max(b.maxZ,bed.H)+1])[0]
   if(h&&(!hit||h.position[2]<hit.position[2]))hit={...h,model:s.id}
  }
  return hit
 }
 function contact(p,reference,settings){
  const hit=underside(p.x,p.y)
  if(!hit)throw Error('Punkt '+p.id+' liegt neben dem Modell.')
  if(hit.position[2]<.001||Math.abs(p.z-hit.position[2])>.015)
   throw Error('Punkt '+p.id+' hat keinen freien Weg vom Bett. Eine offen erreichbare Unterseite wählen.')
  if(hit.crossing!==1||hit.normal[2]>-.2)throw Error('Punkt '+p.id+' braucht eine nach unten gerichtete Fläche.')
  try{return contactLayer(reference,p,hit,settings)}
  catch(e){throw Error('Punkt '+p.id+' · '+e.message)}
 }
 function layout(families,reference,values=reference.settings){
  const settings=braceSettings(values),{line}=settings
  if(Math.abs(reference.settings.layer-settings.layer)>.0001||Math.abs(reference.settings.first-settings.first)>.0001)
   throw Error('Nach einer Änderung der Schichthöhe den Vergleich neu starten.')
  normalizeBraces(families)
  const trees=[],tips=[],used=[],existing=[]
  const keep=s=>{used.push(s);return s}
  try{
   for(const family of families){
    const contacts=family.contacts.map(p=>contact(p,reference,settings))
    const data=treeFrames(family,contacts,settings)
    tips.push(...contacts)
    tipClearance(tips,line)
    const solid=solidTree(m,data,keep)
    const points=asPoints(solid),bounds=extent(points)
    checkBed(test,points)
    // Mesh export uses 32-bit coordinates. Validate the actual soup that
    // will be handed to the slicer, including the branch union seam.
    closed(points,'Stamm '+family.id)
    const final=keep(create(m,points))
    const limit=Math.max(.018,Math.min(.3*line,settings.layer*settings.gap*.31))
    let clearance=3
    for(const src of sources){
     if(!touches(expanded(src.b,3),bounds))continue
     const d=gapTo(final,src.solid)
     if(d<limit-.0001)
      throw Error('Stamm '+family.id+' berührt '+src.name+' oder liegt zu dicht daran. Fuß, Auflage oder Luftspalt ändern.')
     clearance=Math.min(clearance,d)
    }
    for(const other of existing){
     if(!touches(expanded(other.bounds,line),bounds))continue
     if(gapTo(final,other.solid,line)<line*.75)
      throw Error('Die Stämme '+other.id+' und '+family.id+' brauchen mehr Abstand. Füße verschieben oder Stämme verbinden.')
    }
    const tree={id:family.id,base:family.base,style:family.style,tips:contacts,
     points,bounds,pieces:data.pieces,volume:final.volume(),clearance,
     tilt:data.tilt,join:data.join,root:data.root,compact:data.compact}
    trees.push(tree)
    existing.push({id:tree.id,solid:final,bounds})
   }
   return {trees,tips,settings,volume:trees.reduce((v,t)=>v+t.volume,0)}
  }finally{dispose(used)}
 }
 function close(){
  if(!closedContext)dispose(sources.map(t=>t.solid))
  closedContext=true
 }
 return {underside,contact,layout,close}
}
