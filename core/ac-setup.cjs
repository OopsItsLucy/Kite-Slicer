'use strict'
// A short-lived, separate guest for the user's own Home Assistant instance.
// Only the authorization code reaches the main process. It is never passed
// to the renderer or exposed in the window title, navigation or error logs.
const {randomUUID}=require('node:crypto')
const {origin,authorization,callback,grant,revoke,LinkError,insist}=require('./ac-host.cjs')
const {printers,cameras,record}=require('./ac-printers.cjs')
const {HomeSocket,registry}=require('./ac-socket.cjs')
const {cloudModel}=require('./anycubic-cloud.mjs')

function loginWindow({parent,host,signal,hidden=false}){
 const {BrowserWindow,session}=require('electron')
 const auth=authorization(host)
 const guest=session.fromPartition('kite-home-login-'+randomUUID(),{cache:false})
 guest.setPermissionRequestHandler((_contents,_permission,answer)=>answer(false))
 guest.setPermissionCheckHandler(()=>false)
 guest.on('will-download',event=>event.preventDefault())
 const title='Kite Slicer · Home Assistant · '+host
 const win=new BrowserWindow({parent,modal:true,width:615,height:780,show:false,title,autoHideMenuBar:true,
  webPreferences:{session:guest,sandbox:true,contextIsolation:true,nodeIntegration:false,
   webSecurity:true,webviewTag:false,allowRunningInsecureContent:false,devTools:false,spellcheck:false}})
 const w=win.webContents
 win.setMenuBarVisibility(false)
 w.setWindowOpenHandler(()=>({action:'deny'}))
 w.on('will-attach-webview',event=>event.preventDefault())
 w.on('page-title-updated',event=>event.preventDefault())
 return new Promise((resolve,reject)=>{
  let done=false
  const stop=()=>finish(new LinkError('cancel'))
  function finish(error,value){
   if(done)return
   done=true
   signal?.removeEventListener('abort',stop)
   clearTimeout(deadline)
   if(!win.isDestroyed())win.destroy()
   guest.clearStorageData().catch(()=>{})
   if(error)reject(error)
   else resolve(value)
  }
  const deadline=setTimeout(stop,5*60*1000)
  const own=u=>!u.username&&!u.password&&u.origin===host
  const redirect=u=>u.origin+u.pathname===callback
  const enter=(event,url)=>{
   try{
    const u=new URL(url)
    if(own(u))return
    if(redirect(u)){
     event.preventDefault()
     try{finish(null,auth.redeem(u))}catch{finish(new LinkError('auth'))}
     return
    }
   }catch{}
   event.preventDefault()
  }
  w.on('will-redirect',enter)
  w.on('will-navigate',enter)
  guest.webRequest.onBeforeRequest((details,answer)=>{
   let url
   try{url=new URL(details.url)}catch{answer({cancel:true});return}
   if(!done&&details.resourceType==='mainFrame'&&redirect(url)){
    answer({cancel:true})
    try{finish(null,auth.redeem(url))}catch{finish(new LinkError('auth'))}
    return
   }
   const ws=details.resourceType==='webSocket'&&url.origin===host.replace(/^http/,'ws')&&!url.username&&!url.password
   answer({cancel:done||!(own(url)||ws||url.protocol==='data:'&&details.resourceType==='image')})
  })
  win.on('closed',stop)
  signal?.addEventListener('abort',stop,{once:true})
  if(signal?.aborted)return stop()
  win.once('ready-to-show',()=>{if(!hidden&&!done&&!win.isDestroyed())win.show()})
  win.loadURL(auth.url).catch(()=>finish(new LinkError('offline')))
 })
}
const isStock=(e,m)=>!e.block&&!e.personal&&!e.hardware&&!e.variant&&e.model===m&&cloudModel(e.id)===m
class AcSetup{
 constructor({login=loginWindow,socket,fetch}={}){
  this.login=login;this.socket=socket;this.fetch=fetch;this.active=null
 }
 async list({url,lanConfirmed,consent,replace},ctx){
  insist(!this.active,'busy')
  const host=origin(url)
  insist(consent===true&&(!host.startsWith('http:')||lanConfirmed===true),'address')
  const prior=replace?ctx.hub.get(replace):null
  if(prior)insist(prior.type==='acbridge'&&host===prior.host,'match')
  insist(ctx.secrets?.isEncryptionAvailable(),'auth')
  const ac=new AbortController(),s=this.active={ac,host,prior}
  const signal=ac.signal
  let ws
  try{
   const proof=await this.login({host,parent:ctx.parent,signal,hidden:ctx.hidden})
   insist(this.active===s,'cancel')
   const creds=await grant(host,proof,{fetch:this.fetch,signal})
   s.refresh=creds.refresh
   insist(this.active===s,'cancel')
   ws=new HomeSocket(host,creds.access,{socket:this.socket,signal})
   await ws.ready
   const data=await registry(ws)
   insist(this.active===s,'cancel')
   const seen=printers(host,data).filter(x=>!prior||x.fingerprint===prior.fingerprint).map(peer=>{
    const profiles=ctx.catalog.filter(e=>isStock(e,peer.model)&&(!prior||prior.profile===e.id)).map(e=>({id:e.id,nozzle:e.nozzle,name:e.machine}))
    return {key:randomUUID(),peer,profiles}
   }).filter(x=>x.profiles.length)
   insist(seen.length,'setup')
   s.cameras=cameras(host,data).map(cam=>({key:randomUUID(),cam}))
   s.printers=seen;s.ticket=randomUUID()
   s.expires=Date.now()+300000
   s.timer=setTimeout(()=>{if(this.active===s)this.cancel(s.ticket)},300000)
   s.timer.unref?.()
   return {ticket:s.ticket,printers:seen.map(({key,peer,profiles})=>({key,profiles,model:peer.model,name:peer.name,
    start:peer.start&&/^Anycubic Kobra 2 (Pro|Plus|Max)$/.test(peer.model),
    cameras:s.cameras.map(x=>({key:x.key,name:x.cam.name,same:x.cam.device===peer.device,selected:!!prior&&x.cam.fingerprint===prior.cameraKey}))}))}
  }catch(error){
   if(this.active===s)this.active=null
   ac.abort()
   if(s.refresh)await revoke(host,s.refresh,{fetch:this.fetch})
   throw error instanceof LinkError?error:new LinkError('offline')
  }finally{ws?.close()}
 }
 attach({ticket,key,profile,camera,name},hub){
  const s=this.active
  insist(s&&s.ticket===ticket&&Date.now()<s.expires,'auth')
  const row=s.printers.find(x=>x.key===key)
  insist(row?.profiles.some(e=>e.id===profile),'match')
  const cam=camera?s.cameras.find(x=>x.key===camera):null
  insist(!camera||cam,'camera')
  const d=record({id:s.prior?.id||randomUUID(),type:'acbridge',host:s.host,name:name||row.peer.name,model:row.peer.model,
   profile,fingerprint:row.peer.fingerprint,cameraKey:cam?.cam.fingerprint})
  const result=hub.attachBridge(d,s.refresh,s.prior)
  this.active=null;clearTimeout(s.timer);s.ac.abort()
  return result
 }
 async cancel(ticket){
  const s=this.active
  if(!s||s.ticket!==ticket&&ticket!==undefined)return false
  this.active=null;clearTimeout(s.timer);s.ac.abort()
  if(s.refresh)return revoke(s.host,s.refresh,{fetch:this.fetch})
  return true
 }
}
module.exports={AcSetup,loginWindow}
