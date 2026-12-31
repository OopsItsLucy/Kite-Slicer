'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {normalizeHeads,headDefaults,headSettings,verifyHeads}=require('../core/heads.mjs')
const {filamentValues,filamentVariant,materialAt}=require('../core/variant.mjs')
const {tandemMode,tandemTools,tandemStats,mateIssue}=require('../core/tandem.mjs')
const {summarize,parseMotion}=require('../core/motion.mjs')
const {cost}=require('../core/cost.mjs')
const {totalFor}=require('../core/production.mjs')
const {readSetup}=require('../core/archive.mjs')
test('physical nozzle columns are independent of the logical filament number',()=>{
 const m={extruder_type:['Direct Drive','Bowden'],default_nozzle_volume_type:['High Flow','Standard']}
 const f={filament_extruder_variant:['Direct Drive Standard','Direct Drive High Flow','Bowden Standard','Bowden High Flow'],nozzle_temperature:['215'],filament_max_volumetric_speed:['12','21','9','16']}
 const a=filamentVariant(m,f,0),b=filamentVariant(m,f,1)
 assert.equal(a.pick,1)
 assert.equal(b.pick,2)
 assert.equal(filamentValues(f,b.pick).nozzle_temperature,'215')
 assert.equal(filamentValues(f,b.pick).filament_max_volumetric_speed,'9')
 const v={name:'PLA',flow:1,byNozzle:[null,{name:'PLA',flow:.92}]}
 const model={materials:[v]}
 assert.equal(materialAt(model,'PLA',2).flow,.92)
 assert.equal(materialAt(model,'PLA',1),v)
 assert.equal(materialAt(model,'PLA',8),v)
 assert.equal(materialAt(model,'PETG',1),undefined)
})
test('variant table preserves the source and compacts only diameter-specific fields',()=>{
 const m={
  nozzle_diameter:['0.4','0.4'],nozzle_variant_extruder_ids:['1','1','2','2'],
  nozzle_variant_indices:['0','1','0','1'],nozzle_variant_diameters:['0.4','0.2','0.2','0.4'],
  printer_extruder_id:['1','1','2','2'],printer_nozzle_variant:['0','1','0','1'],
  retraction_speed:['31','12','15','39'],printable_area:['0x0','1x0','1x1','0x1']
 }
 const before=structuredClone(m),a=normalizeHeads(m)
 assert.deepEqual(m,before)
 assert.deepEqual(a.machine.retraction_speed,['31','39'])
 assert.deepEqual(a.machine.printable_area,m.printable_area)
 const q=a.process({print_extruder_id:['1','1','2','2'],print_nozzle_variant:['1','0','1','0'],outer_wall_line_width:['.23','.43','.44','.24']})
 assert.deepEqual(q.outer_wall_line_width,['.43','.44'])
 assert.deepEqual(q.process_variant_source_indices,['1','2'])
 assert.throws(()=>normalizeHeads({...m,nozzle_diameter:['.3','.4']}),/Variante/)
})
test('single-head and two-input devices distinguish feeder count from nozzle count',()=>{
 const raw={nozzle_diameter:['0.4','0.4'],extruder_offset:['0x0','0x0']}
 for(const name of ['Elegoo Neptune 2D','Flashforge Adventurer 3 Series']){
  const {machine:m}=normalizeHeads({...raw,printer_model:name,machine_start_gcode:'G92 E0\nG1 E90 F600\nM109 S210\n'})
  assert.equal(m.nozzle_diameter.length,1)
  const info=headDefaults({model:name,nozzles:[.4]},m)
  assert.equal(info.cap,name.startsWith('Elegoo')?2:1)
  if(info.sharedNozzle){
   assert.match(m.machine_start_gcode,/M109 S210\nG1 E90/)
   const opts={enable_prime_tower:'1',filament_unloading_speed:['90','15']}
   headSettings(info,opts,2)
   assert.equal(opts.enable_filament_ramming,'1')
   assert.deepEqual(opts.filament_unloading_speed,['20','15'])
   assert.equal(opts.manual_filament_change,'0')
  }
 }
})
test('rejects a logical slot collapse or an unexpected automatic remap in the output',()=>{
 const ctx={e:{engine:'orca',nozzles:[.4,.4]},a:{filament_self_index:['1','2'],filament_map:['1','2']},n:2}
 const text='; filament_self_index = 1,2\n; filament_map = 1,2\n; filament_map_mode = Manual\n'
 verifyHeads(text,ctx)
 assert.throws(()=>verifyHeads(text.replace('filament_map = 1,2','filament_map = 1,1'),ctx),/Düse/)
 assert.throws(()=>verifyHeads(text.replace('1,2','1,1'),ctx),/Materialwerte/)
 assert.throws(()=>verifyHeads(text.replace('Manual','Auto For Flush'),ctx),/Düse/)
})
test('coupled heads require both the named profile and an active macro',()=>{
 const name='RatRig V-Core 4 IDEX 300 COPY MODE 0.4 nozzle'
 assert.equal(tandemMode(name,'IDEX_COPY\n'), 'copy')
 assert.equal(tandemMode(name,';IDEX_COPY\n'), null)
 assert.equal(tandemMode(name,'IDEX_MIRROR\n'), null)
 assert.equal(tandemMode('Custom COPY MODE','IDEX_COPY\n'), null)
 assert.equal(tandemMode('EXO42 IDRE MIRROR MODE','START_PRINT BED=50 MIRROR=1\n'),'mirror')
 assert.equal(tandemMode('EXO42 IDRE MIRROR MODE','START_PRINT BED=50 ; MIRROR=1\n'),null)
 const text='IDEX_COPY\n; printer_settings_id = '+name+'\n; filament used [mm] = 100\n; filament used [g] = 0.31\n; total filament used [g] = 0.31\n;TIME:50\n'
 const s=summarize(text)
 assert.equal(s.tandem,'copy')
 assert.deepEqual(s.grams,[.31,.31])
 assert.deepEqual(s.lengths,[100,100])
 assert.equal(s.seconds,50)
 assert.equal(s.total,.62)
 assert.equal(tandemStats(s,'copy'),s)
 assert.deepEqual(parseMotion(text).stats.grams,s.grams)
})
test('estimate per spool separately but count one run and no invented tool change',()=>{
 const first={material:'PLA',color:'#101010',spool:'a',twinSpool:'b'}
 const spools=[{id:'a',type:'PLA',diameter:1.75,price:16,remaining:50},{id:'b',type:'PLA',diameter:1.75,price:24,remaining:4,color:'#ffffff'}]
 const setup=readSetup({id:'test',tools:[first]})
 assert.equal(setup.tools[0].twinSpool,'b')
 const tools=tandemTools([first],'mirror',spools)
 assert.equal(tools[1].spool,'b')
 assert.equal(tools[1].color,'#ffffff')
 const s={grams:[10,10],total:20,seconds:3600,tandem:'mirror',changes:0}
 const quote=cost(s,[first],{},spools)
 assert.equal(quote.hours,1)
 assert.equal(quote.material,.4)
 assert.equal(quote.needs[1].short,6)
 const plan=totalFor([s,s],4,[first],{},spools)
 assert.deepEqual(plan.grams,[20,20])
 assert.equal(plan.seconds,7200)
 assert.equal(plan.needs[1].short,16)
 assert.equal(mateIssue(first,{type:'PLA'},spools),'')
 assert.match(mateIssue({...first,twinSpool:'a'},{type:'PLA'},spools),/andere Spule/)
 assert.match(mateIssue(first,{type:'PETG'},spools),/Materialprofil/)
})
