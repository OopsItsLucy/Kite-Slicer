'use strict'
// Test the same isolated host/confirmation path as the desktop. Every
// network operation terminates in an injected in-memory device double.
const test=require('node:test')
const assert=require('node:assert/strict')
const duet=require('./duet-fixture.cjs')
const elegoo=require('./elegoo-lan-fixture.cjs')
const {deliverJob}=require('../core/deliver-job.cjs')
const {canRequestPrint,startSupported}=require('../core/print-capability.mjs')
const {verifyIdle}=require('../core/print-start.cjs')

function submit(r,item,text){
 const d=r.config
 d.id='local-test'
 d.name='Device'
 const phases=[]
 const hub={list:()=>[{...d,status:r.link.latest}],get:()=>d,link:()=>r.link,key:()=>assert.fail('unexpected credential read')}
 const row={...item,direct:true,used:[0],tools:[{type:'PLA',color:'#112244'}]}
 const slices={get:()=>row,read:async()=>text}
 const review=async(m,go)=>{
  assert.equal(m.targets[0].issue,'')
  return go({approve:true,checked:true,source:'external',name:'Test',id:d.id},{progress:p=>phases.push(p),assertOpen:()=>{}})
 }
 return {send:(intent='print')=>deliverJob({hub,slices,review,catalog:[r.model]},{token:'plate',intent}),phases}
}
for(const type of ['duet','dsf'])for(const mismatch of [true,false]){
 test(type+' · distinct copy, recheck and single verified start, changed bytes '+mismatch,async t=>{
  const starts=[],reads=[]
  const r=await duet.rig({type,before(p,sim){
   if(p.path==='/rr_download'||p.method==='GET'&&p.path.startsWith('/machine/file/')){
    const name=type==='dsf'?decodeURIComponent(p.path.split('/').at(-1)):p.q.get('name')
    const last=sim.writes.at(-1)
    assert.equal(name,last.target)
    reads.push(p)
    return new Response(mismatch?'wrong file':last.params.body)
   }
   if(p.path==='/machine/code'||p.path==='/rr_gcode'){
    starts.push(p)
    assert.equal(p.method,type==='dsf'?'POST':'GET')
    assert.equal(type==='dsf'?p.params.body:p.q.get('gcode'),'M32 "'+sim.writes.at(-1).target+'"')
    return type==='dsf'?new Response('ok\n'):duet.data({buff:192})
   }
  }})
  t.after(()=>r.link.close())
  const code=duet.code(r.model),item=duet.item(r.model,code)
  const {send,phases}=submit(r,item,code)
  assert.ok(canRequestPrint(r.config,r.model.model))
  assert.equal((await send('store')).state,'stored')
  assert.equal(reads.length+starts.length,0)
  const result=await send()
  assert.equal(result.state,mismatch?'withheld':'requested',result.reason)
  assert.equal(starts.length,mismatch?0:1)
  assert.equal(reads.length,1)
  assert.equal(phases.includes('starting'),!mismatch)
  assert.equal(r.unexpected.length,0)
  assert.throws(()=>r.link.prepareStart({filename:'different.gcode'}))
 })
}
for(const mode of ['good','file changed','busy']){
 test('Centauri Carbon · single material, recheck indexed file and status before SDCP 128 · '+mode,async t=>{
  const r=elegoo.rig().start(elegoo.info(),elegoo.status(),null)
  t.after(()=>r.link.close())
  const {code,item}=r.file()
  const {send,phases}=submit(r,item,code)
  const original=r.ws.send.bind(r.ws)
  const starts=[]
  r.ws.send=wire=>{
   original(wire)
   const {Cmd,RequestID,Data}=JSON.parse(wire).Data
   const response=data=>r.ws.receive({Data:{Cmd,RequestID,Data:{Ack:0,...data}}})
   const name=r.requests.at(-1)?.body.get('File').name
   if(Cmd===258){
    assert.equal(Data.Url,'/local')
    response({FileList:[{name:'/local/'+name,FileSize:item.code.bytes+(mode==='file changed'?1:0)}]})
   }else if(Cmd===0){
    r.ws.report(mode==='busy'&&r.requests.length>1?elegoo.printing():elegoo.status())
   }else if(Cmd===128){
    starts.push(Data)
    assert.equal(Data.Filename,'/local/'+name)
    assert.equal(Data.StartLayer,0)
    response({})
   }
  }
  assert.equal((await send('store')).state,'stored')
  assert.equal(starts.length,0)
  const result=await send()
  assert.equal(result.state,mode==='good'?'requested':'withheld',result.reason)
  assert.equal(starts.length,mode==='good'?1:0)
  assert.equal(phases.includes('starting'),mode==='good')
  assert.throws(()=>r.link.prepareStart({filename:'another.gcode'}))
 })
}
test('Direct starts respect the exact 3D printer, variant, link and the number of tools',()=>{
 for(const [code,model] of Object.entries({F001:'Ender-3 V3',F002:'Ender-3 V3 Plus',F003:'CR-10 SE',
  F004:'Ender-5 Max',F005:'Ender-3 V3 KE',F008:'K2 Plus',F012:'K2 Pro',F016:'K2 SE',F021:'K2',F022:'SPARKX i7',Hi:'Hi'})){
  const device={type:'creality'}
  const status={model:code,state:'idle',online:true}
  assert.ok(startSupported('creality','Creality '+model))
  assert.doesNotThrow(()=>verifyIdle(device,status,'Creality '+model))
  assert.throws(()=>verifyIdle(device,status,'Creality K1'))
 }
 for(const value of ['Kobra 2 Pro','Anycubic Kobra 2','Anycubic Mega X','Anycubic Kobra 3 Unknown'])
  assert.equal(startSupported('anycubic',value),false)
 assert.equal(startSupported('creality','Creality Ender-3 V3 SE'),false)
 assert.equal(canRequestPrint({type:'bambu'},'Bambu Lab A1'),false)
 assert.equal(canRequestPrint({type:'bambu',fileFingerprint:'paired'},'Bambu Lab P2S'),true)
 assert.equal(canRequestPrint({type:'bambu',fileFingerprint:'paired'},'Bambu Lab H2D'),false)
 const unit=elegoo.profile()
 assert.equal(canRequestPrint({type:'elegoo',profile:unit.id},unit.model,2),false)
 assert.equal(canRequestPrint({type:'elegoo',profile:unit.id,status:{canvas:true}},unit.model,1),false)
})
