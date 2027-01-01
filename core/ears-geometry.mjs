import {backend,create,asPoints} from './solid.mjs'
import {cut,earSettings,earShape,earLimit} from './ears-shape.mjs'
import {identifyIsland,checkEar,signedArea} from './ears-outline.mjs'
import {atRim,sectionSegments} from './ears-safety.mjs'

const dispose=refs=>{for(const r of refs.reverse())r.delete()}
function combine(a,b,keep){return a?keep(a.add(b)):b}
function assemblies(models){
 const map=new Map()
 for(const [id,m] of models.entries()){
  if(m.role&&m.role!=='part')throw Error('Für Haftohren zuerst Aussparungen und Modifikatoren in geschlossene Bauteile überführen.')
  const key=m.group||m
  if(!map.has(key))map.set(key,{id,slot:m.slot,name:m.name,parts:[]})
  map.get(key).parts.push(id)
 }
 return [...map.values()]
}

export async function layoutEars(source,preferences){
 const {models,bed,tools,tower}=source
 const settings=earSettings(preferences)
 if(!models?.length||models.length>180||models.reduce((n,m)=>n+m.points.length,0)>5400000)
  throw Error('Für die Haftungsprüfung 1 bis 180 Druckteile mit insgesamt höchstens 600.000 Dreiecken verwenden.')
 const m=await backend()
 const groups=assemblies(models),islands=[]
 let count=0
 for(const g of groups){
  const refs=[],keep=r=>{refs.push(r);return r}
  try{
   let base,shadow
   const faces=[null,null]
   for(const i of g.parts){
    const body=keep(create(m,models[i].points))
    const slice=keep(body.slice(settings.first*.5))
    const floor=keep(body.trimByPlane([0,0,-1],-settings.first))
    if(!slice.isEmpty())base=combine(base,slice,keep)
    if(!floor.isEmpty()){
     shadow=combine(shadow,keep(floor.project()),keep)
     for(const [k,z] of [.0001,settings.first-.0001].entries()){
      const end=keep(body.slice(z))
      if(!end.isEmpty())faces[k]=combine(faces[k],end,keep)
     }
    }
   }
   if(!base)throw Error('Keine Bodenfläche auf Schicht eins für „'+g.name+'“.')
   const smooth=keep(base.simplify(.0002))
   const pieces=smooth.decompose().map(keep)
   g.shadow=shadow?keep(shadow.simplify(.0002)).toPolygons().filter(p=>signedArea(p)>0):[]
   // A countersunk hole may be wider at the underside than at the slice.
   g.openings=faces.filter(Boolean).flatMap(end=>keep(end.simplify(.0002)).toPolygons().filter(p=>signedArea(p)<0))
   count+=g.shadow.concat(g.openings).reduce((n,p)=>n+p.length,0)
   for(const chunk of pieces){
    if(chunk.area()<.0001)continue
    const loops=chunk.toPolygons()
    count+=loops.reduce((n,p)=>n+p.length,0)
    if(islands.length>=256||count>30000)throw Error('Die erste Schicht ist zu komplex. Weniger Teile oder ein einfacheres Netz wählen.')
    islands.push(identifyIsland(loops,islands.length,g,settings.line))
   }
  }finally{dispose(refs)}
 }
 if(!islands.length)throw Error('Auf der ersten Schicht wurde keine geschlossene Bodenfläche gefunden.')
 return {groups,islands,bed,tools,tower,settings}
}

function pad(m,s,keep){
 const steps=Math.max(48,Math.min(120,Math.ceil(Math.PI*s.r/.45)))
 const circle=keep(keep(m.CrossSection.circle(s.r,steps)).translate([s.cx,s.cy]))
 if(s.kind!=='tab')return circle
 const tongue=keep(new m.CrossSection(s.neckPath))
 return keep(circle.add(tongue))
}
function closedMask(m,layout,group,keep){
 const loops=[]
 for(const island of layout.islands)if(island.group===group)loops.push(island.outer,...island.holes)
 return keep(m.CrossSection.nonZero(loops))
}

export async function designEars(layout,points,source){
 if(!points?.length||points.length>earLimit||new Set(points.map(p=>p.id)).size!==points.length)
  throw Error('1 bis '+earLimit+' verschiedene Haftohren auf die Platte setzen.')
 const m=await backend(),refs=[],keep=s=>{refs.push(s);return s}
 const {first,line}=layout.settings
 const masks=new Map(),edges=new Map(),items=[]
 try{
  for(const candidate of points){
   try{
    const p=checkEar(layout,candidate,items.map(x=>x.point))
    const s=earShape(p)
    const island=layout.islands[p.island],g=layout.groups.find(x=>x.id===island.group)
    if(!masks.has(g.id)){
     masks.set(g.id,closedMask(m,layout,g.id,keep))
     if(source)edges.set(g.id,g.parts.map(i=>sectionSegments(source.models[i].points,first*.5)))
    }
    if(source&&!atRim(p,edges.get(g.id),line))throw Error('Die Kante ist zu dünn oder liegt zwischen zwei Flächen. Kontakt etwas verschieben.')
    const raw=pad(m,s,keep)
    // Clip printable sheets against the whole first-layer slab, including a
    // sloped outer wall. Local native brims are cut by the slicer at mid-Z.
    const key='shadow'+g.id
    if(p.kind!=='ear'&&!masks.has(key)){
     const shadow=keep(m.CrossSection.nonZero(g.shadow))
     masks.set(key,keep(shadow.add(masks.get(g.id))))
    }
    const free=keep(raw.subtract(masks.get(p.kind==='ear'?g.id:key)))
    if(free.area()<Math.max(10*line*line,.15*Math.PI*p.r*p.r))
     throw Error('Zu wenig freie Haftfläche neben dem Teil. Kleineren Radius wählen.')
    if(free.decompose().map(keep).length!==1)
     throw Error('Der Kreis würde mehrere getrennte Flächen erzeugen. Ohr versetzen oder verkleinern.')
    const loops=free.toPolygons()
    const item={point:p,group:g.id,slot:g.slot,name:g.name,loops,area:cut(free.area())}
    if(p.kind!=='ear'){
     const shape=keep(free.extrude(first))
     item.mesh=asPoints(shape)
     if(!item.mesh?.length)throw Error('Die Lasche ist nicht als geschlossenes Teil druckbar.')
    }
    items.push(item)
   }catch(error){throw Error('Haftohr '+candidate.id+' · '+error.message)}
  }
  return {items,area:cut(items.reduce((sum,o)=>sum+o.area,0))}
 }finally{dispose(refs)}
}
