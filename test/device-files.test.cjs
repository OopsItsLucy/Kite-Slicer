'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {deviceFiles,kRows,kChannels,kEntries,moonEntries,moonDetail,prusaEntries,prusaRef,octoEntries,rawFile,limitedBytes,checkedFile}=require('../core/device-files.cjs')
const {filePlan,inspectFile,relatedJobs}=require('../core/file-plan.mjs')
const {parseMotion,summarize}=require('../core/motion.mjs')
const {normalize,assign,normalizeSpool}=require('../core/ledger.mjs')
const {Creality}=require('../core/devices.cjs')
const k={name:'Zahnrad 06.gcode',file_size:13,create_time:1724353302,consumables:4200,timeCost:777,
 material:'PLA;PLA;ABS;PETG',materialColors:'#FF6D10;;#0000ff;',match:' T1A=T1C T1C=T1B ',floorHeight:20,nozzleTemp:21000,bedTemp:5000,thumbnail:'/tmp/internal/image.png'}
const link=type=>({isFresh:()=>true,config:{type},files:async()=>[k]})
test('K1 catalogue preserves sparse tool indices and distinguishes missing routing',()=>{
 const rows=kRows({retGcodeFileInfo2:[k]})
 assert.equal(rows[0],k)
 assert.equal(kRows({retGcodeFileInfo2:[]}).length,0)
 assert.equal(kRows({}),null)
 const [{entry,thumb,url}]=kEntries(rows)
 assert.equal(entry.name,k.name)
 assert.equal(entry.bytes,13);assert.equal(entry.at,1724353302000)
 assert.equal(entry.heat,210);assert.equal(entry.bed,50);assert.equal(entry.layer,.2)
 assert.equal(entry.mm,4200);assert.equal(entry.seconds,777)
 assert.deepEqual(entry.channels,[{slot:1,type:'PLA',old:3,color:'#FF6D10'},{slot:3,type:'ABS',old:2,color:'#0000FF'}])
 assert.equal(thumb,'/downloads/humbnail/image.png')
 assert.equal(url,'/downloads/gcode/Zahnrad%2006.gcode')
 assert.equal(kChannels({material:'PLA',match:'T1A=  '})[0].old,0)
 assert.equal(kChannels({material:'PLA',match:'T1A=T1B T1A=T1D'})[0].old,0)
 assert.deepEqual(kChannels({material:'PETG',match:'T2C=T4D'})[0],{slot:7,type:'PETG',color:null,old:16})
})
test('Older file lists, archives and missing fields',()=>{
 const rows=kRows({retGcodeFileInfo:{fileInfo:'/dir:x.gcode:11:0.16:770:700:thumb.png;not-valid;'}})
 const [x]=kEntries(rows)
 assert.equal(x.entry.layer,.16)
 assert.equal(x.entry.mm,700)
 const [z]=kEntries([{name:'Test 1.3mf',thumbnail:'/data/thumbnail/test 1.png'}])
 assert.equal(z.thumb,'/downloads/humbnail/Test%201.3mf/test%201.png')
 assert.equal(z.entry.at,0)
})
test('File operations are read-only and token-scoped',async()=>{
 const device=link('creality')
 const key=()=>''
 let called=[]
 const get=async(d,key,url,img)=>{called.push(url);return img?'png':Buffer.from('G1 X12 E0.42\n')}
 const op=(op,token,l=device)=>deviceFiles(l,{op,token},null,key,get)
 const {items:[f]}=await op('list')
 assert.equal(f.url,undefined);assert.equal(f.thumb,undefined)
 assert.equal((await op('image',f.id)),'png')
 assert.equal((await op('open',f.id)).data.length,13)
 assert.deepEqual(called,['/downloads/humbnail/image.png','/downloads/gcode/Zahnrad%2006.gcode'])
 await assert.rejects(op('open',f.id,link('creality')))
 await assert.rejects(op('open',k.name))
 await assert.rejects(op('remove',f.id))
 await op('list');await assert.rejects(op('image',f.id))
 device.closed=true;await assert.rejects(op('list'))
 assert.equal(called.length,2)
})
test('WS catalogue requests are shared and never send a printer setting',async()=>{
 const sent=[]
 const socket={readyState:1,send:v=>sent.push(JSON.parse(v)),close(){}}
 const l=new Creality({ip:'192.168.10.1'},()=>{},()=>socket)
 try{
  socket.onmessage({data:'{"state":0}'})
  const a=l.files(),b=l.files()
  assert.equal(a,b)
  assert.deepEqual(sent,[{method:'get',params:{reqGcodeFile:1}}])
  socket.onmessage({data:JSON.stringify({retGcodeFileInfo2:[k]})})
  assert.deepEqual(await a,[k])
 }finally{l.close()}
})
test('An active read cannot survive device removal',async()=>{
 const d=link('creality'),{items:[f]}=await deviceFiles(d,{op:'list'})
 await assert.rejects(deviceFiles(d,{op:'open',token:f.id},null,()=>'',async()=>{d.closed=true;return Buffer.alloc(13)}),/Verbindung/)
})
test('Data and paths are restricted to expected file namespaces',async()=>{
 const names=['../evil.gcode','a/b.gcode','a\\b.gcode','%2E%2e.gcode','?bad.gcode','bad#x.gcode','hello.exe','\u0000.gcode','\u202e.gcode','\ud800.gcode']
 assert.equal(kEntries(names.map(name=>({name}))).length,0)
 assert.equal(moonEntries([{path:'a/../x.gcode'},{path:'a/%2e%2e/x.gcode'}]).length,0)
 for(const ref of ['https://example.org/foo.gcode/raw','//example.org/foo.gcode/raw','/api/files/local/%2e%2e/test.gcode/raw','/api/files/local/a%2ftest.gcode/raw','/api/v1/job/2','/api/files/local/data.ini/raw'])assert.equal(prusaRef(ref),'')
 assert.equal(prusaRef('/api/files/local/Gitter%202.gco/raw'),'/api/files/local/Gitter%202.gco/raw')
 await assert.rejects(limitedBytes(new Response('1234567'),6))
 await assert.rejects(limitedBytes(new Response('a',{headers:{'content-length':'80'}}),6))
 assert.deepEqual(await limitedBytes(new Response('abc'),3),Buffer.from('abc'))
 assert.throws(()=>checkedFile(Buffer.from('G1\0test'),{name:'a.gcode'}))
 assert.throws(()=>checkedFile(Buffer.from('<html>'),{name:'a.gcode'}))
 assert.throws(()=>checkedFile(Buffer.from('G1'),{name:'a.gcode',bytes:3}))
 assert.throws(()=>checkedFile(Buffer.from('bogus'),{name:'a.3mf'}))
})
test('Moonraker joins thumbnail paths relative to the selected file',async()=>{
 const d=link('moonraker'),seen=[]
 const read=async s=>{seen.push(s);return s.includes('list?')?{result:[{path:'Prüfung/test.gcode',size:1550}]}:{result:{
 estimated_time:30,filament_type:'ABS',filament_weight_total:3.2,filament_total:1001,layer_height:.22,
 thumbnails:[{relative_path:'../image.png',size:16,width:510},{relative_path:'.thumbs/x.png',size:2000,width:400}]
 }}}
 const {items:[f]}=await deviceFiles(d,{op:'list'},read)
 assert.equal(f.detail,true);assert.equal(f.area,'Prüfung')
 const g=await deviceFiles(d,{op:'detail',token:f.id},read)
 assert.equal(g.grams,3.2);assert.equal(g.mm,1001);assert.equal(g.layer,.22)
 assert.deepEqual(seen,['/server/files/list?root=gcodes','/server/files/metadata?filename=Pr%C3%BCfung%2Ftest.gcode'])
 await deviceFiles(d,{op:'image',token:f.id},read,()=>'',async(d,k,path)=>assert.equal(path,'/server/files/gcodes/Pr%C3%BCfung/.thumbs/x.png'))
})
test('OctoPrint recursive list accounts for filament lengths across tools',()=>{
 const [f]=octoEntries([{type:'folder',name:'Proben',children:[{name:'A.gcode',type:'machinecode',gcodeAnalysis:{estimatedPrintTime:91,filament:{tool0:{length:202},tool1:{length:12}}}}]}])
 assert.equal(f.entry.mm,214)
 assert.equal(f.entry.seconds,91)
 assert.equal(f.url,'/downloads/files/local/Proben/A.gcode')
})
test('PrusaLink volumes, directory navigation, metadata, firmware exclusion',async()=>{
 const seen=[]
 const d=link('prusalink')
 const routes={
 '/api/v1/storage':{storage_list:[{path:'/usb',name:'USB',available:true},{path:'/sdcard',available:false}]},
 '/api/v1/files/usb/':{children:[{type:'FOLDER',name:'Folder'},{type:'FIRMWARE',name:'CHANGE.HEX'}]},
 '/api/v1/files/usb/Folder/':{children:[{type:'PRINT_FILE',name:'BLOCK~1.GCO',display_name:'Block 1.gcode',refs:{thumbnail:'/api/thumbnails/usb/Folder/Block.png'}}]},
 '/api/v1/files/usb/Folder/BLOCK~1.GCO':{refs:{download:'/api/files/usb/Folder/BLOCK~1.GCO/raw'},meta:{'filament used [g]':15,'filament used [mm]':4018,filament_type:'PLA',bed_temperature:[52]}}
 }
 const read=async s=>{seen.push(s);return routes[s]}
 const dir=token=>deviceFiles(d,{op:'list',token},read)
 const root=await dir()
 assert.equal(root.items.length,1)
 const top=await dir(root.items[0].id)
 assert.equal(top.items.length,1)
 const sub=await dir(top.items[0].id)
 const f=sub.items[0]
 assert.equal(f.name,'Block 1.gcode');assert.equal(f.image,true)
 assert.equal(sub.tree.length,2)
 const detail=await deviceFiles(d,{op:'detail',token:f.id},read)
 assert.equal(detail.bed,52);assert.equal(detail.mm,4018);assert.equal(detail.canOpen,true)
 const back=await dir(sub.tree[0].id)
 assert.equal(back.tree.length,1)
 await assert.rejects(deviceFiles(d,{op:'detail',token:f.id},read))
})

test('The previous CFS tube and recommended color are independent of each other and of debits',()=>{
 const entry=kEntries([k])[0].entry,now=1238231
 const slots=[{key:'1.0',loaded:true,slot:1,type:'PLA',color:'#FF6D10'},{key:'1.1',loaded:true,slot:2,type:'ABS',color:'#0000FF'},{key:'1.2',loaded:true,slot:3,type:'PLA',color:'#323232'}]
 const d={id:'a',status:{slots,boxSeen:now,online:true}}
 const inv=normalize({})
 const p=filePlan(entry,d,inv,0,now)
 assert.equal(p.matching,true)
 assert.equal(p.rows[0].previous.slot,3);assert.equal(p.rows[0].target.slot,1);assert.equal(p.rows[0].previousFits,false)
 assert.equal(p.rows[1].previousFits,true)
 assert.equal(filePlan(entry,d,inv,0,now+40000).fresh,false)
 assert.equal(inv.entries.length,0)
})
test('Inventory, safety allowance and sparse header fields remain aligned',()=>{
 const code='; filament used [mm] = 1000,0,500\n; filament used [g] = 3,0,1.5\n; filament_type = PLA;PETG;ABS\n; filament_colour = #FF6D10;;#0000FF\n; filament_settings_id = "Generic PLA @V";Other;ABS\nM83\nG1 Z0.2\nG1 X12 Y12 E0.32 F1800\nT2\nG1 X13 Y15 E0.1\n'
 const m=parseMotion(code,{geometry:false})
 assert.deepEqual(m.stats.types,['PLA','PETG','ABS'])
 assert.deepEqual(m.stats.colors,['#FF6D10',null,'#0000FF'])
 const entry=inspectFile(kEntries([k])[0].entry,m.stats,m.layers.length)
 assert.deepEqual(entry.channels.map(x=>[x.slot,x.mm,x.conflict]),[[1,1000,false],[3,500,false]])
 const now=982000
 const slot={slot:1,key:'1.0',loaded:true,type:'PLA',color:'#FF6D10'}
 const d={id:'a',status:{slots:[slot,{...slot,key:'1.2',slot:3,type:'ABS',color:'#0000FF'}],online:true,boxSeen:now}}
 const inv=normalize({})
 inv.spools.push({id:'s',name:'Orange',type:'PLA',color:slot.color,remaining:3.05,density:1.24,diameter:1.75})
 assign(inv,d.id,slot,'s')
 assert.equal(filePlan(entry,d,inv,0,now).matching,true)
 const plan=filePlan(entry,d,inv,10,now)
 assert.equal(plan.rows[0].low,true);assert.equal(plan.matching,false)
 assert.equal(inv.spools[0].remaining,3.05);assert.equal(inv.entries.length,0)
 slot.color='#FFFF00'
 assert.equal(filePlan(entry,d,inv,10,now).rows[0].stock,null)
 inv.jobs=[{device:'b',file:k.name},{device:'a',file:'Other.gcode'},{device:'a',file:k.name,start:20}]
 assert.equal(relatedJobs(entry,'a',inv).length,1)
})
