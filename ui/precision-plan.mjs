import {S,uid} from './base.mjs'
import {bed,bounds,edit,groupOf,select,world} from './document.mjs'
import {bedCheck} from '../core/bed.mjs'
import {groundPlacement,modelTransform,needsReference,placedBounds,precisionPlacement} from '../core/precision-align.mjs'
import {distance,dot,sub} from '../core/precision-math.mjs'

const part=m=>m.role==='part'
const intersects=(a,b)=>['X','Y','Z'].every(k=>a['min'+k]<b['max'+k]-.001&&b['min'+k]<a['max'+k]-.001)
const hasProcess=m=>m.heights?.length||m.ranges?.length||Object.keys(m.settings||{}).length
const limits=(shift,span)=>shift.map(v=>Number.isFinite(v)&&Math.abs(v)<=span)

export function alignmentPlan(byId,[a,b],options){
 const {mode,ground,join,centerBed}=options
 const useB=needsReference(mode)
 const moving=groupOf(byId.get(a.id).m),fixed=useB?groupOf(byId.get(b.id).m):[]
 if(moving.some(m=>m.locked))throw Error('Das bewegliche Bauteil oder seine Gruppe ist gesperrt. Entsperren oder A und B tauschen.')
 if(fixed.some(m=>moving.includes(m)))throw Error('A und B gehören zum selben Objekt. Einen festen Bezug an einem anderen Objekt wählen.')
 if(join&&fixed.some(m=>m.locked))throw Error('Das feste Objekt ist gesperrt. Zum Gruppieren zuerst entsperren.')
 const printer=bed()
 const movingParts=moving.filter(part)
 const printed=movingParts.filter(m=>m.printable)
 const active=printed.length?printed:movingParts
 const meshes=active.map(world)
 const others=join?fixed.filter(m=>part(m)&&m.printable):[]
 const warnings=[],blocks=[]
 let pose=precisionPlacement(a,b,{...options,bedCenter:centerBed?[printer.cx,printer.cy]:null})
 let box=placedBounds(pose,meshes)
 if(ground&&mode!=='bed'&&Math.abs(box.minZ)>.000001){
  pose=groundPlacement(pose,box.minZ)
  box=placedBounds(pose,meshes)
 }
 if(!limits(pose.actual,100000).every(Boolean))throw Error('Die Zielposition liegt außerhalb des zulässigen Bereichs.')
 const moved=new Set(moving.map(m=>m.id))
 const low=others.reduce((z,m)=>Math.min(z,bounds(m).minZ),box.minZ)
 if(mode==='bed'&&box.minZ<-.002)blocks.push('Teile des Objekts würden unter das Bett ragen. Eine äußere Auflagefläche wählen.')
 else if(low<-.002)warnings.push('Unter dem Bett. Vor dem Slicen anheben.')
 else if(low>.002)warnings.push(useB&&!join?'A schwebt. Vor dem Slicen absetzen oder mit B gruppieren.':'Das Objekt schwebt über dem Bett. Vor dem Slicen absetzen.')
 if(box.maxZ>printer.H+.001)warnings.push('Das Objekt überragt die Bauhöhe.')
 if(!bedCheck(printer,S.tools.length).bounds(box))warnings.push('Der Begrenzungsrahmen berührt den Bettrand oder eine Sperrzone. Plattenprüfung beachten.')
 if(active.some(m=>m.hidden||!byId.has(m.id)))warnings.push('Zur bewegten Gruppe gehören Bauteile außerhalb der Ansicht.')
 if(fixed.length&&join){
  if([...moving,...fixed].some(hasProcess))warnings.push('Gruppieren kann gemeinsame Objekt- und Höhenvorgaben ändern. Einstellungen der Gruppe prüfen.')
  if([...moving,...fixed].some(m=>m.role!=='part'))warnings.push('Aussparungen und Modifikatoren wirken auf die neue Gruppe.')
 }
 if(!printed.length)warnings.push('Für das bewegte Objekt ist kein Bauteil zum Drucken freigegeben.')
 const overlap=S.models.find(m=>part(m)&&m.printable&&!moved.has(m.id)&&intersects(box,bounds(m)))
 if(overlap)warnings.push('Begrenzungsrahmen überlappen sich mit „'+overlap.name+'“. Geometrien prüfen.')
 const delta=sub(pose.actual,pose.source)
 const gap=pose.normal?dot(sub(pose.actual,pose.target),pose.normal):null
 if(!join&&pose.angle<.00001&&distance(pose.actual,pose.source)<.000001)blocks.push('Das Objekt befindet sich bereits an der Zielposition.')
 const updates=moving.map(m=>modelTransform(pose,m))
 return {pose,box,moving,moved,fixed,join:join&&useB,updates,warnings,blocks,delta,gap}
}

export function commitAlignment(plan){
 if(!plan||plan.blocks.length)throw Error(plan?.blocks[0]||'Zuerst die Ausrichtung prüfen.')
 const {moving,fixed,updates,join}=plan
 if([...moving,...fixed].some(m=>!S.models.includes(m))||moving.some(m=>m.locked)||join&&fixed.some(m=>m.locked))
  throw Error('Die Auswahl hat sich geändert. Präzision erneut öffnen.')
 edit('Präzise ausrichten',()=>{
  moving.forEach((m,i)=>Object.assign(m,updates[i]))
  if(join){
   const key=fixed[0].group||moving[0].group||uid()
   for(const m of moving.concat(fixed))m.group=key
  }
  select(join?[...fixed,...moving]:moving,false)
  S.tool='select'
 })
}
