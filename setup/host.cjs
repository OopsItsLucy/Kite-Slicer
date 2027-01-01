'use strict'
const {app, BrowserWindow, dialog, ipcMain, session} = require('electron')
const {pathToFileURL} = require('node:url')
const path = require('node:path')
const fs = require('node:fs')
const {plan,missing,install,mergeCovers} = require('../core/runtime-install.cjs')

async function ensureRuntime({home,hidden=false,updates,reportUpdates}){
  const base=path.join(__dirname,'..')
  const manifest=JSON.parse(fs.readFileSync(path.join(base,'runtime.json'),'utf8'))
  const data=process.env.SLICER_TEST_DIR ? home : process.platform==='win32'&&process.env.LOCALAPPDATA ?
    path.join(process.env.LOCALAPPDATA,'Kite Slicer') : home
  const layout=plan(manifest,path.join(data,'components'))
  let pending=await missing(layout)
  if(!pending.length)return {runtime:layout.root,covers:await mergeCovers(layout)}
  const lang=app.getLocale().startsWith('de')?'de':'en'
  const entry=pathToFileURL(path.join(__dirname,'index.html')).href
  const partition='kite-setup'
  const area=session.fromPartition(partition)
  area.setPermissionRequestHandler((_w,_name,answer)=>answer(false))
  area.setPermissionCheckHandler(()=>false)
  const win=new BrowserWindow({title:'Kite Slicer',width:794,height:640,minWidth:690,minHeight:605,
    backgroundColor:'#101318',icon:path.join(base,'assets','icon.png'),autoHideMenuBar:true,show:false,
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),partition,nodeIntegration:false,
      sandbox:true,contextIsolation:true,webSecurity:true,webviewTag:false,spellcheck:false}})
  win.setMenuBarVisibility(false)
  const wc=win.webContents
  wc.setWindowOpenHandler(()=>({action:'deny'}))
  wc.on('will-navigate',e=>e.preventDefault())
  const checkUpdates=!!updates&&!hidden&&require('../core/storage.cjs')
    .readJSON(path.join(home,'workspace.json'),{})?.config?.autoUpdates!==false
  if(checkUpdates)reportUpdates?.(value=>{if(!wc.isDestroyed())wc.send('setup:update-progress',value)})
  const info=()=>({lang,version:app.getVersion(),mac:process.platform==='darwin',checkUpdates,items:pending.map(({size})=>({size}))})
  let controller=null,closing=false,settled=false,updating=false,ok
  const result=new Promise(resolve=>{ok=resolve})
  function finish(data){
    if(settled)return
    settled=true
    ipcMain.removeHandler('setup:action')
    if(!win.isDestroyed())win.destroy()
    ok(data)
  }
  win.on('close',e=>{
    if(controller||updating){e.preventDefault();closing=true;controller?.abort();updates?.cancel()}
  })
  win.on('closed',()=>finish(null))
  wc.once('render-process-gone',()=>{controller?.abort();updates?.cancel();finish(null)})
  ipcMain.handle('setup:action',async(e,command)=>{
    if(e.sender!==wc||e.senderFrame!==wc.mainFrame||e.senderFrame.url!==entry)return null
    if(command==='info')return info()
    if(command==='cancel'){controller?.abort();updates?.cancel();return null}
    if(command==='exit'){win.close();return null}
    if(controller||updating||closing||settled)return null
    if(checkUpdates){
      if(command==='updateCheck')return updates.check('startup')
      if(command==='updateDownload'||command==='updateOpen'){
        updating=true
        try{
          if(command==='updateDownload')return await updates.fetchPackage()
          await updates.handoff()
          finish(null)
        }catch(error){
          return {state:'error',code:error.message==='integrity'?'integrity':'open'}
        }finally{
          updating=false
          if(closing)finish(null)
        }
        return null
      }
    }
    if(!['online','offline'].includes(command))return null
    controller=new AbortController()
    try{
      let offline
      if(command==='offline'){
        const {filePaths,canceled}=await dialog.showOpenDialog(win,{properties:['openDirectory']})
        if(canceled||!filePaths[0])return {...info(),error:'CANCEL'}
        offline=filePaths[0]
      }
      const paths=await install(layout,{offline,signal:controller.signal,notify:state=>{
        if(!wc.isDestroyed())wc.send('setup:progress',{phase:state.phase,total:state.total,completed:state.completed})
      }})
      finish(closing?null:paths)
    }catch(error){
      pending=await missing(layout)
      const code=['SOURCE','HASH','OFFLINE','ACCESS','SPACE','CANCEL','UNPACK','DETACH','MAC_BUNDLE',
        'INCOMPLETE','ARCHIVE','NETWORK'].includes(error.message)?error.message:
        error.code==='ENOSPC'?'SPACE':'ACCESS'
      return {...info(),error:code}
    }finally{
      controller=null
      if(closing)finish(null)
    }
  })
  if(!hidden)win.once('ready-to-show',()=>win.show())
  try{await win.loadURL(entry)}catch(e){finish(null);throw e}
  return result
}
module.exports={ensureRuntime}
