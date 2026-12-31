// Preflight estimate only. The native slice rechecks measured paths against
// the plate, excluded zones and the occupied footprints before use.
import {defaultMatrix} from './channels.mjs'
function matrixVolume(count,slots,a,activity){
 const good=x=>Array.isArray(x)&&x.length===count*count
 let grid=good(activity.matrix)?activity.matrix:a.flush_volumes_matrix
 if(!good(grid)&&activity.colors?.length===count&&activity.colors.every(c=>/^#[a-f\d]{6}$/i.test(c)))grid=defaultMatrix(activity.colors)
 if(!good(grid))return 888*slots.length
 let total=0
 for(const from of slots){
  let largest=0
  for(const to of slots)if(from!==to){
   const amount=+grid[(from-1)*count+to-1]
   largest=Math.max(largest,Number.isFinite(amount)&&amount>=0?amount:1800)
  }
  total+=largest
 }
 return total
}
export function feedClearance(e,count,settings={},profile={},activity={}){
 if(!e?.feeder||!Number.isInteger(count)||count<2||count>e.feeder.slots)return null
 const a={...profile,...settings}
 const read=(key,other)=>{
  const v=parseFloat(a[key])
  return Number.isFinite(v)?v:other
 }
 const active=[...new Set(activity.slots||[])]
 const valid=active.length>=2&&active.every(i=>Number.isInteger(i)&&i>=1&&i<=count)
 const slots=valid?active:Array.from({length:count},(_,i)=>i+1)
 const n=slots.length,d=+e.nozzle||.4
 const h=Math.max(.025,Math.min(read('layer_height',d/2),read('initial_layer_print_height',d/2),activity.minHeight||Infinity))
 const min=Array.isArray(a.filament_minimal_purge_on_wipe_tower)?Math.max(...a.filament_minimal_purge_on_wipe_tower.map(v=>+v||0)):15
 const qidi=e.feeder.kind==='qidi'&&(a.wipe_tower_type??'type1')==='type1'
 // The QIDI type-1 planner uses per-filament volumes. MAX4, PLUS5 and
 // Smart5 stock profiles use 30 mm³ for every material. Other QIDI rows
 // fall back to the process volume. A 150 % infill pitch and tip-forming
 // strokes require more space than the nominal purge volume by itself.
 const perTool=a.filament_prime_volume
 const preset=qidi&&/^Qidi X-(?:Max 4|Plus 5|Smart 5)$/.test(e.model)?30:read('prime_volume',45)
 const prime=Math.max(15,min,...slots.map(slot=>{
  const v=parseFloat(Array.isArray(perTool)?perTool[slot-1]??perTool[0]:perTool)
  return qidi?(v>0?v:preset):read('prime_volume',45)
 }))
 let volume=n*(qidi?1.55*prime+18:prime)
 // On a type-2 tower only explicit on-plate purging uses the matrix.
 if(!qidi&&(String(a.purge_in_prime_tower)==='1'||e.purgeToTower===true)){
  volume=Math.max(volume,matrixVolume(count,slots,a,activity)*Math.max(0,read('flush_multiplier',1)))
 }
 const spacing=Math.max(1,qidi?read('prime_tower_infill_gap',150)/150:read('wipe_tower_extra_spacing',100)/100)
 const area=volume*spacing/h
 const offset=Math.max(0,...(e.offsets||[]).flat().map(x=>Math.abs(x)||0))
 const margin=read('prime_tower_brim_width',3)
 const height=Math.max(0,+activity.height||0)
 const brim=(margin<0?(height?Math.min(8,height*.08):8):margin)+1+offset
 const floor=Math.min(60,Math.max(14,.18*height))
 const extra=Math.max(0,read('wipe_tower_extra_rib_length',0))*.72+Math.max(0,read('wipe_tower_rib_width',8)-8)
 const padding=2+d*n*(qidi?1.15:1)
 if(a.wipe_tower_wall_type==='rectangle'){
  const width=Math.max(3,read('prime_tower_width',35))
  return {w:Math.ceil(width+2*brim+2),d:Math.ceil(Math.max(floor,area/Math.max(1,width-2*d))+padding+2*brim),brim}
 }
 const side=Math.ceil(Math.max(floor,Math.sqrt(area))+padding+extra+2*brim)
 return {w:side,d:side,brim}
}
