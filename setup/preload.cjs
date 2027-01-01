'use strict'
const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('installer',{
  run:command=>ipcRenderer.invoke('setup:action',command),
  onProgress:listener=>ipcRenderer.on('setup:progress',(_e,value)=>listener(value))
})
