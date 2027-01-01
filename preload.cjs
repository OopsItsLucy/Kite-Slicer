'use strict'
const {contextBridge,ipcRenderer}=require('electron')
if(process.isMainFrame){
 const api={platform:process.platform}
 for(const name of ['deskOpen','deskFrame','deskNotice','deskClose','deskTheme'])api[name]=data=>ipcRenderer.invoke('desktop:'+name,data)
 for(const name of ['reelList','reelStart','reelAdd','reelStop','reelFrame','reelDelete','reelZip'])api[name]=data=>ipcRenderer.invoke('desktop:'+name,data)
 api.library=payload=>ipcRenderer.invoke('desktop:library',payload)
 api.study=job=>ipcRenderer.invoke('desktop:study',job)
 api.estimate=job=>ipcRenderer.invoke('desktop:estimate',job)
 for(const name of ['media','plateCode','releasePlates','archivePlates'])api[name]=data=>ipcRenderer.invoke('desktop:'+name,data)
 api.packet=data=>ipcRenderer.invoke('desktop:packet',data)
 for(const name of ['boot','meta','slice','cancel','export3MF','chooseFiles','saveFile','saveCode','saveState','checkpoint','recover','enqueue','dequeue','openQueue','hub','setDevice','unlink','history','deviceFiles','action','upload','close','openRecent','forgetRecent','snapshot']){
  api[name]=data=>ipcRenderer.invoke('desktop:'+name,data)
 }
 for(const evt of ['media','progress','printer','opening','closing','command','desk']){
  api['on'+evt[0].toUpperCase()+evt.slice(1)]=handler=>{
   const run=(_,value)=>handler(value)
   ipcRenderer.on('desktop:'+evt,run)
   return ()=>ipcRenderer.removeListener('desktop:'+evt,run)
  }
 }
 contextBridge.exposeInMainWorld('slicer',Object.freeze(api))
}
