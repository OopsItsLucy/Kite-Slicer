// Only process values which match our own schema can cross application boundaries.
import {options,check,supportsScope} from './options.mjs'

const aliases={
 perimeters:'wall_loops',fill_density:'sparse_infill_density',fill_pattern:'sparse_infill_pattern',
 top_solid_layers:'top_shell_layers',bottom_solid_layers:'bottom_shell_layers',
 top_solid_min_thickness:'top_shell_thickness',bottom_solid_min_thickness:'bottom_shell_thickness',
 fill_angle:'infill_direction',infill_overlap:'infill_wall_overlap',
 support_material:'enable_support',support_material_buildplate_only:'support_on_build_plate_only',
 support_material_spacing:'support_base_pattern_spacing',support_material_contact_distance:'support_top_z_distance',
 support_material_interface_layers:'support_interface_top_layers',support_material_extruder:'support_filament',
 support_material_interface_extruder:'support_interface_filament',support_material_speed:'support_speed',
 infill_speed:'sparse_infill_speed',external_perimeter_speed:'outer_wall_speed',perimeter_speed:'inner_wall_speed',
 first_layer_height:'initial_layer_print_height',first_layer_speed:'initial_layer_speed',top_solid_infill_speed:'top_surface_speed',
 solid_infill_speed:'internal_solid_infill_speed',bridge_flow_ratio:'bridge_flow',external_fill_pattern:'top_surface_pattern',
 top_fill_pattern:'top_surface_pattern',bottom_fill_pattern:'bottom_surface_pattern',perimeter_generator:'wall_generator',
 thin_walls:'detect_thin_wall',skirts:'skirt_loops',skirt_distance:'skirt_distance',
 elephant_foot_compensation:'elefant_foot_compensation',ironing:'ironing_type',spiral_vase:'spiral_mode',
 seam_position:'seam_position',extrusion_width:'line_width',external_perimeter_extrusion_width:'outer_wall_line_width',
 perimeter_extrusion_width:'inner_wall_line_width',first_layer_extrusion_width:'initial_layer_line_width',
 infill_extrusion_width:'sparse_infill_line_width',brim_separation:'brim_object_gap'
}
// No imported 3MF can supply a start script, tool-change script, machine limit,
// output filename or post-processing step. Imported speed changes require opt-in.
const portable=new Set(('layer_height initial_layer_print_height wall_loops wall_sequence wall_generator sparse_infill_pattern sparse_infill_density top_shell_layers bottom_shell_layers top_shell_thickness bottom_shell_thickness top_surface_pattern bottom_surface_pattern infill_direction infill_wall_overlap detect_thin_wall enable_support support_type support_style support_threshold_angle support_on_build_plate_only support_base_pattern_spacing support_top_z_distance support_bottom_z_distance support_interface_top_layers support_interface_bottom_layers support_filament support_interface_filament support_critical_regions_only support_object_xy_distance support_base_pattern support_interface_pattern support_interface_spacing tree_support_tip_diameter tree_support_branch_angle tree_support_branch_diameter tree_support_wall_count brim_type brim_width brim_object_gap skirt_loops skirt_distance skirt_height skirt_speed ironing_type ironing_speed ironing_flow ironing_spacing seam_position seam_gap fuzzy_skin fuzzy_skin_thickness fuzzy_skin_point_distance alternate_extra_wall detect_overhang_wall enable_overhang_speed extra_perimeters_on_overhangs bridge_no_support bridge_flow bridge_angle only_one_wall_top spiral_mode top_surface_speed inner_wall_speed outer_wall_speed sparse_infill_speed internal_solid_infill_speed support_speed support_interface_speed bridge_speed initial_layer_speed initial_layer_infill_speed overhang_1_4_speed overhang_2_4_speed overhang_3_4_speed overhang_4_4_speed gap_infill_speed travel_speed small_perimeter_speed wall_filament sparse_infill_filament solid_infill_filament inner_wall_filament_id top_surface_filament_id bottom_surface_filament_id internal_solid_filament_id sparse_infill_filament_id').split(' '))
export function aliasedKey(key){return Object.hasOwn(aliases,key)?aliases[key]:key}
function translated(k,v,meta){
 const key=aliasedKey(k)
 let val=Array.isArray(v)?v[0]:v
 if(k==='enable_arc_fitting'&&meta.engine==='orca'&&['0','1'].includes(String(val)))val=+val?'enabled':'disabled'
 if(k==='ironing')val=val===true||String(val)==='1'?'top':'no ironing'
 if(k==='perimeter_generator'&&typeof val==='string')val=val.toLowerCase()
 if(key.endsWith('_pattern')){
  if(val==='rectilinear'&&meta.engine==='cp')val='zig-zag'
  if(val==='zig-zag'&&meta.engine==='orca')val='rectilinear'
  if(val==='quarter_cubic'&&meta.engine==='orca')val='quartercubic'
  if(val==='quartercubic'&&meta.engine==='cp')val='quarter_cubic'
 }
 if(key==='fuzzy_skin'){
  if(val==='none'&&meta.engine==='orca')val='disabled_fuzzy'
  if(val==='disabled_fuzzy'&&meta.engine==='cp')val='none'
 }
 return [key,val]
}
export function readIni(text){
 return Object.fromEntries([...String(text).matchAll(/^[ \t]*;?[ \t]*([a-z][a-z_0-9]{0,62})[ \t]*=[ \t]*([^\r\n]+)/gmi)].map(([,k,v])=>[k,v.trim()]))
}
export function projectOptions(source){
 const data=Object.create(null)
 for(let [k,v] of Object.entries(source||{})){
  if(!portable.has(aliasedKey(k)))continue
  if(Array.isArray(v))v=v[0]
  if(['string','boolean','number'].includes(typeof v)&&String(v).length<82)data[k]=v
 }
 return data
}
export function processInput(data,meta,tools,scope='process',portableOnly=false){
 const settings={},ignored=[],{byKey}=options(meta.engine)
 for(let [k,v] of Object.entries(data||{})){
  const [key,val]=translated(k,v,meta)
  if(!Object.hasOwn(byKey,key)||!supportsScope(key,scope)||portableOnly&&!portable.has(key)){ignored.push(k);continue}
  try{settings[key]=check(key,val,meta,tools,scope)}catch{ignored.push(k)}
 }
 return {settings,ignored}
}
export const isSpeed=key=>key.endsWith('_speed')&&!key.startsWith('enable_')
export function filterObject(m,meta,count,includeSpeed=false,portableOnly=true){
 let ignored=0
 const fields=(items,scope)=>{
  const normalized=processInput(items,meta,count,scope,portableOnly)
  ignored+=normalized.ignored.length
  return Object.fromEntries(Object.entries(normalized.settings).filter(([k])=>includeSpeed||!isSpeed(k)))
 }
 m.settings=fields(m.settings,'object')
 m.volumeSettings=fields(m.volumeSettings,'part')
 let prev=0
 m.ranges=(m.ranges||[]).filter(r=>{
  if(!Number.isFinite(r.from)||!Number.isFinite(r.to)||r.from<prev||r.to<=r.from||r.to>meta.H){ignored++;return false}
  r.settings=fields(r.settings,'range')
  if(!Object.keys(r.settings).length)return false
  prev=r.to
  return true
 })
 const h=m.heights||[]
 if(h.length&&(h.length<4||h.length%2||h.length>40000||h.some((x,i)=>!Number.isFinite(x)||(i%2?(x<meta.minLayer||x>meta.maxLayer):(x<0||x>meta.H||i>0&&x<h[i-2]))))){
  m.heights=[];ignored++
 }
 return ignored
}
export function slotFields(data,fn){
 for(let [k,v] of Object.entries(data||{})){
  if(/_filament(?:_id)?$/.test(k)&&Number.isInteger(+v)&&+v>0&&+v<=32)data[k]=String(fn(+v))
 }
 return data
}
