'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {slotSnapshot,uploadBlock,pullSlots,sourceLabel}=require('../core/connected-slots.mjs')
const {normalize,putSpool,assign}=require('../core/ledger.mjs')
const {prediction,canEstimate}=require('../core/transfers.mjs')
const setupData=(type='elegoo')=>{
 const inv=normalize()
 const color='#2BB294'
 const spool=putSpool(inv,{name:'Ocean',color,type:'PLA',total:1000,remaining:12,price:25,density:1.24,diameter:1.75,threshold:10,tare:220})
 const meta={id:'Test',materials:[{name:'Material PLA',type:'PLA',temp:210,initial:215,diameter:1.75}],cap:4,fil:'Material PLA'}
 const places=[1,2,3,4].map(slot=>({slot,key:'box1-'+slot,loaded:slot===2||slot===4,external:false,color,type:'PLA',low:190,high:230}))
 const device={id:'Machine',profile:'Test',type,status:{online:true,slots:places,canUpload:true,cfs:type==='creality',canvas:type==='elegoo'}}
 const setup={bed:'PEI',tools:[{color,material:meta.fil},{color,material:meta.fil,overrides:{flow:1.03}}]}
 assign(inv,device.id,places[1],spool.id,false)
 const plate={tools:places.map(v=>({type:v.type,color:v.color})),stats:{grams:[0,5,0,2],used:[1,3],lengths:[0,1750,0,700]}}
 return {inv,spool,meta,device,setup,places,plate}
}
test('slot adoption · CFS and CANVAS retain their absolute slot numbers, calibration and confirmed spools',()=>{
 for(const type of ['creality','elegoo']){
  const {inv,spool,meta,device,setup}=setupData(type)
  const rows=slotSnapshot(device,4)
  assert.equal(sourceLabel(device),type==='creality'?'CFS':'CANVAS')
  const before=structuredClone(setup)
  const two=pullSlots(device,inv,meta,setup,rows,{2:meta.fil})
  assert.equal(two.length,2)
  assert.deepEqual(two[1].overrides,{flow:1.03,density:1.24,price:25})
  assert.equal(two[1].spool,spool.id)
  const four=pullSlots(device,inv,meta,setup,rows,{2:meta.fil,4:meta.fil})
  assert.equal(four.length,4)
  assert.equal(four[3].color,spool.color)
  assert.equal(four[3].spool,null)
  assert.deepEqual(before,setup)
 }
})
test('slot adoption · reject another machine, reloaded slot, unknown color or incompatible material',()=>{
 const {inv,meta,device,setup}=setupData()
 const rows=slotSnapshot(device,4)
 const pull=(select={2:meta.fil})=>pullSlots(device,inv,meta,setup,rows,select)
 assert.throws(()=>pull({2:'Absent'}),/Material/)
 assert.throws(()=>pull({}),/Mindestens/)
 device.status.slots=structuredClone(rows)
 device.status.slots[1].color='#1879FF'
 assert.throws(()=>pull(),/Belegung/)
 device.status.slots=rows
 rows[1].color=null
 assert.throws(()=>pull(),/Farbe/)
 rows[1].color='#123ABC'
 rows[1].high=200
 assert.throws(()=>pull(),/Temperatur/)
 device.profile='Other'
 assert.throws(()=>pull(),/Belegung/)
 device.status.slots.push(rows[1])
 assert.deepEqual(slotSnapshot(device),[])
})
test('slot adoption · a locally edited spool no longer silently matches the sensor signature',()=>{
 const {inv,meta,device,setup,spool}=setupData()
 spool.color='#002244'
 const linked=pullSlots(device,inv,meta,setup,slotSnapshot(device),{2:meta.fil})
 assert.equal(linked[1].spool,null)
 assert.deepEqual(linked[1].overrides,{flow:1.03})
})
test('LAN transfer · check only used CANVAS slots and never auto-debit a transfer',()=>{
 const {inv,plate,device,spool}=setupData()
 assert.equal(uploadBlock(device,plate),'')
 const plan=prediction(inv,device,plate)
 assert.equal(plan.usage.length,2)
 assert.equal(plan.usage[0].spool,spool.id)
 assert.equal(plan.usage[1].spool,null)
 assert.equal(canEstimate(device,plan),false)
 assert.equal(inv.entries.length,1)
 assert.equal(spool.remaining,12)
 const x=device.status.slots[3]
 x.color='#000000'
 assert.match(uploadBlock(device,plate),/4.*Farbe/)
 x.type='ABS'
 assert.match(uploadBlock(device,plate),/4.*Materialart/)
 x.loaded=false
 assert.match(uploadBlock(device,plate),/4.*vollständig/)
 device.status.canvas=false
 assert.match(uploadBlock(device,plate),/CANVAS/)
 plate.tools=plate.tools.slice(0,1)
 assert.equal(uploadBlock(device,plate),'')
 device.status.canUpload=false
 assert.match(uploadBlock(device,plate),/bereit/)
 device.status.online=false
 assert.match(uploadBlock(device,plate),/offline/)
})
