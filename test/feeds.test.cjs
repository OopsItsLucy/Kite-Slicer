'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {feedFeatures,feedIssue,feedConfirmation,checkFeed,verifyFeed,feedClearance}=require('../core/feeds.mjs')
const {materialIssue,profileNote}=require('../core/material-guard.mjs')
const {normalizeMachine,checkOutput}=require('../core/machine.mjs')
const {towerSize,customBed}=require('../core/bed.mjs')
const models=[
 ['Flashforge AD5X','ifs',4,300,110],
 ['Elegoo Centauri 2','canvas',4,350,110],
 ['Elegoo Centauri Carbon','canvas',4,320,110],
 ['Elegoo Centauri Carbon 2','canvas',4,350,110],
 ['Creality Ender-3 V3 Neo','nano',4,300,100],
 ['Creality Ender-3 V3 Mega','nano',4,300,100],
 ['Qidi Q2','qidi',16,370,120],
 ['Qidi Q2C','qidi',16,370,120],
 ['Qidi X-Max 4','qidi',16,370,120],
 ['Qidi X-Plus 4','qidi',16,370,120],
 ['Qidi X-Plus 5','qidi',16,370,120],
 ['Qidi X-Smart 5','qidi',4,300,80]
]
function fixture(model='Flashforge AD5X',nozzle=.4){
 const kind=models.find(r=>r[0]===model)?.[1]
 const source=kind==='nano'?'cp':'orca'
 const entry={model,machine:model+' '+nozzle+' nozzle',source,engine:source,v:model.split(' ')[0],nozzle,nozzles:[nozzle],offsets:[[0,0]]}
 const raw={name:entry.machine,printer_model:model,single_extruder_multi_material:'1',manual_filament_change:'0',gcode_flavor:'klipper'}
 if(kind==='ifs')raw.purge_in_prime_tower='0'
 if(kind==='nano')Object.assign(raw,{multicolor_method:model.endsWith('Mega')?'1':'0',change_filament_gcode:'M8200 L I[next_extruder]\nT[next_extruder]'})
 if(kind==='canvas')Object.assign(raw,{support_multi_filament:'1',change_filament_gcode:'M6211 T[next_extruder]\nT[next_extruder]'})
 if(kind==='qidi')raw.change_filament_gcode='TOOL_CHANGE_START\nUNLOAD_T[current_extruder]\nT[next_extruder]\nTOOL_CHANGE_END'
 const meta={...entry,...feedFeatures(entry,raw)}
 return {entry,raw,meta}
}
const machine=name=>fixture(name).meta
const pla={type:'PLA',name:'PLA',temp:210,initial:215,low:190,high:230,bedTemps:{stock:[55,60],cold:[0,0]}}
const feed=(name,type='TPU')=>({...pla,name,type})
test('Twelve stock families retain individual temperature limits and do not opt in an extra physical tool',()=>{
 for(const [name,kind,cap,maxTemp,maxBed] of models){
  const {meta:e}=fixture(name)
  assert.equal(e.feeder.kind,kind)
  assert.equal(e.feeder.unit,4)
  assert.equal(e.cap,cap)
  assert.equal(e.nozzles.length,1)
  assert.equal(e.maxTemp,maxTemp)
  assert.equal(e.maxBed,maxBed)
  assert.deepEqual(e.operation,{maxTemp,maxBed})
  assert.equal(profileNote(e),e.feeder.note)
  assert.equal(feedConfirmation(e,1),'')
  assert.ok(feedConfirmation(e,cap).includes(name))
  assert.ok(feedConfirmation(e,cap).includes('1 bis '+cap))
  for(const [key,value] of Object.entries(e.operation)){
   assert.throws(()=>normalizeMachine(e,{operation:{[key]:value+1}}))
   assert.throws(()=>checkOutput(e,{[key]:value+1}))
  }
 }
})
test('Only precise catalog identities, installed nozzle sizes and supported manufacturer sequences qualify',()=>{
 assert.ok(fixture('Flashforge AD5X',.25).meta.feeder)
 assert.ok(!fixture('Flashforge AD5X',.2).meta.feeder)
 assert.ok(!fixture('Creality Ender-3 V3 Neo',.2).meta.feeder)
 for(const [name] of models){
  const {entry,raw}=fixture(name)
  for(const change of [{v:'Custom'},{personal:true},{block:'x'},{source:'unknown'},{engine:'custom'},{nozzles:[.4,.4]},{machine:'local '+entry.machine}]){
   assert.equal(feedFeatures({...entry,...change},raw),null)
  }
  for(const change of [{name:'other'},{printer_model:'wrong'},{single_extruder_multi_material:'0'},{manual_filament_change:'1'},{gcode_flavor:'marlin'},{change_filament_gcode:'M600'}]){
   assert.equal(feedFeatures(entry,{...raw,...change}),null)
  }
 }
 for(const name of ['__proto__','toString','Flashforge AD5M','Flashforge Adventurer 5M Pro','Elegoo Centauri','Elegoo Neptune 4','Qidi Q1 Pro','Creality Ender-3 V3','Creality Ender-3 Neo']){
  assert.ok(!fixture(name).meta.feeder)
 }
 const ff=fixture()
 assert.equal(feedFeatures(ff.entry,{...ff.raw,purge_in_prime_tower:'1'}),null)
 const cc=fixture('Elegoo Centauri 2')
 assert.equal(feedFeatures(cc.entry,{...cc.raw,support_multi_filament:'0'}),null)
 const neo=fixture('Creality Ender-3 V3 Neo')
 assert.equal(feedFeatures(neo.entry,{...neo.raw,multicolor_method:'1'}),null)
})
test('The review names installed units and the fixed IFS slot order, and leaves unrelated machines alone',()=>{
 const q=machine('Qidi Q2')
 assert.match(feedConfirmation(q,4),/eine passende QIDI BOX/)
 assert.match(feedConfirmation(q,5),/2 QIDI-Boxen/)
 assert.match(feedConfirmation(q,9),/3 QIDI-Boxen/)
 assert.match(feedConfirmation(q,16),/4 QIDI-Boxen/)
 assert.match(feedConfirmation(machine(),2),/Reihenfolge der IFS-Eingänge/)
 assert.match(feedConfirmation(machine('Elegoo Centauri Carbon'),4),/ursprünglichen/)
 assert.match(feedConfirmation(machine('Elegoo Centauri Carbon 2'),4),/Centauri-2-Serie/)
 assert.equal(feedConfirmation({},3),'')
 assert.equal(feedIssue({},null,'stock'),'')
 assert.doesNotThrow(()=>checkFeed({},null,null))
 assert.doesNotThrow(()=>verifyFeed('T99',{e:{}}))
 assert.equal(feedClearance({},4),null)
})
test('Single-slot and multi-slot temperatures must cover both phases and the chosen plate',()=>{
 const e=machine()
 for(const n of [1,2,4]){
  assert.equal(feedIssue(e,pla,'stock',{},n),'')
  assert.ok(feedIssue(e,null,'stock',{},n))
  assert.ok(feedIssue(e,pla,'unknown',{},n))
  assert.ok(feedIssue(e,pla,'cold',{},n))
  assert.equal(feedIssue(e,pla,'unknown',{plate:50,firstPlate:60},n),'')
  for(const key of ['temp','firstTemp']){
   assert.match(feedIssue(e,pla,'stock',{[key]:305},n),/300/)
   assert.match(feedIssue(e,pla,'stock',{[key]:235},n),/Materialbereich/)
   for(const v of [0,NaN,Infinity,' ',[],true])assert.ok(feedIssue(e,pla,'stock',{[key]:v},n))
  }
  for(const key of ['plate','firstPlate']){
   assert.match(feedIssue(e,pla,'stock',{[key]:115},n),/110/)
   for(const v of [-1,0,NaN,Infinity,' ',{},false])assert.ok(feedIssue(e,pla,'stock',{[key]:v},n))
  }
 }
 for(const v of [0,-1,5,2.5,NaN])assert.ok(feedIssue(e,pla,'stock',{},v))
 const limited=customBed(e,normalizeMachine(e,{operation:{maxTemp:208,maxBed:58}}))
 assert.match(feedIssue(limited,pla,'stock'),/208/)
 assert.match(feedIssue(limited,pla,'stock',{temp:205,firstTemp:208}),/58/)
 assert.equal(feedIssue(limited,pla,'stock',{temp:205,firstTemp:208,firstPlate:58}),'')
})
test('Only documented hard TPU grades qualify for the relevant feeder',()=>{
 for(const [model,kind] of models){
  const e=machine(model)
  for(const m of [feed('Generic TPU'),feed('TPU 95A-HF'),feed('HP-TPU'),feed('Generic TPE','TPE'),feed('PEBA 95A','PEBA'),feed('Soft','TPS'),
   feed('TPU 64D + TPU 95A'),feed('95A TPU-64D'),feed('TPU64D','TPE'),feed('TPU 64D-75D')]){
   assert.equal(materialIssue(e,m,'stock',{},1),'')
   assert.match(materialIssue(e,m,'stock',{},2),/externe Zuführung/)
  }
  assert.equal(!feedIssue(e,feed('TPU 64D'),'stock',{},2),['ifs','qidi'].includes(kind))
  assert.equal(!feedIssue(e,feed('TPU-75D'),'stock',{},2),kind==='ifs')
  assert.ok(feedIssue(e,feed('TPU 63D'),'stock',{},2))
  assert.ok(feedIssue(e,feed('TPU 76D'),'stock',{},2))
  if(kind==='qidi'){
   assert.match(feedIssue(e,feed('QIDI PAHT-CF','PAHT-CF'),'stock',{},2),/QIDI BOX/)
   assert.match(feedIssue(e,feed('PLA Glow','PLA'),'stock',{},2),/QIDI BOX/)
   assert.equal(feedIssue(e,feed('QIDI PAHT-CF','PAHT-CF'),'stock',{},1),'')
  }
 }
})
test('Load and change routines may target the upper material limit even when nominal settings fit',()=>{
 const hot={...pla,high:380}
 for(const [name,kind] of models){
  const e=machine(name)
  const onStart=['Qidi X-Max 4','Qidi X-Smart 5','Qidi X-Plus 5','Creality Ender-3 V3 Mega'].includes(name)
  const onChange=onStart||kind==='canvas'||kind==='qidi'
  assert.equal(!!feedIssue(e,hot,'stock'),onStart,name)
  assert.equal(!!feedIssue(e,hot,'stock',{temp:205,firstTemp:208},4),onChange,name)
  if(onChange)assert.match(feedIssue(e,hot,'stock',{},4),/Materialobergrenze von 380/)
 }
})
test('Hardware checks use each selected material column and report the exact slot number',()=>{
 const e=machine()
 const out={filament_type:'PLA',nozzle_temperature:205,nozzle_temperature_initial_layer:210,nozzle_temperature_range_low:190,nozzle_temperature_range_high:230,
  hot_plate_temp:55,hot_plate_temp_initial_layer:60,textured_plate_temp:0,textured_plate_temp_initial_layer:0}
 const check=(patch={},bed='hot_plate')=>checkFeed(e,[{material:'PLA'},{material:'other'}],[{out},{out:{...out,...patch}}],bed)
 assert.doesNotThrow(()=>check())
 assert.throws(()=>check({nozzle_temperature_initial_layer:305}),/Filamentplatz 2.*300/)
 assert.throws(()=>check({hot_plate_temp:115}),/Filamentplatz 2.*110/)
 assert.throws(()=>check({filament_type:'TPU'}),/Filamentplatz 2.*externe/)
 assert.throws(()=>check({},'textured_plate'),/Filamentplatz 1.*Druckplatte/)
 assert.throws(()=>checkFeed(e,[{}],[],'hot_plate'))
})
const scan=(model,n,code,job)=>verifyFeed(code,{e:machine(model),n,a:{}},job)
test('Output checks preserve sparse slots and reject extra channels, manual changes and temperature spikes',()=>{
 const ff='Flashforge AD5X'
 assert.doesNotThrow(()=>scan(ff,1,';T7\nM104 S215\n; M600\nM109 R210\nM140 S60'))
 assert.doesNotThrow(()=>scan(ff,4,'T1\nT3\nT1',{models:[{slot:2},{slot:4}]}))
 assert.throws(()=>scan(ff,4,'T1',{models:[{slot:2},{slot:4,settings:{}}]}),/Filamentplatz 4/)
 assert.doesNotThrow(()=>scan(ff,4,'T3',{models:[{slot:2,paint:{color:{1:4}}}]}))
 for(const cmd of ['T4',' N22 t7*13','T-1','T1.2','M600','M6211 T2','M8200 L I2','TOOL_CHANGE_END','UNLOAD_T2']){
  assert.throws(()=>scan(ff,4,'T0\n'+cmd),/Filamentwechsel/)
 }
 assert.throws(()=>scan(ff,4,'; T0'),/Werkzeugwahl/)
 assert.throws(()=>scan(ff,1,'T1'),/Filamentplatz/)
 for(const cmd of ['M104 S301','M109 R302',' N15 m104s305*01','M109.1 S301','M109 S220 R311','START_PRINT EXTRUDER_TEMP=301 BED_TEMP=60',
  'EXTRUSION_AND_FLUSH HOTEND=302','SET_HEATER_TEMPERATURE HEATER=extruder TARGET=301 WAIT=1']){
  assert.throws(()=>scan(ff,1,cmd),/Düse/)
 }
 for(const cmd of ['M140 S111','M190 R112','N102m140s120*85','PRINT_START BED=120','SET_HEATER_TEMPERATURE TARGET=115 HEATER=heater_bed'])assert.throws(()=>scan(ff,1,cmd),/Heizbett/)
})
test('CANVAS and the two CFS nano start methods keep distinct tool selection sequences',()=>{
 const cc='Elegoo Centauri Carbon 2',neo='Creality Ender-3 V3 Neo',mega='Creality Ender-3 V3 Mega'
 assert.doesNotThrow(()=>scan(cc,4,'M6211 A1 L200 T1\nT1\nM6211 T3 L20\nT3'))
 assert.doesNotThrow(()=>scan(cc,1,'M6211 A1 L200 T0\nT0'))
 assert.doesNotThrow(()=>scan(cc,4,'M6211 A1 L550 T1 Q210 R240 S215\nT1'))
 for(const p of ['Q','R','S'])assert.throws(()=>scan(cc,4,'M6211 T0 '+p+'351\nT0'),/Düse/)
 assert.doesNotThrow(()=>scan(neo,4,'T0\nT2\nT3'))
 assert.doesNotThrow(()=>scan(mega,4,'M8200 L I2\nT2\nM8200 L I3\nT3'))
 for(const cmd of ['T1','M6211 T3\nT0','M6211 T0\nM6211 T1\nT1','M6211 T4\nT0','M6211 T1\nT1\nM6211 T1']){
  assert.throws(()=>scan(cc,4,cmd),/Filamentwechsel/)
 }
 assert.throws(()=>scan(mega,4,'T0\nT2'),/Filamentwechsel/)
 assert.throws(()=>scan(mega,4,'M8200 L I2\nT3'),/Filamentwechsel/)
 assert.throws(()=>scan(neo,4,'M8200 L I2\nT2'),/Filamentwechsel/)
 assert.throws(()=>scan(mega,1,'M8200 L I0\nT0\nM8200 L I0\nT0'),/Filamentwechsel/)
})
test('QIDI BOX must unload the previous slot and load the announced one before another change',()=>{
 const q='Qidi Q2'
 const code='BOX_PRINT_START EXTRUDER=1 HOTENDTEMP=240\nT1\nT1\nTOOL_CHANGE_START F=1 T=15\nUNLOAD_T1\nT15\nTOOL_CHANGE_END'
 assert.doesNotThrow(()=>scan(q,16,code))
 assert.doesNotThrow(()=>scan(q,16,'PRINT_START BED=60 HOTEND=220 EXTRUDER=15\nT15'))
 assert.throws(()=>scan(q,16,'PRINT_START BED=60 HOTEND=220 EXTRUDER=15\nT0'),/Filamentplatz/)
 for(const altered of [
  code.replace('EXTRUDER=1','EXTRUDER=2'),code.replace('F=1','F=3'),code.replace('T=15','T=16'),
  code.replace('UNLOAD_T1',''),code.replace('UNLOAD_T1','UNLOAD_T3'),code.replace('UNLOAD_T1','UNLOAD_T1\nUNLOAD_T1'),
  code.replace('T15','T14'),code.replace('T15',''),code.replace('TOOL_CHANGE_END',''),code.replace('T15','T15\nT15'),
  'T0\nT1','T1\nUNLOAD_T1','T1\nTOOL_CHANGE_END'
 ])assert.throws(()=>scan(q,16,altered),/Filamentwechsel/)
 assert.throws(()=>scan(q,1,'T0\nTOOL_CHANGE_START F=0 T=0\nUNLOAD_T0\nT0\nTOOL_CHANGE_END'),/Filamentwechsel/)
 assert.throws(()=>scan(q,16,code.replace('HOTENDTEMP=240','HOTENDTEMP=371')),/Düse/)
})
test('QIDI estimates include the measured 16-slot path extent without penalising two active slots equally',()=>{
 const e=machine('Qidi Q2')
 const a={layer_height:.2,initial_layer_print_height:.2,prime_volume:45}
 const all=feedClearance(e,16,a)
 assert.ok(all.w>=88&&all.d>=90)
 assert.ok(all.d-all.brim>=86.5)
 const partial=feedClearance(e,16,a,{}, {slots:[2,16]})
 assert.ok(partial.w<all.w*.65)
 assert.ok(feedClearance(e,16,a,{}, {slots:[2,16],minHeight:.08}).w>partial.w)
 assert.deepEqual(feedClearance(e,16,a,{}, {slots:[1,17]}),all)
 assert.equal(feedClearance(e,1,a),null)
 const smart=fixture('Qidi X-Smart 5',.2).meta
 const small=feedClearance(smart,4,{layer_height:.1,prime_tower_brim_width:-1})
 assert.ok(small.brim>=8&&small.w>=52&&small.w<=75)
})
test('Offsets, purge matrices, tower walls and rotation change the estimate only where applicable',()=>{
 const e=machine('Elegoo Centauri 2')
 e.offsets=[[0,1.5]]
 const a={layer_height:.2,initial_layer_print_height:.2,prime_volume:45,prime_tower_brim_width:3}
 const dims=feedClearance(e,4,a)
 assert.ok(dims.brim>=4.7&&dims.w>=39)
 assert.ok(feedClearance(e,4,{...a,prime_tower_brim_width:12}).w>=dims.w+18)
 assert.ok(feedClearance(e,4,{...a,prime_volume:100}).d>dims.d)
 assert.ok(feedClearance(e,4,{...a,wipe_tower_extra_spacing:'125%'}).d>dims.d)
 const box=feedClearance(e,4,{...a,wipe_tower_wall_type:'rectangle',prime_tower_width:65})
 assert.ok(box.w>=65&&box.w>box.d)
 const rot=towerSize(e,4,{...a,wipe_tower_rotation_angle:'45'})
 assert.ok(rot.w>dims.w&&rot.d>dims.d)
 const activity={slots:[1,4],colors:['#000000','#303030','#606060','#FFFFFF']}
 const off=feedClearance(e,4,a,{},activity)
 const on=feedClearance(e,4,{...a,purge_in_prime_tower:'1'}, {},activity)
 assert.ok(on.w>off.w)
 const few=feedClearance(e,4,{...a,purge_in_prime_tower:'1'}, {},{...activity,matrix:Array(16).fill(5)})
 assert.equal(few.w,off.w)
})
