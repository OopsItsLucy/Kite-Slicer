'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path')
const {DeviceHub,deviceConfig}=require('../core/devices.cjs')
const {manualSlots,cameraOnly,stationMaterials,manualTool,checkStation,stationCheckList}=require('../core/station.mjs')
const {normalize,putSpool,binding,assign}=require('../core/ledger.mjs')
const settings={type:'storage',name:'Kobra im Atelier',profile:'Anycubic/Kobra 2 Pro',places:1}
const camera={cameraPath:'/image/current.png',cameraPort:8080,cameraMode:'snap',cameraIp:'192.168.20.55'}
async function stationHub(t){
 const home=await fs.mkdtemp(path.join(os.tmpdir(),'slicer-station-'))
 const make=()=>new DeviceHub(home,null,()=>assert.fail('unexpected telemetry'))
 const hub=make()
 t.after(async()=>{hub.close();await fs.rm(home,{recursive:true,force:true})})
 return {hub,make}
}
test('storage · no printer address, credentials, status link or remote history even after restart',async t=>{
 const {hub,make}=await stationHub(t)
 const {id,list:[d]}=hub.save({...settings,enabled:true,ip:'192.168.20.70',apiKey:'discard me',secret:'old'})
 assert.equal(d.type,'storage')
 assert.equal(d.enabled,false)
 assert.equal(d.ip,'')
 assert.equal(d.status.online,false)
 assert.equal(hub.key(d),'')
 assert.equal(hub.links.size,0)
 assert.equal(hub.readyForRecording(id),false)
 assert.throws(()=>hub.history(id),/deaktiviert/)
 assert.throws(()=>hub.files({id}),/deaktiviert/)
 await assert.rejects(hub.camera(id),/Keine Kamera/)
 assert.doesNotMatch(await fs.readFile(hub.file,'utf8'),/discard me|secret|192\.168/)
 const copy=make()
 assert.deepEqual(copy.list(),[d])
 assert.equal(copy.links.size,0)
 copy.close()
})
test('storage · uniquely named stations keep their IDs and support 1 to 32 slots',async t=>{
 const {hub}=await stationHub(t)
 const {id}=hub.save(settings)
 assert.throws(()=>hub.save({...settings,name:settings.name.toUpperCase()}),/bereits vergeben/)
 const more={...settings,name:'Zweiter Drucker',places:32}
 const second=hub.save(more)
 assert.notEqual(id,second.id)
 assert.equal(manualSlots(hub.get(second.id)).at(-1).key,'slot32')
 const x=hub.save({...more,id:second.id,places:3})
 assert.equal(x.id,second.id)
 assert.deepEqual(manualSlots(hub.get(second.id)).map(x=>x.slot),[1,2,3])
 assert.deepEqual(manualSlots({...more,type:'creality'}),[])
 for(const places of [-1,0,1.3,33,'xyz'])assert.throws(()=>deviceConfig({...settings,places}),/Filamentplätze/)
 assert.throws(()=>deviceConfig({...settings,name:''}),/Namen/)
})
test('storage · a standalone camera uses only the supplied private address, without printer permissions',async t=>{
 const {hub}=await stationHub(t)
 let count=0
 const picture=new Uint8Array([0x89,0x50,0x4e,0x47])
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  count++
  assert.equal(url,'http://192.168.20.55:8080/image/current.png')
  assert.equal(options.redirect,'error')
  assert.deepEqual(Object.keys(options.headers),['Accept'])
  return new Response(picture,{headers:{'content-type':'image/png'}})
 })
 const {id,list:[d]}=hub.save({...settings,...camera})
 assert.ok(cameraOnly(d))
 assert.equal(hub.links.size,0)
 assert.equal(hub.cameraFresh(id),false)
 assert.equal(count,0)
 const r=await hub.camera(id)
 assert.deepEqual(new Uint8Array(await r.arrayBuffer()),picture)
 assert.ok(hub.cameraFresh(id))
 assert.ok(hub.readyForRecording(id))
 assert.equal(hub.list()[0].status.online,false)
 assert.throws(()=>hub.link(id),/deaktiviert/)
 hub.save({...settings,id})
 assert.equal(hub.cameraFresh(id),false)
 assert.equal(count,1)
})
test('storage · incomplete, remote and malformed camera configuration is rejected before use',()=>{
 for(const cameraIp of ['', 'example.com','127.0.0.1','169.254.1.1','10.1.256.1','203.0.113.1'])assert.throws(()=>deviceConfig({...settings,...camera,cameraIp}),/IPv4/)
 for(const cameraPath of ['//host/test.png','../snap','/../snap','https://invalid','/a b'])assert.throws(()=>deviceConfig({...settings,...camera,cameraPath}),/Kamerapfad/)
 assert.throws(()=>deviceConfig({...settings,...camera,cameraPort:0}),/Port/)
 assert.equal(deviceConfig({...settings,cameraIp:camera.cameraIp}).cameraIp,'')
})

function sample(){
 const inv=normalize()
 const d=deviceConfig({...settings,places:2,profile:'Test/Two'})
 const m={name:'Base',type:'PLA',diameter:1.75,temp:210,initial:215,bedTemps:{PEI:[55,60]}}
 const meta={id:d.profile,materials:[m,{...m,name:'Matte'}, {...m,name:'Other',diameter:2.85},{...m,name:'Nylon',type:'PA'},{...m,name:'Hot',temp:265}],operation:{maxTemp:250}}
 const spool=putSpool(inv,{name:'Ocean',color:'#208099',type:'PLA',total:1000,remaining:12,price:25,density:1.24,diameter:1.75,threshold:10,tare:220})
 const other=putSpool(inv,{...spool,name:'Berry',color:'#db2069',remaining:89,profile:'Matte'})
 assign(inv,d.id,manualSlots(d)[0],spool.id,false)
 assign(inv,d.id,manualSlots(d)[1],other.id,false)
 const setup={bed:'PEI',tools:[{material:m.name,overrides:{temp:212,flow:.97,price:29},profile:'Custom'}]}
 const data={id:d.profile,hardware:'',tools:[{spool:spool.id,color:spool.color,type:spool.type}],stats:{grams:[7.39],used:[0],total:7.39,diameter:[1.75]}}
 return {inv,d,m,meta,spool,other,setup,data}
}
test('storage · adopting the same profile keeps calibration, price and density come from the physical spool',()=>{
 const {inv,d,meta,setup,spool,other}=sample()
 const [a,b]=stationMaterials(d,inv,meta,setup)
 assert.equal(a.selected,'Base')
 assert.deepEqual(a.choices.map(x=>x.name),['Base','Matte','Hot'])
 assert.match(a.choices[2].issue,/250/)
 assert.equal(b.selected,'Matte')
 const old=manualTool(a,'Base')
 assert.deepEqual(old.overrides,{temp:212,flow:.97,price:25,density:1.24})
 assert.equal(old.profile,'Custom')
 assert.equal(old.spool,spool.id)
 assert.equal(manualTool(b,b.selected).spool,other.id)
 assert.deepEqual(manualTool(a,'Matte').overrides,{price:25,density:1.24})
 assert.equal(manualTool(a,'Matte').profile,null)
 assert.throws(()=>manualTool(a,'Nylon'),/Filamentprofil/)
 assert.throws(()=>manualTool(a,'Hot'),/Filamentprofil/)
 assert.throws(()=>stationMaterials(d,inv,{...meta,id:'Other'},setup),/Druckerprofil/)
 assert.equal(stationMaterials(d,inv,meta,{...setup,machine:{feed:2.85}})[0].choices.length,0)
 assert.equal(binding(inv,d.id,'slot1').auto,false)
})
test('storage · material, color, spool ID, feed diameter and missing slots are checked separately',()=>{
 const {inv,d,spool,data}=sample()
 assert.deepEqual(checkStation(d,data,inv)[0].issues,[])
 const altered={...data,tools:[{spool:'else',type:'ABS',color:'#ffffff'}],stats:{grams:[7.39,3,7],diameter:[2.85,1.75,1.75]}}
 const [a,b,c]=checkStation(d,altered,inv)
 assert.deepEqual(a.issues,['Material weicht ab','Durchmesser weicht ab','Farbe weicht ab','Andere Spule geplant'])
 assert.match(b.issues[0],/unvollständig/)
 assert.match(c.issues[0],/Kein eingerichteter Platz/)
 spool.archived=true
 assert.match(checkStation(d,data,inv)[0].issues[0],/Spule am Drucker/)
 assert.equal(checkStation(d,{...data,hardware:'unrelated'},inv),null)
 assert.equal(checkStation(d,{...data,id:'Other'},inv),null)
 assert.equal(checkStation({...d,type:'creality'},data,inv),null)
})
test('storage · check all selected plates against stock without a debit or a history record',()=>{
 const {inv,d,data}=sample()
 const was=structuredClone(inv)
 const [a]=stationCheckList(d,[data],inv)
 assert.deepEqual(a.issues,[])
 const [b]=stationCheckList(d,[data,data],inv)
 assert.match(b.issues[0],/Restmenge/)
 assert.equal(b.grams,14.78)
 assert.equal(b.remaining,12)
 assert.deepEqual(was,inv)
 assert.equal(stationCheckList(d,[data,{...data,hardware:'changed'}],inv),null)
})
test('storage · tandem mode uses the second spool chosen in the project',()=>{
 const {inv,d,data,other}=sample()
 d.places=1
 data.tools.push({spool:other.id,type:'PLA',color:other.color})
 data.stats={tandem:'copy',grams:[7.39,7.39],diameter:[1.75,1.75],total:14.78,used:[0,1]}
 const list=stationCheckList(d,[data],inv)
 assert.deepEqual(list.map(r=>r.issues),[[],[]])
 assert.equal(list[1].spool,other.id)
 delete data.tools[1].spool
 assert.match(checkStation(d,data,inv)[1].issues[0],/Zweite Spule/)
})
