// Estimate a K1 tower from local profile values only. A real slice still has
// the last word on the toolpath and its measured extents.
import {defaultMatrix} from './channels.mjs'
import {readMask} from './annotations.mjs'

const roles=['support_filament','support_interface_filament','wall_filament','sparse_infill_filament','solid_infill_filament','top_surface_filament_id','inner_wall_filament_id','bottom_surface_filament_id']
export function towerUse(models=[],settings={},events=[],known){
 const slots=new Set(known??[])
 let minHeight=Infinity,forced=false
 const height=value=>{
  const h=parseFloat(value)
  if(Number.isFinite(h)&&h>0)minHeight=Math.min(minHeight,h)
 }
 function options(values){
  if(!values)return
  height(values.layer_height)
  for(const key of roles)if(+values[key]>0){
   slots.add(+values[key])
   forced=true
  }
  if(+values.wipe_tower_filament>0)slots.add(+values.wipe_tower_filament)
 }
 options(settings)
 for(const ev of events||[])if(ev.type==='tool')slots.add(ev.tool)
 for(const m of models){
  if(m.printable===false)continue
  if(!known&&(!m.role||m.role==='part')){
   slots.add(m.slot||1)
   for(const slot of Object.values(m.paint?.color||{}))if(slot)slots.add(slot)
   for(const raw of Object.values(m.paint?.detail?.color||{}))for(const slot of readMask(raw,32).stats.keys())if(slot)slots.add(slot)
  }
  options(m.settings)
  options(m.volumeSettings)
  for(const range of m.ranges||[])options(range.settings)
  for(let i=1;i<(m.heights?.length||0);i+=2)height(m.heights[i])
 }
 return {slots:[...slots],forced,minHeight}
}
export function cfsTowerProfile(e){
 return e.engine==='cp'&&e.system==='CFS'&&+e.nozzle===.4&&/^(?:Creality K1(?:C)?(?:\b|_)|SPARKX i8(?:\b|_))/i.test(e.model||e.machine||'')
}

function largestPurge(e,n,settings,activity,slots){
 const valid=m=>Array.isArray(m)&&m.length===n*n
 let matrix=[activity.matrix,settings.flush_volumes_matrix,e.flush].find(valid)
 if(!matrix&&activity.colors?.length===n&&activity.colors.every(c=>/^#[a-f\d]{6}$/i.test(c)))matrix=defaultMatrix(activity.colors)
 // The largest value that defaultMatrix can produce (black to white).
 if(!matrix)return 888
 let volume=0
 for(const i of slots)for(const j of slots){
  if(i===j)continue
  const v=+matrix[(i-1)*n+j-1]
  volume=Math.max(volume,Number.isFinite(v)&&v>=0?v:1800)
 }
 return volume
}
export function cfsClearance(e,count,settings,profile={},activity={}){
 if(count<2||count>4||!cfsTowerProfile(e))return null
 const read=(key,fallback)=>{
  const v=parseFloat(settings[key]??profile[key])
  return Number.isFinite(v)&&v>=0?v:fallback
 }
 const used=[...new Set(activity.slots||[])]
 const valid=used.length>=2&&used.every(i=>Number.isInteger(i)&&i>=1&&i<=count)
 const slots=valid?used:Array.from({length:count},(_,i)=>i+1)
 const purge=e.purgeToTower??(settings.purge_in_prime_tower!=null?String(settings.purge_in_prime_tower)==='1':/_CFS-C/i.test(e.model||e.machine))
 const prime=read('prime_volume',45)
 const material=settings.filament_minimal_purge_on_wipe_tower
 const minimum=Array.isArray(material)?Math.max(15,...material.slice(0,count).map(v=>parseFloat(v)||0)):15
 const flushing=purge?largestPurge(e,count,settings,activity,slots)*read('flush_multiplier',1):0
 const volume=Math.max(minimum,prime,flushing)
 const normal=read('layer_height',.2)||.2
 const h=Math.max(.025,Math.min(normal,read('initial_layer_print_height',.2)||.2,activity.minHeight||Infinity))
 const spacing=Math.max(1,read('wipe_tower_extra_spacing',100)/100)
 const flow=read('wipe_tower_extra_flow',100)
 const extra=flow>=40&&flow<100?100/flow:1
 // The classic CFS primes after changing tools. The CFS-C additionally
 // deposits purge material on the plate. On both, the engine sizes the
 // chamfered footprint in two dimensions. A nominal width is insufficient.
 // Bound the busiest layer by one transition per additional active slot.
 const side=Math.sqrt((slots.length-1)*volume*spacing*extra/h)
 // Corner ribs on the SPARKX extend on both sides of the commanded
 // anchor, outside the nominal brim. Include them before rotation.
 const rib=(settings.prime_tower_enhance_type??profile.prime_tower_enhance_type)==='corner_rib'
 const edge=rib?Math.ceil(read('prime_tower_corner_rib_length',10)/2)+1:0
 const brim=read('prime_tower_brim_width',purge?0:3)+1+edge
 const w=Math.ceil(side*(prime<30?1.24:1.12)+2.5)+2*brim
 const d=Math.ceil(side*1.08+2.5)+2*brim
 return {w,d,brim}
}
