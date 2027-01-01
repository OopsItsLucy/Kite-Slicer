'use strict'
// A local, in-memory printer double. All uploaded files contain comments only.
const test=require('node:test')
const assert=require('node:assert/strict')
const {EventEmitter}=require('node:events')
const {createHash,createCipheriv}=require('node:crypto')
const {setTimeout:delay}=require('node:timers/promises')
const os=require('node:os'),path=require('node:path'),fs=require('node:fs/promises')
const {packet,field}=require('../core/mqtt31.cjs')
const {KobraLan}=require('../core/kobra-lan.cjs')
const {pair,record,discover,login,sendFile}=require('../core/kobra-transport.cjs')
const {report,readAce}=require('../core/kobra-status.cjs')
const {deviceConfig}=require('../core/devices.cjs')
const {deliverJob}=require('../core/deliver-job.cjs')
const {PlateStore}=require('../core/plates.cjs')
const {canRequestPrint,canTransfer}=require('../core/print-capability.mjs')
const root='anycubic/anycubicCloud/v1/',ip='192.168.201.7',base='http://'+ip+':18910'
const model='Anycubic Kobra S1',profile='Anycubic/'+model+' 0.4 nozzle'
const code='; Testobjekt · A\n; fixture\n'
const token='sample'.repeat(5)+'ok',id='unit00001234',raw=Buffer.from('test leaf')
const fingerprint=createHash('sha256').update(raw).digest('hex')
const config={type:'anycubic',profile,ip,model,port:18910,name:'Test unit'}
const document={ip,ctrlType:'lan',modelId:'20025',deviceType:'fdm',cn:'UNIT12345',ctrlInfoUrl:base+'/ctrl',
 fileUploadurl:base+'/gcode_upload?s=demo',token}
const info={state:'free',model,ip,temp:{curr_hotbed_temp:33,curr_nozzle_temp:27},project:null}
const ace={multi_color_box:[{id:0,temp:25,loaded_slot:2,slots:[{index:2,status:5,type:'PLA',color:[1,2,3],edit_status:0}]}]}
function unpack(buf){
 let n=1
 while(buf[n++]&128){}
 const size=buf.readUInt16BE(n)
 return [buf.toString('utf8',n+2,n+2+size),JSON.parse(buf.subarray(n+2+size))]
}
function fake(){
 const s={control:{broker:'mqtts://'+ip+':9883',username:'local-fixture',password:'unit-credential',deviceId:id},
  hello:{...document},state:{...info},slots:ace,events:[],posts:[],orders:[],reads:[],messages:[],lists:[],connections:[],now:Date.now()}
 s.request=async(url,opt)=>{
  assert.equal(opt.redirect,'error')
  assert.equal(opt.credentials,'omit')
  if(url===base+'/info'){s.reads.push(url);return Response.json(s.hello)}
  if(url.startsWith(base+'/ctrl?')){
   assert.equal(opt.method,'POST')
   const query=new URL(url).searchParams
   assert.equal(query.get('nonce').length,6)
   assert.equal(query.get('did').length,32)
   assert.equal(query.get('sign').length,32)
   const part='mock-vector',iv=Buffer.alloc(16)
   iv.write(part)
   const cipher=createCipheriv('aes-128-cbc',Buffer.from(token.slice(16)),iv)
   const info=Buffer.concat([cipher.update(JSON.stringify(s.control)),cipher.final()]).toString('base64')
   return Response.json({code:200,data:{info,token:part}})
  }
  assert.equal(url,document.fileUploadurl)
  assert.equal(opt.method,'POST')
  const filename=opt.body.get('filename'),file=opt.body.get('gcode')
  assert.equal(file.name,filename)
  assert.equal(opt.headers['X-File-Length'],String(file.size))
  assert.equal(await file.text(),code)
  s.posts.push(filename)
  s.lists=[{is_dir:false,filename,size:file.size}]
  await s.after?.()
  return Response.json({code:200,data:{gcode:filename}})
 }
 s.connect=options=>{
  s.connections.push(options)
  assert.equal(options.host,ip)
  assert.equal(options.port,9883)
  const socket=s.socket=new EventEmitter()
  socket.destroyed=false
  socket.getPeerCertificate=()=>({raw:s.raw||raw,valid_from:'2020-01-01',valid_to:'2099-12-31'})
  socket.disableRenegotiation=()=>{socket.locked=true}
  socket.destroy=()=>{socket.destroyed=true;socket.emit('close')}
  const send=bytes=>queueMicrotask(()=>{
   if(!socket.destroyed){
    socket.emit('data',bytes.subarray(0,1))
    socket.emit('data',bytes.subarray(1))
   }
  })
  s.publish=(type,data,action='report',status='done',flags=0)=>{
   const topic=root+'printer/public/20025/'+id+'/'+type+'/report'
   send(packet(0x30+flags,field(topic),Buffer.from(JSON.stringify({type,action,state:status,code:200,data}))))
  }
  socket.write=(b,finished)=>{
   assert.equal(socket.locked,true)
   s.messages.push(Buffer.from(b))
   switch(b[0]){
    case 0x10:assert.ok(b.includes(Buffer.from(s.control.username)));finished?.();send(Buffer.from([0x20,2,0,0]));break
    case 0x82:assert.ok(b.includes(Buffer.from(root+'printer/public/20025/'+id+'/#')));send(Buffer.from([0x90,3,0,1,0]));break
    case 0x30:{
     const [topic,m]=unpack(b)
     const actor=m.type==='print'&&m.action==='start'?'slicer':'web'
     assert.equal(topic,root+actor+'/printer/20025/'+id+'/'+m.type)
     if(m.type==='info')s.publish('info',s.state)
     else if(m.type==='multiColorBox')s.publish('multiColorBox',s.slots,'reportInfo','success')
     else if(m.type==='file'){
      assert.equal(m.action,'listLocal')
      assert.equal(m.data.path,'/')
      s.publish('file',{records:s.lists},'listLocal')
     }else if(m.type==='print'){
      s.orders.push(m)
      if(m.action!=='start')s.publish('print',m.data,m.action)
     }
     break
    }
    default:assert.fail('unknown frame')
   }
  }
  queueMicrotask(()=>socket.emit('secureConnect'))
  return socket
 }
 return s
}
async function fixture(t){
 const s=fake()
 const paired=await pair(config,null,async()=>true,'de',s)
 s.device=deviceConfig(paired)
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'kite-kobra-'))
 const slices=new PlateStore(dir)
 s.link=new KobraLan(s.device,m=>s.events.push(m),null,s)
 t.after(async()=>{s.link.close();slices.close();await fs.rm(dir,{recursive:true,force:true})})
 for(let i=0;i<60&&!s.link.isFresh();i++)await delay(5)
 assert.equal(s.link.isFresh(),true,s.link.latest?.message)
 const meta={id:profile,model,nozzle:.4,W:250,D:250,H:250}
 const {token}=await slices.stage({id:profile,code,hardware:'',tools:[{type:'PLA',color:'#010203',material:'Fixture'}],
  stats:{used:[0],total:1}}, {direct:true})
 const hub={list:()=>[{...s.device,status:s.link.latest}],get:()=>s.device,link:()=>s.link,key:()=>assert.fail('No stored secret')}
 s.choice={approve:true,id:s.device.id,checked:true,source:'ace',routes:{0:'ace.0.2'},name:'Plate',calibrate:true}
 s.send=(intent='print')=>deliverJob({slices,hub,catalog:[meta],review:async(view,go)=>{
  s.last=view
  await s.before?.()
  return go(s.choice,{progress(){},assertOpen(){if(s.closed)throw Error('closed')}})
 }},{token,intent})
 return s
}
test('Anycubic · a Kobra connection is pinned to one local printer, with independent transfer-only setup',async()=>{
 const s=fake()
 await assert.rejects(pair(config,null,async()=>false,'de',s))
 assert.equal(s.messages.length,0)
 const d=record(await pair({...config,uploadOnly:true},null,async()=>true,'en',s))
 assert.ok(canTransfer(d))
 assert.ok(!canRequestPrint(d,model))
 assert.equal(s.connections.length,1)
 for(const change of [{ip:'8.8.8.8'},{port:80},{variant:'custom'},{profile:'Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle'}])
  assert.throws(()=>record({...d,...change}))
 for(const change of [{ctrlType:'cloud'},{modelId:20030},{ip:'192.168.201.9'},{cn:'DifferentDevice'},
   {fileUploadurl:'https://example.invalid'},{fileUploadurl:base+'/gcode_upload?s=x&other=1'},
   {fileUploadurl:base+'/gcode_upload?s=x#fragment'},{fileUploadurl:base+'/other'}]){
  s.hello={...document,...change}
  await assert.rejects(sendFile(d,'safe-name.gcode',code,()=>{},s.request))
 }
 assert.equal(s.posts.length,0)
 s.hello=document
 const hello=await discover(d,s.request)
 s.control.broker='mqtts://192.168.201.8:9883'
 await assert.rejects(login(d,hello,s.request))
})
test('Anycubic · live device identity, stale fields, ACE presence and printer status',()=>{
 const idle=report(config,info)
 assert.equal(idle.canStart,true)
 assert.equal(idle.nozzle,27)
 assert.equal(report(config,{...info,project:undefined}).canStart,false)
 assert.throws(()=>report(config,{...info,model:'Kobra S1 Max'}))
 const p=report(config,{...info,state:'busy',project:{filename:'job.gcode',task_id:-1,print_status:0,progress:99,remain_time:2}})
 assert.equal(p.active,true);assert.equal(p.left,120);assert.equal(p.canStart,false)
 assert.equal(readAce(ace,1).slot,3)
 assert.equal(readAce({multi_color_box:[...ace.multi_color_box,...ace.multi_color_box]},1).ace,false)
})
test('Kobra S1 · transfer, byte-count verification, fresh status, ACE route, one confirmed start, no secret in UI',async t=>{
 const s=await fixture(t)
 assert.equal((await s.send('store')).state,'stored')
 assert.equal(s.orders.length,0)
 assert.equal(s.last.targets[0].ace,true)
 const result=await s.send()
 assert.equal(result.state,'requested')
 assert.equal(result.routes[0].slot,3)
 assert.equal(s.orders.length,1);assert.equal(s.posts.length,2)
 const job=s.orders[0].data
 assert.equal(job.filename,s.posts[1]);assert.equal(job.filepath,'/')
 assert.equal(job.task_settings.auto_leveling,1)
 assert.deepEqual(job.ams_settings.ams_box_mapping,[{paint_index:0,ams_index:2,paint_color:[1,2,3],ams_color:[1,2,3],material_type:'PLA'}])
 await assert.rejects(s.send(),/bereits angefordert/)
 assert.equal(s.orders.length,1)
 for(const secret of [token,document.fileUploadurl,s.control.username,s.control.password,id])
  assert.ok(!JSON.stringify([s.events,s.last,s.device]).includes(secret))
})
for(const scenario of ['wrong size','another job','changed slot','unplugged','cancelled']){
 test('Kobra S1 · no print after '+scenario,async t=>{
  const s=await fixture(t)
  s.after=()=>{
   if(scenario==='wrong size')s.lists[0].size++
   if(scenario==='another job')s.state={...info,state:'busy'}
   if(scenario==='changed slot')s.slots={multi_color_box:[]}
   if(scenario==='unplugged')s.socket.destroy()
   if(scenario==='cancelled')s.closed=true
  }
  assert.equal((await s.send()).state,'withheld')
  assert.equal(s.posts.length,1);assert.equal(s.orders.length,0)
 })
}
test('Anycubic · a changed certificate cannot receive the session login',async t=>{
 const s=fake(),d=record(await pair(config,null,async()=>true,'de',s))
 s.raw=Buffer.from('new device')
 const link=new KobraLan(d,()=>{},null,s)
 t.after(()=>link.close())
 for(let i=0;i<60&&!s.socket?.locked;i++)await delay(5)
 await delay(25)
 assert.equal(link.isFresh(),false);assert.equal(s.messages.length,0)
 assert.match(link.latest.message,/Zertifikat/)
})
