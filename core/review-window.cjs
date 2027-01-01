'use strict'
// A local, modal window with a dedicated preload is the only confirmation
// surface for printer actions. The project renderer cannot approve a job.
const path = require('node:path')
const {BrowserWindow,ipcMain,screen} = require('electron')
let active=null
const address='slicer://studio/ui/review/index.html'
function senderOK(evt,panel) {
  return active===panel && !panel.isDestroyed() && evt.sender===panel.webContents &&
    evt.senderFrame===panel.webContents.mainFrame && evt.senderFrame.url===address
}
function review(main,model,handle,{hidden=false,refresh}={}) {
  if (active) {if(!hidden)active.focus();throw Error('Bitte zuerst die offene Druckerabfrage abschließen.')}
  const area=screen.getDisplayMatching(main.getBounds()).workArea
  const prompt=model.kind==='confirm'
  const width=Math.min(prompt?524:642,area.width-22)
  const n=model.tools?.length||0
  const lines=!!model.feed||model.warnings?.length>0
  const content=prompt?Math.min(658,305+String(model.detail).split('\n').length*24):
    (model.kind==='print'?728:580)+Math.max(n-1,0)*45+(lines?80:0)
  const height=Math.min(content,area.height-38,Math.max(620,main.getBounds().height-24))
  const options={parent:main,modal:true,show:false,width,height,title:'Kite Slicer',
    backgroundColor:model.theme==='light'?'#ffffff':'#171b22',frame:false,
    minimizable:false,maximizable:false,fullscreenable:false,resizable:false,autoHideMenuBar:true,
    webPreferences:{preload:path.join(__dirname,'..','ui','review','bridge.cjs'),sandbox:true,
      contextIsolation:true,nodeIntegration:false,webSecurity:true,webviewTag:false,spellcheck:false}}
  const panel=active=new BrowserWindow(options)
  const wc=panel.webContents
  wc.setWindowOpenHandler(()=>({action:'deny'}))
  wc.on('will-navigate',e=>e.preventDefault())
  wc.on('will-attach-webview',e=>e.preventDefault())
  return new Promise((resolve,reject)=>{
    let settled=false,running=false,cancelled=false,dispatched=false
    const finish=(value,error)=>{
      if(settled)return
      settled=true
      ipcMain.removeHandler('review:load')
      ipcMain.removeHandler('review:refresh')
      ipcMain.removeHandler('review:approve')
      ipcMain.removeHandler('review:cancel')
      active=null
      main.removeListener('closed',shutdown)
      if(!main.isDestroyed())main.webContents.removeListener('render-process-gone',shutdown)
      if(!panel.isDestroyed())panel.destroy()
      if(!hidden && !main.isDestroyed())main.focus()
      if(error)reject(error)
      else resolve(value)
    }
    const shutdown=()=>{cancelled=true;finish(null)}
    const cancel=()=>{
      if(dispatched)return false
      cancelled=true
      if(!running)finish(null)
      return true
    }
    const progress=phase=>{
      if(cancelled || settled)throw Error('Abgebrochen')
      if(phase==='starting')dispatched=true
      if(!wc.isDestroyed())wc.send('review:progress',phase)
    }
    const assertOpen=()=>{
      if(cancelled||settled||panel.isDestroyed()||main.isDestroyed()||wc.getURL()!==address)throw Error('Abgebrochen')
    }
    main.once('closed',shutdown)
    main.webContents.once('render-process-gone',shutdown)
    panel.on('close',e=>{if(!settled){e.preventDefault();cancel()}})
    panel.once('closed',shutdown)
    wc.once('render-process-gone',shutdown)
    ipcMain.handle('review:load',evt=>{if(senderOK(evt,panel))return model})
    ipcMain.handle('review:refresh',(evt,id)=>{
      if(!senderOK(evt,panel)||running||settled||cancelled||prompt||!refresh)return
      const next=refresh(id)
      model.targets=model.targets.map(t=>t.id===id?next:t)
      return next
    })
    ipcMain.handle('review:cancel',evt=>senderOK(evt,panel)&&cancel())
    ipcMain.handle('review:approve',async(evt,input)=>{
      if(!senderOK(evt,panel)||running||settled||cancelled)return
      running=true
      try {
        const result=await handle(input,{assertOpen,progress})
        finish(result)
      } catch(error) {
        if(cancelled)finish(null)
        else finish(null,error)
      }
    })
    panel.loadURL(address).then(()=>{if(!settled&&!hidden)panel.show()}).catch(error=>finish(null,error))
  })
}
module.exports={review,busy:()=>!!active}
