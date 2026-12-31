'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {customBed,bedCheck}=require('../core/bed.mjs')
const {normalizeMachine,applyLimits,checkTemperature,checkOutput,machineCard,importCard,testCube,checkCube,script}=require('../core/machine.mjs')
const {parseMotion}=require('../core/motion.mjs')
const {machineKey,fitsDevice}=require('../core/machine.mjs')
const e={id:'Custom/test',v:'Custom',engine:'orca',area:[[0,0],[190,0],[190,190],[0,190]],cx:95,cy:95,W:190,D:190,H:250,minX:0,minY:0,maxX:190,maxY:190,cap:1,maxTemp:285,nozzles:[.4],nozzle:.4,firmware:'klipper',rectangle:true,materials:[{name:'PLA',low:190,high:230}],machineData:{bedTypes:{PEI:'hot_plate'}},processes:[{name:'Fine'}]}
const circle={width:150,depth:150,height:355,kind:'circle',origin:'center'}
test('Device routes distinguish two setups with the same template, even after editing',()=>{
 const custom=machineKey(e,{size:circle,operation:{flow:11,maxBed:70}})
 const device={profile:e.id,hardware:custom}
 assert.equal(machineKey(e,{operation:{maxBed:70,flow:11},size:circle}),custom)
 assert.equal(fitsDevice(device,e.id,custom),true)
 assert.equal(fitsDevice(device,'Other',custom),false)
 assert.equal(fitsDevice(device,e.id,machineKey(e,{size:{...circle,origin:'corner'}})),false)
 assert.equal(fitsDevice(device,e.id,''),false)
 assert.equal(fitsDevice({profile:e.id},e.id,''),true)
 assert.equal(fitsDevice({profile:e.id},e.id,undefined),false)
})
test('Centered round beds and keep-out segments use actual coordinates',()=>{
 const area=customBed(e,normalizeMachine(e,{size:circle,keepOut:[{x:-18,y:-2,w:22,d:5}]}))
 const b=bedCheck(area)
 assert.equal(area.area.length,96)
 assert.deepEqual([area.cx,area.cy,area.minX,area.maxY,area.H],[0,0,-75,75,355])
 assert.ok(b.point(-63,58,50))
 assert.equal(b.point(-73,2,2),'')
 assert.equal(b.segment(-55,0,55,0),true)
 assert.equal(b.segment(-55,-5,55,-5),false)
 assert.equal(b.segment(-18,-45,-18,45),true)
 assert.equal(b.segment(-35,0,24,51),false)
 const cube=testCube(area)
 assert.ok(!b.point(cube.x,cube.y))
 assert.ok(cube.model.points.every((_,i,a)=>i%3!==0||!b.point(a[i],a[i+1],a[i+2])))
 const wall=[cube.x-5.8,cube.y-5.8,0,cube.x+5.8,cube.y+5.8,6]
 const stats={total:1,printed:10,wallBounds:wall}
 assert.equal(checkCube(area,cube,stats).error,0)
 wall[3]+=1;wall[0]+=1
 assert.throws(()=>checkCube(area,cube,stats),/Position/)
})
test('Overrides are bounded and cannot widen a manufacturer bed',()=>{
 const fixed={...e,v:'Maker'}
 for(const invalid of [{size:circle},{size:{width:200,depth:170,height:90}},{feed:2.85},{operation:{maxTemp:300}},{zOffset:-1.1},{sequence:'basic'},{keepOut:[{x:-5,y:2,w:7,d:12}]},{keepOut:[{x:0,y:0,w:190,d:190}]}])
  assert.throws(()=>normalizeMachine(fixed,invalid))
 assert.throws(()=>normalizeMachine(e,{size:{...circle,depth:80}}))
 assert.throws(()=>normalizeMachine(e,{sequence:'G28'}))
 assert.deepEqual(normalizeMachine(e,{machine_start_gcode:'M112',feed:'2.85',operation:{unknown:4}}),{feed:2.85})
 assert.equal(script(e,{sequence:'original'}),null)
 const text=script(e,{sequence:'basic'}).start
 assert.ok(text.includes('G28'))
 assert.ok(!/\b[XY][+-]?[\d.]+/.test(text))
 assert.ok(script(e,{sequence:'start_print'}).start.includes('EXTRUDER_TEMP='))
 assert.equal(script(fixed,{}),null)
})
test('Portable machine cards include only public, validated items',()=>{
 const draft={id:e.id,process:'Fine',tools:[{color:'#112244',material:'PLA',overrides:{temp:210},profile:'private',spool:'ID'}],bed:'PEI',settings:{},machine:{size:circle,device:'private'},preset:'private',processUid:'private',ip:'private',matrix:[0]}
 const clean=machineCard(e,'Lesbar',draft)
 assert.ok(!/private|spool|ID/.test(JSON.stringify(clean)))
 assert.deepEqual(importCard(e,clean),clean)
 assert.throws(()=>machineCard({...e,personal:true},'Local',draft))
 assert.throws(()=>importCard({...e,block:true},clean))
 assert.throws(()=>machineCard(e,'Bad',{...draft,matrix:[5000]}))
 assert.throws(()=>machineCard(e,'Bad',{...draft,tools:[{...draft.tools[0],overrides:{temp:250}}]}))
 assert.throws(()=>machineCard(e,'Bad',{...draft,tools:[{...draft.tools[0],overrides:{unknown:1}}]}))
})
test('Limits cover the implicit 150 percent internal bridge speed and cap the filament flow',()=>{
 const machine={...e,operation:{maxTemp:220,maxBed:65,flow:11,printSpeed:65,travelSpeed:125,acceleration:800}}
 const values={bridge_speed:'50',inner_wall_speed:'135',filament_max_volumetric_speed:['6','18'],default_acceleration:'3000',travel_speed:'200'}
 applyLimits(values,machine)
 assert.equal(+values.inner_wall_speed,65)
 assert.equal(+values.internal_bridge_speed,65)
 assert.equal(+values.travel_speed,125)
 assert.equal(+values.default_acceleration,800)
 assert.deepEqual(values.filament_max_volumetric_speed,['6','11'])
 assert.throws(()=>checkTemperature(machine,{nozzle_temperature:235},'hot_plate'),/Düsenlimit/)
 assert.throws(()=>checkTemperature(machine,{hot_plate_temp_initial_layer:68},'hot_plate'),/Bettprofil/)
 const g='M140 S0\nSTART_PRINT EXTRUDER_TEMP=223 BED_TEMP=68\nG90\nM83\nG1 X10 Y10 F6000\nG1 X12 E0.5 F1200\n'
 const stats=parseMotion(g,{geometry:false}).stats
 assert.deepEqual([stats.maxTemp,stats.maxBed],[223,68])
 assert.throws(()=>checkOutput(machine,stats),/Temperaturgrenze/)
 assert.throws(()=>checkOutput(machine,{maxTravel:145}),/Leerfahrt/)
 assert.throws(()=>checkOutput(machine,{violation:{layer:3,line:53}}),/Schicht 3/)
})
