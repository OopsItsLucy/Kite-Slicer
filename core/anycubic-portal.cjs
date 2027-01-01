'use strict'
// A local Kite window hosts an isolated, memory-only manufacturer session.
// No renderer can choose a URL. An Account view is never proof of a job.
const path=require('node:path')
const {randomUUID}=require('node:crypto')
const {filesURL,portalPage,allowResource}=require('./anycubic-cloud.mjs')
const {prepareCloudFile,handoff}=require('./anycubic-file.cjs')
const panelURL='slicer://studio/ui/anycubic/index.html'
const preferences={sandbox:true,contextIsolation:true,nodeIntegration:false,nodeIntegrationInSubFrames:false,
 webSecurity:true,webviewTag:false,allowRunningInsecureContent:false,spellcheck:false,
 navigateOnDragDrop:false,devTools:false,disableDialogs:true,safeDialogs:true}
const preload=name=>path.join(__dirname,'..','ui','anycubic',name+'.cjs')
function privateSession(session){
 const memory=session.fromPartition('kite-anycubic-'+randomUUID(),{cache:false})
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
 let active,account
 const forget=async()=>{
  const state=account
  account=undefined
  if(!state)return
  await Promise.allSettled([state.clearStorageData(),state.clearCache(),state.clearAuthCache(),state.closeAllConnections()])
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
  let state={page:'intro',host:'',transfer:'idle',reopen:!!account}
  const enabled=()=>!closed&&!panel.isDestroyed()&&!parent.isDestroyed()&&!local.isDestroyed()
  const send=change=>{
   state={...state,...change}
   if(enabled())local.send('ac:state',state)
  }
  const relayout=()=>{
   if(!view||!enabled())return
   const [w,h]=panel.getContentSize()
   const left=w<1100?290:332
   view.setBounds({x:left,y:54,width:Math.max(1,w-left),height:Math.max(1,h-54)})
  }
  panel.on('resize',relayout)
  const detach=()=>{
   attempt++
   const current=view
   view=undefined
   if(!current)return
   if(!panel.isDestroyed())panel.contentView.removeChildView(current)
   if(!current.webContents.isDestroyed())current.webContents.close({waitForBeforeUnload:false})
  }
  const clear=async()=>{
   if(clearing||running)return
   clearing=true
   detach()
   send({page:'clearing',host:''})
   try{await forget()}finally{
    clearing=false
    send({page:'intro',host:'',reopen:false,transfer:offered?state.transfer:'idle'})
   }
  }
  const load=()=>{
   if(!enabled()||clearing||running)return
   detach()
   const contentsView=view=new WebContentsView({webPreferences:{...preferences,backgroundThrottling:!hidden,preload:preload('handoff'),
     session:(account??=makeSession(session))}})
   const wc=view.webContents
   protect(wc,true)
   const same=()=>enabled()&&view===contentsView&&!wc.isDestroyed()
   const fail=()=>{
    if(!same())return
    detach()
    send({page:'error',host:''})
   }
   const display=()=>{
    if(!same())return
    const page=portalPage(wc.getURL())
    if(!page)return fail()
    send({page,host:new URL(wc.getURL()).hostname})
    contentsView.setVisible(true)
   }
   wc.on('did-start-navigation',(_e,url,_inside,isMain)=>{
    if(!isMain||!same())return
    attempt++
    send({page:'loading',host:portalPage(url)?new URL(url).hostname:''})
   })
   wc.on('did-navigate',(_e,_url,status)=>{if(status>=400)fail();else display()})
   wc.on('did-navigate-in-page',(_e,_url,isMain)=>{if(isMain)display()})
   wc.on('did-fail-load',(_e,code,_desc,_url,isMain)=>{if(isMain&&code!==-3)fail()})
   wc.once('render-process-gone',fail)
   wc.once('destroyed',()=>{if(view===contentsView&&enabled()){detach();send({page:'error',host:''})}})
   contentsView.setVisible(false)
   panel.contentView.addChildView(view)
   relayout()
   send({page:'loading',host:new URL(filesURL).hostname})
   wc.loadURL(filesURL).catch(err=>{if(err.code!=='ERR_ABORTED')fail()})
  }
  const transmit=async()=>{
   if(!enabled()||running||clearing||offered||!file.read||details.manual||!view||state.page!=='files')return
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
   const finish=error=>{
    if(closed)return
    closed=true;active=undefined
    ipcMain.removeHandler('ac:panel')
    parent.removeListener('closed',end)
    if(!parent.isDestroyed())parent.webContents.removeListener('render-process-gone',end)
    detach()
    if(!panel.isDestroyed())panel.destroy()
    if(error)reject(error)
    else resolve({offered})
   }
   const end=()=>finish()
   ipcMain.handle('ac:panel',async(e,action)=>{
    if(!trusted(e))return
    if(action==='info')return {details,settings,state}
    if(action==='open')return load()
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
