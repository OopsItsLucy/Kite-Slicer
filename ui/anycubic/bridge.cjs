'use strict'
const {contextBridge,ipcRenderer}=require('electron')
// This preload belongs to the local Kite sidebar only.
if(process.isMainFrame)contextBridge.exposeInMainWorld('kiteCloud',Object.freeze({
 info:()=>ipcRenderer.invoke('ac:panel','info'),
 open:remember=>ipcRenderer.invoke('ac:panel','open',remember===true),
 zoom:direction=>ipcRenderer.invoke('ac:panel','zoom',direction),
 next:()=>ipcRenderer.invoke('ac:panel','next'),
 usb:()=>ipcRenderer.invoke('ac:panel','usb'),
 send:()=>ipcRenderer.invoke('ac:panel','send'),
 save:()=>ipcRenderer.invoke('ac:panel','save'),
 forget:()=>ipcRenderer.invoke('ac:panel','forget'),
 close:()=>ipcRenderer.invoke('ac:panel','close'),
 onState:fn=>ipcRenderer.on('ac:state',(_,state)=>fn(state))
}))
