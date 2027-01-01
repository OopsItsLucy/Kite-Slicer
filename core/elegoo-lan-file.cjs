'use strict'
// File transfer only. See Elegoo Link's CC HTTP transfer, and ElegooSlicer's
// separate upload and start actions, linked in docs/ELEGOO-LAN.md.
const {createHash,randomUUID}=require('node:crypto')
const {isIPv4}=require('node:net')
const {carbonProfile}=require('./elegoo-lan-profile.mjs')
const {verifyFeed}=require('./feeds.mjs')
const {limitedBytes}=require('./device-files.cjs')
const MiB=1024**2
const formats=['printer_settings_id','printer_model','gcode_flavor','nozzle_diameter',
 'single_extruder_multi_material','manual_filament_change','filament_type','filament_colour',
 'filament_diameter','filament_self_index','nozzle_temperature','nozzle_temperature_initial_layer']
function endpoint(config){
 const ip=config?.ip
 if(config?.type!=='elegoo'||config.enabled===false||!isIPv4(ip)||!/^(?:192\.168|10\.\d+|172\.(?:1[6-9]|2\d|3[01]))\./.test(ip)||
   (config.port??80)!==80||!carbonProfile(config.profile))throw Error('Centauri Carbon, private IPv4-Adresse und HTTP-Port 80 prüfen.')
 return ip
}
function snapshot(config,item){
 const profile=carbonProfile(config.profile)
 if(!profile||profile.id!==item?.id||profile.machine!==item.machine||config.hardware||config.variant||item.hardware!=='')
  throw Error('Nur die unveränderte Vorlage des ursprünglichen Centauri Carbon ist für diese Dateiablage eingerichtet.')
 if(!Number.isInteger(item.slots)||item.slots<1||item.slots>4)throw Error('Anzahl der Filamentplätze prüfen. Bitte neu slicen.')
 const {bytes,sha}=item.code||{}
 if(!Number.isSafeInteger(bytes)||bytes<1||bytes>500*MiB||typeof sha!=='string'||!/^[a-f0-9]{64}$/.test(sha))
  throw Error('Die gespeicherte Druckdatei ist nicht bestätigt. Bitte neu slicen.')
 return Object.freeze({...profile,bytes,sha,n:item.slots})
}
const formatError=()=>Error('Keine bestätigte G-Code-Datei für diese Centauri-Carbon-Vorlage. Bitte die Platte neu slicen.')
function settings(code){
 const tags=['HEADER_BLOCK_START','HEADER_BLOCK_END','EXECUTABLE_BLOCK_START','EXECUTABLE_BLOCK_END','CONFIG_BLOCK_START','CONFIG_BLOCK_END']
 const positions=tags.map(tag=>{
  const marker='; '+tag
  const p=code.indexOf(marker)
  if(p===-1||code.lastIndexOf(marker)!==p||p!==0&&code[p-1]!=='\n'||!['\r','\n'].includes(code[p+marker.length]))throw formatError()
  return p
 })
 if(positions[0]!==0||positions.some((p,i)=>i>0&&p<=positions[i-1]))throw formatError()
 const [, ,start,end,config,last]=positions
 if(start>16*MiB||code.length-end>4*MiB)throw formatError()
 const command=/^[ \t]*[^; \t\r\n]/m
 if(command.test(code.slice(0,start))||command.test(code.slice(end)))throw formatError()
 const fields=new Map()
 for(const line of code.slice(config,last).split(/\r?\n/)){
  const m=line.match(/^; *([a-z_]+) *= *(.+)$/)
  if(!m||!formats.includes(m[1]))continue
  if(fields.has(m[1])||m[2].length>512)throw formatError()
  fields.set(m[1],m[2].trim())
 }
 if(fields.size!==formats.length)throw formatError()
 return Object.fromEntries(fields)
}
function validateFile(snapshot,filename,code,canvas){
 if(typeof filename!=='string'||!/^[A-Za-z0-9_][A-Za-z0-9_.-]{1,61}\.gcode$/.test(filename)||filename.includes('..'))throw Error('Einen kurzen G-Code-Dateinamen ohne Verzeichnisse wählen.')
 if(typeof code!=='string'||code.length>snapshot.bytes||code.includes('\x00')||!code.isWellFormed()||
  Buffer.byteLength(code)!==snapshot.bytes||createHash('sha256').update(code).digest('hex')!==snapshot.sha)throw formatError()
 const a=settings(code)
 const {machine,model,nozzle,n}=snapshot
 if(a.printer_settings_id!==machine||a.printer_model!==model||a.gcode_flavor!=='klipper'||a.nozzle_diameter!==String(nozzle)||
  a.single_extruder_multi_material!=='1'||a.manual_filament_change!=='0'||a.filament_self_index!==Array.from({length:n},(_,i)=>i+1).join(','))throw formatError()
 const fields=(key,valid)=>{
  const items=a[key].split(/[,;]/).map(v=>v.trim().toUpperCase())
  if(items.length!==n||!items.every(valid))throw formatError()
  return items
 }
 fields('filament_diameter',x=>Number(x)===1.75)
 const types=fields('filament_type',x=>!!x&&x.length<=32)
 const colors=fields('filament_colour',x=>/^#[A-F0-9]{6}$/.test(x))
 const temperatures=['nozzle_temperature','nozzle_temperature_initial_layer'].map(key=>fields(key,x=>Number(x)>=140&&Number(x)<=320))
 if(!/^; *(?:CHANGE_LAYER|LAYER_CHANGE)\b/m.test(code)||!/^G[123] [^;\r\n]*\bE(?:\d|\.)/m.test(code))throw formatError()
 verifyFeed(code,{e:{maxTemp:320,maxBed:110,feeder:{kind:'canvas',slots:4}},n})
 const selected=new Set()
 for(const match of code.matchAll(/^T(\d+)\b/gm))selected.add(+match[1])
 if(!selected.size)throw formatError()
 if(n===1)return
 for(const tool of selected){
  const pos=tool+1
  const row=canvas?.slots?.find(t=>t.slot===pos)
  if(!row?.loaded||!row.type||!row.color)throw Error('CANVAS-Platz '+pos+' ist nicht vollständig bestätigt. Belegung am Gerät prüfen.')
  if(row.type.toUpperCase()!==types[tool]||row.color!==colors[tool])throw Error('CANVAS-Platz '+pos+' hat ein anderes Material oder eine andere Farbe. Zuordnung prüfen und neu slicen.')
  if(temperatures.some(list=>row.low!=null&&+list[tool]<row.low||row.high!=null&&+list[tool]>row.high))throw Error('Die Temperatur liegt außerhalb der Angaben für CANVAS-Platz '+pos+'.')
 }
}
// Fill each 1 MiB part from well-formed UTF-8 fragments. This avoids
// allocating a second full-size copy of a large G-code file.
function* parts(code){
 let buffer=Buffer.allocUnsafe(MiB),fill=0
 for(let cursor=0;cursor<code.length;){
  let next=Math.min(code.length,cursor+256*1024)
  if(next<code.length&&/[\ud800-\udbff]/.test(code[next-1]))next--
  const piece=Buffer.from(code.slice(cursor,next))
  for(let p=0;p<piece.length;){
   const count=piece.copy(buffer,fill,p)
   p+=count;fill+=count
   if(fill===MiB){
    yield buffer
    buffer=Buffer.allocUnsafe(MiB);fill=0
   }
  }
  cursor=next
 }
 if(fill)yield buffer.subarray(0,fill)
}
async function accepted(response){
 if(response.redirected){
  await response.body?.cancel().catch(()=>{})
  return false
 }
 const raw=await limitedBytes(response,32768)
 const reply=JSON.parse(raw.toString('utf8'))
 return reply?.code==='000000'
}
async function storeFile({config,snapshot,filename,code,canvas,guard,request,signal}){
 const ip=endpoint(config)
 validateFile(snapshot,filename,code,canvas)
 // MD5 is the checksum field required by this transport. It is not used
 // as identity, authentication or as the locally staged file's digest.
 const md5=createHash('md5').update(code).digest('hex')
 const uuid=randomUUID()
 let offset=0,attempted=false
 try{
  for(const bytes of parts(code)){
   guard()
   const body=new FormData()
   body.set('Check','1')
   body.set('S-File-MD5',md5)
   body.set('Offset',String(offset))
   body.set('Uuid',uuid)
   body.set('TotalSize',String(snapshot.bytes))
   body.set('File',new Blob([bytes],{type:'application/octet-stream'}),filename)
   if(signal.aborted)throw Error('Übertragung abgebrochen.')
   attempted=true
   const response=await request('http://'+ip+':80/uploadFile/upload',{
    method:'POST',headers:{Accept:'application/json'},body,redirect:'error',
    signal:AbortSignal.any([signal,AbortSignal.timeout(180000)])
   })
   if(!(await accepted(response))||signal.aborted)throw Error('Teilbestätigung fehlt.')
   guard()
   offset+=bytes.length
  }
  if(offset!==snapshot.bytes)throw formatError()
  return filename
 }catch(error){
  if(!attempted)throw error
  throw Error('Die Dateiablage ist unbestätigt. Bitte den lokalen Speicher des Druckers vor einem erneuten Versuch prüfen. Es wurde kein Druckstart gesendet.')
 }
}
module.exports={endpoint,snapshot,storeFile}
