'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {zipSync,strToU8}=require('../lib/fflate.js')
const {readOrcaFiles,otherOrcaPreset}=require('../core/orca-files.mjs')
const {matchOrca,defaultOrcaTarget,orcaCopies,reviewOrca,orcaSelection,orcaMaterials}=require('../core/orca-presets.mjs')
const base='Example 0.4 nozzle',id='Example/'+base
const material={name:'Generic PLA',type:'PLA',diameter:1.75,low:190,high:230,temp:200,initial:210,
 fanMin:40,fanMax:90,bedTemps:{PEI:[55,60]},density:1.24,price:20}
const e={id,machine:base,model:'Example',nozzles:[.4],nozzle:.4,maxTemp:260,maxBed:110,W:220,D:220,H:250,
 engine:'orca',minX:0,minY:0,minLayer:.08,maxLayer:.28,cap:1,colors:['#987654'],rectangle:true,
 proc:'Standard',processes:[{name:'Standard',layer_height:'.2',wall_loops:'2'},{name:'Fine',layer_height:'.12',wall_loops:'3'}],
 fil:material.name,bed:'PEI',machineData:{bedTypes:{PEI:'textured_plate'},retraction:.8,maxAccel:6000},
 materials:[material,{...material,type:'PETG',name:'Generic PETG'}]}
const setup={id,process:e.proc,bed:e.bed,tools:[{color:e.colors[0],material:e.fil,overrides:{}}],matrix:null,settings:{},machine:{}}
const encoded=o=>strToU8(JSON.stringify(o))
const json=o=>({name:'source.json',data:encoded(o)})
const load=(...o)=>readOrcaFiles(o.map(json)).items
const read=o=>reviewOrca(load(o)[0],e)
const keys=r=>r.choices.map(o=>o.key)
const row=r=>({review:r,keys:keys(r)})
const select=r=>orcaSelection(r,e,keys(r),setup)
const machine={type:'machine',name:'Work',inherits:base,nozzle_diameter:['0.4'],printer_model:e.model,
 retraction_length:['1.35'],machine_start_gcode:'example-secret',post_process:'example-secret',print_host:'example-secret',
 api_key:'example-secret',password:'example-secret',physical_printer:'example-secret'}
const filament={type:'filament',name:'Blue',inherits:'Generic PLA',filament_type:['PLA'],filament_diameter:['1.75'],
 filament_cost:['22.90'],default_filament_colour:['#1066cc'],nozzle_temperature:['215'],textured_plate_temp:['56']}
const processProfile={type:'process',name:'Strong',inherits:'Fine',wall_loops:'5',layer_height:'0.18',
 compatible_printers:[base],post_process:'example-secret'}
test('Import official bundle paths with local parents, no external scripts, file paths or login data',()=>{
 const zip={name:'Profiles.orca_bundle',data:zipSync({
  'printer/Profile.json':encoded(machine),'filament/Blue.json':encoded(filament),
  'process/Profile.json':encoded(processProfile),'process/Other.json':encoded({name:'Child',inherits:'Strong',wall_loops:'6'}),
  'bundle_structure.json':encoded({bundle_id:'example-secret'}),'assets/icon.json':encoded(machine),
  'broken.json':strToU8('bad'),'other.json':encoded({type:'unknown',filament_type:['PLA']})})}
 const {items,omitted}=readOrcaFiles([zip])
 assert.deepEqual(items.map(p=>p.kind),['machine','filament','process','process'])
 assert.equal(omitted,2)
 assert.equal(otherOrcaPreset(zip),true)
 assert.equal(otherOrcaPreset(json(machine)),true)
 assert.equal(otherOrcaPreset(json(processProfile)),false)
 assert.doesNotMatch(JSON.stringify(items),/example-secret/)
 assert.deepEqual(items[3].parents,['Strong'])
 assert.equal(items[3].root,'Fine')
 assert.equal(items[3].values.layer_height,'0.18')
 assert.equal(items[3].values.wall_loops,'6')
 const existing={machines:[{name:'Work'}],materials:[{id,name:'Blue'}]}
 let n=0
 const copies=orcaCopies(items.map(p=>row(reviewOrca(p,e))),e,existing,setup,()=>String(++n))
 assert.equal(copies.machines[0].name,'Work (2)')
 assert.equal(copies.machines[0].setup.machine.retraction_length,1.35)
 assert.equal(copies.machines[0].setup.preset,copies.machines[0].id)
 assert.deepEqual(copies.materials[0],{id,name:'Blue (2)',uid:'2',material:'Generic PLA',color:'#1066CC',overrides:{temp:215,plate:56,price:22.9}})
 assert.equal(copies.processes[1].process,'Fine')
 assert.deepEqual(copies.processes[1].settings,{layer_height:'0.18',wall_loops:'6'})
 assert.equal(existing.machines.length,1)
 assert.deepEqual(setup.machine,{})
})
test('Keep compatible subsets only, even after changing the template',()=>{
 const r=read(processProfile)
 assert.deepEqual(orcaSelection(r,e,['wall_loops'],setup).settings,{wall_loops:'5'})
 assert.throws(()=>orcaSelection(r,e,['ignored'],setup))
 assert.throws(()=>orcaSelection(r,{...e,id:'different'},keys(r),setup))
 const [p]=load(machine)
 assert.equal(matchOrca(p,[e]),id)
 assert.equal(defaultOrcaTarget([p],[e],'other'),id)
 assert.equal(matchOrca(p,[e,{...e,id:'similar'}]),'')
 assert.equal(matchOrca(p,[{...e,personal:true}]),'')
 assert.equal(reviewOrca(p,{...e,nozzle:.6}).block,'nozzle')
 assert.equal(reviewOrca(p,{...e,model:'Example Pro'}).block,'printer')
 assert.equal(read({...machine,nozzle_diameter:['0.4','0.4']}).block,'nozzle')
 assert.equal(read({...machine,printer_model:['Example','Other']}).block,'printer')
 assert.deepEqual(orcaMaterials(load(filament)[0],e).materials,[material])
 assert.equal(read({...filament,filament_diameter:['2.85']}).block,'material')
 assert.equal(read({...filament,filament_type:['PLA','PETG']}).block,'material')
})
test('Only reduce the printable rectangle and operational limits, never copy a Z offset',()=>{
 const box=['0x0','200x0','200x210','0x210']
 const p=read({...machine,printable_area:box,printable_height:'230',z_offset:'0.3',
  nozzle_temperature_max:'250',machine_max_acceleration_extruding:['4000','4000']})
 assert.deepEqual(select(p).setup.machine,{retraction_length:1.35,
  size:{width:200,depth:210,height:230,kind:'rect',origin:'corner'},operation:{maxTemp:250,acceleration:4000}})
 for(const bad of [['0x0','500x0','500x210','0x210'],['0x0','200x210','200x0','0x210'],['0x0','0x210'],['-5x0','200x0','200x210','-5x210']]){
  const r=read({...machine,printable_area:bad,nozzle_temperature_max:'320',machine_max_acceleration_extruding:['4000','6000']})
  assert.deepEqual(keys(r),['retraction_length'])
 }
})
test('Unsupported filament fields are excluded and inconsistent settings block saving',()=>{
 const r=read({...filament,filament_flow_ratio:['1.4'],nozzle_temperature:['300'],filament_cost:['=1+2'],
  pressure_advance:['0.18'],textured_plate_temp:['125'],filament_density:['1.2','1.25']})
 assert.deepEqual(keys(r),['color'])
 assert.equal(r.ignored.length,6)
 const fan=read({...filament,fan_min_speed:['99']})
 assert.throws(()=>select(fan),/Lüfterminimum/)
 assert.equal(orcaSelection(fan,e,['price'],setup).overrides.price,22.9)
})
test('Skip conflicting metadata, unsafe archives and broken or ambiguous inheritance',()=>{
 assert.throws(()=>load({...machine,print_settings_id:'Other',printer_settings_id:'Example'}))
 assert.throws(()=>load({format:'Slicer preset',...processProfile}))
 assert.throws(()=>readOrcaFiles([{name:'x.zip',data:zipSync({'../preset.json':encoded(machine)})}]))
 assert.throws(()=>readOrcaFiles([{name:'x.zip',data:zipSync({'big.json':new Uint8Array(4*1024**2+1)})}]))
 assert.throws(()=>readOrcaFiles(Array(91).fill(json(machine))))
 const a={...machine,name:'A',inherits:'B'},b={...machine,name:'B',inherits:'A'}
 assert.ok(load(a,b).every(i=>reviewOrca(i,e).block==='parent'))
 assert.equal(reviewOrca(load(a,b,b)[0],e).block,'parent')
})
