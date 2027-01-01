'use strict'
// Explicitly paired, user-selected LAN mode. No cloud API, discovery,
// client key extraction, third-party certificates or persistent session tokens.
const {isIPv4}=require('node:net')
const tls=require('node:tls')
const {randomUUID,randomBytes,createHash,createDecipheriv}=require('node:crypto')
const {limitedBytes}=require('./device-files.cjs')
const {isKobraLan,kobraProfile}=require('./print-capability.mjs')
const modelIds=new Map([[20024,'3'],[20025,'S1'],[20026,'3 Max'],[20027,'3 V2'],[20028,'4'],
 [20029,'S1 Max'],[20030,'X'],[20032,'3 Max V2']].map(([id,suffix])=>[String(id),'Anycubic Kobra '+suffix]))
const changed='Anycubic-Gerät oder Zertifikat geändert. Verbindung erneut prüfen.'
const settings='Anycubic LAN erfordert ein passendes Kobra-Profil und eine private IPv4-Adresse.'
const firmware='Lokaler Zugriff nicht bestätigt. LAN-Modus und Firmware am Anycubic prüfen.'
const noUpload='Der Drucker hat keine gültige lokale Upload-Adresse gemeldet.'
const validIp=ip=>typeof ip==='string'&&isIPv4(ip)&&/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(ip)
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const fingerprint=raw=>createHash('sha256').update(raw).digest('hex')
const pin=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
class KobraError extends Error{}
const problem=s=>new KobraError(s)
const sameModel=(text,expected)=>typeof text==='string'&&
 text.trim().toUpperCase().replace(/^ANYCUBIC[ _-]*/,'').replace(/ COMBO$/,'').replace(/[ _-]/g,'')===
 expected.toUpperCase().replace('ANYCUBIC ','').replace(/[ _-]/g,'')
function base(value) {
 const model=kobraProfile(value.profile),ip=String(value.ip||'').trim()
 if(!validIp(ip)||!isKobraLan(model)||value.variant||value.hardware||Number(value.port??18910)!==18910)throw problem(settings)
 return {ip,model,profile:value.profile,uploadOnly:value.uploadOnly===true}
}
function record(value,prior={}){
 const b=base(value)
 if(!pin(value.identity)||!b.uploadOnly&&!pin(value.fingerprint))throw problem(changed)
 return {id:prior.id||randomUUID(),type:'anycubic',name:String(value.name||'').replace(/[\x00-\x1f\x7f]/g,'').trim().slice(0,60)||b.model,
  ...b,port:18910,variant:'',hardware:'',auth:'lan',enabled:value.enabled!==false,cameraPath:'',
  identity:value.identity,fingerprint:b.uploadOnly?'':value.fingerprint}
}
const origin=ip=>'http://'+ip+':18910'
async function json(url,options={},request=fetch,ms=8000){
 try{
  const response=await request(url,{...options,redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(ms)})
  if(!response.ok||!response.body){
   await response.body?.cancel()
   throw problem(firmware)
  }
  const input=await limitedBytes(response,256*1024)
  const result=JSON.parse(input.toString('utf8'))
  if(plain(result))return result
 }catch{}
 throw problem(firmware)
}
async function discover(d,request){
 const {ip,model}=base(d)
 const info=await json(origin(ip)+'/info',{},request)
 if(info.ctrlType!=='lan')throw problem('LAN-Modus am Anycubic einschalten und erneut verbinden.')
 const id=String(info.modelId)
 if(modelIds.get(id)!==model||info.ip&&info.ip!==ip||info.deviceType&&String(info.deviceType).toLowerCase()!=='fdm')
  throw problem('Gemeldetes Druckermodell und Profil prüfen.')
 const unit=[info.cn,info.usn].find(v=>typeof v==='string'&&/^[\w:. -]{5,128}$/.test(v.trim()))
 if(!unit)throw problem('Keine eindeutige Anycubic-Gerätekennung empfangen.')
 const identity=fingerprint(id+'|'+unit.trim().toUpperCase())
 if(d.identity&&d.identity!==identity)throw problem(changed)
 // Never follow a device-supplied host, path, port or redirect.
 const upload=info.fileUploadurl
 const prefix=origin(ip)+'/gcode_upload?s='
 if(typeof upload!=='string'||!upload.startsWith(prefix)||!/^[a-zA-Z0-9_.~+%/=-]{1,2048}$/.test(upload.slice(prefix.length)))throw problem(noUpload)
 return {id,identity,upload,control:info.ctrlInfoUrl,token:info.token}
}
async function login(d,hello,request){
 // Standard Kobra LAN exchange. Use only a token granted by this device
 // in LAN mode. The rotating login lives just until MQTT CONNECT.
 const {token,control}=hello
 if(control!==origin(d.ip)+'/ctrl'||typeof token!=='string'||!/^[\x21-\x7e]{32}$/.test(token))throw problem(firmware)
 const md5=s=>createHash('md5').update(s,'ascii').digest('hex')
 const ts=Date.now(),nonce=randomBytes(3).toString('hex'),did=randomBytes(16).toString('hex').toUpperCase()
 const sign=md5(md5(token.slice(0,16))+ts+nonce)
 const q=new URLSearchParams({ts,nonce,sign,did})
 const reply=await json(control+'?'+q,{method:'POST'},request)
 try{
  const r=reply.data
  if(reply.code!==200||!plain(r)||typeof r.info!=='string'||typeof r.token!=='string'||!/^[\x20-\x7e]{1,256}$/.test(r.token))throw problem(firmware)
  const iv=Buffer.alloc(16)
  iv.write(r.token,0,16,'ascii')
  const decoder=createDecipheriv('aes-128-cbc',Buffer.from(token.slice(16),'ascii'),iv)
  const bytes=Buffer.concat([decoder.update(r.info,'base64'),decoder.final()])
  let result
  try{result=JSON.parse(bytes.toString('utf8'))}finally{bytes.fill(0)}
  if(!['mqtt','mqtts'].some(proto=>['',':9883'].some(port=>result.broker===proto+'://'+d.ip+port))||
     ![result.username,result.password].every(s=>typeof s==='string'&&/^[\x20-\x7e]{1,512}$/.test(s))||
     typeof result.deviceId!=='string'||!/^[a-zA-Z0-9_-]{6,80}$/.test(result.deviceId)||
     result.modeId!=null&&String(result.modeId)!==hello.id)throw problem(firmware)
  return {username:result.username,password:result.password,id:hello.id,deviceId:result.deviceId}
 }catch{throw problem(firmware)}
}
function secure(d,connect=tls.connect){
 return new Promise((resolve,reject)=>{
  if(!validIp(d.ip))return reject(problem(settings))
  const socket=connect({host:d.ip,port:9883,family:4,minVersion:'TLSv1.2',rejectUnauthorized:false})
  let done=false
  const fail=(reason=firmware)=>{
   if(done)return
   done=true;clearTimeout(timer);socket.destroy();reject(problem(reason))
  }
  const timer=setTimeout(()=>fail(),8500)
  socket.on('error',()=>fail())
  socket.once('close',()=>fail())
  socket.once('secureConnect',()=>{
   if(done)return
   try{
    socket.disableRenegotiation()
    const cert=socket.getPeerCertificate(),now=Date.now()
    if(!cert?.raw?.length||!(Date.parse(cert.valid_from)<=now&&now<=Date.parse(cert.valid_to)))return fail(changed)
    const key=fingerprint(cert.raw)
    if(d.fingerprint&&key!==d.fingerprint)return fail(changed)
    done=true;clearTimeout(timer)
    resolve({socket,key})
   }catch{fail()}
  })
 })
}
async function pair(value,prior,confirm,language='de',opts={}){
 const b=base(value)
 const keep=prior?.type==='anycubic'&&prior.ip===b.ip&&prior.model===b.model&&!value.pairAgain
 const same=keep&&prior.uploadOnly===b.uploadOnly
 if(same)return {...value,identity:prior.identity,fingerprint:prior.fingerprint}
 const {identity}=await discover({...b,identity:keep?prior.identity:''},opts.request)
 let fingerprint=''
 if(!b.uploadOnly){
  const found=await secure(b,opts.connect)
  found.socket.destroy()
  fingerprint=found.key
 }
 const en=language==='en'
 const where=b.model+' · '+b.ip+'\n\n'
 const detail=b.uploadOnly?(en?'Transfer only. Start at the printer.':'Nur übertragen. Start am Drucker.'):
  (en?'Confirm the local printer and its certificate before allowing print commands.':'Prüfe Drucker und Zertifikat vor der Freigabe für Druckbefehle.')+
  '\nMQTT · 9883 · SHA-256\n'+fingerprint.toUpperCase().match(/../g).join(':')
 if(!await confirm(en?'Pair this Anycubic printer?':'Diesen Anycubic verbinden?',where+detail+'\n\n'+
  (en?'LAN setup and file transfer use local HTTP. Use a trusted network only.':'Anmeldung und Dateiübertragung verwenden lokales HTTP. Nutze nur ein vertrauenswürdiges Netz.'),
  en?'Pair printer':'Drucker verbinden'))throw problem('Kopplung abgebrochen.')
 return {...value,identity,fingerprint}
}
async function sendFile(d,filename,code,check,request){
 if(typeof filename!=='string'||!/^[A-Za-z0-9_-][A-Za-z0-9_.-]{1,78}\.gcode$/.test(filename)||filename.includes('..')||
    typeof code!=='string'||!code.length)throw problem('Dateiname ungültig.')
 const target=await discover(d,request)
 const body=new FormData()
 body.append('filename',filename)
 body.append('gcode',new Blob([code],{type:'application/octet-stream'}),filename)
 check()
 const result=await json(target.upload,{method:'POST',headers:{'X-File-Length':String(Buffer.byteLength(code))},body},request,180000)
 if(result.code!==200||result.data?.gcode!=null&&result.data.gcode!==filename)throw problem('Der Anycubic hat die Übertragung nicht bestätigt.')
}
const kobraModel=id=>modelIds.get(String(id))||''
module.exports={record,discover,login,secure,pair,sendFile,sameModel,problem,KobraError,plain,changed,firmware,kobraModel}
