'use strict'
// A probe does a TLS handshake only. For a live connection the caller supplies
// a previously approved certificate fingerprint for this particular service.
const tls=require('node:tls')
const {bambuProfile}=require('./print-capability.mjs')
const {isIPv4}=require('node:net')
const {createHash}=require('node:crypto')

const network='Keine Antwort vom Bambu-Drucker. Adresse und lokale Verbindung prüfen.'
const certificate='Das Zertifikat des Bambu-Druckers stimmt nicht überein. Gerät und Fingerabdruck erneut prüfen.'
const camera='Kein gültiges Kamerabild vom Bambu-Drucker empfangen.'
const changed='Bambu-Verbindung geändert. Gerät und Einstellungen erneut prüfen.'
const codeIssue='Den lokalen Zugangscode des Bambu-Druckers prüfen.'
class BambuError extends Error{
 constructor(message,stop=false){super(message);this.stop=stop}
}
const safeError=error=>error instanceof BambuError?error:new BambuError(network)
const trim=value=>typeof value==='string'&&value.length<=128&&/^[\x20-\x7e]*$/.test(value)?value.trim():''
function bambuSerial(value){
 const s=trim(value)
 if(!/^[a-zA-Z0-9]{8,32}$/.test(s))throw new BambuError('Die Seriennummer des Bambu-Druckers prüfen.',true)
 return s.toUpperCase()
}
function bambuPin(value){
 const s=trim(value)
 if(!/^(?:[\da-f]{64}|(?:[\da-f]{2}:){31}[\da-f]{2})$/i.test(s))
  throw new BambuError('Den SHA-256-Fingerabdruck des Bambu-Druckers prüfen.',true)
 return s.replaceAll(':','').toUpperCase().match(/../g).join(':')
}
function bambuCode(value){
 const s=trim(value)
 if(!/^[\x21-\x7e]{8,32}$/.test(s))throw new BambuError(codeIssue,true)
 return s
}
function bambuModel(profile){
 return bambuProfile(profile).slice('Bambu Lab '.length)
}
const bambuHasCamera=profile=>/^(A1|P1)/.test(bambuModel(profile))
function address(ip,serial,port){
 if(!isIPv4(ip)||!/^(?:192\.168|10\.\d+|172\.(?:1[6-9]|2\d|3[01]))\./.test(ip)||![8883,6000].includes(port))
  throw new BambuError('Private IPv4-Adresse und lokalen Bambu-Port prüfen.',true)
 return {ip,serial:bambuSerial(serial),port}
}
function endpoint(config,image=false){
 if(config?.type!=='bambu'||config.enabled===false||config.port!==8883||
    !bambuModel(config.profile)||config.hardware||config.variant)
  throw new BambuError('Eine unveränderte Bambu-Vorlage und Port 8883 wählen.',true)
 if(image&&(!bambuHasCamera(config.profile)||config.cameraPort!==6000))
  throw new BambuError('Für das Kamerabild einen A1 oder P1 mit Port 6000 wählen.',true)
 const main=bambuPin(config.fingerprint)
 return Object.freeze({...address(config.ip,config.serial,image?6000:8883),profile:config.profile,
  main,fingerprint:image?bambuPin(config.cameraFingerprint):main})
}
function matches(config,target){
 try{
  const d=endpoint(config,target.port===6000)
  return d.ip===target.ip&&d.serial===target.serial&&d.profile===target.profile&&
   d.fingerprint===target.fingerprint&&d.main===target.main
 }catch{return false}
}
function access(config,target,getKey){
 if(!matches(config,target))throw new BambuError(changed,true)
 let value
 try{value=bambuCode(getKey())}catch{throw new BambuError(codeIssue,true)}
 if(!matches(config,target))throw new BambuError(changed,true)
 return value
}
function writeSecret(socket,bytes){
 try{socket.write(bytes,()=>bytes.fill(0))}
 catch(e){bytes.fill(0);throw e}
}
function peer(socket){
 const cert=socket.getPeerCertificate()
 const now=Date.now()
 if(!Buffer.isBuffer(cert?.raw)||!cert.raw.length||!(Date.parse(cert.valid_from)<=now&&now<=Date.parse(cert.valid_to)))
  throw new BambuError('Kein zeitlich gültiges Bambu-Zertifikat. Gerät und Systemzeit prüfen.',true)
 return bambuPin(createHash('sha256').update(cert.raw).digest('hex'))
}
// A self-signed leaf cannot be verified against a public CA. Authenticate
// the leaf here before retrieving any secret or processing application data.
function openTLS(target,connect,ready,receive,fail){
 const socket=(connect||tls.connect)({host:target.ip,port:target.port,family:4,
  minVersion:'TLSv1.2',rejectUnauthorized:false})
 let authenticated=false
 const onError=()=>fail(new BambuError(network))
 socket.on('error',onError)
 socket.once('close',onError)
 socket.once('end',onError)
 socket.once('secureConnect',()=>{
  if(socket.destroyed)return
  try{
   socket.disableRenegotiation()
   const fingerprint=peer(socket)
   if(target.fingerprint&&target.fingerprint!==fingerprint)throw new BambuError(certificate,true)
   authenticated=!!target.fingerprint
   ready(socket,fingerprint)
  }catch(e){fail(safeError(e))}
 })
 socket.on('data',chunk=>{
  if(socket.destroyed)return
  if(!authenticated||!Buffer.isBuffer(chunk))return onError()
  try{receive(chunk)}catch(e){fail(safeError(e))}
 })
 return socket
}
function onceTLS(target,options,ready,receive){
 const {signal,connect}=options
 return new Promise((resolve,reject)=>{
  let socket,done=false
  const abort=()=>finish(new BambuError(network))
  const timeout=setTimeout(abort,9000)
  function finish(error,value){
   if(done)return
   done=true
   clearTimeout(timeout)
   signal?.removeEventListener('abort',abort)
   socket?.destroy()
   if(error)reject(safeError(error))
   else resolve(value)
  }
  if(signal?.aborted)return abort()
  signal?.addEventListener('abort',abort,{once:true})
  const accept=value=>finish(null,value)
  try{
   socket=openTLS(target,connect,(s,fingerprint)=>ready(s,fingerprint,accept),chunk=>receive(chunk,accept),finish)
  }catch(e){finish(e)}
 })
}
async function probeFileService(config,options={}){
 // A separate probe keeps status-only profiles from trusting FTPS.
 const target={...address(config?.ip,config?.serial,8883),port:990}
 return onceTLS(target,options,(_socket,fingerprint,accept)=>accept({...target,fingerprint}))
}
async function probeBambu(config,options={}){
 const target=address(config?.ip,config?.serial,config?.port??8883)
 return onceTLS(target,options,(_socket,fingerprint,accept)=>accept({...target,fingerprint}))
}
// The camera sends a 16-byte little-endian header followed by one JPEG.
// TLS record boundaries can split either part or include the next frame.
function jpegReader(){
 const {LIMITS,jpegSize}=require('./reels.cjs')
 const header=Buffer.alloc(16)
 let at=0,frame
 return (chunk,accept)=>{
  if(!frame){
   const count=chunk.copy(header,at)
   at+=count
   if(at!==16)return
   const size=header.readUInt32LE(0)
   if(size<20||size>LIMITS.frame||header.readUInt32LE(4)!==0||header.readUInt32LE(8)!==1||header.readUInt32LE(12)!==0)
    throw new BambuError(camera)
   frame=Buffer.allocUnsafe(size)
   at=0
   chunk=chunk.subarray(count)
  }
  at+=chunk.copy(frame,at)
  if(at!==frame.length)return
  // Use the same format, byte and pixel limits as local recordings.
  try{jpegSize(frame)}catch{throw new BambuError(camera)}
  accept(frame)
 }
}
async function bambuCamera(config,getKey,signal,options={}){
 const target=endpoint(config,true)
 const image=await onceTLS(target,{connect:options.connect,signal},(socket)=>{
  const code=access(config,target,getKey)
  if(signal?.aborted||socket.destroyed)throw new BambuError(network)
  const bytes=Buffer.alloc(80)
  bytes.writeUInt32LE(64,0)
  bytes.writeUInt32LE(0x3000,4)
  bytes.write('bblp',16,'ascii')
  bytes.write(code,48,'ascii')
  writeSecret(socket,bytes)
 },jpegReader())
 if(signal?.aborted||!matches(config,target))throw new BambuError(changed,true)
 return image
}
module.exports={BambuError,safeError,bambuSerial,bambuPin,bambuCode,bambuModel,bambuHasCamera,
 endpoint,matches,openTLS,access,writeSecret,probeBambu,bambuCamera,probeFileService,peer}
