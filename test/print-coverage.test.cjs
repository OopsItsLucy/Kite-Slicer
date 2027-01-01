'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {canRequestPrint,canTransfer,crealityName,bambuProfile,kobraProfile}=require('../core/print-capability.mjs')
const {rows}=require('../ui/verified-profiles.mjs').default
const enabled=rows.filter(x=>!x.reason)
const host=(type,x)=>({type,profile:x.id,fileFingerprint:type==='bambu'?'paired':''})
test('Every enabled profile supports export and can use a matching general-purpose print host',()=>{
 assert.equal(enabled.length,1230)
 for(const x of enabled){
  assert.equal(canTransfer(host('storage',x)),false)
  assert.equal(canRequestPrint(host('storage',x),x.model),false)
  for(const type of ['moonraker','octoprint','prusalink'])assert.equal(canRequestPrint(host(type,x),x.model),true)
 }
 for(const type of [undefined,'unknown'])assert.equal(canTransfer({type}),false)
})
for(const [type,count] of Object.entries({creality:60,anycubic:31,bambu:40,duet:30,dsf:30,elegoo:4})){
 test(type+' · exact stock profiles eligible for a reviewed start, before live device checks',()=>{
  const ready=enabled.filter(x=>canRequestPrint(host(type,x),x.model))
  assert.equal(ready.length,count)
  for(const x of ready){
   const device=host(type,x)
   if(type==='bambu'){
    assert.equal(bambuProfile(x.id),x.model)
    assert.equal(canRequestPrint({...device,fileFingerprint:''},x.model),false)
   }else if(type==='anycubic'){
    assert.equal(kobraProfile(x.id),x.model)
    assert.equal(canRequestPrint({...device,uploadOnly:true},x.model),false)
   }else if(type==='creality')assert.equal(x.brand,'Creality')
   else assert.equal(canRequestPrint(device,x.model,2),false)
  }
 })
}
test('A matching brand or a similar name alone never enables a proprietary start',()=>{
 for(const x of enabled.filter(x=>/^Bambu Lab (?:H2D|H2C|X2D)/.test(x.model))){
  assert.equal(canTransfer(host('bambu',x)),true)
  assert.equal(canRequestPrint(host('bambu',x),x.model),false)
 }
 for(const model of ['Anycubic Kobra 2 Pro','Anycubic Kobra','Anycubic Kobra S1 Plus'])
  assert.equal(canRequestPrint({type:'anycubic'},model),false)
 for(const model of ['Creality K10','K2 Turbo','Ender-3 V3 SE','F099'])
  assert.equal(canRequestPrint({type:'creality'},model),false)
 assert.equal(crealityName('F005'),crealityName('Creality Ender-3 V3 KE'))
 assert.equal(crealityName('K1 Max'),crealityName('Creality K1 Max 2025_CFS-C'))
 assert.notEqual(crealityName('K1'),crealityName('Creality K1C'))
})
