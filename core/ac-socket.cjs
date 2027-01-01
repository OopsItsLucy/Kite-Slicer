'use strict'
// Home Assistant's WebSocket API. Subscribe to the selected printer only,
// never to all states. Actions are not retried on transport loss.
const {origin,secret,insist,LinkError,provider,action}=require('./ac-host.cjs')
const allowed=new Set(['config/device_registry/list','config/entity_registry/list','get_services','ping','subscribe_entities'])
class HomeSocket{
 constructor(host,token,{socket=url=>new WebSocket(url),signal,lost=()=>{}}={}){
  insist(secret(token),'auth')
  this.index=0;this.calls=new Map();this.streams=new Map()
  this.ws=socket(origin(host).replace(/^http/,'ws')+'/api/websocket')
  this.stop=()=>this.close()
  this.signal=signal;this.lost=lost
  this.last=0;this.connected=false;this.closed=false
  this.ready=new Promise((resolve,reject)=>{
   this.error=reject
   this.deadline=setTimeout(()=>this.close('offline'),12000)
   const connect=this.ws
   connect.onmessage=e=>{
    try{
     insist(typeof e.data==='string'&&e.data.length<=20*1024**2)
     const m=JSON.parse(e.data)
     insist(m&&typeof m.type==='string')
     if(!this.connected){
      if(m.type==='auth_required'&&token){
       connect.send(JSON.stringify({type:'auth',access_token:token}));token=null
       return
      }
      insist(m.type==='auth_ok'&&!token,'auth')
      clearTimeout(this.deadline)
      this.connected=true;this.last=Date.now()
      resolve()
      return
     }
     this.route(m)
    }catch(error){this.close(error.kind||'offline')}
   }
   connect.onerror=connect.onclose=()=>this.close('offline')
   signal?.addEventListener('abort',this.stop,{once:true})
   if(signal?.aborted)this.close()
  })
 }
 route(m){
  if(this.closed)return
  if(m.type==='event'&&this.streams.has(m.id)){
   this.last=Date.now()
   this.streams.get(m.id)(m.event)
   return
  }
  const task=this.calls.get(m.id)
  if(!task)return
  if(task.type==='ping'?m.type!=='pong':m.type!=='result')return
  clearTimeout(task.timer)
  this.last=Date.now()
  this.calls.delete(m.id)
  if(m.type!=='pong'&&m.success!==true){
   this.streams.delete(m.id)
   task.reject(new LinkError(m.error?.code==='unauthorized'?'auth':'missing'))
  }else task.resolve(m.result)
 }
 async ask(type,extra={},onEvent){
  insist(allowed.has(type)&&!this.closed)
  await this.ready
  insist(!this.closed&&this.calls.size<8)
  const id=++this.index
  const msg={type,id}
  if(type==='subscribe_entities'){
   const ids=extra.entity_ids
   insist(onEvent&&Array.isArray(ids)&&ids.length>0&&ids.length<=48&&
    ids.every(x=>/^(?:sensor|binary_sensor|button)\.[a-z0-9_]{1,140}$/.test(x)),'match')
   this.streams.set(id,onEvent)
   msg.entity_ids=ids
  }
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>this.close('offline'),12500)
   this.calls.set(id,{type,timer,resolve,reject})
   try{this.ws.send(JSON.stringify(msg))}catch{this.close('offline')}
  })
 }
 close(reason){
  if(this.closed)return
  const error=new LinkError(reason||'cancel')
  this.closed=true;this.connected=false
  this.signal?.removeEventListener('abort',this.stop)
  clearTimeout(this.deadline)
  this.error(error)
  this.streams.clear()
  for(const entry of this.calls.values()){clearTimeout(entry.timer);entry.reject(error)}
  this.calls.clear()
  try{this.ws.close()}catch{}
  if(reason)this.lost(error)
 }
}
async function registry(connection){
 const [devices,entities,services]=await Promise.all([
  connection.ask('config/device_registry/list'),connection.ask('config/entity_registry/list'),connection.ask('get_services')
 ])
 insist(Array.isArray(devices)&&Array.isArray(entities),'setup')
 const fields=services?.[provider]?.[action]?.fields
 return {devices,entities,start:!!(fields?.config_entry&&fields?.device_id&&fields?.uploaded_gcode_file),button:!!services?.button?.press}
}
module.exports={HomeSocket,registry}
