'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {crc32}=require('node:zlib')
const {profile,machine,printing,code,item,rig,data,name,dir,key,ip}=require('./duet-fixture.cjs')
const modes=['duet','dsf']
const writes=r=>r.calls.filter(p=>p.method!=='GET')
const entry=(name,patch={})=>({name,type:'f',size:7216,date:'2026-03-04T18:44:55+01:00',...patch})
const badUpload=async(r,source,pattern)=>{
 await assert.rejects(r.upload(source),pattern)
 assert.equal(writes(r).length,0)
}

for(const type of modes){
 test(type+' · recheck session state on every list, including a failed upload preflight',async()=>{
  for(const listing of [true,false]){
   const r=await rig({type,before:p=>p.path==='/rr_filelist'||p.path.startsWith('/machine/directory/')?data({},type==='dsf'?403:401):null})
   const stale=r.link.prepareUpload(item(r.model,code()),r.model)
   await assert.rejects(listing?r.link.files({op:'list'}):r.upload())
   assert.equal(r.link.latest.online,false)
   assert.equal(r.link.latest.canUpload,false)
   assert.equal(r.link.isFresh(),false)
   await r.advance()
   assert.equal(r.link.isFresh(),true)
   await assert.rejects(stale(name,code()))
   assert.equal(writes(r).length,0)
  }
 })
 test(type+' · on-demand bounded list of G-code files only, no follow-up URLs, subfolders or file opens',async()=>{
  const files=[
   entry('Erster Test.gcode'),entry('older.gco'),entry('test.g'),entry('report.csv'),entry('hidden.gcode',{type:'d'}),
   entry('sub'),entry('.history.gcode'),entry('folder/file.gcode'),entry('../file.gcode'),entry('http://other/file.gcode'),
   entry('line\nbreak.gcode'),entry('fake\u202eg.gcode'),entry('other%2Fname.gcode'),entry('image.png')
  ]
  const r=await rig({type,files,pageSize:5})
  assert.equal(r.lists,0)
  const [a,b]=await Promise.all([r.link.files({op:'list'}),r.link.files({op:'list'})])
  assert.deepEqual(a,b)
  assert.deepEqual(a.tree,[])
  assert.equal(a.truncated,false)
  assert.equal(a.area,dir)
  assert.equal(r.lists,r.sbc?1:3)
  assert.deepEqual(a.items.map(x=>x.name),['Erster Test.gcode','older.gco','test.g'])
  assert.equal(new Set(a.items.map(x=>x.id)).size,3)
  for(const x of a.items){
   assert.match(x.id,/^[a-f0-9-]{36}$/)
   assert.equal(x.canOpen,false)
   assert.equal(x.detail,false)
   assert.equal(x.image,false)
   assert.equal(x.bytes,7216)
   assert.equal(x.at,Date.parse(files[0].date))
   assert.deepEqual(x.channels,[])
  }
  for(const row of r.calls){
   assert.equal(row.method,'GET')
   if(r.sbc&&row.path.includes('directory'))assert.equal(row.path,'/machine/directory/0%3A%2Fgcodes')
   if(row.path==='/rr_filelist')assert.equal(row.q.get('dir'),dir)
  }
  const count=r.calls.length
  await assert.rejects(r.link.files({op:'open',token:a.items[0].id}))
  await assert.rejects(r.link.files({op:'list',token:a.items[0].id}))
  assert.equal(r.calls.length,count)
  assert.equal(r.unexpected.length,0)
 })
 test(type+' · unconfirmed directories, existing names and insufficient space cause zero writes',async()=>{
  for(const directory of ['0:/sys','1:/gcodes','http://other/dir','0:/gcodes/../sys',null]){
   const m=machine()
   m.directories.gCodes=directory
   const r=await rig({type,m})
   assert.equal(r.link.latest.canList,false)
   await assert.rejects(r.link.files({op:'list'}))
   assert.throws(()=>r.link.prepareUpload(item(r.model,code()),r.model))
   assert.equal(r.lists,0)
   assert.equal(writes(r).length,0)
  }
  for(const existing of [entry(name),entry(name.toLowerCase()),entry(name,{type:'d'}),entry(name+'. '),entry('  '+name.toUpperCase())]){
   const r=await rig({type,files:[entry('another.gcode'),existing],pageSize:1})
   await badUpload(r,code(),/bereits/)
  }
  const m=machine()
  m.volumes[0].freeSpace=1
  const r=await rig({type,m})
  assert.throws(()=>r.link.prepareUpload(item(r.model,code()),r.model),/Speicherplatz/)
  assert.equal(writes(r).length,0)
  const limit=await rig({type,pageSize:250,files:Array.from({length:7501},(_,i)=>entry(i+'.g'))})
  assert.equal((await limit.link.files({op:'list'})).truncated,true)
  await badUpload(limit,code(),/unvollständig/)
 })
 test(type+' · one explicit raw byte write with protocol-specific receipt and storage verification',async()=>{
  const r=await rig({type})
  const bytes=code(r.model,'; Mehrsprachig – weiß · blå · 🧱')
  const deliver=r.link.prepareUpload(item(r.model,bytes),r.model)
  assert.equal(writes(r).length,0)
  assert.match(deliver.detail,/Düsengröße/)
  assert.match(deliver.detail,/0:\/gcodes/)
  assert.equal(await deliver(name,bytes),name)
  assert.equal(writes(r).length,1)
  assert.equal(r.writes.length,1)
  const [p]=r.writes
  assert.equal(p.target,dir+'/'+name)
  assert.equal(p.method,r.sbc?'PUT':'POST')
  assert.deepEqual(p.params.body,Buffer.from(bytes))
  assert.equal(p.params.redirect,'error')
  assert.deepEqual(p.headers,{Accept:'application/json','Content-Type':'application/octet-stream',
   'X-Session-Key':r.sbc?key:'987654'})
  assert.equal(p.path,r.sbc?'/machine/file/0%3A%2Fgcodes%2F'+name:'/rr_upload')
  assert.deepEqual([...p.q.keys()],r.sbc?[]:['name','crc32'])
  if(!r.sbc)assert.equal(p.q.get('crc32'),crc32(Buffer.from(bytes)).toString(16).padStart(8,'0'))
  assert.equal(r.lists,2)
  assert.ok(r.calls.every(x=>x.url.startsWith('http://'+ip+':80/')))
  assert.equal(r.unexpected.length,0)
  await assert.rejects(deliver(name,bytes),/erneut/)
  assert.equal(r.writes.length,1)
 })
 test(type+' · no write on a changed machine, profile, status, fresh envelope, heater or storage',async()=>{
  for(const change of [
   r=>{r.config.port=8192},r=>{r.config.ip='192.168.144.27'},r=>{r.config.type=r.sbc?'duet':'dsf'},
   r=>{r.config.profile=profile(true).id},r=>{r.config.hardware='{}'},r=>{r.config.enabled=false},
   r=>{r.m.state.status='simulating'},r=>{r.m.state.machineMode='Laser'},r=>{r.m.state.messageBox={}},
   r=>{r.m.boards[0].firmwareVersion='3.7.1'},r=>{r.m.boards[0].uniqueId='NEW-TEST-BOARD'},
   r=>{r.m.move.axes[2].max++},r=>{r.m.move.axes[0].min=1},r=>{r.m.tools[0].heaters=[0]},
   r=>{r.m.heat.heaters[1].max=275},r=>{r.m.heat.heaters[1].state='fault'},r=>{r.m.volumes[0].freeSpace=32},
   r=>{r.m.directories.gCodes='0:/sys'},r=>{r.link.close()},r=>r.advance(18000),
   async r=>{printing(r.m);await r.advance();r.m=machine();await r.advance()},
   async r=>{for(let i=0;i<41;i++)await r.advance()}
  ]){
   const r=await rig({type})
   const deliver=r.link.prepareUpload(item(r.model,code()),r.model)
   await change(r)
   await assert.rejects(deliver(name,code()),undefined,String(change))
   assert.equal(writes(r).length,0,String(change))
  }
 })
 test(type+' · a partial outcome never repeats the transfer or reports success',async()=>{
  for(const change of [
   ()=>data({},500),
   ()=>data(type==='dsf'?{}:{err:1},200),
   ()=>data({},type==='dsf'?403:401),
   ()=>{throw Error('interrupted')},
   (p,r)=>{r.files[0].size--},
   (p,r)=>{r.files.push(entry(name))},
   (p,r)=>{r.files.length=0},
   (p,r)=>{r.m.boards[0].uniqueId='DIFFERENT-BOARD'},
   (p,r)=>{r.m.state.status='processing'},
   (p,r,response)=>{Object.defineProperty(response,'redirected',{value:true});return response}
  ]){
   const r=await rig({type,after:(p,r,response)=>p.method==='GET'?null:change(p,r,response)})
   await assert.rejects(r.upload(),/unbestätigt.*kein Druckstart/,String(change))
   for(let i=0;i<4;i++)await r.advance()
   assert.equal(writes(r).length,1)
   assert.equal(r.unexpected.length,0)
  }
 })
}

test('Duet · invalid pagination, malformed lists and invalid names never reach storage',async()=>{
 for(const patch of [{err:1},{first:4},{next:-1},{next:12,files:[]},{dir:'0:/sys'},
  {files:null},{files:[null]},{files:[entry('bad.g',{type:'link'})]},
  {files:[entry('bad.g',{size:-1})]},{files:[entry('bad.g',{name:null})]}]){
  const r=await rig({before:p=>p.path==='/rr_filelist'?data({err:0,dir,first:0,next:0,files:[],...patch}):null})
  await assert.rejects(r.link.files({op:'list'}))
  await badUpload(r,code(),/Ordner/)
 }
 for(const filename of ['../foo.gcode','bar/file.gcode','name\\file.gcode','a..b.gcode','foo.g','foo.gcode.3mf',
  'test.gcode?run=true','0:/sys/example.gcode','file%2ftest.gcode','a\nb.gcode','a'.repeat(70)+'.gcode']){
  const r=await rig()
  await assert.rejects(r.upload(code(),filename),/Dateinamen/)
  assert.equal(r.lists,0)
  assert.equal(writes(r).length,0)
 }
})
test('Duet · metadata, dimensions, heater values and immutable PlateStore identity must agree',async()=>{
 const e=profile()
 const r=await rig()
 for(const patch of [{slots:0},{slots:2},{hardware:'{}'},{hardware:undefined},{id:'different'},{machine:'other'},
  {code:{bytes:151*1024**2,sha:'a'.repeat(64)}},{code:null},{code:{bytes:123,sha:'invalid'}}]){
  assert.throws(()=>r.link.prepareUpload(item(e,code(),patch),e))
 }
 assert.throws(()=>r.link.prepareUpload(item(e,code()),{...e,H:e.H+5}))
 const deliver=r.link.prepareUpload(item(e,code()),e)
 await assert.rejects(deliver(name,code().replace('E1.2','E5.1')),/Unbestätigte/)
 for(const change of [
  c=>c+'\nG28\n',c=>'PK'+c,c=>c.replace('T0','T1'),c=>c.replace('T0','T0\nT2'),c=>c.replace('G28','; G28'),
  c=>c.replace('G1 X60','G1 X-3'),c=>c.replace('G90','G91'),c=>c.replace('E1.2','E0'),c=>c.replace('X70','X1000'),
  c=>c.replace('T0','T0\x00'),c=>c.replace('CHANGE_LAYER','no_layer'),c=>c.replace('G28','G28\nM98 P"macro.g"'),
  c=>c.replace('M109 S220','M109 S310'),c=>c.replace('M190 S55','M190 S105'),c=>c.replace('M109 S220','M109 S0'),
  c=>c.replace('M104 S0','M104 S230 T1'),c=>c.replace('M140 S0','M140 S80 S230'),c=>c.replace('G28','G28\nM104 S220 M104 S340'),
  c=>c.replace('HEADER_BLOCK_START','invalid'),c=>c.replace('EXECUTABLE_BLOCK_END','invalid'),
  c=>c.replace('reprapfirmware','klipper'),c=>c.replace('0.4 nozzle','0.6 nozzle'),c=>c.replace('nozzle_diameter = 0.4','nozzle_diameter = 0.6'),
  c=>c.replace('1.75','2.85'),c=>c.replace('printer_model = Construct 1','printer_model = Other'),
  c=>c.replace('manual_filament_change = 0','manual_filament_change = 1'),
  c=>c.replace('filament_self_index = 1','filament_self_index = 1,2'),c=>c.replace('PLA','PLA;PETG'),
  c=>c.replace('nozzle_temperature = 210','nozzle_temperature = 303'),c=>c.replace('CONFIG_BLOCK_END','gcode_flavor = reprapfirmware\n; CONFIG_BLOCK_END')
 ]){
  await assert.rejects(r.upload(change(code())),undefined,String(change))
  assert.equal(writes(r).length,0)
 }
 assert.equal(r.lists,0)
})
test('Duet · rectangular and round build areas include arc extrema, relative travel and mesh limits',async()=>{
 for(const [delta,invalid,valid] of [
  [false,[
   'G91\nG1 X156','G1 Z181','G1 X220 Y50\nG3 X220 Y70 I0 J10','G1 X220 Y50\nG3 X220 Y70 R10',
   'G1 X10 Y10\nG2 X10 Y10 I15 J0','G1 X2 Y30\nG2 I0 J-5 P1',
   'M557 P5 X0:226 Y15:22','G2 X5 Y100 I0 J3','G3 X150 Y60 R2'
  ],'G1 X220 Y50\nG2 X220 Y70 R10\nG1 X60 Y60\nG3 X70 Y60 I5 J0'],
  [true,[
   'G1 X140 Y140','G1 X140 Y20\nG2 X140 Y-20 R-30','G1 X141 Y0\nG2 I0 J15 P1',
   'G91\nG1 Y145','G1 Z501','G1 X100 Y100\nG3 X100 Y100 I6 J6 P1','M557 P5 X0:3 Y0:6'
  ],'G1 X140 Y0\nG3 X0 Y140 I-140 J0\nG1 X-50 Y-129.9\nG3 X50 Y-129.9 R139.2 E40 F600']
 ]){
  const e=profile(delta),r=await rig({model:e})
  for(const command of invalid){
   await assert.rejects(r.upload(code(e,command)),undefined,command)
   assert.equal(writes(r).length,0)
  }
  assert.equal(await r.upload(code(e,valid)),name)
  assert.equal(writes(r).length,1)
 }
})
test('Duet · worker validation for large files, simultaneous transfers and cancellation are isolated',async()=>{
 const note=Array(1800).fill(';'+('Layer'.repeat(150))).join('\n')
 const large=code(profile(),note)
 const r=await rig()
 const pending=r.upload(large)
 assert.throws(()=>r.link.prepareUpload(item(r.model,large),r.model),/Übertragung/)
 await assert.rejects(r.link.files({op:'list'}))
 assert.equal(await pending,name)
 assert.ok(r.writes[0].params.body.equals(Buffer.from(large)))
 const invalid=await rig()
 await badUpload(invalid,large.replace('G28','G1 X2'),/Befehle/)
 const closed=await rig()
 const write=closed.upload(large)
 closed.link.close()
 await assert.rejects(write)
 assert.equal(writes(closed).length,0)
})
