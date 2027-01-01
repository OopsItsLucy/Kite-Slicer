'use strict'
const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('installer',{
  run:command=>ipcRenderer.invoke('setup:action',command),
  onUpdate:listener=>ipcRenderer.on('setup:update-progress',(_e,value)=>listener(value)),
  onProgress:listener=>ipcRenderer.on('setup:progress',(_e,value)=>listener(value))
})
