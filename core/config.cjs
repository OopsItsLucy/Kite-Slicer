'use strict'
const {first,val,list,bedTypes,profileBounds}=require('./catalog.cjs')
const {validate}=require('./options.mjs')
const ignore=new Set(('name type inherits include instantiation from version setting_id base_id printer_select_mac compatible_printers compatible_prints filament_id description compatible_printers_condition compatible_prints_condition renamed_from printer_vendor profile_version custom_defined is_custom_defined post_process filament_settings_id print_settings_id printer_settings_id').split(' '))
function number(value,min,max,label){
 const n=Number(value)
 if(typeof value==='boolean'||value==null||String(value).trim()===''||!Number.isFinite(n)||n<min||n>max)throw Error(label+' · zulässig '+min+' bis '+max)
 return n
}
const round=x=>Math.round(x*1e5)/1e5
function requireColor(c){if(!/^#[a-f\d]{6}$/i.test(c))throw Error('Ungültiger Farbwert');return c.toUpperCase()}
function defaultMatrix(colors){
 // Initial estimate only. A dark-to-light transition is assigned a larger purge volume.
 const intensity=c=>{let [r,g,b]=c.match(/[a-f\d]{2}/gi).map(v=>parseInt(v,16));return .2126*r+.7152*g+.0722*b}
 return colors.flatMap((c,i)=>colors.map((t,j)=>i===j?0:Math.round(Math.max(320,480+Math.max(0,intensity(t)-intensity(c))*1.6))))
}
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
 let shape={...e},a={...m}
 if(changes.zOffset!=null){
  a.z_offset=String(number(changes.zOffset,-1,1,'Z-Offset'));shape.offset=+a.z_offset
 }
 for(let [key,low,high] of [['retraction_length',0,20],['retraction_speed',1,120],['deretraction_speed',1,120],['z_hop',0,5]]){
  if(changes[key]!=null)a[key]=e.nozzles.map(()=>String(number(changes[key],low,high,key)))
 }
 if(changes.size){
  const {width,depth,height}=changes.size
  if(!e.rectangle||e.minX!==0||e.minY!==0)throw Error('Nur rechteckige Profile mit Ursprung vorn links sind skalierbar.')
  const custom=e.v==='Custom'
  let w=number(width,20,custom?2000:e.W,'Breite'),d=number(depth,20,custom?2000:e.D,'Tiefe'),h=number(height,5,custom?2000:e.H,'Höhe')
  Object.assign(shape,profileBounds([[0,0],[w,0],[w,d],[0,d]]),{H:h})
  if(custom){
   a.printable_area=['0x0',w+'x0',w+'x'+d,'0x'+d]
   a.printable_height=String(h)
  }
  // Restrict the workspace without changing start or end coordinates supplied by the manufacturer.
 }
 return {shape,machine:a}
}
function filamentConfig(data,tool,index,bed){
 const f=data.preset('filament',tool.material),{m}=data
 const drive=list(m.extruder_type)[index]||first(m.extruder_type)||'Direct Drive'
 const variant=list(f.filament_extruder_variant)
 const pick=Math.max(0,variant.indexOf(drive+' Standard'))
 let out={}
 for(let [k,v] of Object.entries(f)){
  if(ignore.has(k)||/password|token|_mac$|host_|^url$/.test(k))continue
  if(Array.isArray(v)&&!v.length)continue
  out[k]=Array.isArray(v)?String(v[pick]??v[0]):String(v)
 }
 const lo=val(f.nozzle_temperature_range_low,140)||140,hi=val(f.nozzle_temperature_range_high,320)||320
 const plate=bedTypes[bed]
 const fields={temp:['nozzle_temperature',lo,hi],firstTemp:['nozzle_temperature_initial_layer',lo,hi],plate:[plate+'_temp',0,130],firstPlate:[plate+'_temp_initial_layer',0,130],flow:['filament_flow_ratio',.7,1.3],volumetric:['filament_max_volumetric_speed',.1,100],fanMin:['fan_min_speed',0,100],fanMax:['fan_max_speed',0,100],density:['filament_density',.1,10],price:['filament_cost',0,9999],pressure:['pressure_advance',0,1]}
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
 return {out,id:f.filament_id||''}
}
function config(catalog,job){
 let data=catalog.get(job.id),{e,preset,plist,saved}=data
 if(e.block)throw Error('Profil deaktiviert · '+e.block)
 let processName=job.process||e.proc
 if(!plist.includes(processName))throw Error('Prozess gehört zu einem anderen Drucker.')
 const bed=job.bed||e.bed
 if(!Object.hasOwn(bedTypes,bed))throw Error('Druckplatte prüfen')
 const {machine,shape}=machineAdjustments(e,data.m,job.machine)
 const {tools,colors,n,matrix}=defineTools(data,job)
 const q=preset('process',processName)
 let a={}
 for(let obj of [machine,q])for(let [k,v] of Object.entries(obj))if(!ignore.has(k)&&!/password|token|_mac$|host_|^url$/.test(k))a[k]=v
 const filaments=tools.map((t,i)=>filamentConfig(data,t,i,bed))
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
 if(e.engine==='cp'&&machine.support_filament_nozzle_mapping==='1'){
  const map=tools.map((_,i)=>i%e.nozzles.length+1)
  a.filament_map_mode='Manual'
  a.filament_map=map.map(String)
  a.filament_map_2=map.map(i=>String(i-1))
 }
 if(n>1){
  const vector=(e.multi&&n===4?saved.flush_volumes_vector.split('|'):Array(n*2).fill('140'))
  const x=job.tower?.x??e.minX+12,y=job.tower?.y??Math.max(e.minY+12,e.maxY-(e.multi?65:e.system==='MMU'?40+14*n:62))
  a.flush_volumes_matrix=matrix.map(String)
  a.flush_volumes_vector=vector
  a.wipe_tower_x=[String(number(x,e.minX,e.maxX,'Turm X'))]
  a.wipe_tower_y=[String(number(y,e.minY,e.maxY,'Turm Y'))]
  a.enable_prime_tower='1'
 }else a.enable_prime_tower='0'
 Object.assign(a,validate(job.settings,e,n,'process',a),{
  printer_settings_id:e.machine,print_settings_id:processName,
  filament_settings_id:tools.map(t=>t.material),filament_ids:filaments.map(f=>f.id),filament_colour:colors,
  curr_bed_type:bed,post_process:[],
 })
 const layer=val(a.layer_height)
 if(first(a.spiral_mode)==='1'&&(n>1&&job.models.some(m=>(m.slot||1)!==1||Object.keys(m.paint?.color||{}).length)||new Set(job.models.filter(m=>!m.role||m.role==='part').map(m=>m.group||m)).size!==1))throw Error('Vasenmodus braucht ein einzelnes Objekt mit einer Farbe auf Platz 1.')
 if(n===1)a.enable_prime_tower='0'
 if(job.settings?.layer_height!=null&&(layer<e.minLayer-1e-5||layer>e.maxLayer+1e-5))throw Error('Schichthöhe muss zwischen '+e.minLayer+' und '+e.maxLayer+' mm liegen.')
 return {a,e:shape,tools,colors,n,matrix,bed,processName}
}
module.exports={config,defaultMatrix,defineTools,number,round,machineAdjustments}
