'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const {allowsElegoo}=require('../core/elegoo-lan.cjs')
const {readStatus,readCanvas,attributes}=require('../core/elegoo-lan-status.cjs')
const {profile,board,job,info,status,printing,canvas,ok,rig}=require('./elegoo-lan-fixture.cjs')
const failMessage=/Verbindung|Drucker|Aktuell|aktuell|Leerlauf|Belegung|bestätigt|Firmware|Gerätekennung|Temperatur/
const commands=ws=>ws.sent.map(r=>r.Data.Cmd)
const trays=value=>value.canvas_list[0].tray_list
test('Only the four original stock profiles with one known physical nozzle and stock geometry qualify',()=>{
 for(const size of [.2,.4,.6,.8])assert.equal(allowsElegoo(profile(size)),true)
 const base=profile()
 for(const diff of [
  {v:'Custom'},{personal:true},{custom:'Variant'},{variant:'local'},{hardware:'{}'},{source:'cp'},{block:'x'},
  {model:'Elegoo Centauri Carbon 2'},{model:'Elegoo Centauri'},{model:'Elegoo Centauri 2'},{firmware:'marlin'},
  {machine:base.machine+' 2'},{id:'other'},{cap:16},{feeder:{kind:'ifs'}},{W:258},{minX:-1},{nozzles:[.4,.4]},{nozzle:.6}
 ])assert.equal(allowsElegoo({...base,...diff}),false)
 assert.equal(allowsElegoo(profile(.25)),false)
 assert.equal(allowsElegoo(null),false)
})
test('Unsupported profiles or endpoints cannot open any connection',()=>{
 for(const config of [{type:'other'},{enabled:false},{profile:'Custom/CC'},{port:3030},{port:0},
  ...['','localhost','::1','127.0.0.1','172.32.0.1','169.254.1.1','198.51.100.35','10.11.12.13/path','192.168.01.1','http://192.168.1.50','192.168.1.15:80'].map(ip=>({ip}))]){
  const r=rig({configuration:config})
  r.advance(60000)
  assert.equal(r.sockets.length,0)
  assert.equal(r.timers.size,0)
  assert.equal(r.link.isFresh(),false)
  assert.equal(r.link.latest.online,false)
  assert.throws(()=>r.link.prepareUpload(r.file().item))
 }
 for(const ip of ['10.0.0.2','172.16.0.2','172.31.0.7','192.168.0.2']){
  const r=rig({configuration:{ip}})
  assert.equal(r.ws.address,'ws://'+ip+':3030/websocket')
  r.link.close()
  assert.equal(r.timers.size,0)
 }
})
test('The only emitted socket messages request attributes, status or CANVAS, never printer operation',async()=>{
 const r=rig()
 const {link,ws}=r
 assert.deepEqual(commands(ws),[])
 assert.equal(link.isFresh(),false)
 ws.open()
 assert.deepEqual(commands(ws),[1])
 ws.report()
 assert.equal(link.isFresh(),false)
 ws.attrs()
 assert.deepEqual(commands(ws),[1,0,324])
 assert.equal(link.isFresh(),false)
 ws.report()
 assert.equal(link.isFresh(),true)
 assert.equal(link.latest.canUpload,true)
 assert.equal(link.latest.canvas,false)
 assert.equal(link.latest.mm,null)
 assert.equal(link.latest.readOnly,true)
 ws.respond()
 assert.equal(link.latest.canvas,true)
 const ids=new Set()
 for(const {Id,Topic,Data} of ws.sent){
  assert.equal(Topic,'')
  assert.equal(Id,Data.Cmd===1?'':board)
  assert.match(Data.RequestID,/^\d+$/)
  assert.ok(!ids.has(Data.RequestID))
  ids.add(Data.RequestID)
  assert.deepEqual(Data.Data,{})
  assert.equal(Data.From,1)
  assert.equal(Data.TimeStamp,r.now)
  if(Data.Cmd===1)assert.match(Data.MainboardID,/^[a-f0-9-]{36}$/)
  else assert.equal(Data.MainboardID,board)
 }
 assert.equal(link.ask(link.session,'print'),false)
 assert.equal(link.ask(link.session,'constructor'),false)
 for(const op of ['pause','resume','cancel','lightOn','lightOff','start'])await assert.rejects(link.command(op))
 await assert.rejects(link.files())
 await assert.rejects(link.history())
 assert.deepEqual(commands(ws),[1,0,324])
 assert.equal(r.requests.length,0)
 assert.ok(!JSON.stringify(r.messages).includes(board))
})
test('Refuse lookalike machines and lock the session on a change of identity',()=>{
 for(const model of ['Centauri Carbon','ELEGOO CENTAURI CARBON','CentauriCarbon'])assert.ok(attributes(info({MachineName:model})).supported)
 for(const model of ['Centauri Carbon 2','Centauri','Centauri 2','ELEGOO Saturn','Anycubic Kobra','Centauri Carbon Combo',null,{}]){
  const r=rig().start(info({MachineName:model}))
  assert.equal(r.link.latest.online,false)
  assert.equal(r.link.closed,true)
  assert.deepEqual(commands(r.ws),[1])
  r.advance(120000)
  assert.equal(r.sockets.length,1)
 }
 for(const change of ['board','status','reconnect']){
  const r=rig().start()
  const original=r.ws
  if(change==='reconnect'){
   r.ws.close();r.advance(3000);assert.notEqual(r.ws,original)
   r.ws.open()
  }
  if(change==='status')r.ws.report(status({MainboardID:'OtherBoard1234'}))
  else r.ws.attrs(info({MainboardID:'OtherBoard1234'}))
  assert.equal(r.link.isFresh(),false)
  assert.equal(r.link.closed,true)
  assert.equal(r.timers.size,0)
  assert.throws(()=>r.link.prepareUpload(r.file().item))
  assert.equal(r.requests.length,0)
 }
})
test('An unknown board identity or firmware permits observations, never a file',()=>{
 for(const data of [{MainboardID:''},{MainboardID:'00000000'},{MainboardID:'ffffffff'},{MainboardID:'unknown'},{MainboardID:'../../board'},
  {FirmwareVersion:''},{FirmwareVersion:'0.0.1'},{FirmwareVersion:'?unexpected'}]){
  const r=rig().start(info(data))
  assert.equal(r.link.isFresh(),true)
  assert.equal(r.link.latest.canUpload,false)
  assert.throws(()=>r.link.prepareUpload(r.file().item),failMessage)
 }
 for(const firmware of ['V1.0.99','1.1.55']){
  const r=rig().start(info({FirmwareVersion:firmware}))
  assert.equal(r.link.latest.canUpload,true)
  assert.equal(r.link.latest.canvas,false)
  assert.deepEqual(commands(r.ws),[1,0])
  assert.throws(()=>r.link.prepareUpload(r.file(4).item),/CANVAS/)
 }
})
test('Status reflects real print and fault transitions, absolute seconds, operation details and missing values',()=>{
 const r=rig().start()
 const read=()=>r.link.latest
 assert.equal(read().state,'idle')
 assert.equal(read().nozzle,23.3)
 assert.equal(read().targetBed,0)
 assert.equal(read().bed,24)
 assert.equal(read().chamber,27)
 assert.equal(read().fan,20)
 r.ws.report(printing())
 const first=read()
 assert.equal(first.active,true)
 assert.equal(first.state,'printing')
 assert.equal(first.percent,25)
 assert.equal(first.elapsed,75)
 assert.equal(first.left,225)
 assert.equal(first.speedPercent,125)
 assert.equal(first.layer,4)
 assert.equal(first.layers,16)
 assert.equal(first.file,'Example.gcode')
 assert.equal(first.canUpload,false)
 assert.equal(first.start,Math.floor(r.now/1000)-75)
 assert.match(first.jobId,/^cc-[a-f0-9]{24}$/)
 assert.ok(!JSON.stringify(first).includes('example-job-7'))
 r.advance(2000)
 for(const [code,state] of [[5,'printing'],[6,'paused'],[12,'printing'],[13,'printing'],[9,'finished']]){
  r.ws.report(printing(code,{CurrentTicks:80}))
  assert.equal(read().state,state)
  assert.equal(read().jobId,first.jobId)
  assert.equal(read().start,first.start)
 }
 assert.equal(read().active,false)
 assert.equal(read().percent,100)
 r.ws.report(status())
 assert.equal(read().state,'idle')
 r.ws.report(printing(13,{TaskId:'job-8',Filename:'C:\\fake\\Te\u202ast.gcode',TotalTicks:45}))
 assert.equal(read().file,'Test.gcode')
 assert.equal(read().left,0)
 assert.notEqual(read().jobId,first.jobId)
 r.ws.report(printing(14,{TaskId:'job-8'}))
 assert.equal(read().state,'failed')
 assert.equal(read().blocked,true)
 r.ws.report(printing(8))
 assert.equal(read().state,'cancelled')
 r.ws.report(status({TempOfBox:undefined,CurrentFanSpeed:{ModelFan:330}}))
 assert.equal(read().chamber,null)
 assert.equal(read().fan,null)
})
test('All known busy conditions and conflicting statuses prohibit upload',()=>{
 const r=rig().start()
 for(const CurrentStatus of [[1],[2],[3],[4],[5],[6],[7],[8],[9],[10],[11],[],[110],[2,1],[1,0],[0,2],[0,7]]){
  r.ws.report(status({CurrentStatus}))
  assert.equal(r.link.latest.canUpload,false)
  assert.throws(()=>r.link.prepareUpload(r.file().item),failMessage)
 }
 for(const patch of [
  {PrintInfo:{Status:13}},{PrintInfo:{Status:99}},{TempOfHotbed:121},{TempOfNozzle:330},
  {TempTargetNozzle:-1},{TempTargetHotbed:111},{TempOfNozzle:null},{TempOfNozzle:'23'}
 ]){
  r.ws.report(status(patch))
  assert.equal(r.link.latest.canUpload,false)
  assert.throws(()=>r.link.prepareUpload(r.file().item),failMessage)
 }
 r.ws.report({...printing(),CurrentStatus:[2,1]})
 assert.equal(r.link.latest.state,'printing')
 assert.equal(readStatus(null,attributes(info()),r.now),null)
 assert.equal(readStatus({CurrentStatus:[0],PrintInfo:[]},attributes(info()),r.now),null)
})
test('CANVAS keeps real identifiers, empties, preloaded and loaded trays separate, with no automatic usage',()=>{
 const a=canvas()
 const t=trays(a)
 t[0].status=0
 t[2].filament_type=''
 t[2].filament_color='invalid'
 t[3].filament_color='ffbb33'
 t.reverse()
 const r=rig().start(info(),status(),a)
 const s=r.link.latest
 assert.equal(s.cfs,false)
 assert.ok(s.canvas)
 assert.equal(s.slot,2)
 assert.equal(s.slotKey,'canvas.1.2')
 assert.deepEqual(s.slots.map(t=>t.slot),[1,2,3,4])
 assert.equal(s.slots[0].loaded,false)
 assert.equal(s.slots[0].color,null)
 assert.equal(s.slots[0].name,'')
 assert.equal(s.slots[1].selected,true)
 assert.equal(s.slots[1].preloaded,false)
 assert.equal(s.slots[2].color,null)
 assert.equal(s.slots[2].type,'')
 assert.equal(s.slots[3].color,'#FFBB33')
 assert.equal(s.slots[3].preloaded,true)
 assert.match(s.canvasNote,/unbekannt/)
 for(const row of s.slots){assert.equal(row.reported,null);assert.equal(row.tagged,false)}
 const unplug=canvas()
 unplug.canvas_list[0].connected=false
 assert.deepEqual(readCanvas(unplug),{connected:false,slots:[]})
})
test('Malformed or uncorrelated CANVAS replies never invent a slot',()=>{
 for(const change of [
  c=>{c.Ack=1},c=>{c.canvas_list={}},c=>{c.active_tray_id=6},c=>{c.active_canvas_id=3},
  c=>{trays(c)[1].tray_id=1},c=>{trays(c)[1].tray_id=-2},c=>{trays(c)[1].status=9},
  c=>{c.canvas_list[0].connected='false'},c=>{c.canvas_list.push({...c.canvas_list[0],canvas_id:2})},
  c=>{trays(c)[3].max_nozzle_temp=175}
 ]){
  const c=canvas();change(c)
  assert.equal(readCanvas(c),null)
  const r=rig().start(info(),status(),c)
  assert.equal(r.link.latest.canvas,false)
  assert.deepEqual(r.link.latest.slots,[])
  assert.throws(()=>r.link.prepareUpload(r.file(4).item),/CANVAS/)
 }
 const r=rig().start(info(),status(),null)
 r.ws.respond(canvas(),'wrong')
 assert.equal(r.link.latest.canvas,false)
 r.ws.respond()
 assert.equal(r.link.latest.canvas,true)
 r.ws.respond({Ack:0,canvas_list:[]})
 assert.equal(r.link.latest.canvas,true)
 r.advance(10000);r.ws.report()
 r.advance(10001)
 assert.equal(r.link.isFresh(),true)
 assert.equal(r.link.latest.canvas,false)
 assert.throws(()=>r.link.prepareUpload(r.file(4).item),/CANVAS/)
})
test('Timeout and reconnect discard the old connection, stale events, and late responses',()=>{
 const r=rig().start()
 const old=r.ws,onMessage=old.onmessage
 r.advance(4000)
 assert.deepEqual(commands(old),[1,0,324,0])
 r.advance(11000)
 assert.equal(old.readyState,3)
 assert.equal(r.link.isFresh(),false)
 assert.equal(r.link.latest.online,false)
 assert.deepEqual(r.link.latest.slots,[])
 r.advance(2900)
 assert.equal(r.sockets.length,1)
 r.advance(100)
 assert.equal(r.sockets.length,2)
 onMessage({data:JSON.stringify({Status:status()})})
 assert.equal(r.link.isFresh(),false)
 r.start()
 assert.equal(r.link.isFresh(),true)
 r.link.close();r.link.close()
 r.advance(120000)
 assert.equal(r.sockets.length,2)
 assert.equal(r.timers.size,0)
 assert.equal(r.link.latest.online,false)
 const failed=rig({failConnect:true})
 assert.equal(failed.link.latest.online,false)
 failed.advance(3000)
 assert.equal(failed.link.isFresh(),false)
})
test('Invalid, oversized and excessive messages terminate the observation, without side effects',()=>{
 for(const received of ['{','a'.repeat(262145),{Status:{Unexpected:1}}]){
  const r=rig().start()
  r.ws.receive(received)
  assert.equal(r.link.latest.online,false)
  assert.equal(r.requests.length,0)
 }
 const r=rig().start()
 for(let i=0;i<110;i++)r.ws.report()
 assert.equal(r.link.isFresh(),false)
 assert.equal(r.requests.length,0)
})

test('The one-use transfer callback is bound to the exact staged profile, hardware, slots and bytes',async()=>{
 const r=rig().start()
 const {item,code}=r.file()
 for(const patch of [{id:profile(.8).id},{machine:'Other'},{hardware:'{}'},{hardware:undefined},{slots:0},{slots:5},
  {slots:'2'},{code:null},{code:{bytes:300,sha:'a'}},{code:{bytes:800*1024**2,sha:item.code.sha}}]){
  assert.throws(()=>r.link.prepareUpload({...item,...patch}))
 }
 for(const change of [{hardware:'{"operation":{}}'},{variant:'custom'}]){
  const other=rig({configuration:change}).start()
  assert.equal(other.link.latest.canUpload,false)
  assert.throws(()=>other.link.prepareUpload(item))
 }
 const deliver=r.link.prepareUpload(item)
 assert.match(deliver.detail,/Firmware V1.4.46/)
 assert.ok(!deliver.detail.includes(board))
 assert.equal(r.requests.length,0)
 await assert.rejects(deliver('Test.gcode',code.replace('X110','X111')),/bestätigte G-Code/)
 await assert.rejects(deliver('Test.gcode',code),/Bestätigung/)
 assert.equal(r.requests.length,0)
})
test('No write for arbitrary paths, different formats, malformed metadata, unknown tools or temperature spikes',async()=>{
 for(const bad of ['../Example.gcode','a/b.gcode','a\\b.gcode','.hidden.gcode','a..b.gcode','A.3mf','A.gcode.3mf','A?#b.gcode','A%2fB.gcode','A\nfile.gcode','a'.repeat(70)+'.gcode']){
  const r=rig().start()
  const {item,code}=r.file()
  await assert.rejects(r.link.prepareUpload(item)(bad,code),/Dateinamen/)
  assert.equal(r.requests.length,0)
 }
 for(const change of [
  c=>'PK'+c,c=>c+'\nG28\n',c=>c.replace('X110','X1\0x'),c=>c.replaceAll('Centauri Carbon','Centauri Carbon 2'),
  c=>c.replace('printer_model = Elegoo','printer_model = Creality'),c=>c.replace('0.4 nozzle','0.6 nozzle'),
  c=>c.replace('nozzle_diameter = 0.4','nozzle_diameter = 0.8'),c=>c.replace('klipper','marlin'),
  c=>c.replace('filament_self_index = 1','filament_self_index = 2'),
  c=>c.replace('filament_type = PLA','filament_type = PLA;ABS'),c=>c.replace('1.75','2.85'),
  c=>c.replace('single_extruder_multi_material = 1','single_extruder_multi_material = 0'),
  c=>c.replace('manual_filament_change = 0','manual_filament_change = 1'),
  c=>c.replace('nozzle_temperature = 210','nozzle_temperature = 410'),
  c=>c.replace('; CONFIG_BLOCK_END','; gcode_flavor = klipper\n; CONFIG_BLOCK_END'),
  c=>c.replace('CHANGE_LAYER','no layer'),c=>c.replace('G1 X110','; X110'),c=>c.replace('M6211','; M6211'),
  c=>c.replace('\nT0','\nT1'),c=>c.replace('M6211 T0','M6211 T3'),c=>c.replace('R230','R345'),
  c=>c.replace('G1 X110','M600\nG1 X110'),c=>c.replace('G1 X110','M140 S115\nG1 X110'),
  c=>c.replace('HEADER_BLOCK_START','invalid'),c=>c.replace('EXECUTABLE_BLOCK_END','invalid')
 ]){
  const r=rig().start()
  const code=change(r.file().code)
  await assert.rejects(r.link.prepareUpload(job(r.model,code))('file.gcode',code),undefined,String(change))
  assert.equal(r.requests.length,0)
 }
})
test('Only used CANVAS slots must agree, including spare slots in between',async()=>{
 const c=canvas()
 for(const k of [0,2])trays(c)[k].status=0
 const r=rig().start(info(),status(),c)
 const {item,code}=r.file(4,[1,3])
 const deliver=r.link.prepareUpload(item)
 assert.match(deliver.detail,/CANVAS/)
 assert.equal(await deliver('Test.gcode',code),'Test.gcode')
 assert.equal(r.requests.length,1)
 assert.equal(r.link.latest.canUpload,false)
 r.ws.report()
 assert.equal(r.link.latest.canUpload,true)
 await assert.rejects(deliver('Test.gcode',code),/Bestätigung/)
 for(const diff of [{status:0},{filament_type:''},{filament_type:'ABS'},{filament_color:'#AA0011'},
  {filament_color:''},{max_nozzle_temp:211},{min_nozzle_temp:220}]){
  const changed=canvas()
  Object.assign(trays(changed)[3],diff)
  const wrong=rig().start(info(),status(),changed)
  await assert.rejects(wrong.send(4,[1,3]),/CANVAS-Platz 4/)
  assert.equal(wrong.requests.length,0)
 }
})
test('Changes in identity, activity, address or CANVAS after review invalidate the one-shot handoff',async()=>{
 for(const alter of [
  r=>{r.link.close()},
  r=>{r.ws.close();r.advance(3000);r.start()},
  r=>{r.ws.report(printing());r.ws.report(status())},
  r=>{r.ws.report(status({CurrentStatus:[5]}));r.ws.report()},
  r=>{r.ws.report(status({TempTargetNozzle:330}));r.ws.report()},
  r=>{r.ws.attrs(info({FirmwareVersion:'V1.6.10'}));r.ws.report();r.ws.respond()},
  r=>{r.ws.attrs(info({MainboardID:'ReplacementBoard'}))},
  r=>{r.config.ip='10.1.1.4'},r=>{r.config.port=3000},r=>{r.config.profile=profile(.8).id},
  r=>{r.advance(8000);const change=canvas();trays(change)[1].filament_type='PETG';r.ws.respond(change)},
  r=>{r.advance(16000)}
 ]){
  const r=rig().start()
  const {code,item}=r.file(4,[1,3])
  const send=r.link.prepareUpload(item)
  alter(r)
  await assert.rejects(send('Test.gcode',code),undefined,String(alter))
  assert.equal(r.requests.length,0)
 }
 const r=rig().start()
 const {code,item}=r.file()
 const send=r.link.prepareUpload(item)
 for(let i=0;i<16;i++){
  r.advance(8000)
  r.ws.attrs()
  r.ws.report()
  r.ws.respond()
 }
 assert.equal(r.link.isFresh(),true)
 await assert.rejects(send('Test.gcode',code),/Bestätigung abgelaufen/)
 assert.equal(r.requests.length,0)
})
test('Chunking preserves UTF-8 bytes at boundaries and uses only the official file endpoint',async()=>{
 const r=rig().start()
 const MiB=1024**2
 const prefix=r.file().code.split('\n\n; EXECUTABLE_BLOCK_END')[0]
 const padding=';'+'x'.repeat(262144-prefix.length-3)+'🎨'+'A'.repeat(2*MiB)+'äöü'
 const {code,item}=r.file(1,[0],padding)
 assert.equal(code.indexOf('🎨'),262143)
 const name='Local_12-Ab.gcode'
 assert.equal(await r.link.prepareUpload(item)(name,code),name)
 assert.equal(r.requests.length,3)
 const all=[],ids=new Set()
 const digest=createHash('md5').update(code).digest('hex')
 for(const [i,request] of r.requests.entries()){
  assert.equal(request.method,'POST')
  assert.equal(request.redirect,'error')
  assert.equal(request.url,'http://'+r.config.ip+':80/uploadFile/upload')
  assert.deepEqual(request.headers,{Accept:'application/json'})
  assert.deepEqual([...request.body.keys()],['Check','S-File-MD5','Offset','Uuid','TotalSize','File'])
  const get=k=>request.body.get(k)
  assert.equal(get('Check'),'1')
  assert.equal(get('S-File-MD5'),digest)
  assert.equal(get('Offset'),String(i*MiB))
  assert.equal(get('TotalSize'),String(Buffer.byteLength(code)))
  assert.match(get('Uuid'),/^[0-9a-f-]{36}$/)
  ids.add(get('Uuid'))
  const part=get('File')
  assert.equal(part.name,name)
  assert.equal(part.type,'application/octet-stream')
  if(i<2)assert.equal(part.size,MiB)
  all.push(Buffer.from(await part.arrayBuffer()))
 }
 assert.equal(ids.size,1)
 assert.ok(Buffer.concat(all).equals(Buffer.from(code)))
 assert.ok(commands(r.ws).every(n=>[0,1,324].includes(n)))
})
test('Reject incomplete HTTP acknowledgements, mismatched response types, redirects and oversize bodies',async()=>{
 for(const response of [
  ()=>new Response('',{status:500}),()=>new Response(null,{status:204}),
  ()=>new Response(''),()=>new Response('text'),()=>new Response('{}'),
  ()=>new Response('{"code":0}'),()=>new Response('{"code":"999999"}'),
  ()=>new Response('{"code":"000000"}',{headers:{'content-length':'400000'}}),
  ()=>new Response('{"code":"000000","reason":"'+'x'.repeat(33000)+'"}'),
  ()=>{const a=ok();Object.defineProperty(a,'redirected',{value:true});return a},
  ()=>{throw Error('remote output must stay private')}
 ]){
  const r=rig({reply:response}).start()
  await assert.rejects(r.send(),e=>e.message.includes('unbestätigt')&&!e.message.includes('private'))
  assert.equal(r.requests.length,1)
  assert.equal(r.link.latest.canUpload,false)
  r.advance(1000)
  assert.equal(r.requests.length,1)
 }
})
test('No retry or second write if a transmission fails after the first or second block',async()=>{
 for(const fail of [1,2]){
  const r=rig({reply:(_,opts,i)=>i===fail?new Response('{"code":"123456"}'):ok()}).start()
  await assert.rejects(r.send(1,[0],';'+'x'.repeat(2200000)),/unbestätigt/)
  assert.equal(r.requests.length,fail)
  r.ws.report()
  r.advance(1000)
  assert.equal(r.requests.length,fail)
 }
})
test('An active upload prevents a second one and aborts when status, heartbeat or a CANVAS tray changes',async()=>{
 for(const action of ['close','stale','job','canvas','mismatch']){
  let done
  const r=rig({reply:()=>new Promise(resolve=>{done=resolve})}).start()
  const {code,item}=r.file(4)
  const first=r.link.prepareUpload(item),also=r.link.prepareUpload(item)
  const final=first('Test.gcode',code)
  assert.equal(r.requests.length,1)
  assert.equal(r.link.latest.canUpload,false)
  assert.throws(()=>r.link.prepareUpload(item),/bereits/)
  await assert.rejects(also('Other.gcode',code),/bereits/)
  if(action==='close')r.link.close()
  if(action==='stale')r.advance(20000)
  if(action==='job')r.ws.report(printing())
  if(action==='mismatch')r.ws.attrs(info({MainboardID:'OtherBoard1234'}))
  if(action==='canvas'){
   const c=canvas()
   trays(c)[0].filament_color='#ABC000'
   r.advance(8000)
   r.ws.respond(c)
  }
  assert.equal(r.requests[0].signal.aborted,true)
  done(ok())
  await assert.rejects(final,/unbestätigt/)
  assert.equal(r.requests.length,1)
 }
})
test('The printer may report its own transfer as busy until the next confirmed idle status',async()=>{
 let r
 r=rig({reply:()=>{r.ws.report(status({CurrentStatus:[2,0]}));return ok()}}).start()
 await r.send(1,[0],';'+'x'.repeat(1100000))
 assert.equal(r.requests.length,2)
 assert.equal(r.link.latest.state,'busy')
 assert.equal(r.link.latest.canUpload,false)
 r.ws.report()
 assert.equal(r.link.latest.canUpload,true)
})
