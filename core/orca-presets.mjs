// An import creates named, local copies based on an existing, validated
// printer definition. Nothing here changes the active plate or connection.
import {normalizeMachine,materialOptions,driveOptions,operatingLimits,editableArea,machineCard} from './machine.mjs'
import {materialIssue} from './material-guard.mjs'
import {materialAt} from './variant.mjs'
import {presetReview,presetChanges} from './preset-transfer.mjs'

const single=v=>Array.isArray(v)?v.length&&v.every(x=>x===v[0])?v[0]:undefined:v
const number=value=>{
 const v=single(value)
 return (typeof v==='number'||typeof v==='string'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(v.trim()))&&Number.isFinite(+v)?+v:null
}
const norm=v=>String(v||'').trim().normalize('NFKC').toLowerCase().replace(/[\s_-]+/g,' ')
const exact=(v,w)=>!!v&&norm(v)===norm(w)
const compatible=e=>!e.block&&!e.personal&&!e.pellet&&e.nozzles?.length===1
export const orcaTemplates=catalog=>catalog.filter(compatible)
const names=e=>[e.machine,e.id,e.id.split('/').pop()].map(norm)
function nozzle(item){
 const explicit=number(item.values.nozzle_diameter)
 const implicit=String(item.root||'').match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(?:mm\s*)?nozzle\b/i)
 return explicit??(implicit?Number(implicit[1]):undefined)
}
function hints(item){
 return item.kind==='machine'?[item.root,item.parent,item.name]:item.targets
}
// A short name like K1 or P1 can also occur in another vendor's catalogue.
// Require an exact, unique entry. The UI confirms every non-exact mapping.
export function matchOrca(item,catalog){
 const model=single(item.values.printer_model),diameter=nozzle(item)
 const choices=catalog.filter(e=>compatible(e)&&(!diameter||diameter===+e.nozzle)&&(!model||exact(e.model,model)))
 const targets=new Set(hints(item).map(norm).filter(Boolean))
 const found=choices.filter(e=>names(e).some(s=>targets.has(s)))
 if(found.length===1)return found[0].id
 if(model&&diameter&&choices.length===1)return choices[0].id
 return ''
}
export function defaultOrcaTarget(items,catalog,active){
 const machines=items.filter(p=>p.kind==='machine')
 const printerIds=new Set(machines.map(p=>matchOrca(p,catalog)).filter(Boolean))
 if(printerIds.size===1)return [...printerIds][0]
 if(!machines.length){
  const first=new Set(items.map(p=>matchOrca(p,catalog)).filter(Boolean))
  if(first.size===1)return [...first][0]
 }
 return catalog.find(e=>e.id===active&&compatible(e))?.id||''
}
function rectangle(values){
 const p=values.printable_area
 if(!Array.isArray(p)||p.length!==4)return null
 const corners=p.map(s=>String(s).match(/^\s*(\d+(?:\.\d+)?)\s*[xX,]\s*(\d+(?:\.\d+)?)\s*$/))
 if(corners.some(c=>!c))return null
 const x=corners.map(v=>+v[1]),y=corners.map(v=>+v[2])
 const width=Math.max(...x),depth=Math.max(...y)
 if(!width||!depth)return null
 const found=new Set()
 for(let i=0;i<4;i++){
  const j=(i+1)%4
  if(![0,width].includes(x[i])||![0,depth].includes(y[i])||x[i]!==x[j]&&y[i]!==y[j])return null
  found.add(x[i]+','+y[i])
 }
 return found.size===4?{width,depth}:null
}
const same=(a,b)=>a===b||typeof a==='number'&&Number.isFinite(+b)&&Math.abs(a-Number(b))<1e-6
const reject=(r,source,reason='invalid')=>{r.ignored.push({source,reason})}
function offer(r,key,source,before,after,unit='',label='',risk=''){
 if(same(after,before)){r.identical++;return}
 r.choices.push({key,source,before,after,unit,label,risk})
}
function skipRemaining(r,seen){
 for(const k of Object.keys(r.item.values))if(!seen.has(k))reject(r,k,'unsupported')
}
function printer(r,e){
 const v=r.item.values
 const seen=new Set(['printer_model','nozzle_diameter','printer_variant'])
 if(v.nozzle_diameter!=null&&(Array.isArray(v.nozzle_diameter)&&v.nozzle_diameter.length!==1||number(v.nozzle_diameter)!==+e.nozzle))r.block='nozzle'
 if(nozzle(r.item)&&nozzle(r.item)!==+e.nozzle)r.block='nozzle'
 if(v.printer_model!=null&&!exact(single(v.printer_model),e.model))r.block='printer'
 if(r.block)return
 for(const [key,label,low,high,unit,base] of driveOptions){
  // Calibration against the physical plate remains a separate operation.
  if(key==='zOffset'||v[key]==null)continue
  seen.add(key)
  const n=number(v[key])
  if(n===null||n<low||n>high){reject(r,key);continue}
  offer(r,key,key,e.machineData[base],n,unit,label,'motion')
 }
 if(v.printable_area!=null||v.printable_height!=null){
  seen.add('printable_area');seen.add('printable_height')
  const box=v.printable_area==null?{width:e.W,depth:e.D}:rectangle(v)
  const height=v.printable_height==null?e.H:number(v.printable_height)
  const source=v.printable_area!=null?'printable_area':'printable_height'
  if(!editableArea(e)||!box||box.width>e.W||box.depth>e.D||!height||height>e.H||height<5||box.width<20||box.depth<20)reject(r,source)
  else{
   const dims=o=>[o.width,o.depth,o.height].join(' × ')
   const before=dims({width:e.W,depth:e.D,height:e.H})
   r.size={...box,height,kind:'rect',origin:'corner'}
   offer(r,'size',source,before,dims(r.size),'mm','Bauraum','motion')
  }
 }
 // Machine speed axes are not equivalent to a process speed. Only import
 // limits that have a direct physical interpretation for both systems.
 for(const [key,source,base] of [['acceleration','machine_max_acceleration_extruding',e.machineData.maxAccel],
  ['maxTemp','nozzle_temperature_max',e.maxTemp],['maxBed','bed_temperature_max',e.maxBed]]){
  if(v[source]==null)continue
  seen.add(source)
  const [,label,min,upper,unit]=operatingLimits.find(row=>row[0]===key)
  const cap=e.operation?.[key]??base,n=number(v[source])
  if(n===null||!(cap>0)||n<min||n>Math.min(cap,upper)){reject(r,source);continue}
  offer(r,key,source,cap,n,unit,label,'limit')
 }
 skipRemaining(r,seen)
}
const materialNames={temp:'Düsentemperatur',firstTemp:'Düse · erste Schicht',plate:'Betttemperatur',firstPlate:'Bett · erste Schicht',
  flow:'Flussverhältnis',volumetric:'Maximaler Volumenstrom',fanMin:'Lüfterminimum',fanMax:'Lüftermaximum',
  density:'Dichte',price:'Preis pro kg',pressure:'Pressure Advance'}
const units={temp:'°C',firstTemp:'°C',plate:'°C',firstPlate:'°C',volumetric:'mm³/s',density:'g/cm³',fanMin:'%',fanMax:'%'}
export function orcaMaterials(item,e){
 const type=single(item.values.filament_type)
 const diameter=number(item.values.filament_diameter)
 const materials=e.materials.filter(f=>(!type||exact(f.type,type))&&(!diameter||diameter===+f.diameter))
 const preferred=materials.find(f=>exact(f.name,item.root)||exact(f.name,item.name))||
   materials.find(f=>exact(f.name.split('@')[0],item.root?.split('@')[0]))||
   materials.find(f=>f.name===e.fil)||materials.find(f=>/^generic /i.test(f.name))||materials[0]
 return {materials,preferred}
}
function filament(r,e,selection){
 const v=r.item.values
 if(v.filament_type!=null&&!single(v.filament_type)||v.filament_diameter!=null&&!(number(v.filament_diameter)>0)){
  r.block='material';return
 }
 const {materials,preferred}=orcaMaterials(r.item,e)
 const match=selection?materials.find(x=>x.name===selection):preferred
 const base=match&&materialAt(e,match.name,1)
 if(!base){r.block='material';return}
 r.base=base.name
 r.fallback=!selection&&!exact(base.name,r.item.root)&&!exact(base.name,r.item.name)&&!single(v.filament_type)
 const low=Math.max(140,base.low||140),high=Math.min(base.high||320,e.maxTemp||500,e.operation?.maxTemp||500)
 const beds=base.bedTemps?.[e.bed]||[]
 const defaults={...base,firstTemp:base.initial,plate:beds[0],firstPlate:beds[1]}
 const seen=new Set(['filament_type','filament_diameter','enable_pressure_advance','filament_vendor'])
 for(const [key,[source,min,max]] of Object.entries(materialOptions(e.machineData.bedTypes[e.bed],low,high))){
  if(v[source]==null)continue
  seen.add(source)
  const n=number(v[source])
  const cap=['plate','firstPlate'].includes(key)?Math.min(max,e.operation?.maxBed??max,e.maxBed??max):
   key==='volumetric'?Math.min(max,e.operation?.flow??max):max
  if(n===null||n<min||n>cap||key==='pressure'&&!['1',1,true,'true'].includes(single(v.enable_pressure_advance))){
   reject(r,source);continue
  }
  offer(r,key,source,defaults[key],n,units[key]||'',materialNames[key],units[key]==='°C'?'heat':'')
 }
 const field=['default_filament_colour','filament_colour','filament_color'].find(k=>v[k]!=null)
 if(field){
  seen.add(field)
  const c=single(v[field])
  if(typeof c==='string'&&/^#[a-f0-9]{6}(?:[a-f0-9]{2})?$/i.test(c))offer(r,'color',field,e.colors[0],c.slice(0,7).toUpperCase(),'','Farbe')
  else reject(r,field)
 }
 skipRemaining(r,seen)
}

function processReview(r,e,selection){
 const base=e.processes.find(p=>p.name===selection||
   !selection&&(exact(p.name,r.item.root)||exact(p.name,r.item.name)))?.name
 r.base=base||e.proc
 r.fallback=!base
 const review=presetReview({kind:'JSON',values:r.item.values,notes:[]},e,e.colors.length,
   {process:r.base,settings:{}})
 Object.assign(r,{review,choices:review.choices,ignored:review.ignored,identical:review.identical})
}
export function reviewOrca(item,e,selection=''){
 const r={item,target:e.id,choices:[],ignored:[],identical:0,base:e.machine,block:'',fallback:false}
 if(!compatible(e))r.block='printer'
 else if(item.broken)r.block='parent'
 else if(item.kind==='machine')printer(r,e)
 else if(item.kind==='filament')filament(r,e,selection)
 else if(item.kind==='process')processReview(r,e,selection)
 else r.block='printer'
 if(!r.block&&!r.choices.length&&!r.identical)r.block='empty'
 return r
}
export function orcaSelection(r,e,keys,setup){
 if(r.block||r.target!==e.id||!compatible(e))throw Error('Das Profil passt nicht zum Zielgerät.')
 const keep=new Set(keys)
 const selected=r.choices.filter(row=>keep.has(row.key))
 if(selected.length!==keep.size||!keep.size&&r.choices.length)throw Error('Wähle mindestens eine Änderung aus.')
 const values=Object.fromEntries(selected.map(row=>[row.key,row.after]))
 switch(r.item.kind){
  case 'machine':{
   const machine={operation:{}}
   for(const [key,v] of Object.entries(values)){
    if(key==='size')machine.size=r.size
    else if(operatingLimits.some(a=>a[0]===key))machine.operation[key]=v
    else machine[key]=v
   }
   const normalized=normalizeMachine(e,machine)
   const card=machineCard(e,r.item.name,{...setup,machine:normalized})
   return {setup:card.setup}
  }
  case 'filament':{
   const {color=e.colors[0],...overrides}=values
   const f=materialAt(e,r.base,1)
   const problem=materialIssue(e,f,e.bed,overrides,e.colors.length)
   if(problem)throw Error(problem)
   if((overrides.fanMin??f.fanMin)>(overrides.fanMax??f.fanMax))throw Error('Das Lüfterminimum liegt über dem Maximum.')
   return {id:e.id,material:r.base,color,overrides}
  }
  case 'process':{
   const {process,settings}=keep.size?presetChanges(r.review,e,e.colors.length,keep):{process:r.base,settings:{}}
   return {id:e.id,process,settings,intent:null}
  }
  default:throw Error('Das Profil passt nicht zum Zielgerät.')
 }
}
const lists={machine:'machines',filament:'materials',process:'processes'}
export function orcaCopies(rows,e,profiles,setup,uid){
 if(!rows.length)throw Error('Wähle mindestens ein Profil aus.')
 const out={machines:[],materials:[],processes:[]}
 for(const row of rows){
  const item=row.review.item
  const list=lists[item.kind]
  const scope=[...(profiles[list]||[]),...out[list]].filter(x=>list==='machines'||x.id===e.id)
  const used=new Set(scope.map(x=>norm(x.name)))
  const input=(row.name||item.name).trim().slice(0,84)||item.name
  let name=input
  for(let n=2;used.has(norm(name));n++)name=input+' ('+n+')'
  const copy=orcaSelection(row.review,e,row.keys,setup)
  const id=uid()
  if(list==='machines')out[list].push({name,id,setup:{...copy.setup,preset:id}})
  else out[list].push({name,uid:id,...copy})
 }
 return out
}
