'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {EventEmitter}=require('node:events')
const {createHash}=require('node:crypto')
const {BambuLan}=require('../core/bambu-lan.cjs')

// Independent, in-memory broker fixture. Nothing opens a socket, resolves a
// name, reads a stored credential or addresses a real printer.
const ip='192.168.218.4',serial='TEST00000000001',code='MockCode1!'
const leaf=Buffer.from('synthetic status leaf')
const fingerprint=createHash('sha256').update(leaf).digest('hex')
const device={type:'bambu',ip,port:8883,serial,profile:'BBL/Bambu Lab A1 mini 0.4 nozzle',fingerprint}
const requestTopic='device/'+serial+'/request',reportTopic='device/'+serial+'/report'
const connack=Buffer.from([0x20,2,0,0]),suback=Buffer.from([0x90,3,0,1,0])
const status=(diff={})=>({print:{command:'push_status',msg:0,fun:'00000001',gcode_state:'RUNNING',
 gcode_start_time:'1799999820',subtask_name:'Test piece',print_error:0,mc_percent:26,bed_temper:60,nozzle_temper:210,...diff}})
const change=(diff={})=>({print:{command:'push_status',msg:1,...diff}})
function report(value,topic=reportTopic,flags=0){
 const payload=Buffer.isBuffer(value)?value:Buffer.from(JSON.stringify(value))
 let n=2+Buffer.byteLength(topic)+payload.length
 const bytes=[0x30|flags]
 while(n>=128){bytes.push(128+n%128);n=Math.floor(n/128)}
 bytes.push(n,0,Buffer.byteLength(topic))
 return Buffer.concat([Buffer.from(bytes),Buffer.from(topic),payload])
}
function unwrap(b){
 let end=1,size=0,factor=1
 do{size+=factor*(b[end]&127);factor*=128}while(b[end++]&128)
 assert.equal(b.length,end+size)
 const body=b.subarray(end)
 let offset=0
 function field(){
  const n=body.readUInt16BE(offset)
  offset+=2
  const value=body.toString('utf8',offset,offset+n)
  offset+=n
  return value
 }
 return {field,body,kind:b[0],read:n=>body.subarray(offset,(offset+=n)),tail:()=>body.subarray(offset)}
}
class Peer extends EventEmitter{
 constructor(options){
  super()
  this.options=options
  this.sent=[]
  this.destroyed=false
  this.raw=leaf
 }
 disableRenegotiation(){this.locked=true}
 getPeerCertificate(){return {raw:this.raw,valid_from:'2020-01-01',valid_to:'2099-12-31'}}
 secure(){this.emit('secureConnect')}
 feed(data){this.emit('data',data)}
 receive(value,topic,flags){this.feed(report(value,topic,flags))}
 write(bytes,done){
  assert.equal(this.locked,true)
  assert.equal(this.destroyed,false)
  this.sent.push(Buffer.from(bytes))
  done?.()
  if(done)this.flushed=bytes
 }
 destroy(){this.destroyed=true;this.emit('close')}
 publications(){
  return this.sent.filter(b=>b[0]===0x30).map(b=>{
   const packet=unwrap(b)
   assert.equal(packet.field(),requestTopic)
   return JSON.parse(packet.tail())
  })
 }
 actions(){return this.publications().filter(x=>x.print).map(x=>x.print)}
}
function fixture(override={},key=()=>code){
 const peers=[],events=[],timers=new Set(),config={...device,...override}
 let clock=1800000000000,keys=0
 const link=new BambuLan(config,status=>events.push(status),()=>{keys++;return key(config)},{
  connect:options=>{const s=new Peer(options);peers.push(s);return s},
  now:()=>clock,setInterval:fn=>{timers.add(fn);return fn},clearInterval:fn=>timers.delete(fn)
 })
 return {link,config,events,peers,timers,get peer(){return peers.at(-1)},get reads(){return keys},
  jump(ms){clock+=ms},
  advance(ms){clock+=ms;for(const tick of timers)tick()},
  setup(){this.peer.secure();this.peer.feed(connack);this.peer.feed(suback)},
  online(diff={}){this.setup();this.peer.receive(status(diff));assert.equal(link.isFresh(),true)}
 }
}
function noLeak(r){
 const text=JSON.stringify([r.events,r.link.latest,...r.peers.map(s=>s.options)])
 for(const privateValue of [code,serial,fingerprint,'PRIVATE_TICKET','synthetic status leaf'])
  assert.ok(!text.includes(privateValue),'a private field crossed the device-status boundary')
}

test('Bambu · invalid endpoint or profile never starts a timer, opens TLS or fetches a key',async()=>{
 for(const diff of [{ip:'203.0.113.1'},{ip:'localhost'},{ip:'192.168.0.1:8883'},{ip:'127.0.0.1'},{ip:'::1'},
  {port:1883},{port:'8883'},{port:6000},{serial:'#/topic'},{enabled:false},{type:'auto'},{fingerprint:undefined},
  {fingerprint:'00:11'},{profile:'BBL/Bambu Lab Unlisted 0.4 nozzle'},{hardware:'{}'},{variant:'custom'}]){
  const r=fixture(diff)
  assert.equal(r.link.isFresh(),false)
  assert.equal(r.link.closed,true)
  r.advance(90000)
  assert.equal(r.timers.size,0)
  assert.equal(r.peers.length,0)
  assert.equal(r.reads,0)
  await assert.rejects(r.link.command('pause'))
  noLeak(r)
 }
})
test('Bambu · no key lookup or login on mismatched, changed, premature or abandoned handshakes',()=>{
 for(const reason of ['pin','config','close','early data','timeout']){
  const r=fixture(),s=r.peer
  if(reason==='pin')s.raw=Buffer.from('another leaf')
  if(reason==='config')r.config.ip='10.1.1.1'
  if(reason==='close')r.link.close()
  if(reason==='early data')s.feed(connack)
  if(reason==='timeout')r.advance(16000)
  s.secure()
  assert.equal(r.reads,0)
  assert.equal(s.sent.length,0)
  assert.equal(s.destroyed,true)
  if(['pin','config','close'].includes(reason)){
   assert.equal(r.link.closed,true)
   r.advance(60000)
   assert.equal(r.peers.length,1)
  }
  noLeak(r)
  r.link.close()
 }
 for(const fn of [()=>{throw Error(code)},()=>'',d=>{d.serial='MUTATED000001';return code}]){
  const r=fixture({},fn)
  r.peer.secure()
  assert.equal(r.link.closed,true)
  assert.equal(r.peer.sent.length,0)
  noLeak(r)
 }
})
test('Bambu · clean authenticated MQTT 3.1.1 session, exact QoS 0 subscription, read-only startup traffic',()=>{
 const r=fixture(),s=r.peer
 assert.equal(r.reads,0)
 assert.deepEqual(s.options,{host:ip,port:8883,family:4,minVersion:'TLSv1.2',rejectUnauthorized:false})
 s.secure()
 assert.equal(r.reads,1)
 assert.equal(s.sent.length,1)
 assert.ok(s.flushed.every(x=>x===0))
 const login=unwrap(s.sent[0])
 assert.equal(login.kind,0x10)
 assert.equal(login.field(),'MQTT')
 assert.deepEqual([...login.read(4)],[4,194,0,30])
 assert.match(login.field(),/^kite[a-f0-9]{18}$/)
 assert.equal(login.field(),'bblp')
 assert.equal(login.field(),code)
 assert.equal(login.tail().length,0)
 for(const byte of connack)s.feed(Buffer.from([byte]))
 assert.equal(s.sent.length,2)
 const sub=unwrap(s.sent[1])
 assert.equal(sub.kind,0x82)
 assert.deepEqual([...sub.read(2)],[0,1])
 assert.equal(sub.field(),reportTopic)
 assert.deepEqual([...sub.tail()],[0])
 s.receive(status())
 assert.equal(r.link.isFresh(),false)
 s.feed(suback)
 const pubs=s.publications()
 assert.equal(pubs.length,2)
 assert.deepEqual(pubs[0],{info:{command:'get_version',sequence_id:pubs[0].info.sequence_id}})
 assert.deepEqual(pubs[1],{pushing:{command:'pushall',sequence_id:pubs[1].pushing.sequence_id}})
 assert.equal(Number(pubs[1].pushing.sequence_id),Number(pubs[0].info.sequence_id)+1)
 assert.equal(r.link.isFresh(),false)
 assert.equal(r.events.length,0)
 s.receive(status(),'device/OTHER0000000001/report')
 s.receive(status(),reportTopic,1)
 s.receive(change({gcode_state:'RUNNING'}))
 assert.equal(r.link.isFresh(),false)
 const info={info:{command:'get_version',module:[{name:'ota',sn:serial,sw_ver:'01.01.01.01'}]}}
 const stream=Buffer.concat([report(info),report(status({extra:'PRIVATE_TICKET',network:code,padding:'z'.repeat(17000)})),
  report(change({nozzle_temper:217.9}))])
 for(let i=0;i<stream.length;i+=7)s.feed(stream.subarray(i,i+7))
 assert.equal(r.link.latest.online,true)
 assert.equal(r.link.latest.firmware,'01.01.01.01')
 assert.equal(r.link.latest.nozzle,217.9)
 assert.equal(r.link.latest.bed,60)
 assert.equal(r.link.latest.model,'Bambu Lab A1 mini')
 assert.equal(r.link.isFresh(),true)
 assert.equal(s.actions().length,0)
 assert.ok(s.sent.slice(1).every(b=>!b.includes(code)))
 noLeak(r)
 r.link.close()
 assert.equal(s.destroyed,true)
 assert.equal(r.timers.size,0)
})
test('Bambu · login, subscription or device-identity rejection stops automatic credential retries',()=>{
 for(const reason of ['wrong code','denied','closed','subscription','serial']){
  const r=fixture(),s=r.peer
  s.secure()
  if(reason==='closed')s.destroy()
  else if(reason==='wrong code'||reason==='denied')s.feed(Buffer.from([32,2,0,reason==='denied'?5:4]))
  else{
   s.feed(connack)
   if(reason==='subscription')s.feed(Buffer.from([144,3,0,1,128]))
   else{
    s.feed(suback)
    s.receive({info:{command:'get_version',module:[{name:'ota',sn:'OTHER0000000001'}]}})
   }
  }
  assert.equal(r.link.latest.online,false)
  assert.equal(r.link.closed,true)
  assert.equal(r.timers.size,0)
  r.advance(70000)
  assert.equal(r.peers.length,1)
  assert.equal(r.reads,1)
  assert.equal(s.actions().length,0)
  noLeak(r)
 }
})
test('Bambu · a busy broker backs off while an unacknowledged login never resends credentials',()=>{
 const r=fixture()
 r.advance(1000)
 assert.equal(r.reads,0)
 r.peer.secure()
 r.peer.feed(Buffer.from([32,2,0,3]))
 assert.equal(r.link.closed,false)
 r.advance(2999)
 assert.equal(r.peers.length,1)
 r.advance(1)
 assert.equal(r.peers.length,2)
 r.peer.secure()
 r.advance(14999)
 assert.equal(r.link.closed,false)
 r.advance(1)
 assert.equal(r.link.closed,true)
 r.advance(90000)
 assert.equal(r.reads,2)
 assert.equal(r.peers.length,2)
 assert.equal(r.timers.size,0)
 noLeak(r)
})
test('Bambu · malformed MQTT, oversized frames, invalid JSON and message floods cause a clean offline transition',()=>{
 for(const bytes of [
  Buffer.from([48,128,128,128,0]),Buffer.from([48,129,128,16]),Buffer.from([48,131,0]),Buffer.from([48,3,0,8,0]),
  Buffer.from([208,1,0]),Buffer.from([144,2,0,1]),Buffer.from([50,3,0,1,65]),Buffer.from([32,2,0,0]),
  report(Buffer.from(code)),report(Buffer.from([0xff,0xff])),report(null),report([]),report(status({msg:2})),
  Buffer.alloc(1024*1024+1),Buffer.concat(Array.from({length:129},()=>Buffer.from([208,0])))
 ]){
  const r=fixture()
  r.online()
  r.peer.feed(bytes)
  assert.equal(r.link.isFresh(),false)
  assert.equal(r.link.latest.online,false)
  assert.equal(r.link.latest.slots.length,0)
  assert.equal(r.peer.destroyed,true)
  noLeak(r)
  r.link.close()
 }
})
test('Bambu · unsupported controls, firmware restrictions, unknown jobs and state errors write nothing',async()=>{
 for(const diff of [{gcode_state:'IDLE'},{gcode_state:'PREPARE'},{gcode_state:'OTHER'},{gcode_state:'FINISH'},
  {fun:'20000000'},{fun:''},{flag3:0x10},{print_error:100},{print_error:null},{hms:[{code:'error'}]},
  {print_type:'system'},{print_type:'unknown'},{stg_cur:1},{stage:{_id:8}},{gcode_state:'PAUSE',stg_cur:6},
  {gcode_state:'PAUSE',stg_cur:17},{gcode_state:'PAUSE',stage:{_id:21}},
  {subtask_name:'',gcode_start_time:'0'}]){
  const r=fixture()
  r.online(diff)
  for(const action of ['pause','resume','cancel'])await assert.rejects(r.link.command(action))
  assert.equal(r.peer.actions().length,0)
  r.link.close()
 }
 const r=fixture()
 r.online()
 for(const action of ['stop','start','gcode_line','project_file','lightOn','resume','constructor','__proto__',null,{}])
  await assert.rejects(r.link.command(action))
 assert.equal(r.peer.actions().length,0)
 r.link.close()
})
test('Bambu · a user pause is distinct from a maintenance stage and stop can precede the terminal status',async()=>{
 const r=fixture()
 r.online({print_type:'local',gcode_state:'PAUSE',stg_cur:16})
 const resume=r.link.command('resume')
 r.peer.receive(change({gcode_state:'RUNNING',stg_cur:0}))
 assert.equal(await resume,true)
 const stop=r.link.command('cancel')
 r.peer.receive(change({print_error:50348044}))
 assert.equal(r.link.latest.commandPending,true)
 r.peer.receive(change({print_error:0,gcode_state:'IDLE'}))
 assert.equal(await stop,true)
 assert.equal(r.link.latest.state,'cancelled')
 assert.deepEqual(r.peer.actions().map(x=>x.command),['resume','stop'])
 r.link.close()
})
test('Bambu · late traffic after timeout, sleep or a contradictory job change cannot confirm a pending command',async()=>{
 for(const mode of ['sleep','timeout','changed file']){
  const r=fixture()
  r.online()
  const result=r.link.command('pause')
  if(mode==='sleep')r.jump(40000)
  if(mode==='timeout')r.jump(14500)
  r.peer.receive(status({gcode_state:'PAUSE',subtask_name:mode==='changed file'?'New piece':'Test piece'}))
  await assert.rejects(result)
  assert.equal(r.peer.actions().length,1)
  if(mode==='sleep')assert.equal(r.link.latest.online,false)
  if(mode==='timeout')assert.equal(r.link.latest.readOnly,true)
  r.link.close()
 }
})
test('Bambu · a control timeout can request fresh status only, and a missing ping response closes the session',async()=>{
 const r=fixture()
 r.online()
 const pending=r.link.command('pause')
 r.advance(10000)
 assert.equal(r.peer.publications().at(-1).pushing.command,'pushall')
 r.peer.receive(status())
 r.advance(4000)
 await assert.rejects(pending,/unbestätigt/)
 assert.equal(r.peer.actions().length,1)
 r.peer.receive(status())
 r.advance(11000)
 assert.deepEqual([...r.peer.sent.at(-1)],[192,0])
 r.peer.receive(status())
 r.advance(10000)
 assert.equal(r.link.latest.online,false)
 assert.equal(r.peer.destroyed,true)
 r.link.close()
})
test('Bambu · one exact control per confirmation, only a matching observed state transition confirms delivery',async()=>{
 const r=fixture()
 r.online()
 for(const [command,wire,state] of [['pause','pause','PAUSE'],['resume','resume','RUNNING'],['cancel','stop','FAILED']]){
  const before=r.peer.actions().length
  const send=r.link.prepareCommand(command)
  assert.equal(r.peer.actions().length,before)
  const result=send()
  assert.equal(r.link.latest.commandPending,true)
  await assert.rejects(send())
  await assert.rejects(r.link.command(command))
  const actions=r.peer.actions(),last=actions.at(-1)
  assert.equal(actions.length,before+1)
  assert.deepEqual(last,{command:wire,sequence_id:last.sequence_id})
  assert.match(last.sequence_id,/^\d+$/)
  r.peer.receive({print:last})
  assert.equal(r.link.latest.commandPending,true)
  r.peer.receive({print:{...last,result:'success'}})
  assert.equal(r.link.latest.commandPending,true)
  r.peer.receive(change({gcode_state:state,print_error:command==='cancel'?50348044:0}))
  assert.equal(await result,true)
  assert.equal(r.link.latest.commandPending,false)
  await assert.rejects(send())
 }
 assert.equal(r.link.latest.state,'cancelled')
 assert.deepEqual(r.peer.actions().map(x=>x.command),['pause','resume','stop'])
 noLeak(r)
 r.link.close()
})
test('Bambu · prepared controls expire on device, job, session, permissions, time or state changes',async()=>{
 for(const reason of ['new job','state','permission','configuration','session','expired','another control','closed']){
  const r=fixture()
  r.online()
  const send=r.link.prepareCommand('cancel')
  if(reason==='new job')r.peer.receive(change({gcode_start_time:'1799999999',subtask_name:'New piece'}))
  if(reason==='state'){
   r.peer.receive(change({gcode_state:'PAUSE'}))
   r.peer.receive(change({gcode_state:'RUNNING'}))
  }
  if(reason==='permission')r.peer.receive(change({fun:'20000000'}))
  if(reason==='configuration')r.config.fingerprint='FF'.repeat(32)
  if(reason==='session'){r.peer.destroy();r.advance(3100);r.online()}
  if(reason==='expired')for(let i=0;i<7;i++){r.advance(10000);r.peer.receive(status())}
  if(reason==='another control'){
   const pending=r.link.command('pause')
   r.peer.receive(change({gcode_state:'PAUSE'}))
   await pending
  }
  if(reason==='closed')r.link.close()
  await assert.rejects(send())
  for(const peer of r.peers)assert.equal(peer.actions().some(a=>a.command==='stop'),false)
  r.link.close()
 }
})
test('Bambu · rejection, timeout, changed job or disconnection cannot trigger a second control',async()=>{
 for(const reason of ['denied','timeout','close','new job','offline','write failed']){
  const r=fixture()
  r.online()
  const peer=r.peer
  if(reason==='write failed')peer.write=()=>{throw Error(code)}
  const result=r.link.command('pause')
  if(reason==='denied'){
   const action=r.peer.actions()[0]
   r.peer.receive({print:{...action,result:'fail',sequence_id:'0',reason:code}})
   assert.equal(r.link.latest.commandPending,true)
   r.peer.receive({print:{...action,result:'fail',reason:code}})
  }
  if(reason==='timeout')r.advance(15000)
  if(reason==='close')r.link.close()
  if(reason==='new job')r.peer.receive(change({subtask_name:'Another fixture',gcode_start_time:'1799999911'}))
  if(reason==='offline')peer.emit('error',Error(code))
  await assert.rejects(result,error=>!String(error).includes(code))
  if(reason==='denied'||reason==='timeout'){
   assert.equal(r.link.latest.readOnly,true)
   await assert.rejects(r.link.command('pause'))
  }
  if(reason==='offline'||reason==='write failed'){
   r.advance(3100)
   r.online()
   assert.equal(r.peer.actions().length,0)
  }
  assert.equal(peer.actions().length,reason==='write failed'?0:1)
  noLeak(r)
  r.link.close()
 }
})
test('Bambu · ping, status refresh, stale reports and clean reconnect never reuse old proof or AMS data',()=>{
 const r=fixture()
 r.online({ams:{ams:[{id:'0',tray:[{id:'0',tray_type:'PLA',tray_color:'112233FF'}]}]}})
 assert.equal(r.link.latest.slots.length,1)
 const old=r.peer
 r.advance(10000)
 old.receive(change({bed_temper:59}))
 r.advance(5000)
 assert.deepEqual([...old.sent.at(-1)],[192,0])
 old.feed(Buffer.concat([Buffer.from([208,0]),report(change({bed_temper:58}))]))
 r.advance(7500)
 assert.equal(old.publications().filter(p=>p.pushing).length,2)
 old.receive(change({bed_temper:59}))
 r.advance(13000)
 assert.equal(r.link.isFresh(),false)
 assert.equal(r.link.latest.online,false)
 assert.deepEqual(r.link.latest.slots,[])
 r.advance(2500)
 assert.equal(r.peers.length,1)
 r.advance(500)
 assert.equal(r.peers.length,2)
 old.receive(status())
 assert.equal(r.link.isFresh(),false)
 r.setup()
 r.peer.receive(change({gcode_state:'RUNNING'}))
 assert.equal(r.link.isFresh(),false)
 r.peer.receive(status())
 assert.equal(r.link.isFresh(),true)
 assert.deepEqual(r.link.latest.slots,[])
 r.link.close()
})

// Implicit FTPS double. It intentionally advertises another host in PASV.
// Neither a real printer nor an internet endpoint is involved.
function fileTransport(bad=''){
 const {PassThrough}=require('node:stream')
 const server={opens:[],writes:[],channel:null,tls:[],file:null}
 const line=s=>queueMicrotask(()=>server.main.emit('data',Buffer.from(s+'\r\n')))
 const options=socket=>{
  socket.setTimeout=()=>{}
  socket.disableRenegotiation=()=>{}
  socket.getPeerCertificate=()=>({raw:bad==='pin'?Buffer.from('other unit'):leaf,valid_from:'2020-01-01',valid_to:'2099-12-31'})
  socket.getSession=()=>Buffer.from('control')
  return socket
 }
 server.open=opts=>{
  server.opens.push(opts)
  const socket=options(new PassThrough())
  queueMicrotask(()=>socket.emit('connect'))
  return socket
 }
 server.secure=opts=>{
  server.tls.push(opts)
  if(opts.socket){
   const data=options(new PassThrough())
   data.isSessionReused=()=>true
   if(server.channel==='STOR'){
    const chunks=[]
    data.on('data',b=>chunks.push(b))
    data.on('finish',()=>{server.file=Buffer.concat(chunks);line('226 Copied')})
   }
   queueMicrotask(()=>{
    data.emit('secureConnect')
    if(server.channel==='RETR'){
     data.end(bad==='hash'?Buffer.alloc(server.file.length):server.file)
     line('226 Complete')
    }
   })
   return data
  }
  const main=server.main=options(new EventEmitter())
  main.destroy=()=>{main.closed=true;main.emit('close')}
  main.end=value=>{server.writes.push(value.trim());main.destroy()}
  main.write=(bytes,cb)=>{
   const cmd=String(bytes).trim()
   server.writes.push(cmd)
   cb?.()
   if(cmd==='USER bblp')line('331 Code required')
   else if(cmd==='PASS '+code)line(bad==='code'?'530 Refused':'230 Logged in')
   else if(['PBSZ 0','PROT P','TYPE I'].includes(cmd))line('200 OK')
   else if(cmd==='PASV')line('227 Entering Passive Mode (203,0,113,12,120,21)')
   else if(/^(STOR|RETR) \//.test(cmd)){server.channel=cmd.slice(0,4);line('150 Binary mode')}
   else line('500 Bad command')
  }
  queueMicrotask(()=>{main.emit('secureConnect');line('220-FTPS service');line('220 Ready')})
  return main
 }
 return server
}
const {pair:bambuPair,record:bambuRecord}=require('../core/bambu-device.cjs')
const {sendBambu,passive}=require('../core/bambu-ftps.cjs')
const {canTransfer}=require('../core/print-capability.mjs')
const {project}=require('../core/bambu-mqtt.cjs')
const fileDevice={...device,bambuFiles:true,fileFingerprint:fingerprint}
const bytes=Buffer.from('mock plate archive')
const expected={sha:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length}
const sampleName='Test-87654321.gcode.3mf'
const md5='d41d8cd98f00b204e9800998ecf8427e'
test('Bambu · existing status/camera pairing never silently extends trust to the file service',async()=>{
 const stored=bambuRecord({...device,bambuFiles:false})
 stored.secret='vault'
 assert.equal(canTransfer(stored),false)
 const ports=[]
 const probe=async target=>{ports.push(target.port);return {...target,fingerprint}}
 const value={...stored,bambuFiles:true,fileFingerprint:'ee'.repeat(32)}
 await assert.rejects(bambuPair(value,stored,async()=>false,'de',probe,probe),/abgebrochen/)
 const paired=await bambuPair(value,stored,async(_q,details)=>details.includes('FTPS · 990'),'de',probe,probe)
 assert.deepEqual(ports,[990,990])
 const updated=bambuRecord(paired,stored)
 assert.equal(updated.secret,'vault')
 assert.equal(updated.fileFingerprint.replaceAll(':','').toLowerCase(),fingerprint)
 assert.equal(canTransfer(updated),true)
 assert.equal(bambuRecord({...updated,bambuFiles:false},updated).fileFingerprint,'')
})
test('Bambu · FTPS restricts passive transfers to the same pinned host and reads back the staged bytes',async()=>{
 const network=fileTransport()
 const options={device:fileDevice,filename:sampleName,getKey:()=>code,expected,bytes,guard(){},network}
 await sendBambu(options)
 assert.equal(network.main.closed,true)
 assert.equal(network.file.equals(bytes),true)
 assert.equal(network.tls[0].host,device.ip);assert.equal(network.tls[0].port,990)
 assert.ok(network.opens.length===2&&network.opens.every(o=>o.host===device.ip&&o.port===30741))
 assert.ok(network.tls.slice(1).every(o=>o.session.toString()==='control'))
 assert.deepEqual(network.writes,['USER bblp','PASS '+code,'TYPE I','PBSZ 0','PROT P','PASV','STOR /'+sampleName,'PASV','RETR /'+sampleName,'QUIT'])
 for(const bad of ['bad response','227 (10,0,0,1,1,12)','227 (10,0,0,1,256,255)'])assert.throws(()=>passive(bad))
 for(const bad of ['pin','hash','code']){
  const network=fileTransport(bad)
  await assert.rejects(sendBambu({...options,network}),e=>!e.message.includes(code))
  if(bad==='pin')assert.equal(network.writes.length,0)
  if(bad==='code')assert.equal(network.opens.length,0)
 }
 for(const filename of ['../test.gcode.3mf','invalid.gcode','a\r\nQUIT.gcode.3mf','https://invalid/job.gcode.3mf'])
  await assert.rejects(sendBambu({...options,filename}))
})
test('Bambu · print requires readback and a new complete MQTT status. A receipt is single use.',async t=>{
 const r=fixture(fileDevice)
 t.after(()=>r.link.close())
 r.online({gcode_state:'IDLE',nozzle_diameter:'0.4'})
 assert.equal(r.link.latest.canStart,true)
 assert.equal(r.link.latest.nozzleDiameter,.4)
 r.link.fileNetwork=fileTransport()
 const item={id:device.profile,packet:expected,plateMD5:md5}
 const job={filename:sampleName,plateMD5:md5,slots:2,mapping:[{tool:0,channel:3},{tool:1,channel:1}],calibrate:true}
 const send=r.link.prepareUpload(item,{id:item.id,model:'Bambu Lab A1 mini'})
 await send(sampleName,bytes,()=>{})
 assert.equal(r.peer.actions().length,0)
 assert.throws(()=>r.link.prepareStart(job))
 const checked=r.link.confirmFile(sampleName,item,()=>{})
 r.peer.receive(status({gcode_state:'IDLE',nozzle_diameter:'0.4'}))
 await checked
 const dispatch=r.link.prepareStart(job)
 assert.equal(r.peer.actions().length,0)
 const ack=dispatch()
 assert.throws(()=>dispatch())
 const [print]=r.peer.actions()
 assert.deepEqual(print.ams_mapping,[3,1])
 assert.deepEqual(print.ams_mapping2,[{ams_id:0,slot_id:3},{ams_id:0,slot_id:1}])
 assert.equal(print.param,'Metadata/plate_1.gcode')
 assert.equal(print.url,'ftp:///'+sampleName)
 assert.equal(print.command,'project_file')
 assert.equal(print.bed_leveling,true)
 assert.equal(print.use_ams,true)
 r.peer.receive({print:{command:'project_file',sequence_id:print.sequence_id,result:'SUCCESS'}})
 assert.equal(await ack,'requested')
 assert.equal(r.peer.actions().length,1)
 noLeak(r)
})
test('Bambu · file references and material mappings cannot change to other commands or machines',()=>{
 const job={filename:sampleName,plateMD5:md5,slots:1,mapping:[]}
 const x1={...device,profile:'BBL/Bambu Lab X1 Carbon 0.4 nozzle'}
 const frame=unwrap(project(x1,13,job))
 assert.equal(frame.field(),requestTopic)
 const {print}=JSON.parse(frame.tail())
 assert.equal(print.url,'file:///sdcard/'+sampleName)
 assert.equal(print.use_ams,false)
 for(const change of [{filename:'../unsafe.gcode.3mf'},{slots:2},{plateMD5:''},{mapping:[{tool:0,channel:4}]},
  {mapping:[{tool:0,channel:1},{tool:0,channel:1}]}])assert.throws(()=>project(device,2,{...job,...change}))
})
test('Bambu · read-only firmware may receive a separately paired file but never a start command',t=>{
 const r=fixture(fileDevice)
 t.after(()=>r.link.close())
 r.online({gcode_state:'IDLE',fun:'20000000'})
 assert.equal(r.link.latest.canStart,false);assert.equal(r.link.latest.canUpload,true)
 assert.equal(r.peer.actions().length,0)
})
