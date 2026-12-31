// Preset columns describe a nozzle/drive combination. They are independent
// of the logical filament slots seen by the user or a material changer.
const at=(values,i)=>Array.isArray(values)?values[i]??values[0]:values
export function filamentVariant(machine,preset,index=0){
 const drive=at(machine.extruder_type,index)||'Direct Drive'
 const volume=at(machine.default_nozzle_volume_type,index)||'Standard'
 const columns=preset.filament_extruder_variant
 const list=Array.isArray(columns)?columns:columns?[columns]:[]
 let pick=list.indexOf(drive+' '+volume)
 if(pick<0)pick=list.indexOf(drive+' Standard')
 if(pick<0)pick=list.findIndex(name=>String(name).startsWith(drive+' '))
 if(pick<0)pick=0
 return {pick,name:list[pick]||drive+' '+volume}
}
export function filamentValues(preset,pick){
 if(!pick)return preset
 const selected={...preset}
 for(const [key,value] of Object.entries(selected))if(Array.isArray(value)&&value.length)selected[key]=at(value,pick)
 return selected
}
export function materialForSlot(material,slot=1){
 return material?.byNozzle?.[slot-1]??material
}
export function materialAt(meta,name,slot=1){
 return materialForSlot(meta.materials.find(t=>t.name===name),slot)
}
