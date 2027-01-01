'use strict'
// Run with the Electron version pinned in package.json. Only the local vector
// mark is decoded. Nothing is sent to a network, or written to user settings.
const {app,BrowserWindow,session}=require('electron')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const root=path.resolve(__dirname,'..')
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'kite-icon-'))
app.setPath('userData',temp)
app.disableHardwareAcceleration()
async function draw(svg){
  const exports={}
  const img=new Image()
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.replace('width="64" height="64"','width="1024" height="1024"'))
  await img.decode()
  for(let n of [16,24,32,48,64,96,128,256,512,1024]){
   const canvas=document.createElement('canvas')
   canvas.width=n;canvas.height=n
   const c=canvas.getContext('2d')
   const s=n/1024,margin=n>=512?64:12
   c.scale(s,s);c.imageSmoothingQuality='high'
   let g=c.createLinearGradient(206,0,758,920)
   g.addColorStop(0,'#2d3843');g.addColorStop(.8,'#121a24');g.addColorStop(1,'#111922')
   c.fillStyle=g;c.beginPath();c.roundRect(margin,margin,1024-2*margin,1024-2*margin,216)
   if(n>=512){c.shadowColor='#080c1444';c.shadowBlur=30*s;c.shadowOffsetY=24*s}
   c.fill();c.shadowColor='transparent'
   c.lineWidth=7;c.strokeStyle='#ffffff25';c.stroke()
   const inset=n>=512?112:n<=24?18:68
   c.shadowColor='#08132284';c.shadowBlur=20*s;c.shadowOffsetY=8*s
   c.drawImage(img,inset,inset,1024-inset*2,1024-inset*2)
   exports[n]=canvas.toDataURL('image/png').split(',')[1]
  }
  return exports
}

function save(icons){
 function png(n){return Buffer.from(icons[n],'base64')}
 fs.writeFileSync(path.join(root,'assets/icon.png'),png(256))
 const sizes=[16,24,32,48,64,96,128,256]
 let head=Buffer.alloc(6+16*sizes.length)
 head.writeUInt16LE(1,2);head.writeUInt16LE(sizes.length,4)
 let parts=[head],start=head.length
 for(let [i,n] of sizes.entries()){
  let data=png(n),index=6+16*i
  head[index]=head[index+1]=n&255;head.writeUInt16LE(1,index+4);head.writeUInt16LE(32,index+6)
  head.writeUInt32LE(data.length,index+8);head.writeUInt32LE(start,index+12);start+=data.length
  parts.push(data)
 }
 fs.writeFileSync(path.join(root,'assets/icon.ico'),Buffer.concat(parts))
 let total=8,iconsMac=[]
 for(let [k,n] of Object.entries({icp4:16,icp5:32,icp6:64,ic07:128,ic08:256,ic09:512,ic10:1024,ic11:32,ic12:64,ic13:256,ic14:512})){
  let data=png(n),tag=Buffer.alloc(8)
  tag.write(k);tag.writeUInt32BE(data.length+8,4)
  iconsMac.push(tag,data);total+=data.length+8
 }
 let magic=Buffer.alloc(8)
 magic.write('icns');magic.writeUInt32BE(total,4)
 fs.writeFileSync(path.join(root,'assets/icon.icns'),Buffer.concat([magic,...iconsMac]))
 console.log('icon bytes',start,total)
}

app.whenReady().then(async()=>{
 session.defaultSession.webRequest.onBeforeRequest({urls:['https://*/*','http://*/*']},(_,cb)=>cb({cancel:true}))
 const win=new BrowserWindow({width:64,height:64,show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}})
 try{
  await win.loadURL('about:blank')
  const svg=fs.readFileSync(path.join(root,'assets/mark.svg'),'utf8')
  const icons=await win.webContents.executeJavaScript('('+draw.toString()+')('+JSON.stringify(svg)+')')
  save(icons)
 }finally{win.destroy()}
}).then(()=>app.quit(),e=>{console.error(e.message);app.exit(1)})
app.on('quit',()=>{
 try{fs.rmSync(temp,{force:true,recursive:true})}catch{}
})
