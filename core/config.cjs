'use strict'
const {first,val,bedTypes}=require('./catalog.cjs')
const {filamentVariant}=require('./variant.mjs')
const {headSettings}=require('./heads.mjs')
const {customBed,towerPosition,towerSize}=require('./bed.mjs')
const {checkFeed}=require('./feeds.mjs')
const {towerUse,cfsTowerProfile}=require('./tower-clearance.mjs')
const {normalizeMachine,applyLimits,script,checkTemperature,materialOptions}=require('./machine.mjs')
const {validate}=require('./options.mjs')
const {checkAnycubicFeed}=require('./material-guard.mjs')
const ignore=new Set(('name type inherits include instantiation from version setting_id base_id printer_select_mac compatible_printers compatible_prints filament_id description compatible_printers_condition compatible_prints_condition renamed_from printer_vendor profile_version custom_defined is_custom_defined post_process filament_settings_id print_settings_id printer_settings_id').split(' '))
function number(value,min,max,label){
 const n=Number(value)
 if(typeof value==='boolean'||value==null||String(value).trim()===''||!Number.isFinite(n)||n<min||n>max)throw Error(label+' · zulässig '+min+' bis '+max)
 return n
}
const round=x=>Math.round(x*1e5)/1e5
function requireColor(c){if(!/^#[a-f\d]{6}$/i.test(c))throw Error('Ungültiger Farbwert');return c.toUpperCase()}
const {defaultMatrix}=require('./channels.mjs')
function defineTools(data,job){
 let {e,saved}=data
 const defaults=e.colors.map(color=>({material:job.material||e.fil,color}))
 let input=job.tools||defaults
 if(!Array.isArray(input)||input.length<1||input.length>e.cap)throw Error('Ungültige Werkzeugzahl.')
 let tools=input.map((x,i)=>{
  let material=x.material||e.fil
  if(!data.flist.includes(material))throw Error('Nicht kompatibles Filament · '+material)
  return {material,color:requireColor(x.color||e.colors[i]||'#7E87EC'),overrides:x.overrides||{}}
 })
 let colors=tools.map(t=>t.color),n=tools.length
 let matrix=job.matrix||(e.multi&&n===4?saved.flush_volumes_matrix.split('|').map(Number):defaultMatrix(colors))
 if(!Array.isArray(matrix)||matrix.length!==n*n)throw Error('Spülmatrix passt nicht zur Farbanzahl.')
 matrix=matrix.map((a,i)=>i%(n+1)===0?0:number(a,0,1800,'Spülvolumen'))
 return {tools,colors,n,matrix}
}
function machineAdjustments(e,m,changes={}){
 const item=normalizeMachine(e,changes)
 const shape=customBed(e,item),a={...m}
 if(item.zOffset!=null)a.z_offset=String(item.zOffset)
 for(let key of ['retraction_length','retraction_speed','deretraction_speed','z_hop']){
  if(item[key]!=null)a[key]=e.nozzles.map(()=>String(item[key]))
 }
 if(item.size&&e.v==='Custom'){
  a.printable_area=shape.area.map(([x,y])=>x+'x'+y)
  a.printable_height=String(shape.H)
 }
 const parts=script(e,item,m)
 if(parts){
  a.machine_start_gcode=parts.start
  a.machine_end_gcode=parts.end
  a.emit_machine_limits_to_gcode='0'
 }
 return {shape,machine:a,item}
}
function filamentConfig(data,tool,index,bed){
 const f=data.preset('filament',tool.material),{m}=data
 const {pick,name}=filamentVariant(m,f,index)
 let out={}
 for(let [k,v] of Object.entries(f)){
  if(ignore.has(k)||/password|token|_mac$|host_|^url$/.test(k))continue
  if(Array.isArray(v)&&!v.length)continue
  out[k]=Array.isArray(v)?String(v[pick]??v[0]):String(v)
 }
 const lo=val(out.nozzle_temperature_range_low,140)||140,hi=val(out.nozzle_temperature_range_high,320)||320
 const plate=bedTypes[bed]
 const fields=materialOptions(plate,lo,hi)
 for(let [key,v] of Object.entries(tool.overrides)){
  if(!Object.hasOwn(fields,key))throw Error('Unbekannte Materialoption: '+key)
  const [field,min,max]=fields[key]
  out[field]=String(number(v,min,max,key))
  if(key==='pressure')out.enable_pressure_advance='1'
 }
 if(+out.fan_min_speed>+out.fan_max_speed){
  if(tool.overrides.fanMin!=null||tool.overrides.fanMax!=null)throw Error('Mindestlüfter über Maximum.')
  out.fan_min_speed=out.fan_max_speed
 }
 if(out.filament_flush_temp==='nil')delete out.filament_flush_temp
 return {out,id:f.filament_id||'',variant:name}
}
function config(catalog,job){
 let data=catalog.get(job.id),{e,preset,plist,saved}=data
 if(e.block)throw Error('Profil deaktiviert · '+e.block)
 let processName=job.process||e.proc
 if(!plist.includes(processName))throw Error('Prozess gehört zu einem anderen Drucker.')
 const bed=job.bed||e.bed
 if(e.heatedBed===false&&bed!==e.bed)throw Error('Diese Maschine hat kein Heizbett. Die unbeheizte Platte auswählen.')
 if(!Object.hasOwn(bedTypes,bed))throw Error('Druckplatte prüfen')
 const {machine,shape,item}=machineAdjustments(e,data.m,job.machine)
 const {tools,colors,n,matrix}=defineTools(data,job)
 const q=preset('process',processName)
 let a={}
 for(let obj of [machine,q])for(let [k,v] of Object.entries(obj))if(!ignore.has(k)&&!/password|token|_mac$|host_|^url$/.test(k))a[k]=v
 const filaments=tools.map((t,i)=>filamentConfig(data,t,e.fixedHead??i,bed))
 checkFeed(shape,tools,filaments,bedTypes[bed])
 for(const [index,f] of filaments.entries()){
  checkAnycubicFeed(shape,tools[index].material,f.out,bedTypes[bed],n)
  if(item.feed)f.out.filament_diameter=String(item.feed)
  checkTemperature(shape,f.out,bedTypes[bed])
 }
 for(let k of new Set(filaments.flatMap(f=>Object.keys(f.out)))){
  let fallback=filaments.find(f=>f.out[k]!=null).out[k]
  a[k]=filaments.map(f=>f.out[k]??fallback)
 }
 for(let k of ['printable_area','bed_exclude_area','color_bed_exclude_area','extruder_offset','extruder_colour','extruder_color'])
  if(typeof a[k]==='string')a[k]=a[k].split(',')
 // An omitted exclusion is replaced by a single point by the CLI after import.
 // Set it explicitly so old and effective bed polygons match and no translation is applied.
 if(a.bed_exclude_area==null)a.bed_exclude_area=['0x0']
 if(e.v==='Dremel'&&a.use_relative_e_distances==='0')
  a.before_layer_change_gcode=(a.before_layer_change_gcode||'').replace(/^\s*G92\s+E0(?:\.0*)?\s*$/gm,'')
 if(e.v==='RH3D'&&a.use_firmware_retraction==='1')a.wipe=e.nozzles.map(()=>'0')
 if(e.v==='LONGER'&&e.nozzle===.2&&+a.initial_layer_print_height>=.2)a.initial_layer_print_height='0.16'
 if(a.tree_support_wall_count==='-1'&&e.engine==='cp')a.tree_support_wall_count='0'
 // Some older 3MF presets left E relative without the reset required at a layer change.
 if(['Anycubic','Wanhao','Raise3D'].includes(e.v)&&a.use_relative_e_distances!=='0'){
  for(const key of ['before_layer_change_gcode','layer_change_gcode'])a[key]=(a[key]||'').replace(/^\[layer_num\] @ \[layer_z\]mm$/gm,';[layer_num] @ [layer_z]mm')
  if(!/^\s*G92\s+E0(?:\.0*)?\b/im.test(a.before_layer_change_gcode+'\n'+a.layer_change_gcode))a.before_layer_change_gcode+='\nG92 E0\n'
 }
 // Each selected filament has been reduced to exactly one variant above.
 // Orca's variant table uses 1-based logical slot IDs, independent of physical
 // nozzle numbers. Missing IDs can route every tool to the first flow value.
 if(e.engine==='orca'&&n>1){
  a.filament_self_index=tools.map((_,i)=>String(i+1))
  a.filament_extruder_variant=filaments.map(f=>f.variant)
 }
 if((e.engine==='cp'&&machine.support_filament_nozzle_mapping==='1')||(e.engine==='orca'&&e.nozzles.length>1)){
  const map=tools.map((_,i)=>(e.fixedHead??i%e.nozzles.length)+1)
  a.filament_map_mode='Manual'
  a.filament_map=map.map(String)
  a.filament_map_2=map.map(i=>String(i-1))
 }
 if(n>1){
  const vector=(e.multi&&n===4?saved.flush_volumes_vector.split('|'):Array(n*2).fill('140'))
  const automatic=()=>{
   if(!cfsTowerProfile(shape)&&!shape.feeder)return towerPosition(shape,n,towerSize(shape,n,a))
   const values={...a,...job.settings}
   const activity={...towerUse(job.models,values,job.events),matrix,colors}
   return towerPosition(shape,n,towerSize(shape,n,values,activity))
  }
  const {x,y}=job.tower??automatic()
  a.flush_volumes_matrix=matrix.map(String)
  a.flush_volumes_vector=vector
  a.wipe_tower_x=[String(number(x,e.minX,e.maxX,'Turm X'))]
  a.wipe_tower_y=[String(number(y,e.minY,e.maxY,'Turm Y'))]
  a.enable_prime_tower=e.towerUnsupported?'0':'1'
 }else a.enable_prime_tower='0'
 Object.assign(a,validate(job.settings,e,n,'process',a),{
  printer_settings_id:e.machine,print_settings_id:processName,
  filament_settings_id:tools.map(t=>t.material),filament_ids:filaments.map(f=>f.id),filament_colour:colors,
  curr_bed_type:bed,post_process:[],
 })
 const layer=val(a.layer_height)
 if(first(a.spiral_mode)==='1'&&(n>1&&job.models.some(m=>(m.slot||1)!==1||Object.keys(m.paint?.color||{}).length)||new Set(job.models.filter(m=>!m.role||m.role==='part').map(m=>m.group||m)).size!==1))throw Error('Vasenmodus braucht ein einzelnes Objekt mit einer Farbe auf Platz 1.')
 headSettings(e,a,n)
 if(job.settings?.layer_height!=null&&(layer<e.minLayer-1e-5||layer>e.maxLayer+1e-5))throw Error('Schichthöhe muss zwischen '+e.minLayer+' und '+e.maxLayer+' mm liegen.')
 applyLimits(a,shape)
 return {a,e:shape,tools,colors,n,matrix,bed,processName}
}
module.exports={config,defaultMatrix,defineTools,number,round,machineAdjustments}
