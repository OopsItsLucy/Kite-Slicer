'use strict'
// Implicit FTPS. Only the approved local host and an internally generated
// plate name. No file browser, delete, remote paths or plaintext fallback.
const tls=require('node:tls')
const net=require('node:net')
const {createHash}=require('node:crypto')
const {endpoint,access,bambuPin,BambuError,peer}=require('./bambu-transport.cjs')
const invalid=()=>new BambuError('Bambu-Dateiübertragung fehlgeschlagen. LAN-Freigabe, Speicher und FTPS prüfen.')
const mismatch=()=>new BambuError('FTPS-Zertifikat geändert. Bambu-Verbindung erneut prüfen.')
const checkedName=name=>typeof name==='string'&&/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{1,78}\.gcode\.3mf$/.test(name)&&!name.includes('..')
function passive(reply){
 const m=/\((\d{1,3}(?:,\d{1,3}){5})\)/.exec(reply)
 if(!m)throw invalid()
 const fields=m[1].split(',').map(Number)
 const port=fields[4]*256+fields[5]
 if(fields.some(n=>n>255)||port<1024)throw invalid()
 // PASV can contain a bogus IP or an address behind NAT.
 return port
}
function controlLines(socket){
 let buffer='',multi='',count=0,stopped=false,pending,queue=[]
 function stop(){
  stopped=true
  if(pending){pending.reject(invalid());pending=null}
 }
 function parse(bytes){
  if(stopped)return
  buffer+=bytes.toString('latin1')
  if(buffer.length>32768){stop();return}
  while(buffer.includes('\n')){
   const end=buffer.indexOf('\n')
   const line=buffer.slice(0,end).replace(/\r$/,'')
   buffer=buffer.slice(end+1)
   if(++count>300||line.length>8192||queue.length>4)return stop()
   if(multi&&!line.startsWith(multi+' '))continue
   const match=/^(\d\d\d)([ -]|$)/.exec(line)
   if(!match)return stop()
   if(match[2]==='-'){multi=match[1];continue}
   multi=''
   if(pending){pending.resolve(line);pending=null}
   else queue.push(line)
  }
 }
 socket.on('data',parse)
 for(const event of ['close','end','error'])socket.once(event,stop)
 return async(allowed)=>{
  if(pending)throw invalid()
  let line=queue.shift()
  if(!line){
   if(stopped)throw invalid()
   line=await new Promise((resolve,reject)=>{pending={resolve,reject}})
  }
  if(!allowed.includes(+line.slice(0,3)))throw invalid()
  return line
 }
}
async function sendBambu({device,getKey,filename,bytes,expected,guard,network={}}){
 const host=endpoint(device),pin=bambuPin(device.fileFingerprint)
 if(!checkedName(filename)||!Buffer.isBuffer(bytes)||bytes.length!==expected.bytes||!bytes.length||
    createHash('sha256').update(bytes).digest('hex')!==expected.sha)throw invalid()
 const check=()=>{
  guard()
  if(device.ip!==host.ip||bambuPin(device.fileFingerprint)!==pin)throw mismatch()
 }
 const secure=network.secure||tls.connect,open=network.open||net.connect
 const base={minVersion:'TLSv1.2',rejectUnauthorized:false,...(/Bambu Lab (P2S|X2D) /.test(host.profile)?{maxVersion:'TLSv1.2'}:{})}
 const all=new Set()
 let session,control,done=false
 function watch(socket){
  all.add(socket)
  socket.on('error',()=>{})
  socket.setTimeout(30000,()=>socket.destroy(invalid()))
  return socket
 }
 const deadline=setTimeout(()=>{for(const socket of all)socket.destroy(invalid())},480000)
 function event(socket,name){
  return new Promise((resolve,reject)=>{
   function cleanup(){socket.off('close',fail);socket.off('error',fail);socket.off(name,ready)}
   function fail(){cleanup();reject(invalid())}
   function ready(){cleanup();resolve()}
   socket.once('close',fail)
   socket.once('error',fail)
   socket.once(name,ready)
  })
 }
 try{
  check()
  control=watch(secure({...base,host:host.ip,port:990,family:4}))
  const read=controlLines(control)
  control.on('session',value=>{session=value})
  // These are FTPS replies, never log them or pass text back to the UI.
  const command=(name,allowed)=>{control.write(name+'\r\n');return read(allowed)}
  await event(control,'secureConnect')
  control.disableRenegotiation()
  if(peer(control)!==pin)throw mismatch()
  await read([220])
  await command('USER bblp',[331])
  check()
  const pass=Buffer.from('PASS '+access(device,host,getKey)+'\r\n')
  try{control.write(pass,()=>pass.fill(0))}catch(e){pass.fill(0);throw e}
  await read([230])
  const setup=host.profile.includes('Bambu Lab X1')?['PBSZ 0','PROT P','TYPE I']:['TYPE I','PBSZ 0','PROT P']
  for(const name of setup)await command(name,[200])
  async function transfer(operation){
   check()
   const port=passive(await command('PASV',[227]))
   const data=watch(open({host:host.ip,port,family:4}))
   await event(data,'connect')
   check()
   control.setTimeout(180000)
   control.write(operation+' /'+filename+'\r\n')
   await read([125,150])
   const tunnel=watch(secure({...base,socket:data,session:session||control.getSession()}))
   const authenticated=async()=>{
    await event(tunnel,'secureConnect')
    tunnel.disableRenegotiation()
    // A resumed session inherits the pinned peer. Verify a new leaf before
    // sending a byte if the printer negotiated a full handshake instead.
    if(!tunnel.isSessionReused()&&peer(tunnel)!==pin)throw mismatch()
   }
   await authenticated()
   check()
   if(operation==='STOR'){
    const written=event(tunnel,'finish')
    tunnel.end(bytes)
    await written
   }else{
    const hash=createHash('sha256')
    let length=0
    for await(const chunk of tunnel){
     length+=chunk.byteLength
     if(length>expected.bytes)throw invalid()
     hash.update(chunk)
    }
    if(length!==expected.bytes||hash.digest('hex')!==expected.sha)
     throw new BambuError('Die Gerätedatei stimmt nicht mit der Vorschau überein.')
   }
   await read([226,250])
   control.setTimeout(30000)
   tunnel.destroy()
   data.destroy()
   all.delete(tunnel);all.delete(data)
  }
  await transfer('STOR')
  await transfer('RETR')
  check()
  done=true
  control.end('QUIT\r\n')
 }catch(e){
  if(e instanceof BambuError)throw e
  throw invalid()
 }finally{
  clearTimeout(deadline)
  for(const socket of all){
   if(done&&socket===control){
    socket.setTimeout(1500,()=>socket.destroy())
    socket.unref?.()
   }else socket.destroy()
  }
 }
}
module.exports={sendBambu,checkedName,passive,controlLines}
