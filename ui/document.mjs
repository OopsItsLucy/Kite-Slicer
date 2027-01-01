import {lx} from './language.mjs'
import * as T from 'three'
import {S,api,clamp,clone,uid,call,emit,on,saveSoon,toast,color,cleanName} from './base.mjs'
import {earPlateIssue} from '../core/ears-audit.mjs'
import {extent} from '../core/inspect.mjs'
import {customBed,bedCheck,box,rect,corners,planBed,towerPosition,towerSize} from '../core/bed.mjs'
import {effective,normalizePreset} from '../core/options.mjs'
import {readMask,flipPaint} from '../core/annotations.mjs'
import {normalizeMachine,machineKey,fitsDevice} from '../core/machine.mjs'
import {placementVerified} from '../core/nest-proof.mjs'
import {separationCheck} from '../core/separation.mjs'
import {mateIssue} from '../core/tandem.mjs'
import {cfsTowerProfile,towerUse} from '../core/tower-clearance.mjs'

import {plateMaterials,setupFor} from '../core/plate-materials.mjs'
export const materialsFor=(plate=S.plate)=>plateMaterials(plate,S.setup)
export const plateSetup=(plate=S.plate)=>setupFor(plate,S.setup)
export function copyPlateSupply(dest,source=S.plate){
 if(source?.materialProfile)dest.materialProfile=clone(source.materialProfile)
 return dest
}
const RAD=Math.PI/180
export const matchesCurrent=d=>fitsDevice(d,S.meta.id,machineKey(S.meta,S.setup.machine))
export const linkedDevice=()=>matchesCurrent(S.currentDevice)?S.currentDevice:S.devices.find(d=>matchesCurrent(d)&&d.status?.online)||S.devices.find(matchesCurrent)
export const bed=()=>customBed(S.meta,S.setup.machine)
export const activeProcess=(plate=S.plate)=>plate?.processProfile||S.setup
export function process(plate=S.plate){
 const current=activeProcess(plate)
 return effective(S.meta,current.process,current.settings)
}
export function copyProcess(plate=S.plate){
 const {process,settings,intent,processUid}=activeProcess(plate)
 return {process,settings:clone(settings),intent,processUid}
}
export const roles={part:'Bauteil',negative:'Aussparung',modifier:'Modifikator',enforce:'Stütze erzwingen',block:'Stütze blockieren'}
export const roleColors={negative:'#ff696f',modifier:'#70afff',enforce:'#6bdf8e',block:'#f2a85a'}
export const blankPaint=()=>({color:{},support:{},seam:{}})
const round=x=>Math.round(x*1e5)/1e5
export const vec=a=>new T.Vector3().fromArray(a)
export function makeMatrix(m){
 const q=new T.Quaternion().setFromEuler(new T.Euler(...m.rotation.map(v=>v*RAD),'XYZ'))
 return new T.Matrix4().compose(vec(m.position),q,vec(m.scale))
}
export function setMatrix(m,matrix){
 if(m.paint?.detail&&Math.sign(matrix.determinant())!==Math.sign(m.scale[0]*m.scale[1]*m.scale[2]))flipPaint(m.paint)
 const position=new T.Vector3(),q=new T.Quaternion(),sc=new T.Vector3()
 matrix.decompose(position,q,sc)
 const rot=new T.Euler().setFromQuaternion(q,'XYZ')
 m.position=position.toArray()
 m.rotation=[rot.x,rot.y,rot.z].map(t=>t/RAD)
 m.scale=sc.toArray()
}
export function transformed(points,matrix){
 let p=new Float32Array(points)
 const attr=new T.BufferAttribute(p,3)
 attr.applyMatrix4(matrix)
 if(matrix.determinant()<0){
  for(let i=0;i<p.length;i+=9)for(let k=0;k<3;k++){
   let x=p[i+k+3];p[i+k+3]=p[i+k+6];p[i+k+6]=x
  }
 }
 return p
}
const worldCache=new WeakMap()
export function world(m){
 const key=m.position.join(',')+':'+m.rotation.join(',')+':'+m.scale.join(',')
 const cached=worldCache.get(m)
 if(cached?.key===key&&cached.points===m.points)return cached.world
 const p=transformed(m.points,makeMatrix(m))
 worldCache.set(m,{key,points:m.points,world:p,b:extent(p)})
 return p
}
export function bounds(m){world(m);return worldCache.get(m).b}
export function combined(models,parts=false){
 if(!models.length)return null
 let a=models.filter(m=>!parts||m.role==='part')
 if(!a.length)a=models
 const b=a.map(bounds)
 const minX=Math.min(...b.map(x=>x.minX)),minY=Math.min(...b.map(x=>x.minY)),minZ=Math.min(...b.map(x=>x.minZ)),maxX=Math.max(...b.map(x=>x.maxX)),maxY=Math.max(...b.map(x=>x.maxY)),maxZ=Math.max(...b.map(x=>x.maxZ))
 return {minX,minY,minZ,maxX,maxY,maxZ,w:maxX-minX,d:maxY-minY,h:maxZ-minZ,x:(minX+maxX)/2,y:(minY+maxY)/2,z:(minZ+maxZ)/2}
}
export function allPoints(models=S.chosen){
 const p=new Float32Array(models.reduce((v,m)=>v+m.points.length,0))
 let off=0
 for(let m of models){p.set(world(m),off);off+=m.points.length}
 return p
}
export function makeModel(points,name='Modell',options={}){
 if(!points?.length||points.length%9||points.length>18000000)throw Error((lx('Das Modell muss aus vollständigen Dreiecken bestehen und darf höchstens 2 Mio. Flächen haben.')))
 const p=new Float32Array(points)
 if(!p.every(Number.isFinite))throw Error((lx('Ungültige Koordinaten im Modell.')))
 const b=extent(p),e=bed()
 if(!(b.w+b.d+b.h>.001&&b.w+b.d+b.h<1000000))throw Error((lx('Unplausible Modellgröße. Einheit prüfen.')))
 for(let i=0;i<p.length;i+=3){p[i]-=b.x;p[i+1]-=b.y;p[i+2]-=b.z}
 const m={id:uid(),name:String(name).trim().slice(0,200)||'Modell',points:p,position:options.placed?[b.x,b.y,b.z]:[e.cx,e.cy,b.h/2],rotation:[0,0,0],scale:[1,1,1],
  role:'part',slot:S.slot,group:null,paint:blankPaint(),settings:{},volumeSettings:{},ranges:[],heights:[],hidden:false,printable:true,locked:false,smooth:false}
 Object.assign(m,options)
 delete m.placed
 return m
}
export function newPlate(name=lx('Druckplatte 1')){return {id:uid(),name,models:[],events:[],tower:null}}
export function defaultSetup(e){
 return {id:e.id,process:e.proc,bed:e.bed,tools:e.colors.map(c=>({color:c,material:e.fil,overrides:{}})),matrix:e.flush?.length?clone(e.flush):null,settings:{},machine:{},intent:'standard'}
}
export async function meta(id){if(id===S.meta?.id)return S.meta;return api.meta(id)}
export function putSetup(e,values={}){
 const setup=defaultSetup(e)
 if(values.process&&e.processes.some(x=>x.name===values.process))setup.process=values.process
 if(values.bed&&Object.hasOwn(e.machineData.bedTypes,values.bed))setup.bed=values.bed
 if(values.tools?.length){
  setup.tools=values.tools.slice(0,e.cap).map((t,i)=>({color:color(t.color,e.colors[i]||'#7b88dd'),material:e.filaments.includes(t.material)?t.material:e.fil,overrides:clone(t.overrides||{}),profile:t.profile||null,spool:t.spool||null,...(e.tandem&&t.twinSpool?{twinSpool:t.twinSpool}:{})}))
  setup.matrix=values.matrix?.length===setup.tools.length**2?clone(values.matrix):null
 }
 const r=normalizePreset(values.settings,e,setup.tools.length)
 setup.settings=r.settings
 setup.machine=normalizeMachine(e,values.machine||{})
 setup.intent=values.intent||'standard';setup.preset=values.preset||null
 setup.processUid=values.processUid||null
 S.meta=e
 S.setup=setup
 S.slot=clamp(S.slot,1,setup.tools.length)
 S.config.profile=e.id
 S.config.lastSetup=clone(setup)
 saveSoon()
 return r.ignored
}
export const shownSlots=models=>{
 const slots=new Set()
 for(let m of models)if(m.printable&&m.role==='part'){
  slots.add(m.slot)
  for(let n of Object.values(m.paint.color))if(n)slots.add(n)
  for(let raw of Object.values(m.paint.detail?.color||{}))for(let n of readMask(raw,32).stats.keys())if(n)slots.add(n)
 }
 return slots
}
export const verticalTool=(ev)=>ev.some(x=>x.type==='tool')
export function hasTower(plate=S.plate){
 if(materialsFor(plate).tools.length<=1)return false
 const current=process(plate)
 if(current.enable_prime_tower==='0')return false
 const use=towerUse(plate.models,current,plate.events)
 return use.slots.length>1||use.forced
}
function towerDimensions(plate){
 const current=process(plate)
 const {tools,matrix}=materialsFor(plate)
 const activity=tools.length>1&&(cfsTowerProfile(S.meta)||S.meta.feeder)?
  {...towerUse(plate.models,current,plate.events),matrix,colors:tools.map(t=>t.color)}:{}
 return towerSize(S.meta,tools.length,current,activity)
}
function autoTower(plate,dims){
 const used=plate.models.filter(m=>m.printable&&m.role==='part').map(bounds)
 return towerPosition(bed(),materialsFor(plate).tools.length,dims,used)
}
export function tower(plate=S.plate){
 return plate.tower||autoTower(plate,towerDimensions(plate))
}
export function towerRect(plate=S.plate){
 const dims=towerDimensions(plate),{w,d,dx,dy}=dims,pt=plate.tower||autoTower(plate,dims)
 return rect(pt.x+dx,pt.y+dy,w,d)
}
export function job(plate=S.plate){
 const supply=materialsFor(plate)
 const tools=supply.tools.map(t=>({color:t.color,material:t.material,overrides:clone(t.overrides||{})}))
 const models=plate.models.filter(m=>m.printable).map(m=>{
  const {slot,name,role,paint,settings,volumeSettings,group,ranges,heights}=m
  return {name,slot,role,group,points:world(m),paint,settings,volumeSettings,ranges,heights,...(m.ears?{ears:m.ears}:{})}
 })
 const {process,settings}=activeProcess(plate)
 const j={id:S.setup.id,process,bed:S.setup.bed,tools,matrix:supply.matrix||undefined,tower:tower(plate),autoTower:!plate.tower,machine:S.setup.machine,settings,models,events:plate.events}
 return j
}
function copyModel(m){
 const {points,...data}=m
 return {...clone(data),points}
}
export function copyModels(items,fresh=false){
 const groups=new Map()
 return items.map(m=>{
  let v=copyModel(m)
  if(fresh){
   v.id=uid()
   if(v.group){if(!groups.has(v.group))groups.set(v.group,uid());v.group=groups.get(v.group)}
  }
  return v
 })
}
const stack=[],future=[]
export function snapshot(){
 return {name:S.name,setup:clone(S.setup),meta:S.meta,current:S.current,plates:S.plates.map(p=>({...p,events:clone(p.events),tower:clone(p.tower),processProfile:clone(p.processProfile),materialProfile:clone(p.materialProfile),models:copyModels(p.models)})),focus:S.focus,slot:S.slot,selected:[...S.selection],showcase:S.showcase}
}
export function restore(a){
 S.name=a.name;S.meta=a.meta;S.setup=a.setup;S.plates=a.plates;S.current=a.current
 S.focus=a.focus;S.selection=new Set(a.selected);S.slot=a.slot;S.showcase=a.showcase
 S.tool='select';S.config.profile=a.meta.id
}
function clipHistory(){
 let total=0,seen=new Set()
 for(let i=stack.length-1;i>=0;i--){
  for(let p of stack[i].plates)for(let m of p.models){
   if(!seen.has(m.points)){total+=m.points.byteLength;seen.add(m.points)}
   total+=48*(Object.keys(m.paint.color).length+Object.keys(m.paint.support).length+Object.keys(m.paint.seam).length)
  }
  if((total>220*1024**2&&i<stack.length-1)||stack.length-i>55){stack.splice(0,i+1);break}
 }
}
let lastTag='',lastTime=0
export function record(label='Bearbeiten',batch=false,previous=null){
 if(!batch||label!==lastTag||Date.now()-lastTime>550){
  stack.push({...previous||snapshot(),label})
  clipHistory()
 }
 lastTag=batch?label:'';lastTime=Date.now();future.length=0
}
export const canUndo=()=>stack.at(-1)?.label
export const canRedo=()=>future.at(-1)?.label
export function resetHistory(){stack.length=0;future.length=0;lastTag=''}
export function undo(forward=false){
 let a=forward?future:stack,b=forward?stack:future
 if(!a.length||S.working)return
 let item=a.pop()
 b.push({...snapshot(),label:item.label})
 restore(item);lastTag=''
 changed('all')
 toast((forward?'Wiederholt · ':'Rückgängig · ')+item.label,'info',1600)
}
export function changed(kind='model',all=false){
 if(['model','paint'].includes(kind))S.showcase=false
 S.serial++;S.dirty=true
 if(all||['all','profile','settings'].includes(kind))S.previews.clear()
 else if(S.plate)S.previews.delete(S.plate.id)
 if(['all','profile','settings'].includes(kind)){
  S.config.profile=S.meta.id;S.config.lastSetup=clone(S.setup);saveSoon()
 }
 emit('change',kind)
}
export function edit(label,fn,kind='model',batch=false){
 if(S.working)throw Error((lx('Berechnung läuft. Bitte kurz warten oder abbrechen.')))
 const before=snapshot()
 try{
  const result=fn()
  if(result===false)return
  record(label,batch,before);changed(kind);return result
 }catch(e){restore(before);emit('reset');throw e}
}
export function select(items=[],notify=true){
 const ids=items.map(x=>typeof x==='string'?x:x.id)
 S.selection=new Set(ids);S.focus=ids.at(-1)||null
 if(notify)emit('selection')
}
export const groupOf=(m,models=S.models)=>m?.group?models.filter(x=>x.group===m.group):m?[m]:[]
export function grouped(models=S.models){
 let map=new Map()
 for(let m of models){
  let key=m.group||m.id
  if(!map.has(key))map.set(key,[])
  map.get(key).push(m)
 }
 return [...map.values()]
}
export function pick(m,{single=false,add=false}={}){
 if(!m){select();return}
 let group=single?[m]:groupOf(m)
 const current=add?S.chosen.slice():[]
 if(add&&current.includes(m))select(current.filter(x=>!group.includes(x)))
 else select([...new Set([...current,...group.filter(x=>x!==m),m])])
}
export function shift(models,dx=0,dy=0,dz=0){
 for(let m of models){
  m.position[0]+=dx;m.position[1]+=dy;m.position[2]+=dz
 }
}
export function ground(models=S.chosen){
 if(!models.length)return
 const b=combined(models,true);shift(models,0,0,-b.minZ)
}
export function center(models=S.chosen){
 if(!models.length)return
 const b=combined(models,true),e=bed()
 shift(models,e.cx-b.x,e.cy-b.y,-b.minZ)
}
export function flipAxis(models,axis){
 const b=combined(models),scale=[1,1,1];scale[axis]=-1
 const matrix=new T.Matrix4().makeScale(...scale)
 applyAround(models,matrix,b)
}
export function applyAround(models,mat,pivot=combined(models)){
 const root=new T.Matrix4().makeTranslation(pivot.x,pivot.y,pivot.z).multiply(mat).multiply(new T.Matrix4().makeTranslation(-pivot.x,-pivot.y,-pivot.z))
 for(let m of models)setMatrix(m,root.clone().multiply(makeMatrix(m)))
}
export function rotate(models,axis,degrees){
 const u=new T.Vector3().setComponent(axis,1)
 applyAround(models,new T.Matrix4().makeRotationAxis(u,degrees*RAD))
}
export function orientBy(models,r){
 const [a,b,c]=r
 const mat=new T.Matrix4().set(...a,0,...b,0,...c,0,0,0,0,1)
 applyAround(models,mat)
 ground(models)
}
export function layFlat(models,normal){
 const q=new T.Quaternion().setFromUnitVectors(normal.clone().normalize(),new T.Vector3(0,0,-1))
 applyAround(models,new T.Matrix4().makeRotationFromQuaternion(q))
 ground(models)
}
export function fit(models,e=bed(),pad=5,expand=false){
 const b=combined(models)
 if(!b)return
 const factor=e.circle?(Math.min(e.W,e.D)-pad*2)/Math.hypot(b.w,b.d):Math.min((e.W-pad*2)/b.w,(e.D-pad*2)/b.d)
 const s=Math.min(factor,(e.H-pad)/b.h,expand?Infinity:1)
 if(!Number.isFinite(s)||s<=0)throw Error((lx('Zielgröße prüfen.')))
 applyAround(models,new T.Matrix4().makeScale(s,s,s),b)
 center(models);return s
}
export function arrange(plate=S.plate,{gap=6,rotate:turn=true,only=null}={}){
 const groupedModels=grouped(plate.models.filter(m=>m.printable))
 let reserved=hasTower(plate)?[towerRect(plate)]:[]
 let toPlace=new Map()
 for(let g of groupedModels){
  const b=combined(g,true)
  if(g.some(m=>m.locked)||only&&!g.some(m=>only.includes(m)))reserved.push(b)
  else toPlace.set(g[0].id,{g,b})
 }
 let {arranged,remaining}=planBed(bed(),[...toPlace].map(([id,{b}])=>({id,w:b.w,d:b.d})),{n:S.tools.length,gap,rotate:turn,reserved})
 for(let r of arranged){
  const {g}=toPlace.get(r.id)
  if(r.turn)rotate(g,2,90)
  const b=combined(g,true)
  shift(g,r.minX-b.minX,r.minY-b.minY,-b.minZ)
 }
 return remaining.map(id=>toPlace.get(id).g)
}
export function nextPlate(name){
 const p=newPlate(name||lx('Druckplatte')+' '+(S.plates.length+1));S.plates.push(p)
 return p
}
// Place only the new groups. Preserve the active process on overflow plates
// and leave all pre-existing objects, including locked objects, in place.
export function distributeNew(models,{limit=48,selectAll=false}={}){
 if(!models.length)throw Error((lx('Keine neuen Körper vorhanden.')))
 const original=S.plate
 appendModels(models,{keep:true})
 let page=original,moved=0
 for(;;){
  const left=arrange(page,{only:models,gap:S.config.spacing??6,rotate:S.config.allowTurn!==false}).flat()
  S.previews.delete(page.id)
  if(!left.length)break
  if(left.length===page.models.length||moved>=limit-1||S.plates.length>=96)throw Error((lx('Ein Teil passt nicht auf die freie Druckfläche. Abmessungen, Rand und Spülturm prüfen.')))
  const set=new Set(left)
  page.models=page.models.filter(x=>!set.has(x))
  page=nextPlate();page.models=left
  if(original.processProfile)page.processProfile=clone(original.processProfile)
  copyPlateSupply(page,original)
  moved++
 }
 if(!original.models.some(m=>models.includes(m)))S.current=S.plates.length-moved
 const onPlate=S.models.filter(x=>models.includes(x)),first=onPlate[0]
 if(!first)throw Error((lx('Kein Bauteil konnte angeordnet werden.')))
 select(selectAll?onPlate:groupOf(first),false)
 return moved
}
export function autoPlates(){
 let p=S.plate,overflow=arrange(p)
 for(let i=0;overflow.length&&i<24;i++){
  const move=new Set(overflow.flat())
  if(move.size===p.models.length&&!hasTower(p)&&!p.models.some(m=>m.locked))throw Error((lx('Mindestens ein Objekt ist zu groß. Größe oder Ausrichtung prüfen.')))
  p.models=p.models.filter(m=>!move.has(m))
  const next=nextPlate()
  next.models=[...move];p=next;overflow=arrange(p)
 }
 if(overflow.length)throw Error((lx('Für diese Modelle werden mehr als 24 weitere Platten benötigt.')))
 select([],false)
}
export function startDoc(){
 S.name=lx('Unbenannt');S.plates=[newPlate()];S.current=0;S.tool='select';S.showcase=false
 S.slot=1;select([],false);resetHistory();S.previews.clear()
 S.analysis=false;S.tree=false;S.preview=null
 S.renderer?.measure([]);S.renderer?.cutPlane(null)
 S.dirty=false;S.serial++
}
export function appendModels(items,{replaceSample=true,keep=false,auto=true}={}){
 if(!items.length)return
 const empty=replaceSample&&S.showcase&&S.plates.length===1
 if(empty){S.plate.models=[];S.plate.events=[];S.plate.tower=null}
 const first=!S.models.length
 S.showcase=false
 for(let m of items)if(!S.tools[m.slot-1])m.slot=S.slot
 S.models.push(...items)
 if(!keep){
  if(first&&items.length===1)center(items)
  else if(auto){
   let left=arrange(S.plate,{only:items})
   if(left.length)toast('Nicht alles passt auf die Platte. Automatisch verteilen oder verkleinern.','warn')
  }
 }
 if(first&&['Unbenannt','Untitled'].includes(S.name))S.name=cleanName(items[0].name)
 select(items,false)
}
export function checkPlate(plate=S.plate){
 const {tools}=materialsFor(plate)
 const e=bed(),checks=bedCheck(e,tools.length),issues=[]
 const models=plate.models.filter(m=>m.printable),sets=grouped(models)
 if(!models.length)return [{text:'Die Platte ist leer.',level:'block'}]
 const warn=(text,level='warn',id=null)=>issues.push({text,level,id})
 if(e.block)warn(e.block,'block')
 if(e.v==='Custom')warn((lx('Eigene Maschine · Firmware, Nullpunkt und Startsequenz am Gerät abgleichen.')))
 if(e.keepOut?.length)warn((lx('Zusätzliche Sperrflächen schützen die Druckbahn. Leerfahrten und Makros getrennt prüfen.')))
 const active=process(plate)
 if(models.some(m=>m.ears)){
  const issue=earPlateIssue(sets,active,e,tools.length,world,hasTower(plate)?towerRect(plate):null)
  if(issue)warn(issue,'block')
 }
 if(active.make_overhang_printable==='1')warn((lx('Geometrie kann sich an Überhängen ändern.')))
 if(e.tandem){
  const t=tools[0],issue=mateIssue(t,S.meta.materials.find(m=>m.name===t.material),S.inventory.spools||[],S.setup.machine?.feed)
  if(issue)warn(issue,'block')
 }
 if(e.towerUnsupported&&tools.length>1&&active.enable_prime_tower==='1')warn((lx('Für diesen Drucker den Spülturm deaktivieren.')),'block')
 if(e.requiresTower&&tools.length>1&&active.enable_prime_tower==='0'&&towerUse(models,active,plate.events).slots.length>1)warn((lx('Bei mehreren Einzügen braucht diese Düse einen Spülturm.')),'block')
 const purge=models.filter(m=>m.settings?.flush_into_objects==='1')
 if(purge.length){
  if(active.enable_prime_tower==='0'||tools.length<2)warn((lx('Für Spülobjekte sind ein Spülturm und mehrere Filamente erforderlich.')),'block')
  if(new Set(tools.map(t=>t.material)).size>1)warn((lx('Spülobjekte nur mit demselben Materialprofil für alle Plätze verwenden.')),'block')
  for(let m of purge)warn((lx('Mischfarben durch Spülen im Objekt ·')+' ')+m.name,'warn',m.id)
 }
 if(active.print_sequence==='by object')warn((lx('Freiraum für den Druckkopf bei objektweisem Druck kontrollieren.')))
 if(plate.events.some(ev=>ev.type==='temp'))warn((lx('Temperaturverlauf mit Filament und Hotend abgleichen.')))
 const positions=[],footprints=[],separation=separationCheck()
 let checkedContours
 for(let group of sets){
  const main=group.find(m=>m.role==='part')
  if(!main){warn(group[0].name+(' '+lx('ist keinem Bauteil zugeordnet.')),'block',group[0].id);continue}
  const b=combined(group,true)
  if(b.minZ>.002)warn(main.name+(' '+lx('schwebt über dem Druckbett.')),'block',main.id)
  if(b.minZ<-.002||b.maxZ>e.H+.001)warn(main.name+(' '+lx('überschreitet die Bauhöhe.')),'block',main.id)
  for(let m of group.filter(x=>x.role==='part')){
   const b=bounds(m)
   if(checks.bounds(b))continue
   const p=world(m)
   for(let i=0;i<p.length;i+=3){
    let problem=checks.point(p[i],p[i+1],p[i+2])||(i%9===0?checks.triangle(p,i):'')
    if(problem){warn(m.name+' · '+problem,'block',m.id);break}
   }
  }
  const contour=separation.footprint(group.filter(m=>m.role==='part').map(world))
  const possible=positions.some((a,i)=>a.minX<b.maxX-.001&&a.maxX>b.minX+.001&&a.minY<b.maxY-.001&&a.maxY>b.minY+.001&&
    !(checkedContours??=placementVerified(plate,S.serial))&&!separation.between(footprints[i],contour))
  if(possible)warn(lx('Umrisse können sich überschneiden')+' · '+main.name,'warn',main.id)
  footprints.push(contour)
  positions.push(b)
 }
 if(hasTower(plate)){
  const r=towerRect(plate)
  if(!checks.bounds(r)||positions.some(a=>a.minX<r.maxX&&a.maxX>r.minX&&a.minY<r.maxY&&a.maxY>r.minY))warn((lx('Platz für den Spülturm prüfen. Die tatsächliche Größe ergibt sich beim Slicen.')))
 }
 if(models.some(m=>m.hidden))warn((lx('Ausgeblendete Teile mit aktivierter Druckfreigabe werden mitgedruckt.')))
 if(plate.events.some(ev=>ev.z>Math.max(...positions.map(b=>b.maxZ))+.01))warn((lx('Eine Schichtaktion liegt über dem höchsten Bauteil.')))
 return issues
}
