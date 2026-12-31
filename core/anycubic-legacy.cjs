'use strict'
// Original, conservative FFF-only profiles. The JSON contains geometry,
// capabilities and operator notes. All executable template text lives here.
// Source documents and differences from other presets are in ANYCUBIC-ALT.md.
const rows = require('./anycubic-legacy-models.json')
const byModel = new Map(rows.map(row => [row.model,row]))
const grades = [
 ['0.12','Fine'],['0.16','Optimal'],['0.20','Standard'],['0.24','Draft'],['0.28','Extra Draft'],
]
const temperatures = {
 PLA:  {low:190, high:230, first:210, run:205, bed:55, initialBed:60, flow:6},
 PETG: {low:220, high:240, first:240, run:235, bed:75, initialBed:75, flow:5},
 TPU:  {low:200, high:240, first:230, run:225, bed:35, initialBed:35, flow:2.4},
}
const materialName = (model,type) => type+' @'+model
const processName = (model,[height,title]) => height+'mm '+title+' @'+model
const printerName = model => model+' 0.4 nozzle'
const delta = row => row.kind==='delta'
const fourMax = row => row.model==='Anycubic 4Max'
const zero = row => row.model==='Anycubic Mega Zero'
const bedTitle = row => row.heatedBed?'High Temp Plate':'Cool Plate'

// These are the limits of the application presets, not advertised hardware
// maxima. Only the ranges used by the selected materials are exposed.
function features(model) {
 const row=byModel.get(model)
 if(!row)return null
 const maxTemp=Math.max(...row.materials.map(k=>temperatures[k].high))
 const maxBed=!row.heatedBed?0:fourMax(row)?50:row.materials.includes('PETG')?80:60
 const operation={
  maxTemp,maxBed,printSpeed:fourMax(row)?40:50,travelSpeed:fourMax(row)?60:80,
  acceleration:400,flow:6,
 }
 return {cap:1,system:'',maxTemp,maxBed,heatedBed:row.heatedBed,legacyNote:row.note,operation}
}
function area(row) {
 const [w,d]=row.area
 if(!delta(row))return ['0x0',w+'x0',w+'x'+d,'0x'+d]
 // An inscribed polygon matches the native engine, viewer and path checks.
 // No point lies outside the nominal circumference after decimal rounding.
 return Array.from({length:96},(_,i)=>{
  const a=i*Math.PI/48
  const coord=n=>Math.trunc(n*1e5)/1e5
  return coord(w/2*Math.cos(a))+'x'+coord(d/2*Math.sin(a))
 })
}
function sequence(row) {
 // Keep the first extrusion on the process skirt. No blind purge strip,
 // probing command, persistent setting update, parking move or laser macro.
 const start=['G21','G90','M83','M107']
 if(row.heatedBed)start.push('M140 S[first_layer_bed_temperature]')
 if(delta(row)){
  // All towers home together at the top. Do not descend to a fixed Z.
  start.push('G28')
 }else{
  start.push('G28 X0 Y0','G28 Z0','G1 Z5 F240')
 }
 if(row.heatedBed)start.push('M190 S[first_layer_bed_temperature]')
 start.push('M109 S[first_layer_temperature]','G92 E0')
 const end=['M400','M104 S0']
 if(row.heatedBed)end.push('M140 S0')
 end.push('M107')
 // Do not actively drop power to a delta carriage above the print.
 if(!delta(row))end.push('M84')
 return {
  machine_start_gcode:start.join('\n'),machine_end_gcode:end.join('\n'),
  machine_pause_gcode:'',change_filament_gcode:'',time_lapse_gcode:'',
  before_layer_change_gcode:'G92 E0',layer_change_gcode:'',
 }
}
function machine(row,name) {
 const {operation:limits}=features(row.model)
 const retract=delta(row)?5:zero(row)?7:fourMax(row)?4:6
 const list=n=>[String(n)]
 return {
  name,type:'machine',from:'system',instantiation:'true',inherits:'fdm_machine_common',
  printer_technology:'FFF',printer_model:row.model,printer_variant:'0.4',printer_settings_id:name,
  printer_notes:row.note,nozzle_diameter:['0.4'],min_layer_height:['0.10'],max_layer_height:['0.28'],
  gcode_flavor:'marlin',use_relative_e_distances:'1',use_firmware_retraction:'0',
  emit_machine_limits_to_gcode:'0',enable_arc_fitting:'disabled',disable_m73:'1',
  printable_area:area(row),printable_height:String(row.area[2]),bed_exclude_area:[],extruder_offset:['0x0'],
  support_multi_bed_types:'0',max_nozzle_temperature:list(limits.maxTemp),thumbnails:[],
  machine_max_speed_x:list(limits.travelSpeed),machine_max_speed_y:list(limits.travelSpeed),
  machine_max_speed_z:list(delta(row)?10:4),travel_speed_z:list(delta(row)?10:4),machine_max_speed_e:['25'],
  machine_max_acceleration_x:list(limits.acceleration),machine_max_acceleration_y:list(limits.acceleration),
  machine_max_acceleration_z:['50'],machine_max_acceleration_e:['1000'],
  machine_max_acceleration_extruding:list(limits.acceleration),machine_max_acceleration_travel:list(limits.acceleration),
  machine_max_acceleration_retracting:['1000'],
  retraction_length:list(retract),retraction_speed:['25'],deretraction_speed:['25'],z_hop:['0.2'],
  default_print_profile:processName(row.model,grades[2]),default_filament_profile:[materialName(row.model,'PLA')],
  ...sequence(row),
 }
}
function addProcess(db,row,printer,grade) {
 const name=processName(row.model,grade)
 if(Object.hasOwn(db.process,name))return
 const {operation}=features(row.model)
 const speed=String(operation.printSpeed),first=String(Math.min(20,operation.printSpeed/2))
 db.process[name]={
  name,type:'process',from:'system',instantiation:'true',inherits:'fdm_process_common',compatible_printers:[printer],
  layer_height:String(+grade[0]),initial_layer_print_height:'0.2',wall_loops:'3',
  enable_arc_fitting:'disabled',skirt_loops:zero(row)?'3':'2',skirt_distance:'3',skirt_height:'1',
  initial_layer_speed:first,initial_layer_infill_speed:first,skirt_speed:first,
  outer_wall_speed:fourMax(row)?'28':'32',inner_wall_speed:speed,sparse_infill_speed:speed,internal_solid_infill_speed:speed,
  top_surface_speed:'30',gap_infill_speed:'30',support_speed:'36',support_interface_speed:'30',
  bridge_speed:'24',travel_speed:String(operation.travelSpeed),
  default_acceleration:'400',initial_layer_acceleration:'250',outer_wall_acceleration:'300',
  inner_wall_acceleration:'400',travel_acceleration:'400',top_surface_acceleration:'300',
 }
}
function addMaterial(db,row,printer,type) {
 const name=materialName(row.model,type),inherits='Generic '+type+' @Anycubic'
 if(Object.hasOwn(db.filament,name)||!Object.hasOwn(db.filament,inherits))return
 const spec=temperatures[type],out={
  name,type:'filament',from:'system',instantiation:'true',inherits,compatible_printers:[printer],
  filament_type:[type],filament_vendor:['Generic'],filament_diameter:['1.75'],
  nozzle_temperature_range_low:[String(spec.low)],nozzle_temperature_range_high:[String(spec.high)],
  nozzle_temperature:[String(spec.run)],nozzle_temperature_initial_layer:[String(spec.first)],
  filament_max_volumetric_speed:[String(spec.flow)],enable_pressure_advance:['0'],
  filament_start_gcode:[''],filament_end_gcode:[''],
 }
 // Each printer has one stock surface. Override *every* inherited field,
 // including the two startup and running values on the original Mega Zero.
 for(const field of ['textured_plate','hot_plate','cool_plate','eng_plate','supertack_plate','textured_cool_plate']){
  const heated=row.heatedBed&&field==='hot_plate'
  out[field+'_temp']=[String(heated?(fourMax(row)?50:spec.bed):0)]
  out[field+'_temp_initial_layer']=[String(heated?(fourMax(row)?50:spec.initialBed):0)]
 }
 db.filament[name]=out
}
function addProfiles(db) {
 if(!db?.machine?.fdm_machine_common||!db.process?.fdm_process_common||!db.filament?.['Generic PLA @Anycubic']||!db.machine_model)return
 for(const row of rows){
  const name=printerName(row.model)
  if(Object.hasOwn(db.machine,name))continue
  if(!Object.hasOwn(db.machine_model,row.model))db.machine_model[row.model]={
   name:row.model,model_id:row.model,machine_tech:'FFF',default_materials:materialName(row.model,'PLA'),
   default_bed_type:bedTitle(row),heatedBed:row.heatedBed,
  }
  db.machine[name]=machine(row,name)
  for(const grade of grades)addProcess(db,row,name,grade)
  for(const type of row.materials)addMaterial(db,row,name,type)
 }
}
module.exports={addProfiles,features}
