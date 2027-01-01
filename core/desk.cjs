'use strict'
// A secondary, read-only view. Its isolated preload has no general IPC,
// file access, secrets, hardware commands, print files or settings writer.
const {BrowserWindow,ipcMain,screen}=require('electron')
const path=require('node:path')
const {signals}=require('./signals.mjs')
const style=v=>['dark','light','night'].includes(v)?v:'dark'
const present=win=>win&&!win.isDestroyed()
const numeric=value=>value!=null&&isFinite(+value)?+value:null
const snapshot=({id,name,enabled,status:s={},cameraPath,type})=>({
 id,name,enabled,storage:type==='storage',camera:!!cameraPath,online:!!s.online,phase:s.phase||'',active:!!(s.active&&s.online),state:s.state,
 attention:!!(s.attention||s.error>0),percent:numeric(s.percent),nozzle:numeric(s.nozzle),bed:numeric(s.bed),
 left:numeric(s.left),forecast:s.forecast,layer:numeric(s.layer),layers:numeric(s.layers),slot:numeric(s.slot)
})
class Desk{
 constructor({home,origin,devices,post,hidden,restoreThrottle}){
  this.main=home;this.origin=origin;this.devices=devices;this.post=post
  this.hidden=hidden;this.restoreThrottle=restoreThrottle
  this.theme='dark'
  this.url=origin+'/ui/desk.html'
  this.frameAt=0
  home.on('closed',()=>this.close())
  ipcMain.on('desk:command',(event,message)=>{
   if(!present(this.win)||event.sender!==this.win.webContents||event.senderFrame!==event.sender.mainFrame||event.senderFrame.url!==this.url)return
   this.action(message)
  })
 }
 close(){
  clearTimeout(this.timeout);clearInterval(this.pulse)
  this.mirror('')
  const w=this.win
  this.win=null;this.notice=null
  if(present(w))w.destroy()
 }
 mirror(id){
  if(this.camera===id)return
  this.camera=id
  this.frameAt=0
  if(!present(this.main))return
  this.restoreThrottle(!!id)
  this.post('desk',{op:'camera',id})
 }
 setFrame({id,image}){
  if(!present(this.win)||!this.loaded||!this.camera||id!==this.camera)return false
  if(!image){this.win.webContents.send('desk:image',null);return true}
  if(!(image instanceof Uint8Array)||image.byteLength>1024*1024||image[0]!==255||image[1]!==216||Date.now()-this.frameAt<500)return false
  this.frameAt=Date.now()
  this.win.webContents.send('desk:image',{id,image})
  return true
 }
 async open({id,theme,camera=false},notice){
  const devices=this.devices()
  const current=devices.find(d=>d.id===id)
  if(!notice&&!current)throw Error('Bitte zuerst einen Drucker verbinden.')
  this.theme=style(theme)
  if(!present(this.win)||this.mini!==!!notice){
   this.close()
   const mini=this.mini=!!notice
   const display=screen.getDisplayMatching(this.main.getBounds()).workArea
   const width=mini?354:396,height=mini?104:camera?440:225
   const inset=mini?22:48
   const win=this.win=new BrowserWindow({title:mini?'Kite Slicer · Hinweis':'Kite Slicer · Druckmonitor',show:false,
    frame:false,skipTaskbar:true,resizable:!mini,minimizable:false,maximizable:false,fullscreenable:false,
    alwaysOnTop:true,hasShadow:true,autoHideMenuBar:true,backgroundColor:'#171b22',
    width,height,minWidth:mini?354:320,minHeight:mini?104:207,maxWidth:900,maxHeight:940,
    x:display.x+display.width-width-inset,y:display.y+display.height-height-inset,
    webPreferences:{preload:path.join(__dirname,'..','ui','desk-preload.cjs'),sandbox:true,contextIsolation:true,
     webSecurity:true,nodeIntegration:false,webviewTag:false,allowRunningInsecureContent:false,spellcheck:false}})
   this.loaded=false
   win.setMenuBarVisibility(false)
   win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
   win.webContents.on('will-navigate',e=>e.preventDefault())
   win.webContents.on('render-process-gone',()=>{if(this.win===win)this.close()})
   win.on('closed',()=>{if(this.win===win){this.win=null;this.close()}})
   this.id=id;this.notice=notice
   this.top=true
   try{await win.loadURL(this.url)}
   catch(e){if(this.win!==win)return false;this.close();throw e}
   if(this.win!==win||!present(win))return false
   this.loaded=true
   this.pulse=setInterval(()=>this.sync(),1500)
  }else{
   this.id=id;this.notice=notice
  }
  this.mirror(!notice&&camera&&current?.cameraPath?id:'')
  this.sync()
  if(!this.hidden&&this.loaded)this.win.showInactive()
  return true
 }
 async showNotice({id,kind,theme,anonymous=false}){
  if(!Object.hasOwn(signals,kind)||!present(this.main))return false
  if(kind!=='test'&&this.main.isFocused()&&!this.main.isMinimized())return false
  const d=this.devices().find(d=>d.id===id)
  if(!d&&kind!=='test')return false
  const item={id,kind,name:anonymous?'Kite Slicer':d?.name||'Kite Slicer'}
  if(present(this.win)&&!this.mini){
   this.notice=item;this.sync()
  }else await this.open({id,theme},item)
  clearTimeout(this.timeout)
  this.timeout=setTimeout(()=>{if(this.mini)this.close();else{this.notice=null;this.sync()}},11500)
  return true
 }
 setTheme(value){this.theme=style(value);this.sync()}
 sync(){
  if(!present(this.win)||!this.loaded)return
  const devices=this.mini?[]:this.devices().map(snapshot)
  if(!this.mini&&!devices.some(d=>d.id===this.id)){this.close();return}
  if(this.camera&&!devices.some(d=>d.id===this.camera&&d.camera))this.mirror('')
  this.win.webContents.send('desk:update',{theme:this.theme,id:this.id,mini:this.mini,top:this.top,camera:this.camera,notice:this.notice,devices})
 }
 resizeCamera(on){
  if(!present(this.win)||this.mini)return
  const rect=this.win.getBounds(),area=screen.getDisplayMatching(rect).workArea
  const height=Math.min(area.height,210+(on?Math.round(rect.width*.565):0))
  const y=Math.max(area.y,Math.min(area.y+area.height-height,rect.y+rect.height-height))
  this.win.setBounds({...rect,height,y})
 }
 action({op,id}={}){
  if(op==='close'){this.close();return}
  if(op==='open'){
   if(!present(this.main))return
   if(this.main.isMinimized())this.main.restore()
   if(!this.hidden){this.main.show();this.main.focus()}
   this.post('desk',{op:'show',id:this.mini?this.notice?.id:this.id})
   if(this.mini)this.close()
   return
  }
  if(op==='ready'){this.sync();return}
  if(this.mini)return
  if(op==='top'){this.top=!this.top;this.win.setAlwaysOnTop(this.top)}
  if(op==='select'&&this.devices().some(d=>d.id===id)){
   this.id=id
   if(this.camera){this.mirror('');this.resizeCamera(false)}
  }
  if(op==='camera'){
   const d=this.devices().find(x=>x.id===this.id)
   if(this.camera)this.mirror('')
   else if(d?.cameraPath&&d.enabled)this.mirror(this.id)
   this.resizeCamera(!!this.camera)
  }
  this.sync()
 }
}
module.exports={Desk,snapshot}
