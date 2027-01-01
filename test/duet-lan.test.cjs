'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {isDuet,allowsDuet,duetFileProfile,duetGeometryIssue,duetUploadBlock}=require('../core/duet-profile.mjs')
const {parseModel}=require('../core/duet-model.cjs')
const {profile,machine,printing,finish,code,item,rig,data,name,uid,ip,key,dir}=require('./duet-fixture.cjs')

const privateText='Example !?/ä +# = A'
const modes=['duet','dsf']
async function online(opts={}){
 const r=await rig(opts)
 assert.equal(r.link.latest.online,true,r.link.latest.message)
 assert.equal(r.link.latest.readOnly,true)
 assert.equal(r.link.isFresh(),true)
 return r
}
function noPrivate(value){
 const result=JSON.stringify(value)
 for(const v of [privateText,encodeURIComponent(privateText),uid,key,'987654','X-Session-Key','sessionKey','password='])
  assert.ok(!result.includes(v),'sensitive field crossed process boundary')
}
function projected(m,old=null,sbc=true){
 return parseModel(m,{sbc,boardType:'duet3mb6hc101'},{profile:profile().id},1800000000000,old).fields
}
test('Duet · FFF stock status and the narrower one-tool file allowlist are separate',()=>{
 for(const t of modes)assert.ok(isDuet(t))
 for(const t of ['duet3','rrf','DSF',false,null,{}])assert.equal(isDuet(t),false)
 for(const e of [profile(),profile(true)]){
  assert.ok(allowsDuet(e))
  assert.ok(duetFileProfile(e))
  for(const diff of [
   {source:'cp'},{personal:true},{custom:'local'},{block:'unsupported'},{firmware:'marlin2'},{firmware:'klipper'},
   {id:'another'},{v:'Other'},{variant:'custom'},{hardware:'{}'},{nozzles:[2.5]}
  ]){
   assert.equal(allowsDuet({...e,...diff}),false)
   assert.equal(duetFileProfile({...e,...diff}),false)
  }
  for(const diff of [{nozzle:.8},{W:e.W+1},{maxX:e.maxX+.01},{minY:10},{H:1},{circle:!e.circle},
   {rectangle:!e.rectangle},{cap:2},{nozzles:[.8]},{nozzles:[.4,.4]}])assert.equal(duetFileProfile({...e,...diff}),false)
 }
 const dormant={...profile(),v:'Custom',model:'Generic RRF Printer',machine:'MyRRF 0.4 nozzle',id:'Custom/MyRRF 0.4 nozzle'}
 assert.ok(allowsDuet(dormant))
 assert.equal(duetFileProfile(dormant),false)
 assert.equal(duetUploadBlock({type:'another'},profile()),'')
})
test('Duet · invalid hosts, ports, profile overrides or disabled connections perform no I/O',async()=>{
 for(const config of [{port:-1},{port:0},{port:65536},{port:'80'},{enabled:false},{type:'auto'},{variant:'mine'},
  {hardware:'{}'},{profile:''},...['','localhost','::1','127.0.0.1','169.254.1.1','172.32.0.1','192.168.01.2',
   '192.168.1.3:90','http://192.168.1.22','example.invalid','10.0.0.1/path','203.0.113.1'].map(ip=>({ip}))]){
  const r=await rig({config})
  await r.advance(75000)
  assert.equal(r.calls.length,0)
  assert.equal(r.link.closed,true)
  assert.equal(r.timers.size,0)
  assert.equal(r.link.isFresh(),false)
 }
})
for(const type of modes){
 test(type+' · exact protocol, one private host and dedicated session header, no control requests',async()=>{
  for(const password of ['',privateText]){
   const r=await online({type,password,config:{port:8092}})
   const [login,...reads]=r.calls
   assert.equal(login.path,r.sbc?'/machine/connect':'/rr_connect')
   assert.equal(login.q.get('password'),password||null)
   assert.equal(login.q.has('time'),false)
   assert.equal(login.q.get('sessionKey'),r.sbc?null:'yes')
   assert.deepEqual(Object.keys(login.headers),['Accept'])
   for(const p of r.calls){
    assert.ok(p.url.startsWith('http://'+ip+':8092/'))
    assert.equal(p.params.redirect,'error')
    assert.equal(p.params.credentials,'omit')
    assert.equal(p.params.referrerPolicy,'no-referrer')
    assert.equal(p.params.cache,'no-store')
    assert.equal(p.method,'GET')
   }
   for(const p of reads){
    assert.equal(p.path,r.sbc?'/machine/model':'/rr_model')
    assert.equal(p.headers['X-Session-Key'],r.sbc?key:'987654')
    assert.equal(p.q.has('password'),false)
    assert.equal(p.q.has('sessionKey'),false)
   }
   if(!r.sbc)assert.deepEqual(reads.map(p=>p.q.get('key')),
    ['boards[0]','move.axes','move.kinematics','directories','volumes[0]','tools','heat','fans','move.speedFactor','job','state'])
   const count=r.calls.length
   for(const op of ['pause','resume','cancel','start','lightOn'])await assert.rejects(r.link.command(op))
   await assert.rejects(r.link.history())
   for(const op of ['open','detail','image','download','remove'])await assert.rejects(r.link.files({op}))
   await assert.rejects(r.link.files({op:'list',token:'untrusted'}))
   assert.equal(r.calls.length,count)
   assert.equal(r.writes.length,0)
   noPrivate(r.messages)
   r.link.close()
   const closed=r.calls.at(-1)
   assert.equal(closed.path,r.sbc?'/machine/disconnect':'/rr_disconnect')
   assert.equal(closed.headers['X-Session-Key'],r.sbc?key:'987654')
   assert.equal(r.timers.size,0)
   assert.equal(r.unexpected.length,0)
  }
 })
 test(type+' · rejected credentials, bad session keys and transport errors expose no supplied text',async()=>{
  const answers=type==='dsf'?
   [()=>data({},403),()=>data({sessionKey:'line\nbreak'}),()=>data({sessionKey:22})]:
   [()=>data({err:1}),()=>data({err:0}),()=>data({err:0,sessionKey:0,sessionTimeout:8000,boardType:'duet3mb6hc101'})]
  for(const reply of answers){
   const r=await rig({type,password:privateText,before:reply})
   await r.advance(60000)
   assert.equal(r.calls.length,1)
   assert.equal(r.link.closed,true)
   assert.equal(r.link.latest.online,false)
   noPrivate(r.messages)
  }
  const keyError=await rig({type,secret:()=>{throw Error(privateText)}})
  assert.equal(keyError.calls.length,0)
  assert.equal(keyError.link.closed,true)
  noPrivate(keyError.messages)
  for(const before of [
   (p)=>{throw Error(p.url)},
   ()=>data({message:privateText},500),
   ()=>new Response(privateText,{headers:{'content-type':'text/html'}}),
   ()=>data({sessionKey:key,err:0,secret:privateText},200,{'Content-Length':'500000'}),
   ()=>data({unexpected:'X'.repeat(20000),secret:privateText}),
   ()=>{const r=data({secret:privateText});Object.defineProperty(r,'redirected',{value:true});return r}
  ]){
   const r=await rig({type,password:privateText,before})
   assert.equal(r.link.latest.online,false)
   assert.equal(r.calls.length,1)
   assert.equal(r.writes.length,0)
   noPrivate(r.messages)
  }
 })
 test(type+' · a valid Duet board, stable firmware and FFF mode are mandatory',async()=>{
  for(const mutate of [
   m=>{m.state.machineMode='CNC'},m=>{m.state.machineMode='Laser'},m=>{delete m.state.machineMode},
   m=>{m.boards[0].shortName='Other'},m=>{m.boards[0].name='Duet 3 MB6XD'},
   m=>{m.boards[0].firmwareVersion='3.4.6'},m=>{m.boards[0].firmwareVersion='3.5-b4'},
   m=>{m.boards[0].firmwareVersion='3.6-RC'},m=>{m.boards[0].firmwareVersion='4.0'},
   ...(type==='dsf'?[m=>{delete m.sbc},m=>{m.sbc.dsf.version='3.4.1'},
    m=>Object.assign(m.boards[0],{shortName:'2WiFi',name:'Duet 2 WiFi'})]:[])
  ]){
   const m=machine();mutate(m)
   const r=await rig({type,m})
   assert.equal(r.link.closed,true,String(mutate))
   assert.equal(r.link.latest.online,false)
   assert.equal(r.link.latest.canUpload,false)
   assert.equal(r.writes.length,0)
   await assert.rejects(r.link.files({op:'list'}))
  }
  for(const value of [null,'','000000000','fffffffff','undefined','../id']){
   const m=machine()
   m.boards[0].uniqueId=value
   const r=await online({m,type})
   assert.equal(r.link.latest.canUpload,false)
   assert.match(r.link.latest.uploadIssue,/Board-Kennung/)
   assert.throws(()=>r.link.prepareUpload(item(r.model,code()),r.model))
  }
 })
 test(type+' · finality follows evidence, never idle or file position alone',async()=>{
  const r=await online({type})
  printing(r.m)
  await r.advance()
  const s=r.link.latest
  assert.equal(s.state,'printing')
  assert.equal(s.canUpload,false)
  assert.equal(s.percent,25)
  assert.equal(s.elapsed,123)
  assert.equal(s.left,389)
  assert.equal(s.file,name)
  assert.equal(s.layers,80)
  assert.equal(s.layer,21)
  assert.equal(s.mm,null)
  assert.equal(s.targetNozzle,215)
  assert.equal(s.targetBed,55)
  assert.equal(s.chamber,26)
  assert.equal(s.fan,50)
  assert.equal(s.speedPercent,120)
  noPrivate(r.messages)
  r.m.state.status='paused'
  await r.advance()
  assert.equal(r.link.latest.state,'paused')
  assert.equal(r.link.latest.jobId,s.jobId)
  finish(r.m)
  await r.advance()
  assert.equal(r.link.latest.state,r.sbc?'finished':'idle')
  assert.equal(r.link.latest.jobId,s.jobId)
  assert.equal(r.link.latest.active,false)
  assert.equal(r.link.latest.elapsed,476)
  await r.advance()
  assert.equal(r.link.latest.state,'idle')
  assert.equal(r.link.latest.jobId,undefined)
 })
 test(type+' · identity change, restart and session expiry invalidate delivery and stale observations',async()=>{
  const r=await online({type})
  const handle=r.link.prepareUpload(item(r.model,code()),r.model)
  r.m.boards[0].uniqueId='NEW-BOARD-1234'
  await r.advance()
  assert.equal(r.link.latest.online,false)
  assert.equal(r.link.closed,true)
  assert.match(r.link.latest.message,/Kennung/)
  await assert.rejects(handle(name,code()))
  assert.equal(r.writes.length,0)
  const reboot=await online({type})
  reboot.m.state.upTime=3
  await reboot.advance()
  assert.match(reboot.link.latest.message,/erneut gestartet/)
  assert.equal(reboot.link.isFresh(),false)
  await reboot.advance()
  assert.equal(reboot.logins,2)
  assert.equal(reboot.link.isFresh(),true)
  let expire=false
  const late=await online({type,before:p=>expire&&!p.path.endsWith('connect')?data({},type==='dsf'?403:401):null})
  const cb=late.link.prepareUpload(item(late.model,code()),late.model)
  expire=true
  await late.advance()
  assert.equal(late.link.isFresh(),false)
  expire=false
  await late.advance()
  assert.equal(late.logins,2)
  assert.ok(late.link.isFresh())
  await assert.rejects(cb(name,code()))
  await late.advance(15000)
  assert.equal(late.link.latest.online,false)
  assert.equal(late.writes.length,0)
 })
}
test('Duet · standalone model requests reject ambiguous content and inconsistent board types',async()=>{
 for(const before of [
  p=>p.path==='/rr_connect'?data({err:0,sessionKey:342232,boardType:'duetwifi102',sessionTimeout:8000}):null,
  p=>p.path==='/rr_model'?data({key:'bad',result:machine().boards[0]}):null,
  p=>p.path==='/rr_model'?data({key:p.q.get('key'),flags:'bad',result:machine().boards[0]}):null,
  p=>p.path==='/rr_model'?data({key:p.q.get('key'),result:machine().boards[0],next:1}):null
 ]){
  const r=await rig({before})
  assert.equal(r.link.latest.online,false)
  assert.equal(r.link.latest.canUpload,false)
 }
})
test('Duet · competing status values, simulation and fault reports do not become successful prints',async()=>{
 const started=projected(printing(machine()))
 const halted=finish(machine())
 halted.state.status='halted'
 assert.equal(projected(halted,started).state,'failed')
 const selected=finish(machine())
 selected.job.file={fileName:'0:/gcodes/next.gcode'}
 assert.notEqual(projected(selected,started).state,'finished')
 for(const [values,state] of [
  [{lastFileAborted:true},'failed'],[{lastFileCancelled:true},'cancelled'],[{lastFileSimulated:true},'idle'],
  [{lastDuration:1},'idle'],[{lastFileName:'Other.gcode'},'idle'],[{lastFileCancelled:undefined},'idle']
 ])assert.equal(projected(finish(machine(),values),started).state,state)
 for(const status of ['off','halted','starting','updating','busy','simulating','disconnected',
  'held','changingTool','pausing','resuming','cancelling','unknown',null,{},'constructor']){
  const m=machine()
  m.state.status=status
  const s=parseModel(m,{sbc:true},{profile:profile().id},1800000000000)
  assert.ok(s.issue,String(status))
  if(status==='simulating')assert.equal(s.fields.active,false)
 }
 const m=printing(machine(),'simulating')
 const sim=projected(m)
 assert.equal(sim.active,false)
 assert.equal(sim.file,'')
 assert.equal(sim.jobId,undefined)
 m.state.status='processing'
 m.job.file.fileName='<script>bad</script>?secret'
 m.job.filePosition=Infinity
 m.job.duration=-3
 const incomplete=projected(m)
 assert.equal(incomplete.file,'')
 assert.equal(incomplete.jobId,undefined)
 assert.equal(incomplete.percent,0)
})
test('Duet · compare exact Cartesian and Delta geometry, tool layout and heater limits',async()=>{
 for(const delta of [false,true]){
  const e=profile(delta),r=await online({model:e})
  const connection={...r.config,status:r.link.latest}
  assert.equal(duetUploadBlock(connection,e),'')
  assert.equal(duetGeometryIssue(e,connection.status.build),'')
  assert.ok(duetUploadBlock({...connection,hardware:'{}'},e))
  for(const change of [
   m=>{m.move.axes[0].max+=.001},m=>{m.move.axes[1].min-=.001},m=>{m.move.axes[2].max-=1},
   m=>{m.move.axes[2].min=1},m=>{m.move.axes.push({letter:'U',min:0,max:10})},
   m=>{m.move.axes[1].letter='X'},m=>{m.move.axes[1].visible=false},m=>{m.move.kinematics={name:'unknown'}},
   m=>{m.move.kinematics=delta?{name:'cartesian'}:{name:'delta',printRadius:100,homedHeight:400}},
   ...(delta?[m=>{m.move.kinematics.printRadius--},m=>{m.move.kinematics.homedHeight=300}]:[]),
   m=>{m.tools[0].heaters=[0]},m=>{m.tools[0].heaters=[1,2]},m=>{m.tools[0].number=1},
   m=>{m.tools[0].extruders.push(1)},m=>{m.tools[0].offsets[0]=1},m=>{m.tools.push({...m.tools[0],number:1})},
   m=>{m.heat.bedHeaters=[]},m=>{m.heat.bedHeaterMapping=[[1]]},m=>{m.heat.heaters[0].state='tuning'},
   m=>{m.heat.heaters[1].state='fault'},m=>{m.heat.heaters[0].current=120},m=>{m.heat.heaters[1].max=null},
   m=>{m.heat.heaters[1].current=null},m=>{m.heat.heaters[1].state='active';m.heat.heaters[1].active=315},
   m=>{m.state.messageBox={message:privateText}},m=>{m.state.startupError={message:privateText}},
   m=>{m.job=null},m=>{m.job.file.fileName=8},m=>{m.job.duration=-1},m=>{m.volumes[0].freeSpace=0},
   m=>{m.tools.push(null)},m=>{delete m.state.currentTool},m=>{delete m.state.upTime},
   m=>{m.volumes[0].mounted=false},m=>{m.volumes[0].freeSpace=null},m=>{m.directories.gCodes='0:/sys'}
  ]){
   const m=machine(e);change(m)
   const bad=await online({model:e,m})
   assert.equal(bad.link.latest.canUpload,false,String(change))
   assert.ok(duetUploadBlock({...bad.config,status:bad.link.latest},e))
   assert.throws(()=>bad.link.prepareUpload(item(e,code(e)),e))
   assert.equal(bad.writes.length,0)
   noPrivate(bad.messages)
  }
  const mapped=machine(e)
  delete mapped.heat.bedHeaters
  mapped.heat.bedHeaterMapping=[[0]]
  mapped.heat.chamberHeaterMapping=[[2]]
  assert.equal((await online({model:e,m:mapped})).link.latest.canUpload,true)
 }
})
