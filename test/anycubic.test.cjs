'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {features,addProfiles}=require('../core/anycubic.cjs')
const {normalizeMachine}=require('../core/machine.mjs')
const {towerSize,customBed,bedCheck}=require('../core/bed.mjs')
const {materialIssue,checkAnycubicFeed}=require('../core/material-guard.mjs')
const area={v:'Anycubic',model:'Anycubic Kobra 2 Pro',...features('Anycubic Kobra 2 Pro')}
const pla={name:'PLA',type:'PLA',low:190,high:230,temp:215,initial:220,bedTemps:{plate:[55,60]}}
test('Kobra 2 Pro, Go and 4 retain distinct extents, hardware and start routines',()=>{
 const name='Anycubic Kobra 2 Pro 0.4 nozzle', four='Anycubic Kobra 4 0.4 nozzle'
 const data={machine:{[name]:{machine_start_gcode:'G28\nG1 Y226 F1800\nG92 E0',machine_pause_gcode:'M0'},'Anycubic Kobra X 0.4 nozzle':{machine_start_gcode:'TEST'}},machine_model:{},process:{},filament:{'Generic PLA @Anycubic':{}}}
 addProfiles(data)
 assert.equal(data.machine[name].machine_start_gcode,'G28\nG1 Y222 F1800\nG92 E0')
 assert.equal(data.machine[name].machine_pause_gcode,'M600')
 assert.deepEqual(Object.values(data.process).filter(p=>p.compatible_printers.includes(name)).map(p=>+p.layer_height).sort((a,b)=>a-b),[.08,.12,.16,.2,.24,.28])
 assert.equal(data.machine[four].printable_height,'260')
 assert.match(data.machine[four].machine_start_gcode,/^G9111 /)
 assert.equal(data.machine['Anycubic Kobra Go 0.4 nozzle'].printable_height,'250')
 assert.equal(area.cap,1)
 assert.equal(features('Anycubic Kobra 3').cap,8)
 assert.equal(features('Anycubic Kobra S1 Max').cap,16)
 assert.equal(features('Anycubic Kobra X').cap,19)
 assert.equal(features('__proto__'),null)
})
test('Kobra limits survive an empty operation and cannot be raised by imported cards',()=>{
 assert.throws(()=>normalizeMachine(area,{operation:{maxTemp:261}}))
 assert.throws(()=>normalizeMachine(area,{operation:{maxBed:111}}))
 assert.deepEqual(customBed(area,{operation:{maxTemp:220}}).operation,{maxTemp:220,maxBed:110})
 assert.match(materialIssue(area,pla,'plate',{temp:261}),/260/)
 assert.match(materialIssue(area,pla,'plate',{firstPlate:111}),/110/)
 assert.match(materialIssue(area,pla,'plate',{firstTemp:240}),/Materialbereich/)
 assert.match(materialIssue(area,pla,'unknown'),/Druckplatte/)
 assert.equal(materialIssue(area,pla,'unknown',{plate:55,firstPlate:60}),'')
 assert.equal(materialIssue(area,pla,'plate'),'')
})
test('ACE refuses ordinary soft TPU on a multi-tool job but accepts named ACE grades and external TPU',()=>{
 const e={...area,...features('Anycubic Kobra S1 Max')}
 const raw={filament_type:'TPU',nozzle_temperature:225,nozzle_temperature_initial_layer:220,nozzle_temperature_range_low:200,nozzle_temperature_range_high:250,hot_plate_temp:45,hot_plate_temp_initial_layer:45}
 assert.throws(()=>checkAnycubicFeed(e,'Anycubic TPU 95A',raw,'hot_plate',2),/ACE/)
 assert.doesNotThrow(()=>checkAnycubicFeed(e,'Anycubic TPU',raw,'hot_plate',1))
 assert.doesNotThrow(()=>checkAnycubicFeed(e,'Anycubic TPU for ACE',raw,'hot_plate',2))
 assert.doesNotThrow(()=>checkAnycubicFeed(e,'Anycubic TPU 68D',raw,'hot_plate',2))
 assert.throws(()=>checkAnycubicFeed(e,'Anycubic TPU',raw,'textured_plate',1),/Druckplatte/)
})
test('Kobra 3 has four 2.5 mm excluded strips and a usable centre',()=>{
 const check=bedCheck({...features('Anycubic Kobra 3'),minX:0,maxX:255,minY:0,maxY:255,H:260,rectangle:true})
 assert.ok(!check.point(125,125,1))
 for(const [x,y] of [[2.3,25],[25,2.4],[251,254],[254,251]])assert.ok(check.point(x,y,1))
})
test('Rectangular ACE tower reserves the depth measured in the 0.25 mm eight-tool slice',()=>{
 const e={v:'Anycubic',system:'ACE',nozzle:.25}
 const a={layer_height:'.12',wipe_tower_wall_type:'rectangle',prime_tower_width:'30',prime_tower_brim_width:'5',prime_volume:'30',wipe_tower_extra_spacing:'120%',filament_minimal_purge_on_wipe_tower:Array(8).fill('41')}
 const dims=towerSize(e,8,a)
 assert.ok(dims.d>=118&&dims.dy+dims.d>=113)
 assert.ok(towerSize(e,8,{...a,layer_height:'.08'}).d>dims.d)
 assert.ok(towerSize(e,4,a).d<dims.d)
})
