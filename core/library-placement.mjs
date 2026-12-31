// Move a saved assembly as a single rigid shape. The independent final pass
// expands that shape back into the original groups and rechecks *all* pairs,
// including gaps inside the inserted plate, before the editor may apply it.
import {towerUse} from './tower-clearance.mjs'
import {towerSize} from './bed.mjs'
import {allowances,checkArrangement} from './nest-clearance.mjs'
import {meshGroup} from './library-insert.mjs'
import {geometry,workSurface} from './nest-geometry.mjs'
import {planNest} from './nest.mjs'

const surfaceKeys=['minX','maxX','minY','maxY','W','D','H','cx','cy','nozzle','rectangle','circle','area','exclusion','multiExclusion','keepOut','multi']
function combine(result,g){
 for(const k of ['pad','rim','brim','raft','skirt','head'])result[k]=Math.max(result[k],g[k])
 for(const k of ['automatic','support','sequential','variableSkirt'])result[k]||=g[k]
 if(g.sequential)result.headroom=Math.min(result.headroom,g.headroom)
 return result
}
function mergeGuards(guards){return guards.slice(1).reduce(combine,{...guards[0]})}
export function placementInput({bed,meta,existing,incoming,settings,events,tower,targets,matrix,gap=2,rotate=true}){
 if(bed.block)throw Error('Das aktive Profil ist gesperrt. Bitte ein anderes Druckerprofil wählen.')
 const page='target',n=targets.length,items=[],parts=[]
 const groups=[...existing,...incoming],all=groups.flat()
 if(all.length>2000)throw Error('Die Zielplatte hätte mehr als 2.000 Teile. Bitte eine andere Platte wählen.')
 if(!all.length)throw Error('Keine Bauteile ausgewählt.')
 const activity=towerUse(all,settings,events)
 if(activity.slots.some(v=>!Number.isInteger(v)||v<1||v>n))throw Error('Filamentplätze der Zielplatte prüfen.')
 const tool=n>1&&settings.enable_prime_tower!=='0'?{
  enabled:true,forced:activity.forced,manual:tower?{x:tower.x,y:tower.y}:null,
  size:towerSize(meta,n,settings,{...activity,matrix,colors:targets.map(t=>t.color)})
 }:null
 for(const [index,group] of groups.entries()){
  const meshes=meshGroup(group)
  if(!meshes)continue
  const fixed=index<existing.length,solids=group.filter(m=>m.role==='part'&&m.printable)
  const {slots,forced}=towerUse(group,settings,events)
  const guard=mergeGuards(solids.map(m=>allowances({...settings,...m.settings},meta.nozzle,meta.machineData)))
  const row={name:solids[0].name,meshes,guard,slots,forced,volumes:group.length,solo:settings.spiral_mode==='1',
   faces:group.reduce((sum,m)=>sum+(m.printable?m.points.length/9:0),0),fixed,page}
  if(fixed)items.push({...row,id:items.length})
  else parts.push(row)
 }
 if(!parts.length)throw Error('Für die Auswahl fehlt ein druckbares Bauteil.')
 const id=items.length
 items.push({
  id,page,name:parts.length===1?parts[0].name:'Neue Bauteile',fixed:false,
  meshes:parts.flatMap(p=>p.meshes),slots:[...new Set(parts.flatMap(p=>p.slots))],
  guard:mergeGuards(parts.map(p=>p.guard)),forced:parts.some(p=>p.forced),solo:parts.some(p=>p.solo),
  faces:parts.reduce((sum,p)=>sum+p.faces,0),volumes:parts.reduce((sum,p)=>sum+p.volumes,0)
 })
 return {
  bed:Object.fromEntries(surfaceKeys.map(k=>[k,bed[k]])),toolCount:n,items,
  pages:[{id:page,name:'Zielplatte',family:'one',noSplit:true,tower:tool}],
  options:{gap,margin:2,passes:1,limit:1,step:rotate?90:0,align:false,center:true},
  incomingID:id,parts
 }
}
export async function planPlacement(input,progress){
 const plan=await planNest(input,progress)
 const row=plan.after.pages[0],id=input.incomingID
 const target=row?.placed.find(p=>p.id===id)
 const origin=plan.parts.find(p=>p.id===id)
 if(!plan.checked||!target||!origin||plan.after.pages.length!==1||row.placed.length!==input.items.length)throw Error('Die Plattenbelegung ist unvollständig.')
 const kernel=await geometry(),surface=workSurface(kernel,input.bed,input.toolCount)
 const rad=target.angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad)
 const placed=[],records=[...input.items.filter(p=>p.fixed),...input.parts]
 for(const [token,r] of records.entries()){
  const source=kernel.project(r.meshes)
  if(!r.fixed&&Math.abs(source.minZ-origin.z)>.001)throw Error('Ein Bauteil würde über dem Druckbett schweben · '+r.name)
  const dx=source.cx-origin.x,dy=source.cy-origin.y
  const {pad,rim,head,headroom,sequential}=r.guard
  const solo=r.solo||sequential&&(!head||!headroom||source.maxZ-source.minZ>=headroom-.01)
  const item={token,source,name:r.name,page:r.page,fixed:r.fixed,solo,pad,rim,head,sequential}
  if(r.fixed)placed.push({item,x:source.cx,y:source.cy,angle:0})
  else placed.push({item,x:target.x+dx*c-dy*s,y:target.y+dx*s+dy*c,angle:target.angle})
 }
 const check={...row,placed,template:input.pages[0],slots:new Set(row.slots),forced:records.some(r=>r.forced)}
 const issue=checkArrangement(kernel,surface,[check],plan.options)
 if(issue)throw Error(issue)
 return {
  border:plan.border,blocked:plan.blocked,parts:plan.parts,row,origin:{x:origin.x,y:origin.y,z:origin.z},target,
  notes:plan.notes.filter(v=>!v.startsWith('Die vorhandene Anordnung')),checked:true
 }
}
