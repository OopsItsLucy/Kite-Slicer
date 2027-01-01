'use strict'
// Local CPU slicing and PlateStore, simulated Duet HTTP. No device I/O.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {init}=require('../core/catalog.cjs')
const {slice}=require('../core/native.cjs')
const {parseMotion}=require('../core/motion.mjs')
const {machineKey}=require('../core/machine.mjs')
const {cube}=require('../tools/matrix.cjs')
const {PlateStore}=require('../core/plates.cjs')
const {reviewQueued,equipment}=require('../core/output-review.cjs')
const {allowsDuet,duetFileProfile,duetUploadBlock}=require('../core/duet-profile.mjs')
const {rig,name}=require('./duet-fixture.cjs')
const parent=process.env.TEST_HOME||os.tmpdir()
fs.mkdirSync(parent,{recursive:true})
const catalog=init({base:path.join(__dirname,'stock-only')})
const devices=catalog.catalog.filter(allowsDuet)
const candidates=devices.filter(duetFileProfile)
test('Duet · 79 RRF templates for observation, 30 verified single-tool profiles for file storage',async()=>{
 assert.equal(devices.length,79)
 assert.equal(candidates.length,30)
 assert.equal(candidates.filter(e=>e.circle).length,28)
 assert.equal(candidates.filter(e=>e.rectangle).length,2)
 for(const e of catalog.catalog){
  assert.equal(allowsDuet(e),e.firmware==='reprapfirmware'&&!e.block,e.id)
  if(allowsDuet(e)){
   const meta=catalog.meta(e.id)
   assert.ok(allowsDuet(meta),e.id)
   assert.equal(duetFileProfile(e),duetFileProfile(meta),e.id)
  }
 }
 for(const e of devices.filter(e=>!duetFileProfile(e))){
  const r=await rig({config:{profile:e.id}})
  try{
   assert.equal(r.link.latest.online,true,e.id)
   assert.equal(r.link.latest.canList,true,e.id)
   assert.equal(r.link.latest.canUpload,false,e.id)
   assert.ok(duetUploadBlock({...r.config,status:r.link.latest},e))
   assert.equal(r.writes.length,0)
  }finally{r.link.close()}
 }
})
for(const e of candidates){
 test(e.machine+' · validate a real local slice, stage it and check both Duet transports',{timeout:100000},async()=>{
  const temp=fs.mkdtempSync(path.join(parent,'duet-'))
  const store=new PlateStore(temp)
  try{
   const id=e.id
   const {e:full}=catalog.get(id)
   const {code,parsed}=await slice(catalog,
    {id,models:[cube(full,{w:13,h:1.75})],settings:{skirt_loops:0}},
    {parent:temp,geometry:true,timeout:85000,background:true})
   const {stats}=parsed||parseMotion(code,{geometry:true})
   const hardware=machineKey(full,{})
   const data={code,id,machine:e.machine,hardware,stats}
   const staged=await store.stage({...data,tools:[{material:catalog.meta(id).fil}]})
   const checked=reviewQueued(code,e)
   assert.equal(checked.issue,undefined,checked.issue)
   assert.equal(checked.slots,1)
   const queued=await store.stage({...data,...checked})
   for(const type of ['duet','dsf']){
    const r=await rig({model:e,type})
    try{
     const token=type==='dsf'?queued.token:staged.token
     const item=store.get(token)
     assert.equal(item.slots,1)
     assert.ok(!equipment([item],catalog.catalog))
     assert.equal(r.link.latest.canUpload,true,r.link.latest.uploadIssue)
     assert.equal(duetUploadBlock({...r.config,status:r.link.latest},e),'')
     const deliver=r.link.prepareUpload(item,e)
     assert.match(deliver.detail,/RepRapFirmware/)
     assert.ok(deliver.detail.includes(String(e.nozzle).replace('.',',')+' mm'))
     assert.equal(r.writes.length,0)
     assert.equal(await deliver(name,await store.read(token)),name)
     assert.equal(r.writes.length,1)
     const [payload]=r.writes
     assert.equal(payload.method,r.sbc?'PUT':'POST')
     assert.equal(payload.target,'0:/gcodes/'+name)
     assert.equal(payload.params.body.equals(Buffer.from(code)),true)
     assert.equal(r.unexpected.length,0)
     assert.equal(r.lists,2)
     const {items}=await r.link.files({op:'list'})
     assert.equal(items.length,1)
     assert.equal(items[0].bytes,staged.bytes)
     assert.equal(items[0].name,name)
     assert.equal(items[0].canOpen,false)
    }finally{r.link.close()}
   }
  }finally{
   store.close()
   fs.rmdirSync(store.dir)
   fs.rmdirSync(temp)
  }
 })
}
