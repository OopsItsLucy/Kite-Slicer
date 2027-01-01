'use strict'
const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('kiteReview',{
  load:()=>ipcRenderer.invoke('review:load'),
  cancel:()=>ipcRenderer.invoke('review:cancel'),
  approve:data=>ipcRenderer.invoke('review:approve',data),
  onProgress:callback=>ipcRenderer.on('review:progress',(_,step)=>callback(step))
})
