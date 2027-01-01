'use strict'
// The two protocols intentionally share no URL fallback. The selected
// private host and fixed routes are the only possible destinations.
// Passwords and per-session keys never leave this transport as errors.
const {isIPv4}=require('node:net')
const {crc32}=require('node:zlib')
const {createHash}=require('node:crypto')
const {isDuet}=require('./duet-profile.mjs')
const {limitedBytes}=require('./device-files.cjs')
const MiB=1024**2
const directory='0:/gcodes'
const esc=encodeURIComponent
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max
const responseError='Unerwartete Antwort des Duet. Betriebsart und Firmware prüfen.'
const networkError='Keine bestätigte Antwort vom Duet. Adresse, Betriebsart und Netzwerk prüfen.'
const accessError='Anmeldung am Duet fehlgeschlagen. Geräteeinstellungen und Passwort prüfen.'
const sessionError='Duet-Sitzung abgelaufen. Verbindung wird erneuert.'
const listError='Der G-Code-Ordner auf dem Duet ist nicht eindeutig lesbar.'

class DuetError extends Error{
 constructor(message,stop=false){super(message);this.stop=stop}
}
function address(d){
 if(!isDuet(d?.type)||d.enabled===false||!isIPv4(d?.ip)||
  !/^(?:192\.168|10\.\d+|172\.(?:1[6-9]|2\d|3[01]))\./.test(d.ip)||!integer(d.port??80,1,65535))
  throw new DuetError('Private IPv4-Adresse, Betriebsart und HTTP-Port des Duet prüfen.',true)
 return 'http://'+d.ip+':'+(d.port??80)
}
function abortBody(r){
 try{r?.body?.cancel()?.catch(()=>{})}catch{}
}
const passive=(response,expected)=>response?.status===expected&&!response.redirected

class DuetHttp{
 #session
 #getKey
 #request
 #origin
 #sbc
 #abort=new AbortController()
 #closed=false
 #checked=null
 constructor(config,getKey,request){
  this.#origin=address(config)
  this.#sbc=config.type==='dsf'
  this.#getKey=getKey
  this.#request=request||((url,options)=>fetch(url,options))
  this.boardType=''
  this.interval=3000
 }
 get sbc(){return this.#sbc}
 get active(){return !!this.#session&&!this.#closed}
 matches(config){
  try{return isDuet(config?.type)&&(config.type==='dsf')===this.#sbc&&address(config)===this.#origin}
  catch{return false}
 }
 async #exchange(path,{login=false,logout=false,expected=200,body,max=MiB,read=true,timeout=6500,program=false,download=null}={}){
  if(this.#closed&&!logout||!login&&!this.#session)throw new DuetError(sessionError)
  const headers={Accept:program?'text/plain':download?'application/octet-stream':'application/json'}
  if(!login)headers['X-Session-Key']=this.#session
  if(body)headers['Content-Type']=program?'text/plain':'application/octet-stream'
  const method=body?this.#sbc&&!program?'PUT':'POST':'GET'
  const limit=AbortSignal.timeout(timeout)
  const signal=logout?limit:AbortSignal.any([this.#abort.signal,limit])
  let r
  try{
   r=await this.#request(this.#origin+path,{method,headers,body,redirect:'error',
    cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal})
  }catch{throw new DuetError(networkError)}
  if(!passive(r,expected)||signal.aborted){
   abortBody(r)
   if(r?.status===401||r?.status===403){
    this.#session=undefined
    throw new DuetError(login?accessError:sessionError,login)
   }
   throw new DuetError(networkError)
  }
  if(!read){abortBody(r);return}
  try{
   if(download){
    let bytes=0
    const sha=createHash('sha256')
    for await(const part of r.body){
     bytes+=part.byteLength
     if(bytes>download.bytes)throw Error()
     sha.update(part)
    }
    if(bytes!==download.bytes||sha.digest('hex')!==download.sha||signal.aborted)throw Error()
    return
   }
   if(program){
    const text=(await limitedBytes(r,8192)).toString('utf8').trim()
    return !signal.aborted&&/^(ok)?$/i.test(text)
   }
   const content=r.headers.get('content-type')
   if(content&&!/^application\/json(?:\s*;|$)/i.test(content)){abortBody(r);throw Error()}
   const raw=await limitedBytes(r,max)
   if(signal.aborted||!raw.length)throw Error()
   return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))
  }catch{throw new DuetError(responseError)}
 }
 async login(){
  if(this.#session||this.#closed)throw new DuetError(sessionError)
  let password
  try{password=this.#getKey?.()??''}catch{throw new DuetError(accessError,true)}
  if(typeof password!=='string'||password.length>1024||!password.isWellFormed()||/[\r\n\x00]/.test(password))
   throw new DuetError(accessError,true)
  const path=this.#sbc?'/machine/connect':'/rr_connect?sessionKey=yes'
  const query=password?(this.#sbc?'?':'&')+'password='+esc(password):''
  const data=await this.#exchange(path+query,{login:true,max:16384})
  if(this.#closed)throw new DuetError(sessionError)
  if(!record(data))throw new DuetError(responseError,true)
  const key=data.sessionKey
  if(this.#sbc){
   if(typeof key!=='string'||!/^[A-Za-z0-9._~+\/=-]{1,256}$/.test(key))
    throw new DuetError('Der Duet-SBC hat keine gültige Sitzung gemeldet.',true)
  }else{
   if(data.err===1)throw new DuetError(accessError,true)
   if(data.err===2)throw new DuetError('Alle Duet-Sitzungen sind belegt. Andere Verbindungen prüfen.')
   if(data.err!==0||!integer(key,1,4294967295)||!integer(data.sessionTimeout,2000,86400000))
    throw new DuetError('Eigene HTTP-Sitzung fehlt. RepRapFirmware ab 3.5 und die Betriebsart prüfen.',true)
   if(typeof data.boardType!=='string'||!/^duet[a-z0-9_-]{2,36}$/i.test(data.boardType))
    throw new DuetError('Der Gerätetyp wurde nicht als Duet bestätigt.',true)
   this.interval=Math.min(3000,Math.floor(data.sessionTimeout*.45))
   this.boardType=data.boardType.toLowerCase()
  }
  this.#session=String(key)
 }
 async close(graceful=true){
  if(this.#closed)return
  this.#closed=true
  this.#abort.abort()
  const key=this.#session
  this.#getKey=undefined
  if(graceful&&key){
   const path=this.#sbc?'/machine/disconnect':'/rr_disconnect'
   const stop=this.#exchange(path,{logout:true,expected:this.#sbc?204:200,read:false,timeout:1800})
   this.#session=undefined
   try{await stop}catch{}
  }else this.#session=undefined
 }
 async #query(key,verbose=false){
  const flags=verbose?'d99vn':'d99n'
  const answer=await this.#exchange('/rr_model?key='+esc(key)+'&flags='+flags)
  if(!record(answer)||answer.key!==key||!Object.hasOwn(answer,'result')||
   answer.flags!=null&&answer.flags!==flags||answer.next!=null&&answer.next!==0)
   throw new DuetError(responseError)
  return answer.result
 }
 async model(cache){
  if(this.#sbc)return this.#exchange('/machine/model',{max:8*MiB})
  // Small subtrees avoid requesting a full standalone object model. The
  // selected identity and live sections are read on every refresh. Geometry
  // and storage are refreshed separately, and always before any file write.
  const board=await this.#query('boards[0]',true)
  let hardware=cache
  if(!hardware){
   hardware={
    axes:await this.#query('move.axes'),kinematics:await this.#query('move.kinematics'),
    directories:await this.#query('directories',true),volume:await this.#query('volumes[0]',true)
   }
  }
  const tools=await this.#query('tools')
  const heat=await this.#query('heat')
  const fans=Array.isArray(tools)&&tools.some(t=>t?.fans?.length)?await this.#query('fans'):[]
  const speedFactor=await this.#query('move.speedFactor')
  const job=await this.#query('job')
  const state=await this.#query('state')
  return {
   boards:[board],move:{axes:hardware.axes,kinematics:hardware.kinematics,speedFactor},
   volumes:[hardware.volume],directories:hardware.directories,
   tools,heat,fans,job,state
  }
 }
 async list(){
  const rows=[]
  let index=0,bytes=0
  for(let page=0;page<80;page++){
   let items,next=0
   if(this.#sbc){
    items=await this.#exchange('/machine/directory/'+esc(directory),{max:4*MiB})
   }else{
    const reply=await this.#exchange('/rr_filelist?dir='+esc(directory)+'&first='+String(index),{max:512*1024})
    if(!record(reply)||reply.err!==0||reply.dir!==directory||reply.first!==index||
       !integer(reply.next,0,1e8)||reply.next>0&&reply.next<=index)throw new DuetError(listError)
    items=reply.files
    next=reply.next
   }
   if(!Array.isArray(items)||next&&items.length===0)throw new DuetError(listError)
   for(const item of items){
    if(!record(item)||!['d','f'].includes(item.type)||typeof item.name!=='string'||!item.name||
       item.name.length>360||!item.name.isWellFormed()||item.type==='f'&&!integer(item.size,0,Number.MAX_SAFE_INTEGER))
     throw new DuetError(listError)
    const name=item.name
    bytes+=name.length
    if(rows.length>=7500||bytes>2*MiB)return {rows,truncated:true}
    rows.push({name,folder:item.type==='d',bytes:item.size,modified:typeof item.date==='string'?item.date.slice(0,40):''})
   }
   if(!next)return {rows,truncated:false}
   index=next
  }
  return {rows,truncated:true}
 }
 async verifyPlate(filename,expected){
  this.#checked=null
  if(typeof filename!=='string'||!/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{1,61}\.gcode$/.test(filename)||filename.includes('..')||
     !integer(expected?.bytes,1,150*MiB)||!/^[a-f0-9]{64}$/.test(expected.sha))throw new DuetError(responseError)
  const target=esc(directory+'/'+filename)
  await this.#exchange(this.#sbc?'/machine/file/'+target:'/rr_download?name='+target,{download:expected,timeout:180000})
  this.#checked=filename
 }
 async startPlate(filename){
  if(!this.#checked||filename!==this.#checked)throw new DuetError(responseError)
  this.#checked=null
  // Only an internally generated, hash-verified single file under 0:/gcodes.
  const select='M32 "'+directory+'/'+filename+'"'
  if(this.#sbc)return this.#exchange('/machine/code',{body:select,program:true,timeout:18000})
  const result=await this.#exchange('/rr_gcode?gcode='+esc(select),{max:8192,timeout:18000})
  return integer(result?.buff,0,1e9)
 }
 async store(filename,bytes){
  this.#checked=null
  if(typeof filename!=='string'||!/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{1,61}\.gcode$/.test(filename)||filename.includes('..')||
     !Buffer.isBuffer(bytes)||bytes.length<1||bytes.length>150*MiB)
   throw new DuetError('Ungültiger Dateiname oder ungültige Dateigröße für Duet.')
  const target=esc(directory+'/'+filename)
  if(this.#sbc){
   await this.#exchange('/machine/file/'+target,{body:bytes,expected:201,read:false,timeout:180000})
  }else{
   const checksum=crc32(bytes).toString(16).padStart(8,'0')
   const result=await this.#exchange('/rr_upload?name='+target+'&crc32='+checksum,{body:bytes,timeout:180000,max:16384})
   if(!record(result)||result.err!==0)throw new DuetError('Der Duet hat die Dateiablage nicht bestätigt.')
  }
 }
}
module.exports={DuetHttp,DuetError,address,directory,record,integer}
