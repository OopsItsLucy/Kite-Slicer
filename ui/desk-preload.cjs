'use strict'
const {contextBridge,ipcRenderer}=require('electron')
if(process.isMainFrame){
 contextBridge.exposeInMainWorld('desk',{
  listen:fn=>ipcRenderer.on('desk:update',(_,value)=>fn(value)),
  photo:fn=>ipcRenderer.on('desk:image',(_,value)=>fn(value)),
  command:(op,id)=>ipcRenderer.send('desk:command',{op,id})
 })
}
