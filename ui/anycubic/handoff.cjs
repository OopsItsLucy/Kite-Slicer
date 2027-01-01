'use strict'
// Isolated world only. No contextBridge, exposed globals, credential access,
// requests, navigation or print commands. A single port carries a single
// explicitly approved .gcode file. Web content cannot create that port.
const {ipcRenderer}=require('electron')
if(process.isMainFrame){
 const atFiles=()=>location.origin==='https://cloud-universe.anycubic.com'&&/^\/file\/?$/.test(location.pathname)
 function target(){
  const allowed=['.gcode','text/x-gcode','application/x-gcode','application/octet-stream','*/*']
  const inputs=Array.from(document.querySelectorAll('input[type="file"]')).filter(el=>{
   const accept=String(el.accept||'').trim().toLowerCase()
   return el.isConnected&&!el.matches(':disabled')&&!el.webkitdirectory&&!el.files?.length&&
    (!accept||accept.split(',').some(t=>allowed.includes(t.trim())))
  })
  const exact=inputs.filter(el=>/\.gcode\b|x-gcode/i.test(el.accept))
  return exact.length===1?exact[0]:inputs.length===1?inputs[0]:null
 }
 ipcRenderer.on('kite-ac-file',(evt,meta)=>{
  const port=evt.ports?.[0]
  if(!port)return
  let done=false,received=0,input
  const parts=[]
  const end=state=>{
   if(done)return
   done=true;parts.length=0
   clearTimeout(timer)
   port.postMessage(state)
   port.close()
  }
  const timer=setTimeout(()=>end('missing'),90000)
  try {
   if(!atFiles()||!meta||!/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{1,78}\.gcode$/.test(meta.filename)||
      !Number.isInteger(meta.bytes)||meta.bytes<1||meta.bytes>96*1024*1024)return end('missing')
   input=target()
   if(!input)return end('missing')
   port.onmessage=({data})=>{
    if(done)return
    try {
     if(!atFiles()||!input.isConnected||!(data instanceof Uint8Array)||!data.byteLength||
         data.byteLength>512*1024||data.byteLength+received>meta.bytes)return end('missing')
     parts.push(data)
     received+=data.byteLength
     if(received<meta.bytes)return port.postMessage('next')
     if(input!==target())return end('missing')
     const file=new File(parts,meta.filename,{type:'application/octet-stream'})
     const transfer=new DataTransfer()
     transfer.items.add(file)
     input.files=transfer.files
     if(!atFiles()||input.files.length!==1||input.files[0].size!==meta.bytes)return end('missing')
     // The vendor chooses whether to upload now or wait for its own
     // confirmation. Do not equate dispatching change with success.
     input.dispatchEvent(new Event('input',{bubbles:true,composed:true}))
     input.dispatchEvent(new Event('change',{bubbles:true}))
     end('offered')
    } catch {end('missing')}
   }
   port.start()
   port.postMessage('next')
  }catch{end('missing')}
 })
}
