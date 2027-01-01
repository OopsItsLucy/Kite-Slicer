'use strict'
// The web account lives in its own browser partition. Kite stores only a
// random partition identifier when the user asks to keep the sign-in.
// No renderer can choose a URL. An Account view is never proof of a job.
const path=require('node:path')
const fs=require('node:fs')
const {randomUUID}=require('node:crypto')
const {filesURL,portalPage,allowResource,portalGeometry,portalZoom}=require('./anycubic-cloud.mjs')
const {prepareCloudFile,handoff}=require('./anycubic-file.cjs')
const panelURL='slicer://studio/ui/anycubic/index.html'
const preferences={sandbox:true,contextIsolation:true,nodeIntegration:false,nodeIntegrationInSubFrames:false,
 webSecurity:true,webviewTag:false,allowRunningInsecureContent:false,spellcheck:false,
 navigateOnDragDrop:false,devTools:false,disableDialogs:true,safeDialogs:true}
const preload=name=>path.join(__dirname,'..','ui','anycubic',name+'.cjs')
function privateSession(session,id){
 const memory=session.fromPartition(id?'persist:kite-anycubic-'+id:'kite-anycubic-'+randomUUID(),{cache:false})
 memory.setPermissionCheckHandler(()=>false)
 memory.setPermissionRequestHandler((_contents,_permission,done)=>done(false))
 memory.setDevicePermissionHandler(()=>false)
 memory.setDisplayMediaRequestHandler((_request,callback)=>callback({}))
 memory.on('will-download',event=>event.preventDefault())
 memory.webRequest.onBeforeRequest((request,reply)=>reply({cancel:!allowResource(request)}))
 return memory
}
function protect(contents,remote=false){
 contents.setWindowOpenHandler(()=>({action:'deny'}))
 contents.on('will-attach-webview',event=>event.preventDefault())
 const check=(event,url)=>{if(!remote||!portalPage(url))event.preventDefault()}
 contents.on('will-navigate',check)
 contents.on('will-redirect',(event,url,_same,isMain)=>{if(isMain)check(event,url)})
 contents.on('will-prevent-unload',event=>event.preventDefault())
 contents.on('login',event=>event.preventDefault())
}
function cloudPortal({electron,hidden,saveCopy,makeSession=privateSession}){
 const {ipcMain,BrowserWindow,WebContentsView,session,MessageChannelMain,screen}=electron
 const marker=path.join(electron.app.getPath('userData'),'anycubic-session-v1')
 let active,account,partition=''
 try{
  const saved=fs.readFileSync(marker,'utf8')
  if(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(saved))partition=saved
 }catch{}
 const sessionFor=remember=>{
  if(account)return account
  if(remember&&!partition){
   const id=randomUUID()
   try{fs.writeFileSync(marker,id,{mode:0o600});partition=id}catch{}
  }
  account=makeSession(session,partition)
  return account
 }
 const flush=()=>{
  if(!account||!partition)return
  account.flushStorageData()
  account.cookies.flushStore().catch(()=>{})
 }
 electron.app.on('before-quit',flush)
 const forget=async()=>{
  const previous=partition
  const state=account||(partition?sessionFor(true):null)
  if(state){
   await state.closeAllConnections().catch(()=>{})
   await Promise.all([state.clearData(),state.clearAuthCache(),state.clearCache()])
   await state.cookies.flushStore()
   state.flushStorageData()
  }
  if(previous)fs.rmSync(marker,{force:true})
  partition='';account=undefined
 }
 const open=({parent,catalog,slices,settings},request)=>{
  if(active)throw Error('Das Anycubic-Fenster ist bereits geöffnet.')
  const file=prepareCloudFile({catalog,slices},request)
  const {details}=file
  const area=screen.getDisplayMatching(parent.getBounds()).workAreaSize
  const width=Math.min(1430,area.width-22),height=Math.min(910,area.height-38)
  const panel=new BrowserWindow({parent,modal:true,show:false,width,height,minHeight:548,minWidth:900,
   title:'Anycubic Cloud · Kite Slicer',backgroundColor:settings.theme==='light'?'#f4f6fa':'#12161c',
   fullscreenable:false,autoHideMenuBar:true,webPreferences:{...preferences,backgroundThrottling:!hidden,preload:preload('bridge')}})
  active=panel
  const local=panel.webContents
  protect(local)
  if(process.platform!=='darwin')panel.removeMenu()
  let view,attempt=0,closed=false,running=false,offered=false,clearing=false
  const reset={ready:false,canUpload:false}
  let required=0,manual=0
  let state={page:'intro',host:'',transfer:'idle',reopen:!!account||!!partition,remember:!!partition,
   zoom:100,auto:true,...reset,context:['editor','welcome','preview'].includes(request.context)?request.context:'prepare'}
  const enabled=()=>!closed&&!panel.isDestroyed()&&!parent.isDestroyed()&&!local.isDestroyed()
  const send=change=>{
   state={...state,...change}
   if(enabled())local.send('ac:state',state)
  }
  const relayout=()=>{
   if(!view||!enabled())return
   const [w,h]=panel.getContentSize()
   const rect=portalGeometry(w,h)
   view.setBounds(rect)
   const wc=view.webContents
   if(wc.isDestroyed())return
   const factor=portalZoom(rect.width,portalPage(wc.getURL()),required,manual)
   if(Math.abs(wc.getZoomFactor()-factor)>.001)wc.setZoomFactor(factor)
   const zoom=Math.round(factor*100)
   if(zoom!==state.zoom||state.auto!==!manual)send({zoom,auto:!manual})
  }
  const layout=(event,info)=>{
   const wc=view?.webContents
   if(!enabled()||!wc||wc.isDestroyed()||event.sender!==wc||event.senderFrame!==wc.mainFrame||!info)return
   const page=portalPage(wc.getURL())
   if(!page||page!==state.page||portalPage(event.senderFrame.url)!==page)return
   if(!manual&&Number.isInteger(info.need)&&info.need>required&&info.need<=2048){
    required=info.need
    relayout()
   }
   const canUpload=page==='files'&&info.accept===true
   if(!state.ready||canUpload!==state.canUpload)send({ready:true,canUpload})
  }
  panel.on('resize',relayout)
  const detach=()=>{
   attempt++
   const current=view
   view=undefined
   if(!current)return
   flush()
   if(!panel.isDestroyed())panel.contentView.removeChildView(current)
   if(!current.webContents.isDestroyed())current.webContents.close({waitForBeforeUnload:false})
  }
  const clear=async()=>{
   if(clearing||running)return
   clearing=true
   detach()
   send({page:'clearing',host:'',...reset})
   try{
    await forget()
    send({page:'intro',host:'',remember:false,reopen:false,transfer:offered?state.transfer:'idle',persistenceError:false})
   }catch{send({page:'clearError',host:''})}
   finally{clearing=false}
  }
  const load=remember=>{
   if(!enabled()||clearing||running)return
   detach()
   required=0;manual=0
   const fresh=!account
   const contentsView=view=new WebContentsView({webPreferences:{...preferences,backgroundThrottling:!hidden,preload:preload('handoff'),
     session:sessionFor(remember===true)}})
   const wc=view.webContents
   protect(wc,true)
   const same=()=>enabled()&&view===contentsView&&!wc.isDestroyed()
   const fail=()=>{
    if(!same())return
    detach()
    send({page:'error',host:'',...reset})
   }
   const display=()=>{
    if(!same())return
    const page=portalPage(wc.getURL())
    if(!page)return fail()
    send({page,host:new URL(wc.getURL()).hostname})
    relayout()
    wc.send('ac:inspect')
    contentsView.setVisible(true)
   }
   wc.on('did-start-navigation',(_e,url,_inside,isMain)=>{
    if(!isMain||!same())return
    attempt++
    if(!_inside){required=0;manual=0}
    send({page:'loading',host:portalPage(url)?new URL(url).hostname:'',...reset})
   })
   wc.on('did-navigate',(_e,_url,status)=>{if(status>=400)fail();else display()})
   wc.on('did-navigate-in-page',(_e,_url,isMain)=>{if(isMain)display()})
   wc.on('did-fail-load',(_e,code,_desc,_url,isMain)=>{if(isMain&&code!==-3)fail()})
   wc.once('render-process-gone',fail)
   wc.once('destroyed',()=>{if(view===contentsView&&enabled()){detach();send({page:'error',host:''})}})
   contentsView.setVisible(false)
   panel.contentView.addChildView(view)
   relayout()
   send({page:'loading',host:new URL(filesURL).hostname,...reset,remember:!!partition,
    reopen:true,persistenceError:fresh&&remember===true&&!partition})
   wc.loadURL(filesURL).catch(err=>{if(err.code!=='ERR_ABORTED')fail()})
  }
  const transmit=async()=>{
   if(!enabled()||running||clearing||offered||!file.read||details.manual||!view||state.page!=='files'||!state.canUpload)return
   const wc=view.webContents,seq=attempt
   const current=stamp=>enabled()&&stamp===attempt&&view?.webContents===wc&&file.valid()
   running=true
   send({transfer:'sending'})
   try{
    const body=await file.read()
    const result=await handoff({MessageChannelMain,contents:wc,current,attempt:seq,body,filename:details.filename})
    offered=result!=='missing'
    send({transfer:result})
   }catch{send({transfer:'invalid'})}
   finally{running=false}
  }
  const save=async()=>{
   if(!file.read||running||clearing)return
   running=true
   try{
    if(await saveCopy(details.filename,'gcode',file.read,panel))send({copy:'saved'})
   }catch{send({copy:'error'})}
   finally{running=false}
  }
  return new Promise((resolve,reject)=>{
   const trusted=e=>enabled()&&e.sender===local&&e.senderFrame===local.mainFrame&&e.senderFrame.url===panelURL
   const finish=(error,go)=>{
    if(closed)return
    closed=true;active=undefined
    ipcMain.removeHandler('ac:panel')
    ipcMain.removeListener('ac:layout',layout)
    parent.removeListener('closed',end)
    if(!parent.isDestroyed())parent.webContents.removeListener('render-process-gone',end)
    detach()
    if(!panel.isDestroyed())panel.destroy()
    if(error)reject(error)
    else resolve(go?{offered,go}:{offered})
   }
   const end=()=>finish()
   ipcMain.on('ac:layout',layout)
   ipcMain.handle('ac:panel',async(e,action,value)=>{
    if(!trusted(e))return
    if(action==='info')return {details,settings,state}
    if(action==='open')return load(value)
    if(action==='zoom'&&view&&[-1,0,1].includes(value)){
     manual=value?Math.max(40,Math.min(150,state.zoom+value*10))/100:0
     return relayout()
    }
    if(action==='next'&&!file.read&&!running&&!clearing)setImmediate(()=>finish(null,state.context))
    if(action==='usb'&&file.read&&!running&&!clearing&&!offered)setImmediate(()=>finish(null,'usb'))
    if(action==='forget')return clear()
    if(action==='send')return transmit()
    if(action==='save')return save()
    if(action==='close'&&!running&&!clearing)setImmediate(end)
   })
   parent.once('closed',end)
   parent.webContents.once('render-process-gone',end)
   local.once('render-process-gone',end)
   panel.on('close',e=>{
    if(running||clearing){e.preventDefault();return}
    detach()
   })
   panel.once('closed',end)
   panel.loadURL(panelURL).then(()=>{if(enabled()&&!hidden)panel.show()})
    .catch(()=>finish(Error('Das Anycubic-Fenster konnte nicht geöffnet werden.')))
  })
 }
 return {open,forget,get busy(){return !!active}}
}
module.exports={cloudPortal,privateSession}
