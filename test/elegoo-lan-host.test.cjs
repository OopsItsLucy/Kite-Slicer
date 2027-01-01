'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path')
const {DeviceHub,deviceConfig,upload,uploadName}=require('../core/devices.cjs')
const {ElegooLan}=require('../core/elegoo-lan.cjs')
const {profile,board,printing,job,gcode,mockSocket,ok}=require('./elegoo-lan-fixture.cjs')

const model=profile()
const base={name:'Schreibtisch',ip:'192.168.144.131',type:'elegoo',profile:model.id}
async function host(t,reply=()=>assert.fail('unexpected HTTP operation')){
 const requests=[],sockets=[],events=[],instances=[]
 // Install both transport doubles before creating even a disabled device.
 t.mock.method(globalThis,'WebSocket',function(address){
  const fake=mockSocket(address)
  sockets.push(fake)
  return fake
 })
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  requests.push({url,...options})
  return reply(url,options,requests.length)
 })
 const dir=process.env.TEST_HOME||os.tmpdir()
 await fs.mkdir(dir,{recursive:true})
 const home=await fs.mkdtemp(path.join(dir,'elegoo-host-'))
 const create=()=>{
  const hub=new DeviceHub(home,null,e=>events.push(e))
  instances.push(hub)
  return hub
 }
 t.after(async()=>{
  for(const instance of instances)instance.close()
  await fs.rm(home,{recursive:true,force:true})
 })
 return {hub:create(),create,events,requests,sockets}
}

test('CC1 · host validates the specific connection and stores no credentials or board identity',async t=>{
 const {hub,create,sockets,requests}=await host(t)
 for(const diff of [
  {profile:''},{profile:'Custom/'+model.machine},{profile:model.id+' 2'},{profile:'Elegoo/Elegoo Centauri Carbon 2 0.4 nozzle'},
  {port:3030},{port:443},{hardware:'{}'},{variant:'custom'},{ip:'127.0.0.1'},{ip:'example.invalid'},
  {cameraPath:'http://example.invalid'},{cameraPath:'//other'},{cameraPath:'/../other'}
 ])assert.throws(()=>hub.save({...base,...diff}),/Centauri|IPv4|Kamerapfad/)
 for(const nozzle of [.2,.4,.6,.8]){
  const id=profile(nozzle).id
  const d=deviceConfig({...base,profile:id,port:'80'})
  assert.equal(d.profile,id)
  assert.equal(d.port,80)
  assert.equal(d.cameraPath,'')
  assert.equal(d.auth,'')
  assert.equal(d.user,'')
 }
 const value={...base,secret:'placeholder',apiKey:'discard',user:'discard',auth:'key',enabled:false}
 const {id,list:[device]}=hub.save(value)
 assert.equal(device.hasKey,false)
 assert.equal(hub.key(hub.get(id)),'')
 assert.equal(hub.readyForRecording(id),false)
 assert.throws(()=>hub.link(id),/deaktiviert/)
 await assert.rejects(hub.camera(id),/Keine Kamera/)
 assert.throws(()=>hub.save(value),/bereits eingerichtet/)
 const second=create()
 assert.deepEqual(second.list(),[device])
 assert.doesNotMatch(await fs.readFile(second.file,'utf8'),/placeholder|discard|secret|apiKey|MainboardID/)
 assert.equal(requests.length,0)
 assert.equal(sockets.length,0)
})

test('CC1 · host exposes observations only, never falls back to another upload adapter',async t=>{
 const {hub,sockets,requests,events}=await host(t)
 const {id,list:[device]}=hub.save(base)
 const link=hub.link(id)
 assert.ok(link instanceof ElegooLan)
 assert.equal(device.status.canUpload,false)
 assert.equal(sockets.length,1)
 const [ws]=sockets
 assert.equal(ws.address,'ws://'+base.ip+':3030/websocket')
 ws.open();ws.attrs();ws.report(printing());ws.respond()
 const data=hub.list()[0].status
 assert.equal(data.online,true)
 assert.equal(data.readOnly,true)
 assert.equal(data.active,true)
 assert.equal(data.canUpload,false)
 assert.equal(data.slot,2)
 assert.equal(data.slots.length,4)
 assert.equal(data.mm,null)
 assert.equal(events.at(-1).id,id)
 assert.deepEqual(events.at(-1).status,data)
 assert.ok(!JSON.stringify(events).includes(board))
 assert.ok(!(await fs.readFile(hub.file,'utf8')).includes(board))
 assert.equal(hub.readyForRecording(id),false)
 assert.throws(()=>hub.files({id}),/Dateispeicher/)
 await assert.rejects(hub.history(id),/lokal/)
 await assert.rejects(hub.camera(id),/Keine Kamera/)
 await assert.rejects(upload(device,'','example.gcode',''),/empfängt keine Dateien/)
 assert.deepEqual(ws.sent.map(x=>x.Data.Cmd),[1,0,324])
 assert.equal(requests.length,0)
 ws.report()
 assert.equal(hub.list()[0].status.canUpload,true)
 const code=gcode(model)
 const confirm=link.prepareUpload(job(model,code))
 hub.save({...base,id,enabled:false})
 assert.equal(link.isFresh(),false)
 assert.equal(ws.readyState,3)
 await assert.rejects(confirm('new.gcode',code),/geändert/)
 assert.equal(requests.length,0)
 assert.equal(sockets.length,1)
 assert.deepEqual(hub.remove(id),[])
})

test('CC1 · opt-in camera reads only a user-provided local path and requires live status for recording',async t=>{
 const bytes=Uint8Array.of(0xff,0xd8,0xff,0xd9)
 const responses=['text/html','image/jpeg','image/png','multipart/x-mixed-replace; boundary=example']
 const {hub,requests,sockets}=await host(t,async(url,options,index)=>{
  assert.equal(url,'http://'+base.ip+':8441/example')
  assert.equal(options.redirect,'error')
  assert.deepEqual(Object.keys(options.headers),['Accept'])
  assert.match(options.headers.Accept,/multipart\/x-mixed-replace/)
  return new Response(bytes,{headers:{'Content-Type':responses[index-1]}})
 })
 const {id}=hub.save({...base,cameraPort:8441,cameraPath:'/example',cameraIp:'192.168.144.132'})
 assert.equal(requests.length,0)
 assert.equal(hub.cameraFresh(id),false)
 await assert.rejects(hub.camera(id),/Kamerabild/)
 assert.equal(hub.cameraFresh(id),false)
 for(const mime of responses.slice(1)){
  const response=await hub.camera(id)
  assert.equal(response.headers.get('content-type'),mime)
  assert.equal(response.headers.get('cache-control'),'no-store')
  assert.equal(response.headers.get('x-content-type-options'),'nosniff')
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes)
 }
 assert.equal(hub.cameraFresh(id),true)
 assert.equal(hub.readyForRecording(id),false)
 const [ws]=sockets
 ws.open();ws.attrs();ws.report()
 assert.equal(hub.readyForRecording(id),true)
 ws.close()
 assert.equal(hub.readyForRecording(id),false)
 assert.equal(requests.length,4)
 assert.equal(sockets.length,1)
})

test('CC1 · a confirmed host upload stores a file with a safe new name, never triggering a print',async t=>{
 const {hub,sockets,requests}=await host(t,ok)
 const {id}=hub.save(base)
 const [ws]=sockets
 ws.open();ws.attrs();ws.report();ws.respond()
 const code=gcode(model,4,[1,3])
 const deliver=hub.link(id).prepareUpload(job(model,code,4))
 const filename=uploadName('Ältere Platte/02 · Werkstück.gcode')
 assert.equal(requests.length,0)
 assert.match(deliver.detail,/CANVAS/)
 assert.equal(await deliver(filename,code),filename)
 assert.equal(requests.length,1)
 const [request]=requests
 assert.equal(request.url,'http://'+base.ip+':80/uploadFile/upload')
 assert.equal(request.redirect,'error')
 assert.equal(request.method,'POST')
 assert.equal(request.body.get('File').name,filename)
 assert.equal(await request.body.get('File').text(),code)
 assert.deepEqual([...request.body.keys()],['Check','S-File-MD5','Offset','Uuid','TotalSize','File'])
 assert.deepEqual(ws.sent.map(x=>x.Data.Cmd),[1,0,324,0])
 assert.equal(hub.link(id).latest.canUpload,false)
 ws.report()
 assert.equal(hub.link(id).latest.canUpload,true)
})
