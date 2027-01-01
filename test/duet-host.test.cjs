'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path')
const {DeviceHub,deviceConfig,upload,uploadName}=require('../core/devices.cjs')
const {DuetLan}=require('../core/duet-lan.cjs')
const {profile,transport,code,item,name,uid,key}=require('./duet-fixture.cjs')
const pass=' Simulated + &?ß '
const title='Prüfstand 3 · Modell A & B'
const camera={cameraIp:'192.168.144.216',cameraPort:8035,cameraPath:'/sample.jpg',cameraMode:'snap'}
const inertImage=Uint8Array.of(0xff,0xd8,0xff,0xd9)
async function host(t,opts){
 const endpoint=transport(opts)
 const cameraCalls=[],events=[],instances=[],envelopes=new Map()
 const safebox={
  isEncryptionAvailable:()=>true,
  encryptString(value){
   const buffer=Buffer.from('local-encrypted-placeholder-'+envelopes.size)
   envelopes.set(buffer.toString(),value)
   return buffer
  },
  decryptString(bytes){
   if(!envelopes.has(bytes.toString()))throw Error('Missing test entry')
   return envelopes.get(bytes.toString())
  }
 }
 // Disallow every real transport, including accidental use of another adapter.
 t.mock.method(globalThis,'WebSocket',function(){assert.fail('unexpected socket')})
 t.mock.method(globalThis,'fetch',async(url,params)=>{
  if(url==='http://'+camera.cameraIp+':'+camera.cameraPort+camera.cameraPath){
   cameraCalls.push({url,params})
   return new Response(inertImage,{headers:{'Content-Type':'image/jpeg'}})
  }
  return endpoint.request(url,params)
 })
 const base=process.env.TEST_HOME||os.tmpdir()
 await fs.mkdir(base,{recursive:true})
 const home=await fs.mkdtemp(path.join(base,'duet-test-'))
 const create=()=>{
  const hub=new DeviceHub(home,null,e=>events.push(e),safebox)
  instances.push(hub)
  return hub
 }
 t.after(async()=>{
  for(const instance of instances)instance.close()
  await fs.rm(home,{recursive:true,force:true})
 })
 return {hub:create(),create,events,endpoint,safebox,cameraCalls,config:{...endpoint.config,name:title}}
}
for(const type of ['duet','dsf']){
 test(type+' · host isolates user-provided machine name, selected profile, IP and protected secret',async t=>{
  const {hub,create,config,endpoint,safebox,events}=await host(t,{type})
  for(const patch of [{ip:'127.0.0.1'},{profile:''},{variant:'custom'},{hardware:'{}'}, {port:0},
   {cameraPath:'/img'},{...camera,cameraIp:'outside.invalid'},{...camera,cameraPath:'//other'},{apiKey:'bad\nkey'}])
   assert.throws(()=>hub.save({...config,...patch}))
  assert.equal(endpoint.calls.length,0)
  const d=deviceConfig(config)
  assert.equal(d.user,'')
  assert.equal(d.auth,'')
  assert.equal(d.port,80)
  assert.equal(d.cameraPath,'')
  assert.equal(d.cameraIp,'')
  const {id}=hub.save({...config,apiKey:pass})
  const link=hub.link(id)
  await link.ready
  assert.ok(link instanceof DuetLan)
  assert.equal(link.isFresh(),true)
  const [device]=hub.list()
  assert.equal(device.name,title)
  assert.equal(device.status.board,'Duet 3 MB6HC')
  assert.equal(device.type,type)
  assert.equal(device.hasKey,true)
  assert.equal(device.profile,config.profile)
  assert.equal(hub.key(hub.get(id)),pass)
  assert.equal(endpoint.calls[0].q.get('password'),pass)
  assert.equal(events.at(-1).id,id)
  assert.equal(endpoint.calls[0].path,type==='dsf'?'/machine/connect':'/rr_connect')
  for(const text of [JSON.stringify(events),JSON.stringify(device),await fs.readFile(hub.file,'utf8')]){
   for(const secret of [pass,encodeURIComponent(pass),uid,key,'987654','X-Session-Key'])
    assert.ok(!text.includes(secret))
  }
  assert.equal('secret' in device,false)
  assert.throws(()=>hub.save({...config}),/bereits/)
  await assert.rejects(hub.camera(id),/Keine Kamera/)
  await assert.rejects(hub.history(id),/lokal/)
  await assert.rejects(hub.files({id,op:'open'}))
  await assert.rejects(upload(device,'',name,code()),/empfängt keine/)
  assert.equal(endpoint.writes.length,0)
  hub.close()
  const restarted=create()
  await restarted.link(id).ready
  assert.ok(restarted.link(id).latest.online)
  assert.equal(restarted.key(restarted.get(id)),pass)
  assert.equal(endpoint.logins,2)
  safebox.decryptString=()=>{throw Error(pass)}
  restarted.save({...device,id,apiKey:''})
  await restarted.link(id).ready
  assert.equal(restarted.link(id).latest.online,false)
  assert.ok(!JSON.stringify(restarted.list()).includes(pass))
  assert.equal(endpoint.logins,2)
  const reset=restarted.save({...device,id,enabled:false,clearKey:true})
  assert.equal(reset.list[0].hasKey,false)
 })
 test(type+' · new address, port and mode discard credentials, disabled entries perform no I/O',async t=>{
  const {hub,config,endpoint}=await host(t,{type})
  for(const change of [{ip:'192.168.144.209'},{port:8083},{type:type==='dsf'?'duet':'dsf'}]){
   const {id}=hub.save({...config,enabled:false,apiKey:pass})
   assert.equal(hub.key(hub.get(id)),pass)
   const altered=hub.save({...config,id,enabled:false,...change})
   assert.equal(altered.list[0].hasKey,false)
   assert.throws(()=>hub.link(id),/deaktiviert/)
   hub.remove(id)
  }
  assert.equal(endpoint.calls.length,0)
 })
 test(type+' · independent camera is opt-in and receives only the image accept header',async t=>{
  const {hub,config,cameraCalls,endpoint}=await host(t,{type})
  const {id}=hub.save({...config,apiKey:pass,...camera})
  await hub.link(id).ready
  assert.equal(hub.cameraFresh(id),false)
  assert.equal(hub.readyForRecording(id),false)
  assert.equal(cameraCalls.length,0)
  const reply=await hub.camera(id)
  assert.deepEqual(new Uint8Array(await reply.arrayBuffer()),inertImage)
  assert.equal(hub.cameraFresh(id),true)
  assert.equal(hub.readyForRecording(id),true)
  assert.equal(cameraCalls.length,1)
  const [{params}]=cameraCalls
  assert.deepEqual(Object.keys(params.headers),['Accept'])
  assert.equal(params.redirect,'error')
  assert.equal(params.headers['X-Session-Key'],undefined)
  assert.ok(!JSON.stringify(cameraCalls).includes(pass))
  assert.ok(!JSON.stringify(cameraCalls).includes(key))
  assert.equal(endpoint.unexpected.length,0)
  const updated=hub.save({...config,id})
  await hub.link(id).ready
  assert.equal(updated.list[0].hasKey,true)
  assert.equal(hub.cameraFresh(id),false)
  await assert.rejects(hub.camera(id))
 })
 test(type+' · through DeviceHub a safe new name is visible only after a confirmed write',async t=>{
  const {hub,config,endpoint}=await host(t,{type})
  const {id}=hub.save(config)
  const link=hub.link(id)
  await link.ready
  assert.deepEqual((await hub.files({id,op:'list'})).items,[])
  const filename=uploadName('Entwurf / Teil A · größeren Maßstab')
  const deliver=link.prepareUpload(item(profile(),code()),profile())
  assert.equal(endpoint.writes.length,0)
  assert.equal(await deliver(filename,code()),filename)
  const result=await hub.files({id,op:'list'})
  assert.equal(result.items.length,1)
  assert.equal(result.items[0].name,filename)
  assert.equal(result.items[0].canOpen,false)
  assert.equal(endpoint.writes.length,1)
  assert.equal(endpoint.unexpected.length,0)
  assert.ok(endpoint.calls.every(c=>c.method==='GET'||c.path==='/rr_upload'||c.path.startsWith('/machine/file/')))
 })
 test(type+' · removing a connection during transfer aborts the pending request without retry',async t=>{
  const pending=Promise.withResolvers()
  let signal
  const {hub,config,endpoint}=await host(t,{type,before:p=>{
   if(p.method==='GET')return
   return new Promise((resolve,reject)=>{
    signal=p.params.signal
    signal.addEventListener('abort',()=>reject(Error('mock transport aborted')),{once:true})
    pending.resolve()
   })
  }})
  const {id}=hub.save(config)
  const link=hub.link(id)
  await link.ready
  const delivery=link.prepareUpload(item(profile(),code()),profile())(name,code())
  await pending.promise
  assert.equal(link.latest.canUpload,false)
  assert.equal(signal.aborted,false)
  assert.deepEqual(hub.remove(id),[])
  await assert.rejects(delivery,/unbestätigt/)
  assert.equal(signal.aborted,true)
  assert.equal(endpoint.calls.filter(c=>c.method!=='GET').length,1)
  assert.equal(link.isFresh(),false)
  assert.equal(endpoint.unexpected.length,0)
 })
}
