'use strict'
// A local, in-memory HA and Anycubic integration. No network, account or
// printer. The test job contains only a comment.
const test=require('node:test')
const assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const {origin,callback,authorization,provider,action}=require('../core/ac-host.cjs')
const {AcSetup}=require('../core/ac-setup.cjs')
const {printers,cameras,record,resolve}=require('../core/ac-printers.cjs')
const {PrinterState}=require('../core/ac-state.cjs')
const {AcLink}=require('../core/ac-link.cjs')
const {DeviceHub,display}=require('../core/devices.cjs')
const {canTransfer,canRequestPrint}=require('../core/print-capability.mjs')
const {deliverJob}=require('../core/deliver-job.cjs')
const host='https://home.example.org',entry='a'.repeat(32),device='d'.repeat(32),file='e'.repeat(32)
const access='EXAMPLE_ACCESS',refresh='EXAMPLE_REFRESH'
const model='Anycubic Kobra 2 Pro',profile={model,nozzle:.4,W:220,D:220,H:250,id:'Anycubic/'+model+' 0.4 nozzle',machine:model+' 0.4 nozzle'}
const code=Buffer.from('; Kobra – Test\n')
const item={id:profile.id,machine:model,hardware:'',direct:true,used:[0],slots:1,tools:[{material:'PLA',type:'PLA',color:'#112233'}],
 code:{bytes:code.length,sha:createHash('sha256').update(code).digest('hex')}}
function environment(){
 const ids={},values={}
 const data={start:true,button:true,devices:[{id:device,identifiers:[[provider,'example-77']],name:'My Kobra',manufacturer:'Anycubic',model,
  config_entries:[entry],serial_number:'77'}],entities:[]}
 const add=(name,s,a={},type='sensor')=>{
  const id=ids[name]=type+'.example_'+name
  data.entities.push({entity_id:id,unique_id:'example-'+name,translation_key:name,platform:provider,device_id:device,config_entry_id:entry})
  values[id]={s,a,lu:Date.now()/1000}
 }
 add('current_status','available',{machine_type:20021,model,device_status_code:1,is_printing_code:1,print_status_code:2})
 add('printer_online','on',{},'binary_sensor');add('job_in_progress','off',{},'binary_sensor')
 add('is_available','on',{},'binary_sensor');add('is_busy','off',{},'binary_sensor')
 add('job_is_paused','off',{},'binary_sensor');add('job_name','unknown');add('job_state','complete')
 add('nozzle_diameter','0.4');add('job_time_remaining','3.5')
 for(const k of ['pause','resume','cancel'])add(k+'_print','unknown',{},'button')
 add('private','idle',{},'camera')
 const account=printers(host,data)[0]
 const config=record({id:'c'.repeat(32),type:'acbridge',name:'Test',host,fingerprint:account.fingerprint,profile:profile.id,
   model,cameraKey:cameras(host,data)[0].fingerprint})
 const env={data,config,account,ids,values,requests:[],writes:[],uploads:[],deletes:[]}
 env.update=(name,state,attributes={})=>{
  const id=ids[name],v=values[id]
  v.s=state;v.a={...v.a,...attributes};v.lu=Date.now()/1000
  env.note?.({c:{[id]:{'+':{s:state,lu:v.lu,a:attributes}}}})
 }
 env.printing=()=>{
  env.update('is_busy','on');env.update('is_available','off')
  env.update('current_status','busy',{is_printing_code:2,print_status_code:1})
  env.update('job_name','Example.gcode',{created_timestamp:Math.floor(Date.now()/1000)-300})
  env.update('job_state','printing');env.update('job_in_progress','on')
 }
 const fetch=async(url,o)=>{
  assert.ok(url.startsWith(host+'/'))
  assert.equal(o.redirect,'error')
  const path=url.slice(host.length)
  env.requests.push(path)
  if(path==='/auth/token'){
   const b=Object.fromEntries(o.body)
   if(b.action==='revoke'){env.revoked=b.token;return new Response('')}
   if(b.grant_type==='refresh_token')assert.equal(b.refresh_token,refresh)
   return Response.json({access_token:access,refresh_token:refresh,expires_in:1800})
  }
  assert.equal(o.headers.Authorization,'Bearer '+access)
  if(path.startsWith('/api/states/')){
   const id=path.slice('/api/states/'.length),v=values[id]
   return Response.json({entity_id:id,state:v.s,attributes:v.a,last_reported:new Date(Date.now()-(env.lag||0)).toISOString()})
  }
  if(path==='/api/file_upload'&&o.method==='POST'){
   const f=o.body.get('file')
   env.uploads.push([f.name,Buffer.from(await f.arrayBuffer())])
   env.afterUpload?.()
   return Response.json({file_id:env.file??file})
  }
  if(path==='/api/file_upload'&&o.method==='DELETE'){
   env.deletes.push(JSON.parse(o.body))
   return new Response('')
  }
  if(path.startsWith('/api/services/')){
   env.writes.push({path,body:JSON.parse(o.body)})
   if(env.lost)throw Error('response lost')
   return Response.json([])
  }
  if(path==='/api/camera_proxy/'+ids.private)return new Response(Uint8Array.of(255,216,3,4),{headers:{'Content-Type':'image/jpeg'}})
  throw Error('Unexpected request')
 }
 const socket=url=>{
  assert.equal(url,'wss://home.example.org/api/websocket')
  const emit=msg=>queueMicrotask(()=>ws.onmessage?.({data:JSON.stringify(msg)}))
  const ws={close(){},send(text){
   const msg=JSON.parse(text),{id,type}=msg
   if(type==='auth'){assert.equal(msg.access_token,access);emit({type:'auth_ok'});return}
   if(type==='ping'){emit({id,type:'pong'});return}
   const services={[provider]:data.start?{[action]:{fields:{config_entry:{},device_id:{},uploaded_gcode_file:{}}}}:{},button:{press:{}}}
   const result={'config/device_registry/list':data.devices,'config/entity_registry/list':data.entities,get_services:services}[type]
   emit({type:'result',id,success:true,result})
   if(type==='subscribe_entities'){
    env.subscribed=msg.entity_ids
    env.note=event=>emit({id,type:'event',event})
    env.note({a:Object.fromEntries(msg.entity_ids.map(k=>[k,values[k]]))})
   }
  }}
  env.ws=ws
  emit({type:'auth_required'})
  return ws
 }
 env.options={fetch,socket,login:async()=>({grant_type:'authorization_code',code:'example-code'})}
 return env
}
async function fixture(t){
 const env=environment()
 const {config:d}=env
 const link=env.link=new AcLink(d,()=>{},()=>refresh,env.options)
 t.after(()=>link.close())
 await link.ready
 assert.ok(link.isFresh(),link.latest.error)
 const hub={get:()=>d,link:()=>link,list:()=>[{...display(d),status:link.latest}]}
 env.deliver=(choice={},extra={})=>deliverJob({hub,slices:{get:()=>item,read:async()=>code},catalog:[profile],
  review:async(model,doIt)=>{
   env.target=model.targets[0]
   return doIt({id:d.id,name:'Test job',source:'external',checked:true,approve:true,...choice},
    {assertOpen:()=>{},progress:()=>{}})
  }},{token:'t',intent:'print',...extra})
 return env
}
test('Home Assistant authorisation is single-use, origin-bound and matched to the state and PKCE challenge',()=>{
 for(const bad of ['http://example.org','https://user:pass@example.org','https://example.org/other','http://127.0.0.1:8123','https://localhost','http://example.local:8123','http://192.168.10.5?x','https://example.org\\example.org'])assert.throws(()=>origin(bad))
 assert.equal(origin('http://192.168.1.55:8123/'),'http://192.168.1.55:8123')
 const auth=authorization(host),p=new URL(auth.url).searchParams
 const good=callback+'?code=example-code&state='+p.get('state')
 assert.throws(()=>auth.redeem('https://home.example.org?code=example-code&state='+p.get('state')))
 assert.throws(()=>auth.redeem(good+'&state=again'))
 assert.throws(()=>auth.redeem(good+'x'))
 const grant=auth.redeem(good)
 assert.equal(createHash('sha256').update(grant.code_verifier).digest('base64url'),p.get('code_challenge'))
 assert.throws(()=>auth.redeem(good))
})
test('Only matched registry devices. No private IDs or grant material in the selection screen',async t=>{
 const env=environment(),setup=new AcSetup(env.options)
 t.after(()=>setup.cancel())
 const ctx={secrets:{isEncryptionAvailable:()=>true},catalog:[profile]}
 await assert.rejects(setup.list({url:host},ctx))
 await assert.rejects(setup.list({url:'http://192.168.1.55:8123',consent:true},ctx))
 const choice=await setup.list({url:host,consent:true},ctx)
 const p=choice.printers[0]
 assert.equal(p.model,model);assert.equal(p.start,true)
 assert.equal(p.profiles.length,1);assert.equal(p.cameras.length,1)
 for(const x of [device,entry,access,refresh,env.ids.current_status,env.ids.private,env.config.fingerprint])assert.equal(JSON.stringify(choice).includes(x),false)
 const request={ticket:choice.ticket,key:p.key,profile:profile.id,camera:p.cameras[0].key}
 assert.throws(()=>setup.attach({...request,camera:'other'},{}))
 assert.throws(()=>setup.attach({...request,profile:'other'},{}))
 let saved
 setup.attach(request,{attachBridge(d,key){assert.equal(key,refresh);saved=d}})
 assert.equal(saved.fingerprint,env.config.fingerprint)
 assert.equal(saved.cameraKey,env.config.cameraKey)
 assert.throws(()=>setup.attach(request,{}))
 await setup.list({url:host,consent:true},ctx)
 await setup.cancel();assert.equal(env.revoked,refresh)
})
test('No accidental rebinding on device swaps or duplicated registry entries',()=>{
 const env=environment()
 assert.equal(resolve(env.config,env.data).model,model)
 const dup=structuredClone(env.data)
 dup.entities.push(dup.entities[0])
 assert.throws(()=>resolve(env.config,dup))
 env.data.devices[0].identifiers=[[provider,'example-99']]
 assert.throws(()=>resolve(env.config,env.data))
})
test('Only a current and matching idle report is eligible for a start',()=>{
 const env=environment(),state=new PrinterState(env.account)
 state.merge({a:env.values})
 assert.equal(state.read().canStart,true)
 assert.equal(state.read(Date.now()+155000).online,false)
 assert.equal(state.read().left,210)
 const id=env.ids.current_status
 for(const a of [{machine_type:20023},{print_status_code:1},{is_printing_code:2},{restored:true},{device_status_code:0}]){
  const current=new PrinterState(env.account)
  current.merge({a:env.values})
  current.merge({c:{[id]:{'+':{a}}}})
  assert.equal(current.read().canStart,false)
 }
 state.merge({r:[env.ids.printer_online]})
 assert.equal(state.read().online,false)
})
test('One approved, freshly sliced Kobra 2 Pro file and one start service call only',async t=>{
 const env=await fixture(t)
 assert.equal(canTransfer(env.config),false)
 assert.equal(canRequestPrint(env.config,model,1),true)
 assert.equal(canRequestPrint(env.config,model,2),false)
 assert.equal(canRequestPrint({...env.config,variant:'new'},model),false)
 assert.equal(env.subscribed.includes(env.ids.private),false)
 await assert.rejects(env.deliver({},{intent:'store'}))
 assert.equal(await env.deliver({approve:false}),null)
 await assert.rejects(env.deliver({checked:false}))
 assert.equal(env.uploads.length,0)
 const r=await env.deliver()
 assert.match(env.target.info,/Anycubic Cloud/)
 assert.equal(r.state,'requested')
 assert.deepEqual(env.uploads,[[r.filename,code]])
 assert.deepEqual(env.writes,[{path:'/api/services/'+provider+'/'+action,body:{device_id:device,config_entry:entry,uploaded_gcode_file:file}}])
 await assert.rejects(env.deliver())
 assert.equal(env.writes.length,1)
 assert.equal(env.deletes.length,0)
})
test('Stop before starting if the printer changes during upload. Discard only that temporary file',async t=>{
 const env=await fixture(t)
 env.afterUpload=()=>env.printing()
 await assert.rejects(env.deliver())
 assert.equal(env.uploads.length,1)
 assert.equal(env.writes.length,0)
 assert.deepEqual(env.deletes,[{file_id:file}])
})
test('Lost service acknowledgement is uncertain. No retry or cleanup of a potentially consumed upload',async t=>{
 const env=await fixture(t)
 env.lost=true
 const r=await env.deliver()
 assert.equal(r.state,'uncertain')
 await assert.rejects(env.deliver())
 assert.equal(env.writes.length,1);assert.equal(env.deletes.length,0)
})
test('No command or upload after ambiguous device remapping, expired state, file mismatch or missing feature',async t=>{
 for(const change of [env=>env.data.start=false,env=>env.lag=180000,env=>env.data.entities[0].entity_id='sensor.other',
   env=>env.update('nozzle_diameter','0.6')]){
  const env=await fixture(t)
  change(env)
  await assert.rejects(env.deliver(),String(change))
  assert.equal(env.uploads.length+env.writes.length,0)
 }
 const env=await fixture(t)
 const send=env.link.prepareUpload(item,profile)
 await assert.rejects(send('file.gcode',Buffer.alloc(code.length),()=>{}))
 assert.equal(env.uploads.length,0)
})
test('Camera selection and pause controls are bound to the exact device and observed job',async t=>{
 const env=await fixture(t)
 const snap=await env.link.camera()
 assert.equal(snap.mime,'image/jpeg')
 env.data.entities.at(-1).unique_id='camera_replaced'
 await assert.rejects(env.link.camera())
 env.printing()
 await new Promise(resolve=>setImmediate(resolve))
 const pause=env.link.prepareCommand('pause')
 assert.throws(()=>env.link.prepareCommand('resume'))
 assert.throws(()=>env.link.prepareCommand('lightOn'))
 assert.equal(await pause(),true)
 await assert.rejects(pause())
 assert.deepEqual(env.writes,[{path:'/api/services/button/press',body:{entity_id:env.ids.pause_print}}])
 env.update('job_state','paused');env.update('job_is_paused','on')
 await new Promise(resolve=>setImmediate(resolve))
 const resume=env.link.prepareCommand('resume')
 env.update('job_name','another.gcode')
 await assert.rejects(resume())
 assert.equal(env.writes.length,1)
})
test('Storage binds a revocable sign-in to its exact Home Assistant instance and hides credentials',()=>{
 const env=environment()
 const hub=Object.create(DeviceHub.prototype)
 let stored
 const secrets={isEncryptionAvailable:()=>true,encryptString:s=>{stored=s;return Buffer.from('mock')},decryptString:()=>stored}
 Object.assign(hub,{secrets,data:[],links:new Map(),persist(){},start(){}})
 const d=hub.attachBridge(env.config,refresh)
 assert.equal(hub.key(hub.data[0]),refresh)
 for(const k of ['secret','fingerprint','cameraKey'])assert.ok(!(k in d.list[0]))
 assert.throws(()=>hub.key({...hub.data[0],host:'https://other.example.org'}))
 assert.throws(()=>hub.save({...env.config,type:'octoprint'}))
 assert.throws(()=>hub.save(env.config))
 assert.throws(()=>hub.attachBridge(env.config,refresh))
})
