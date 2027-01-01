'use strict'
// Real local slicing and staging, simulated WebSocket and HTTP. No device I/O.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {init}=require('../core/catalog.cjs')
const {slice}=require('../core/native.cjs')
const {machineKey}=require('../core/machine.mjs')
const {cube}=require('../tools/matrix.cjs')
const {PlateStore}=require('../core/plates.cjs')
const {reviewQueued,equipment}=require('../core/output-review.cjs')
const {allowsElegoo}=require('../core/elegoo-lan.cjs')
const {colors,rig}=require('./elegoo-lan-fixture.cjs')
const parent=process.env.TEST_HOME||os.tmpdir()
fs.mkdirSync(parent,{recursive:true})
const catalog=init({base:path.join(__dirname,'stock-only')})
const devices=catalog.catalog.filter(allowsElegoo)
test('Exactly four qualified stock machines and no second-generation or modified printer',()=>{
 assert.equal(devices.length,4)
 assert.deepEqual(devices.map(x=>x.nozzle).sort(),[.2,.4,.6,.8])
 for(const e of devices){
  assert.ok(allowsElegoo(catalog.meta(e.id)))
  assert.equal(e.model,'Elegoo Centauri Carbon')
 }
 const other=catalog.catalog.filter(e=>/Centauri/.test(e.model)&&e.model!=='Elegoo Centauri Carbon')
 assert.ok(other.length>0)
 for(const x of other)assert.equal(allowsElegoo(x),false)
})
for(const e of devices){
 for(const [count,slots] of [[1,[1]],[4,[2,4]],[4,[1,2,3,4]]]){
  test(e.machine+' · validate a staged slice and preserve bytes for slots '+slots.join(', '),{timeout:100000},async()=>{
   const temp=fs.mkdtempSync(path.join(parent,'cc1-'))
   const store=new PlateStore(temp)
   const r=rig({model:e}).start()
   try{
    const id=e.id
    const tools=colors.slice(0,count).map(color=>({material:catalog.meta(id).fil,color}))
    const models=slots.map((slot,i)=>cube(e,{slot,w:12,h:1.55,x:e.maxX-24-20*i,y:e.minY+30}))
    const result=await slice(catalog,{id,tools,models,settings:{skirt_loops:0}},{parent:temp,geometry:true,timeout:85000,background:true})
    const {code,parsed:{stats}}=result
    const hardware=machineKey(catalog.get(id).e,{})
    const data={code,id,machine:e.machine,hardware,stats}
    const staged=await store.stage({...data,tools})
    const item=store.get(staged.token)
    const guard=equipment([item],catalog.catalog)
    assert.equal(guard.includes('CANVAS'),count>1)
    assert.equal(item.slots,count)
    const deliver=r.link.prepareUpload(item)
    assert.match(deliver.detail,/Centauri Carbon/)
    assert.equal(r.requests.length,0)
    assert.equal(await deliver('Test-42.gcode',await store.read(staged.token)),'Test-42.gcode')
    assert.equal(r.requests.length,1)
    const payload=r.requests[0]
    assert.equal(payload.method,'POST')
    assert.equal(payload.url,'http://'+r.config.ip+':80/uploadFile/upload')
    const body=payload.body
    assert.equal(body.get('File').name,'Test-42.gcode')
    const identical=Buffer.from(await body.get('File').arrayBuffer()).equals(Buffer.from(code))
    assert.ok(identical)
    assert.ok(r.ws.sent.every(m=>[0,1,324].includes(m.Data.Cmd)))
    assert.equal(r.link.latest.canUpload,false)
    r.ws.report()
    assert.equal(r.link.latest.canUpload,true)
    const checked=reviewQueued(code,e)
    assert.equal(checked.slots,count)
    const restaged=await store.stage({...data,...checked})
    const queued=r.link.prepareUpload(store.get(restaged.token))
    assert.equal(queued.detail.includes('CANVAS'),count>1)
    await assert.rejects(queued('Queued.gcode',code+' '),/bestätigte G-Code/)
    assert.equal(r.requests.length,1)
   }finally{
    r.link.close()
    store.close()
    fs.rmdirSync(store.dir)
    fs.rmdirSync(temp)
   }
  })
 }
}
