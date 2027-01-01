'use strict'
const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('kiteReview',{
  load:()=>ipcRenderer.invoke('review:load'),
  refresh:id=>ipcRenderer.invoke('review:refresh',id),
  cancel:()=>ipcRenderer.invoke('review:cancel'),
  approve:data=>ipcRenderer.invoke('review:approve',data),
  onProgress:callback=>ipcRenderer.on('review:progress',(_,step)=>callback(step))
})
