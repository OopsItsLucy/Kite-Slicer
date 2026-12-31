'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const legacy=require('../core/anycubic-legacy.cjs')
const anycubic=require('../core/anycubic.cjs')
const {profileBounds,asPoints,bedTypes}=require('../core/catalog.cjs')
const {bedCheck,customBed,rect}=require('../core/bed.mjs')
const {normalizeMachine,checkOutput,checkTemperature}=require('../core/machine.mjs')
const {materialIssue,checkAnycubicFeed,profileNote}=require('../core/material-guard.mjs')
const expected=[
 // model, width or diameter, height, max. bed, max. nozzle, material set
 ['i3 Mega',210,205,60,230,'PLA'],
 ['Mega Pro',210,205,60,240,'PLA TPU'],
 ['Mega X',300,305,80,240,'PLA PETG TPU'],
 ['Mega SE',220,250,80,240,'PLA PETG TPU'],
 ['Mega Zero',220,250,0,240,'PLA TPU'],
 ['Mega Zero 2.0',220,250,80,240,'PLA PETG TPU'],
 ['4Max',215,300,50,230,'PLA'],
 ['Kossel Pulley (Linear)',180,300,60,230,'PLA'],
 ['Kossel Linear Plus',210,270,60,230,'PLA']
]
function stock(){
 return {machine:{fdm_machine_common:{}},machine_model:{},process:{fdm_process_common:{}},
  filament:Object.fromEntries(['PLA','TPU','PETG'].map(k=>['Generic '+k+' @Anycubic',{}]))}
}
function device(name){
 const model='Anycubic '+name,printer=model+' 0.4 nozzle',db=stock()
 legacy.addProfiles(db)
 const raw=db.machine[printer]
 const area=profileBounds(asPoints(raw.printable_area))
 const meta={...area,v:'Anycubic',model,machine:printer,nozzle:.4,nozzles:[.4],H:+raw.printable_height,...legacy.features(model)}
 const linked=group=>Object.values(group).filter(p=>p.compatible_printers?.includes(printer))
 return {raw,meta,model,printer,info:db.machine_model[model],materials:linked(db.filament),processes:linked(db.process)}
}
test('Legacy profiles are additive, do not overwrite stock records and have no cross-vendor fallback',()=>{
 const db=stock()
 const before=structuredClone(db)
 legacy.addProfiles(db)
 assert.equal(Object.keys(db.machine).length-1,9)
 assert.equal(Object.keys(db.machine_model).length,9)
 assert.equal(Object.keys(db.process).length-1,45)
 assert.equal(Object.keys(db.filament).length-3,17)
 const applied=structuredClone(db)
 legacy.addProfiles(db)
 assert.deepEqual(db,applied)
 for(const [type,section] of Object.entries(before))for(const [id,p] of Object.entries(section))assert.deepEqual(db[type][id],p)
 for(const key of ['Anycubic Mega Zero 1','Anycubic i3 Mega S','Anycubic 4Max Pro','Anycubic Kobra X','__proto__','toString',null])assert.equal(legacy.features(key),null)
 const original=stock(),name='Anycubic Mega X 0.4 nozzle'
 original.machine[name]={name,source:'present'}
 legacy.addProfiles(original)
 assert.deepEqual(original.machine[name],{name,source:'present'})
 assert.ok(!Object.values(original.process).some(p=>p.compatible_printers?.includes(name)))
 assert.ok(!Object.values(original.filament).some(p=>p.compatible_printers?.includes(name)))
 const partial=stock()
 delete partial.filament['Generic TPU @Anycubic']
 legacy.addProfiles(partial)
 assert.ok(!Object.values(partial.filament).some(f=>f.inherits?.includes('TPU')))
 for(const key of ['machine','process','filament','machine_model']){
  const absent=stock()
  delete absent[key]
  const snapshot=structuredClone(absent)
  legacy.addProfiles(absent)
  assert.deepEqual(absent,snapshot)
 }
})
for(const [short,width,height,maxBed,maxTemp,types] of expected){
 test(short+' · verified area, exclusive material assignments, layer grades and operating limits',()=>{
  const {raw,model,meta:e,info,printer,materials,processes}=device(short)
  const delta=short.startsWith('Kossel')
  assert.deepEqual(legacy.features(model),anycubic.features(model))
  assert.equal(e.cap,1)
  assert.equal(e.system,'')
  assert.equal(e.heatedBed,maxBed>0)
  assert.equal(info.heatedBed,maxBed>0)
  assert.equal(info.default_bed_type,maxBed?'High Temp Plate':'Cool Plate')
  assert.equal(e.operation.maxBed,maxBed)
  assert.equal(e.operation.maxTemp,maxTemp)
  assert.equal(e.maxBed,maxBed)
  assert.equal(e.maxTemp,maxTemp)
  assert.deepEqual([e.W,e.D,e.H],[width,width,height])
  assert.equal(e.circle,delta)
  assert.equal(e.rectangle,!delta)
  assert.deepEqual([e.cx,e.cy],delta?[0,0]:[width/2,width/2])
  assert.deepEqual(raw.nozzle_diameter,['0.4'])
  assert.deepEqual(raw.extruder_offset,['0x0'])
  assert.equal(raw.printer_technology,'FFF')
  assert.equal(raw.gcode_flavor,'marlin')
  assert.equal(raw.use_relative_e_distances,'1')
  assert.equal(raw.emit_machine_limits_to_gcode,'0')
  assert.equal(raw.support_multi_bed_types,'0')
  assert.equal(+raw.machine_max_speed_z,delta?10:4)
  assert.deepEqual(raw.travel_speed_z,raw.machine_max_speed_z)
  assert.equal(+raw.machine_max_speed_x,e.operation.travelSpeed)
  assert.equal(+raw.machine_max_speed_y,e.operation.travelSpeed)
  assert.equal(+raw.machine_max_acceleration_x,e.operation.acceleration)
  assert.equal(+raw.machine_max_acceleration_y,e.operation.acceleration)
  assert.equal(+raw.max_nozzle_temperature,maxTemp)
  assert.equal(profileNote(e),raw.printer_notes)
  assert.ok(raw.printer_notes.length>50)
  assert.deepEqual(processes.map(p=>+p.layer_height),[.12,.16,.2,.24,.28])
  assert.equal(raw.default_print_profile,processes[2].name)
  assert.deepEqual(raw.default_filament_profile,['PLA @'+model])
  assert.equal(info.default_materials,raw.default_filament_profile[0])
  for(const p of processes){
   assert.deepEqual(p.compatible_printers,[printer])
   assert.ok(+p.layer_height>=+raw.min_layer_height&&+p.layer_height<=+raw.max_layer_height)
   assert.equal(+p.initial_layer_print_height,.2)
   assert.equal(+p.skirt_loops,maxBed?2:3)
   assert.equal(+p.travel_speed,e.operation.travelSpeed)
   assert.equal(+p.inner_wall_speed,e.operation.printSpeed)
   assert.equal(+p.default_acceleration,e.operation.acceleration)
  }
  assert.deepEqual(materials.map(f=>f.filament_type[0]).sort(),types.split(' ').sort())
  for(const f of materials){
   assert.deepEqual(f.compatible_printers,[printer])
   assert.deepEqual(f.filament_diameter,['1.75'])
   assert.deepEqual(f.filament_start_gcode,[''])
   assert.deepEqual(f.filament_end_gcode,[''])
   assert.ok(+f.filament_max_volumetric_speed<=e.operation.flow)
   assert.ok(+f.nozzle_temperature_range_high<=maxTemp)
   assert.doesNotThrow(()=>checkAnycubicFeed(e,f.name,f,bedTypes[info.default_bed_type],1))
   assert.doesNotThrow(()=>checkTemperature(e,f,bedTypes[info.default_bed_type]))
   for(const surface of Object.values(bedTypes))for(const suffix of ['_temp','_temp_initial_layer']){
    const v=+f[surface+suffix]
    if(surface==='hot_plate'&&maxBed)assert.ok(v>0&&v<=maxBed)
    else assert.equal(v,0)
   }
  }
  const check=bedCheck(e)
  assert.equal(check.point(e.cx,e.cy,e.H),'')
  assert.ok(check.point(e.cx,e.cy,e.H+.1))
  assert.ok(check.point(e.maxX+.01,e.cy))
  for(const [key,value] of Object.entries(e.operation))assert.throws(()=>normalizeMachine(e,{operation:{[key]:value+1}}))
  assert.throws(()=>normalizeMachine(e,{feed:2.85}))
  assert.throws(()=>normalizeMachine(e,{sequence:'custom'}))
  assert.throws(()=>normalizeMachine(e,{size:{width:width+1,depth:width,height}}))
  assert.throws(()=>checkOutput(e,{maxBed:maxBed+1}))
  assert.throws(()=>checkOutput(e,{maxTemp:maxTemp+1}))
  assert.throws(()=>checkOutput(e,{maxTravel:e.operation.travelSpeed+1}))
  assert.throws(()=>checkOutput(e,{maxSpeed:e.operation.printSpeed+1}))
 })
}
test('Kossel templates use inscribed, centrally positioned polygons and check both diagonal and clipped paths',()=>{
 for(const [short,width] of expected.filter(([name])=>name.startsWith('Kossel'))){
  const {meta:e}=device(short)
  const r=width/2,check=bedCheck(e)
  assert.equal(e.area.length,96)
  for(const [x,y] of e.area)assert.ok(Math.hypot(x,y)<=r&&Math.hypot(x,y)>r-.00002)
  assert.equal(check.point(-r,0),'')
  assert.equal(check.point(0,-r),'')
  assert.ok(check.point(-r+.5,r-.5))
  assert.ok(check.point(r*.71,r*.71))
  assert.equal(check.point(r*.7,r*.7),'')
  assert.equal(check.bounds(rect(-8,-8,16,16)),true)
  assert.equal(check.bounds(rect(r-14,r-14,12,12)),false)
  assert.equal(check.segment(-r+1,0,r-1,0),false)
  assert.equal(check.segment(0,0,r-5,r-5),true)
  const changed=customBed(e,normalizeMachine(e,{keepOut:[{x:-3,y:-5,w:6,d:10}]}))
  assert.equal(bedCheck(changed).segment(-r+1,0,r-1,0),true)
  assert.throws(()=>normalizeMachine(e,{size:{width:120,depth:120,height:120}}))
 }
})
test('The cold Mega Zero requires two explicit zeroes while the heated model needs positive temperatures',()=>{
 const c=device('Mega Zero').meta,h=device('Mega Zero 2.0').meta
 const material={type:'PLA',name:'PLA',temp:205,initial:210,low:190,high:230,bedTemps:{cold:[0,0],hot:[55,60]}}
 assert.equal(materialIssue(c,material,'cold'),'')
 assert.equal(materialIssue(h,material,'hot'),'')
 assert.ok(materialIssue(c,material,'hot'))
 assert.ok(materialIssue(h,material,'cold'))
 assert.ok(materialIssue(c,material,'missing'))
 assert.ok(materialIssue(h,material,'missing'))
 assert.ok(materialIssue({...c,heatedBed:undefined},material,'cold'))
 assert.ok(materialIssue({...c,operation:{...c.operation,maxBed:60}},material,'cold'))
 for(const field of ['plate','firstPlate']){
  for(const value of [-1,1,55,Infinity,NaN])assert.ok(materialIssue(c,material,'cold',{[field]:value}))
  assert.ok(materialIssue(h,material,'hot',{[field]:0}))
 }
 assert.equal(customBed(c,{operation:{flow:3}}).operation.maxBed,0)
})
test('Start and end snippets are local FFF templates with no automatic probing or tool changes',()=>{
 for(const [name] of expected){
  const {raw,meta}=device(name)
  assert.equal(raw.machine_pause_gcode,'')
  assert.equal(raw.change_filament_gcode,'')
  assert.equal(raw.time_lapse_gcode,'')
  for(const command of (raw.machine_start_gcode+'\n'+raw.machine_end_gcode).split('\n')){
   assert.match(command,/^(?:G(?:1|21|28|90|92)|M(?:83|84|104|107|109|140|190|400))\b/)
  }
  assert.match(raw.machine_start_gcode,/M109 S\[first_layer_temperature\]\nG92 E0$/)
  if(meta.circle){
   assert.match(raw.machine_start_gcode,/^G28$/m)
   assert.doesNotMatch(raw.machine_start_gcode,/^G1 /m)
   assert.doesNotMatch(raw.machine_end_gcode,/M84/)
  }else{
   assert.match(raw.machine_start_gcode,/G28 X0 Y0\nG28 Z0\nG1 Z5 F240/)
   assert.match(raw.machine_end_gcode,/M84$/)
  }
  if(meta.heatedBed){
   assert.match(raw.machine_start_gcode,/M140 S\[first_layer_bed_temperature\]/)
   assert.match(raw.machine_start_gcode,/M190 S\[first_layer_bed_temperature\]/)
   assert.match(raw.machine_end_gcode,/M140 S0/)
  }else assert.doesNotMatch(raw.machine_start_gcode+raw.machine_end_gcode,/M1(?:40|90)/)
 }
 assert.match(device('Mega Pro').raw.printer_notes,/Laserbaugruppe entfernen/)
 assert.match(device('Mega Zero').raw.printer_notes,/ohne Heizbett/)
})
