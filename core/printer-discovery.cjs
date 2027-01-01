'use strict'
// Short, local-only printer discovery. No IP range probes, port sweeps,
// arbitrary LOCATION URLs, DNS lookups, printer commands or saved credentials.
const os=require('node:os')
const dgram=require('node:dgram')
const {isIPv4}=require('node:net')
const {limitedBytes}=require('./device-files.cjs')
const {kobraModel}=require('./kobra-transport.cjs')
const {startSupported}=require('./print-capability.mjs')
const bambuService='urn:bambulab-com:device:3dprinter:1'
const ssdpGroup='239.255.255.250'
const mdnsGroup='224.0.0.251'
const services=['_services._dns-sd._udp.local','_moonraker._tcp.local','_octoprint._tcp.local','_prusalink._tcp.local','_http._tcp.local']
// These identifiers may identify a USB profile if a local service
// explicitly reports them. They never enable Kobra LAN login or printing.
const usbKobras=new Map([['20021','Pro'],['20022','Plus'],['20023','Max']])
const bambuModels=new Map(Object.entries({
 'BL-P001':'X1 Carbon','3DPRINTER-X1-CARBON':'X1 Carbon','BL-P002':'X1','3DPRINTER-X1':'X1',
 C13:'X1E',C11:'P1P',C12:'P1S',N1:'A1 mini',N2S:'A1',N7:'P2S',N6:'X2D',O1D:'H2D'
}))
const safe=(v,n=72)=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,n):''
const privateIP=ip=>typeof ip==='string'&&isIPv4(ip)&&/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(ip)
const ipNumber=ip=>ip.split('.').reduce((n,b)=>256*n+Number(b),0)>>>0
const address=n=>[24,16,8,0].map(k=>(n>>>k)&255).join('.')
function localNetworks(interfaces){
 const nets=[]
 for(const item of Object.values(interfaces).flat()){
  if(item?.internal||!privateIP(item?.address)||!isIPv4(item.netmask||''))continue
  const mask=ipNumber(item.netmask),a=ipNumber(item.address)
  if(mask<0xff000000||mask>0xfffffffc||(((~mask)>>>0)&(-mask))!==0)continue
  const net=(a&mask)>>>0,top=(net|~mask)>>>0
  if(!nets.some(n=>n.ip===item.address))nets.push({ip:item.address,net,top,broadcast:address(top)})
  if(nets.length>=8)break
 }
 return nets
}
function onLink(nets,ip){
 if(!privateIP(ip)||nets.some(n=>n.ip===ip))return false
 const value=ipNumber(ip)
 return nets.some(n=>value>n.net&&value<n.top)
}
function mdnsQuery(name){
 if(!services.includes(name))throw Error('Unknown printer service')
 return Buffer.concat([Buffer.from([0,0,0,0,0,1,0,0,0,0,0,0]),
  ...name.split('.').map(label=>Buffer.from(String.fromCharCode(label.length)+label,'ascii')),
  Buffer.from([0,0,12,0,1])])
}
// Resolve compressed DNS labels only within a single bounded reply. Neither
// a remote SRV hostname nor a TXT URL is ever used to open a connection.
function labelAt(packet,start,limit=packet.length){
 let p=start,stop=limit,end=0,n=0,jumps=0
 const labels=[]
 while(p<stop){
  const count=packet[p++]
  if(!count)return {value:labels.join('.'),end:end||p}
  if((count&192)===192){
   if(p>=stop||++jumps>12)break
   const dest=((count&63)<<8)|packet[p++]
   if(dest<12||dest>=p-2)break
   end||=p;p=dest;stop=packet.length;continue
  }
  if(count>63||p+count>stop||(n+=count+1)>255)break
  labels.push(packet.toString('utf8',p,p+count));p+=count
 }
 throw Error('Invalid service label')
}
function mdnsRows(packet,ip){
 if(packet.length<12||packet.length>9000||(packet[2]&0xf8)!==128||(packet[3]&15))return []
 const at=p=>packet.readUInt16BE(p)
 const answers=at(6)+at(8)+at(10)
 if(at(4)>24||answers>96)return []
 let p=12
 for(let i=0;i<at(4);i++)p=labelAt(packet,p).end+4
 const found=new Map(),ports=new Map()
 for(let n=0;n<answers;n++){
  const name=labelAt(packet,p)
  p=name.end
  const type=at(p),cls=at(p+2)&32767,ttl=packet.readUInt32BE(p+4),length=at(p+8)
  const data=p+10,end=data+length
  if(end>packet.length)return []
  p=end
  if(cls!==1||!ttl)continue
  const service=name.value.toLowerCase()
  if(type===33&&length>=7){
   const port=at(data+4)
   if(port)ports.set(service,port)
  }
  if(type!==12||!services.includes(service))continue
  const target=labelAt(packet,data,end)
  if(target.end!==end)continue
  const instance=target.value.toLowerCase()
  if(!instance.endsWith('.local'))continue
  let kind,port=80
  if(/(?:^|[_. -])(?:creality|cxswbox)/i.test(instance))kind='creality'
  else if(service==='_moonraker._tcp.local'){kind='moonraker';port=7125}
  else if(service==='_octoprint._tcp.local'||service==='_http._tcp.local'&&/^octoprint(?:[_. -]|$)/i.test(instance))kind='octoprint'
  else if(service==='_prusalink._tcp.local'||service==='_http._tcp.local'&&/^prusalink(?:[_. -]|$)/i.test(instance))kind='prusalink'
  if(!kind)continue
  found.set(instance,{type:kind,ip,port,name:safe(target.value.split('._')[0])})
 }
 return [...found].map(([key,row])=>({...row,port:row.type==='creality'?80:ports.get(key)||row.port}))
}
function search(target,port){
 return Buffer.from('M-SEARCH * HTTP/1.1\r\nHOST: '+ssdpGroup+':'+port+'\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: '+target+'\r\n\r\n','ascii')
}
function ssdpRows(bytes,ip,port,channel){
 if(!bytes.length)return channel==='anycubic'&&port===1900?[{type:'anycubic',ip,port:18910}]:[]
 const [line,...lines]=bytes.toString('utf8').split(/\r?\n/)
 if(!/^HTTP\/1\.[01] 200(?: |$)/i.test(line)||lines.length>90)return []
 const headers=new Map()
 for(const entry of lines){
  if(!entry)break
  const i=entry.indexOf(':')
  if(i<1||entry.length>1600)continue
  const name=entry.slice(0,i).trim().toLowerCase()
  if(headers.has(name))return []
  headers.set(name,entry.slice(i+1).trim())
 }
 const get=key=>headers.get(key)||''
 const st=get('st').toLowerCase()
 const location=get('location').replace(/\/$/,'')
 if(channel==='anycubic'){
  if(!st.startsWith('ac:3dprinter')&&location!=='http://'+ip+':18910/info')return []
  return [{type:'anycubic',ip,port:18910}]
 }
 if(st!==bambuService||location&&location!==ip&&location!=='http://'+ip)return []
 const code=get('devmodel.bambu.com').toUpperCase()
 const model=bambuModels.get(code)
 const raw=get('usn').replace(/^uuid:/i,'').split('::')[0]
 const serial=/^[A-Z0-9]{8,32}$/i.test(raw)?raw.toUpperCase():''
 if(!serial&&!model)return []
 return [{type:'bambu',ip,serial,port:8883,model:model?'Bambu Lab '+model:'',name:safe(get('devname.bambu.com'))}]
}
function parseReply(channel,bytes,remote,nets){
 if(!Buffer.isBuffer(bytes)||bytes.length>9000||!onLink(nets,remote?.address))return []
 const ip=remote.address
 try{
  if(channel==='mdns')return remote.port===5353?mdnsRows(bytes,ip):[]
  if(channel==='elegoo'){
   const data=JSON.parse(bytes.toString('utf8'))?.Data
   if(!data||typeof data.MachineName!=='string'||!/^(?:ELEGOO[ _-]*)?Centauri[ _-]*Carbon$/i.test(data.MachineName.trim())||
      data.MainboardIP&&data.MainboardIP!==ip)return []
   return [{type:'elegoo',ip,port:80,name:safe(data.Name),model:require('./elegoo-lan-profile.mjs').carbonModel}]
  }
  if(channel==='bambu'||channel==='anycubic')return ssdpRows(bytes,ip,remote.port,channel)
 }catch{}
 return []
}
// Read the public identity document only when an on-link printer responded
// to its discovery protocol. Routes are constants, never supplied by a peer.
async function describe(row,request,signal){
 if(row.type!=='creality'&&row.type!=='anycubic')return row
 const kobra=row.type==='anycubic'
 try{
  const url='http://'+row.ip+(kobra?':18910':'')+'/info'
  const response=await request(url,{credentials:'omit',cache:'no-store',redirect:'error',
   signal:AbortSignal.any([signal,AbortSignal.timeout(1400)])})
  if(!response.ok||!response.body){
   await response.body?.cancel()
   throw Error('unavailable')
  }
  const doc=JSON.parse((await limitedBytes(response,48*1024)).toString('utf8'))
  if(!doc||typeof doc!=='object'||Array.isArray(doc)||doc.ip&&doc.ip!==row.ip)return
  if(kobra){
   if(doc.deviceType&&String(doc.deviceType).toLowerCase()!=='fdm')return
   if(!['number','string'].includes(typeof doc.modelId))return
   const usb=usbKobras.get(String(doc.modelId))
   if(usb)return {type:'storage',ip:row.ip,model:'Anycubic Kobra 2 '+usb}
   const model=kobraModel(doc.modelId)
   if(!model)return
   return {...row,model,name:safe(doc.name)||safe(doc.deviceName),lanNeeded:doc.ctrlType!=='lan'}
  }
  const model=safe(doc.model)
  if(!model||!startSupported('creality',model))return /creality/i.test(row.name)?{...row,name:safe(doc.name)||row.name}:undefined
  return {...row,model,name:safe(doc.name)||row.name}
 }catch{
  // Some Creality firmware advertises a name but omits /info.
  if(!kobra&&/creality/i.test(row.name))return row
 }
}
function packets(net){
 return [
  ['mdns',mdnsGroup,5353,services.map(mdnsQuery)],
  ['anycubic',ssdpGroup,1900,[search('ac:3dprinter:',1900)]],
  ['bambu',ssdpGroup,2021,[search(bambuService,2021)]],
  ['elegoo',net.broadcast,3000,[Buffer.from('M99999','ascii')]]
 ]
}
async function discover({interfaces=os.networkInterfaces,createSocket=()=>dgram.createSocket('udp4'),
 request=fetch,duration=2800,signal=new AbortController().signal}={}){
 const nets=localNetworks(interfaces())
 if(signal.aborted)return {printers:[],state:'cancelled'}
 if(!nets.length)return {printers:[],state:'offline'}
 const work=new Map(),sockets=[],timers=[]
 let listening=0,stopped=false,received=0
 const active=new AbortController()
 const abort=()=>active.abort()
 signal.addEventListener('abort',abort,{once:true})
 try{
  for(const net of nets)for(const [channel,group,port,messages] of packets(net)){
   try{
    const socket=createSocket()
    sockets.push(socket)
    socket.on('error',()=>{})
    socket.on('message',(bytes,remote)=>{
     if(stopped||active.signal.aborted||++received>512||work.size>=32||!onLink([net],remote?.address))return
     for(const row of parseReply(channel,bytes,remote,nets)){
      const key=row.type+'|'+row.ip
      if(work.has(key)||work.size>=32)continue
      work.set(key,describe(row,request,active.signal))
     }
    })
    socket.bind(0,net.ip,()=>{
     if(stopped||active.signal.aborted)return
     try{
      if(channel==='elegoo')socket.setBroadcast(true)
      else{
       socket.setMulticastInterface(net.ip)
       socket.setMulticastTTL(1)
       socket.setMulticastLoopback(false)
      }
      listening++
      const send=()=>{
       if(stopped||active.signal.aborted)return
       for(const msg of messages){
        try{socket.send(msg,port,group,()=>{})}catch{}
       }
      }
      send()
      timers.push(setTimeout(send,840))
     }catch{}
    })
   }catch{}
  }
  await new Promise(resolve=>{
   if(active.signal.aborted||!sockets.length)return resolve()
   const stop=()=>{active.signal.removeEventListener('abort',stop);resolve()}
   active.signal.addEventListener('abort',stop,{once:true})
   timers.push(setTimeout(stop,duration))
  })
  stopped=true
  const rows=await Promise.all(work.values())
  return {printers:active.signal.aborted?[]:rows.filter(Boolean).sort((a,b)=>a.ip.localeCompare(b.ip,'en',{numeric:true})),
   state:active.signal.aborted?'cancelled':listening?'ok':'blocked'}
 }finally{
  stopped=true
  for(const t of timers)clearTimeout(t)
  for(const socket of sockets)try{socket.close()}catch{}
  signal.removeEventListener('abort',abort)
  active.abort()
 }
}
function printerFinder(scan=discover,now=Date.now){
 let job,latest,finished=0,started=-Infinity
 return {
  find(){
   if(job)return job.promise
   if(latest&&now()>=finished&&now()-finished<900)return Promise.resolve(latest)
   const time=now()
   if(time>=started&&time-started<900)return Promise.resolve({state:'cancelled',printers:[]})
   started=time
   const controller=new AbortController()
   const promise=Promise.resolve().then(()=>scan({signal:controller.signal})).catch(()=>({state:'blocked',printers:[]}))
    .then(result=>{
     if(controller.signal.aborted)return {state:'cancelled',printers:[]}
     latest=result;finished=now()
     return result
    }).finally(()=>{if(job?.controller===controller)job=null})
   job={controller,promise}
   return promise
  },
  cancel(){job?.controller.abort();job=null;latest=null}
 }
}
module.exports={discover,printerFinder,parseReply,localNetworks,packets,onLink}
