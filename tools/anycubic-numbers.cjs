'use strict'
// Optional, reproducible transcription of technical measurements from the public
// manufacturer's profiles. The build uses the checked-in table. It needs no
// other slicer. Never copy scripts, paths or executable settings.
const fs=require('node:fs'),path=require('node:path')
const inputs={
 machine:'min_layer_height max_layer_height nozzle_height retraction_length retraction_speed deretraction_speed z_hop extruder_clearance_radius extruder_clearance_height_to_rod extruder_clearance_height_to_lid machine_max_speed_x machine_max_speed_y machine_max_speed_z machine_max_speed_e machine_max_acceleration_x machine_max_acceleration_y machine_max_acceleration_z machine_max_acceleration_e machine_max_acceleration_extruding machine_max_acceleration_travel machine_max_acceleration_retracting machine_max_jerk_x machine_max_jerk_y machine_max_jerk_z machine_max_jerk_e',
 process:'layer_height initial_layer_print_height line_width outer_wall_line_width inner_wall_line_width top_surface_line_width initial_layer_line_width sparse_infill_line_width internal_solid_infill_line_width support_line_width initial_layer_speed initial_layer_infill_speed outer_wall_speed inner_wall_speed top_surface_speed sparse_infill_speed internal_solid_infill_speed gap_infill_speed bridge_speed support_speed support_interface_speed travel_speed default_acceleration initial_layer_acceleration outer_wall_acceleration top_surface_acceleration wall_loops top_shell_layers bottom_shell_layers top_shell_thickness bottom_shell_thickness',
 filament:'filament_density filament_flow_ratio filament_max_volumetric_speed nozzle_temperature nozzle_temperature_initial_layer nozzle_temperature_range_low nozzle_temperature_range_high textured_plate_temp textured_plate_temp_initial_layer hot_plate_temp hot_plate_temp_initial_layer fan_min_speed fan_max_speed filament_retraction_length filament_retraction_speed'
}
const names=Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.split(' ')]))
function makeTable(root){
 const d={}
 for(let type in inputs){
  const files=fs.readdirSync(path.join(root,type)).filter(n=>n.endsWith('.json')).sort()
  const records=d[type]=new Map()
  for(let f of files){
   const data=JSON.parse(fs.readFileSync(path.join(root,type,f),'utf8').replace(/^\uFEFF/,''))
   records.set(f.slice(0,-5),data)
  }
 }
 function facts(type,key){
  const seen=new Set(),merged={}
  while(key&&d[type].has(key)){
   if(seen.has(key))throw Error('Preset loop')
   seen.add(key)
   const obj=d[type].get(key)
   for(let field of names[type])if(!(field in merged)&&Object.hasOwn(obj,field))merged[field]=obj[field]
   key=obj.inherits
  }
  return names[type].map(field=>{
   const value=Array.isArray(merged[field])?merged[field][0]:merged[field]
   return typeof value==='string'&&/^-?\d+(\.\d+)?$/.test(value)&&Math.abs(+value)<200000?+value:null
  })
 }
 const groups={}
 for(let [key] of d.machine){
  const match=key.match(/^Anycubic Kobra (2(?: Pro| Plus| Max| Neo)?|3(?: Max)?(?: V2)?|4|S1(?: Max)?|X) (0\.\d+) nozzle$/)
  if(!match)continue
  const group=groups[match[1]+'/'+match[2]]={m:facts('machine',key),p:{},f:{}}
  for(let [n] of d.process){
   if(!n.endsWith('@'+key)||!/^0\.\d+mm Standard @/.test(n))continue
   const values=facts('process',n)
   if(values[0])group.p[String(values[0])]=values
  }
  for(let [n] of d.filament){
   if(!n.endsWith('@'+key))continue
   const x=n.match(/^Anycubic (PLA|PLA Matte|PLA High Speed|PLA Silk|PLA\+|PETG|TPU|ABS) @/)
   if(!x||x[1]==='ABS'&&['4','X'].includes(match[1]))continue
   const row=facts('filament',n)
   if(row[3]&&row[4]&&row[2])group.f[x[1]]=row
  }
 }
 return {names,groups}
}
if(require.main===module){
 const [dir,out]=process.argv.slice(2)
 if(!dir||!out)throw Error('Pass the manufacturer profile root and a new filename.')
 const {names,groups}=makeTable(dir)
 const tab=Object.entries(groups).map(([k,v])=>JSON.stringify(k)+': '+JSON.stringify(v)).join(',\n')
 fs.writeFileSync(out,'{\n"names": '+JSON.stringify(names)+',\n"groups": {\n'+tab+'\n}\n}\n',{flag:'wx'})
 console.log('Information sets',Object.keys(groups).length)
}
module.exports={makeTable}
