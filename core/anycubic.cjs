'use strict'
// Additional FFF profiles and numeric overrides. Sources, assumptions and
// hardware limitations are documented in docs/ANYCUBIC.md. Only constants and
// checked-in macros are used. No settings from the network are evaluated.
const {groups,names}=require('./anycubic-numbers.json')
const legacy=require('./anycubic-legacy.cjs')
const limits={
 Go:[260,110,1],
 '2':[260,110,1],'2 Pro':[260,110,1],'2 Neo':[260,110,1],'2 Plus':[260,90,1],'2 Max':[260,90,1],
 '3':[300,110,8],'3 V2':[300,110,8],'3 Max':[300,90,8],'3 Max V2':[300,90,8],
 '4':[300,100,8],S1:[320,120,16],'S1 Max':[350,120,16],X:[300,100,19]
}
function features(model){
 const key=String(model||'').replace(/^Anycubic Kobra /,'')
 if(!Object.hasOwn(limits,key))return legacy.features(model)
 const [maxTemp,maxBed,cap]=limits[key]
 const system=cap===1?'':key==='X'?'ACE GEN 2':key==='4'||cap===16?'ACE 2 Pro':'ACE'
 const zone=key==='3'?{exclusion:[[0,0],[2.5,0],[2.5,255],[0,255],[0,255],[255,255],[255,252.5],[0,252.5],[255,255],[252.5,255],[252.5,0],[255,0],[0,0],[0,2.5],[255,2.5],[255,0]]}:{}
 return {maxTemp,maxBed,cap,system,...zone,operation:{maxTemp,maxBed,...(key==='Go'?{printSpeed:100,travelSpeed:100,acceleration:1000,flow:9}:{})}}
}
const modelName=model=>'Anycubic Kobra '+model
const machineName=(model,d)=>modelName(model)+' '+d+' nozzle'
const vec=new Set('min_layer_height max_layer_height retraction_length retraction_speed deretraction_speed z_hop'.split(' '))
function table(type,values){
 const data={}
 names[type].forEach((key,i)=>{
  const n=values[i]
  if(n==null||!Number.isFinite(n))return
  const isList=type==='filament'||type==='machine'&&(vec.has(key)||key.startsWith('machine_max_'))
  data[key]=isList?[String(n)]:String(n)
 })
 return data
}
const rectangle=(x,y)=>['0x0',x+'x0',x+'x'+y,'0x'+y]
function addMaterial(db,printer,name,raw){
 const source=name.startsWith('PLA')?'PLA':name
 const key='Anycubic '+name+' @'+printer
 const values=table('filament',raw)
 const low=+values.nozzle_temperature_range_low,high=+values.nozzle_temperature_range_high
 const first=+values.nozzle_temperature_initial_layer,temperature=+values.nozzle_temperature
 const m=db.machine[printer]
 const {maxTemp,maxBed}=features(m.printer_model)
 // A few data sheets contradict their own range. Do not silently clamp
 // requested material temperatures or extend the specified safe interval.
 if(!(low>=140&&first>=low&&temperature>=low&&first<=Math.min(high,maxTemp)&&temperature<=Math.min(high,maxTemp)))return
 if(![values.hot_plate_temp,values.hot_plate_temp_initial_layer,values.textured_plate_temp,values.textured_plate_temp_initial_layer].every(x=>Number(x)>0&&Number(x)<=maxBed))return
 values.nozzle_temperature_range_high=[String(Math.min(high,maxTemp))]
 const generic='Generic '+source+' @Anycubic'
 if(!Object.hasOwn(db.filament,generic))return
 const previous=db.filament[key]
 const entry={type:'filament',inherits:generic,from:'system',...previous,name:key,
  instantiation:'true',compatible_printers:[printer],filament_type:[source],filament_vendor:['Anycubic'],...values}
 db.filament[key]=entry
}
function addProcess(db,printer,layer,values){
 const number=parseFloat(layer)
 const baseName=number.toFixed(2)+'mm '
 const choices=Object.keys(db.process).filter(v=>v.startsWith(baseName)&&v.endsWith('@'+printer))
 const key=choices.find(v=>v.includes(' Standard @'))||choices.find(v=>v.includes(' Draft @')||v.includes(' Optimal @'))||(baseName+'Standard @'+printer)
 const previous=db.process[key]
 const m=db.machine[printer]
 if(+m.min_layer_height>number+1e-6||+m.max_layer_height<number-1e-6)return
 const numeric=table('process',values)
 db.process[key]={type:'process',name:key,instantiation:'true',inherits:'fdm_process_common',from:'system',
   ...(previous||{}),compatible_printers:[printer],...numeric,layer_height:String(number)}
 return key
}
function addGo(db){
 const model=modelName('Go'),printer=machineName('Go',.4)
 if(db.machine[printer])return
 const mat='PLA · Kobra Go'
 const q='0.20mm Standard @'+model
 db.machine_model[model]={name:model,model_id:model,default_materials:mat,machine_tech:'FFF'}
 const one=['0.4']
 db.machine[printer]={
  type:'machine',inherits:'fdm_machine_common',name:printer,printer_model:model,printer_variant:'0.4',
  from:'system',instantiation:'true',printer_technology:'FFF',printer_settings_id:printer,
  nozzle_diameter:one,nozzle_type:'brass',min_layer_height:['0.1'],max_layer_height:['0.28'],
  gcode_flavor:'marlin2',use_relative_e_distances:'1',printable_area:rectangle(220,220),printable_height:'250',
  machine_max_speed_x:['100'],machine_max_speed_y:['100'],machine_max_speed_z:['5'],machine_max_speed_e:['25'],
  machine_max_acceleration_x:['1000'],machine_max_acceleration_y:['1000'],machine_max_acceleration_z:['100'],
  machine_max_acceleration_extruding:['1000'],machine_max_acceleration_travel:['1000'],emit_machine_limits_to_gcode:'0',
  retraction_length:['4'],retraction_speed:['25'],deretraction_speed:['25'],z_hop:['0.3'],
  extruder_type:['Bowden'],default_print_profile:q,default_filament_profile:[mat],
  support_multi_bed_types:'1',bed_exclude_area:[],extruder_offset:['0x0'],thumbnails:[],
  // Start without an extra XY purge strip. A two-loop skirt primes the nozzle.
  machine_start_gcode:['G21','G90','M83','M140 S[first_layer_bed_temperature]','G28','M420 S1','M190 S[first_layer_bed_temperature]','M109 S[first_layer_temperature]','G92 E0'].join('\n'),
  machine_end_gcode:['M400','M104 S0','M140 S0','M107','M84'].join('\n'),
  machine_pause_gcode:'',change_filament_gcode:''
 }
 for(let [mm,title] of [['0.12','Fine'],['0.16','Optimal'],['0.20','Standard'],['0.24','Draft'],['0.28','Extra Draft']]){
  const name=mm+'mm '+title+' @'+model
  db.process[name]={type:'process',name,from:'system',instantiation:'true',inherits:'0.20mm Standard @Anycubic Kobra',
    compatible_printers:[printer],layer_height:String(+mm),initial_layer_print_height:'0.2',
    skirt_loops:'2',skirt_distance:'3',outer_wall_speed:'35',inner_wall_speed:'55',travel_speed:'95',
    initial_layer_speed:'18',initial_layer_infill_speed:'25',sparse_infill_speed:'60',internal_solid_infill_speed:'50',
    top_surface_speed:'32',default_acceleration:'650',travel_acceleration:'800',bridge_speed:'25'}
 }
 for(let type of ['PLA','PETG','TPU']){
  const name=type+' · Kobra Go'
  db.filament[name]={type:'filament',name,from:'system',inherits:'Generic '+type+' @Anycubic',instantiation:'true',compatible_printers:[printer],filament_max_volumetric_speed:[type==='TPU'?'2.5':type==='PETG'?'6':'8']}
 }
}
function addProfiles(db){
 addGo(db)
 for(let [id,data] of Object.entries(groups)){
  const [model,size]=id.split('/'),d=Number(size),name=machineName(model,size),title=modelName(model)
  const previous=db.machine[name]
  const source=model==='4'?'X':model
  const original=previous||db.machine[machineName(source,.4)]
  if(!original)continue
  if(!db.machine_model[title])db.machine_model[title]={name:title,model_id:title,machine_tech:'FFF',default_materials:'Anycubic PLA @'+name}
  const machine={...original,printer_model:title,name,printer_settings_id:name,printer_variant:size,nozzle_diameter:[size]}
  if(!previous||model==='2 Pro')Object.assign(machine,table('machine',data.m))
  if(model==='4'){
   Object.assign(machine,{
     printable_area:rectangle(260,260),printable_height:'260',bed_exclude_area:[],thumbnails:['230x110'],thumbnails_format:'PNG',
     default_print_profile:'',default_filament_profile:[],machine_pause_gcode:'M600',
     machine_start_gcode:'G9111 bedTemp=[first_layer_bed_temperature] extruderTemp=[first_layer_temperature[initial_tool]]\nM117',
     machine_end_gcode:'M400\nM140 S0\nM104 S0\nM107\nM84',
     change_filament_gcode:'; FLUSH_START\nT[next_extruder]\n; FLUSH_END',
     purge_in_prime_tower:'0',single_extruder_multi_material:'1',machine_max_speed_x:['600'],machine_max_speed_y:['600']
   })
   delete machine.setting_id
  }else if(model==='2 Pro'){
   machine.machine_start_gcode=machine.machine_start_gcode.replace(/^G1 Y226 F1800\b/m,'G1 Y222 F1800')
   machine.machine_pause_gcode='M600'
  }else if(model==='3'){
   // The active select-tool command is common to Kobra 3 and Kobra 3 V2.
   const base=db.machine[machineName('3 V2',.4)]
   if(base?.change_filament_gcode?.includes('T[next_extruder]'))machine.change_filament_gcode=base.change_filament_gcode
   machine.machine_pause_gcode='M600'
   // The bundled engine expects one outline with reversed winding on the
   // inside. For the editor and post-check we use four explicit strips.
   machine.bed_exclude_area=['0x0','255x0','255x255','0x255','0x0','2.5x2.5','2.5x252.5','252.5x252.5','252.5x2.5','2.5x2.5']
  }
  if(!previous)delete machine.setting_id
  db.machine[name]=machine
  // Existing projects keep their process names. Add missing layer presets,
  // using measured values rather than scaling a default by nozzle diameter.
  const available=[]
  for(let [layer,values] of Object.entries(data.p)){
   const existing=Object.keys(db.process).find(v=>v.split(' ')[0]===Number(layer).toFixed(2)+'mm'&&v.endsWith('@'+name))
   const key=existing&&model!=='2 Pro'?existing:addProcess(db,name,layer,values)
   if(key)available.push({name:key,layer:Number(layer)})
  }
  if(!previous||!db.process[machine.default_print_profile]){
   const best=available.sort((a,b)=>Math.abs(a.layer-d*.5)-Math.abs(b.layer-d*.5))[0]
   if(best)machine.default_print_profile=best.name
  }
  for(const [kind,row] of Object.entries(data.f)){
   if(!db.filament['Anycubic '+kind+' @'+name]||model==='2 Pro')addMaterial(db,name,kind,row)
  }
  if(!previous){
   let pla='Anycubic PLA @'+name
   if(!db.filament[pla]){
    pla='Generic PLA @'+name
    db.filament[pla]={name:pla,type:'filament',from:'system',inherits:'Generic PLA @Anycubic',compatible_printers:[name],
     instantiation:'true',filament_vendor:['Generic'],filament_max_volumetric_speed:['8'],filament_type:['PLA']}
   }
   machine.default_filament_profile=[pla]
  }
 }
 legacy.addProfiles(db)
}
module.exports={addProfiles,features}
