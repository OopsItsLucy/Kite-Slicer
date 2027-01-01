'use strict'
// Interoperates with an already configured Home Assistant account.
// No Anycubic application secrets, reused sessions or manufacturer keys.
const {isIPv4}=require('node:net')
const {createHash,randomBytes}=require('node:crypto')
const {limitedBytes}=require('./device-files.cjs')
const client='http://127.0.0.1/kite-slicer/'
const callback=client+'home-assistant'
const provider='anycubic_ha_integration'
const action='print_and_upload_no_cloud_save'
const messages=Object.freeze({
 address:'Die Adresse deines Home-Assistant-Servers prüfen.',
 offline:'Home Assistant ist nicht erreichbar. Adresse und Verbindung prüfen.',
 auth:'Bei Home Assistant erneut anmelden.',
 match:'Der verknüpfte Anycubic hat sich geändert. Bitte erneut zuordnen.',
 setup:'In Home Assistant wurde kein passender Drucker mit der Anycubic-Cloud-Integration gefunden.',
 stale:'Kein aktueller, eindeutiger Druckerstatus. Bitte am Gerät prüfen.',
 ready:'Drucker nicht bereit. Auftrag, Druckplatte und Meldungen am Gerät prüfen.',
 missing:'Diese Funktion steht für den verbundenen Drucker nicht zur Verfügung.',
 file:'Die temporäre Druckdatei wurde nicht bestätigt.',
 busy:'Ein Druckbefehl wird bereits geprüft.',
 cmd:'Keine Bestätigung. Bitte den Auftrag am Gerät prüfen.',
 camera:'Kein aktuelles Kamerabild von Home Assistant.',
 cancel:'Abgebrochen'
})
class LinkError extends Error{
 constructor(kind){super(messages[kind]||messages.offline);this.kind=kind}
}
function insist(ok,kind='offline'){if(!ok)throw new LinkError(kind)}
function origin(input){
 const value=typeof input==='string'?input.trim():''
 insist(value.length<270&&/^https?:\/\/[^/\\@?#\s%]+\/?$/i.test(value),'address')
 let u
 try{u=new URL(value)}catch{throw new LinkError('address')}
 const h=u.hostname
 const ip=isIPv4(h)
 // Plain HTTP is permitted only on an explicitly confirmed private address.
 // Local HTTP names are not resolved here, to avoid sending credentials to
 // a different machine after a DNS change.
 const privateHost=ip&&/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(h)
 const domain=/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(h)
 insist((privateHost||u.protocol==='https:'&&domain&&!h.endsWith('.localhost'))&&u.port!=='0'&&
  value.replace(/\/$/,'').split('://')[1].split(':')[0].toLowerCase()===h,'address')
 return u.origin
}
const random=()=>randomBytes(32).toString('base64url')
function authorization(host){
 const base=origin(host)
 const state=random(),verifier=random()
 const challenge=createHash('sha256').update(verifier,'ascii').digest('base64url')
 const url=base+'/auth/authorize?'+new URLSearchParams({response_type:'code',client_id:client,redirect_uri:callback,
  state,code_challenge:challenge,code_challenge_method:'S256'})
 let used=false
 return {url,redeem(address){
  let u
  try{u=new URL(address)}catch{throw new LinkError('auth')}
  const p=u.searchParams,code=p.get('code')
  insist(!used&&u.origin+u.pathname===callback&&!u.username&&!u.password&&!u.hash&&
   !p.has('error')&&p.getAll('state').length===1&&p.get('state')===state&&
   p.getAll('code').length===1&&/^[a-zA-Z0-9_.~-]{8,512}$/.test(code),'auth')
  used=true
  return {grant_type:'authorization_code',code,code_verifier:verifier}
 }}
}
const secret=x=>typeof x==='string'&&/^[a-zA-Z0-9_.~-]{10,4096}$/.test(x)
async function request(base,path,init={},options={}){
 const {access,signal,fetch:send=fetch,timeout=12500,kind='offline',image=false}=options
 const headers={Accept:image?'image/jpeg, image/png':'application/json'}
 if(access){
  insist(secret(access),'auth')
  headers.Authorization='Bearer '+access
 }
 const deadline=AbortSignal.timeout(timeout)
 try{
  const result=await send(origin(base)+path,{...init,headers:{...init.headers,...headers},redirect:'error',cache:'no-store',
   credentials:'omit',signal:signal?AbortSignal.any([signal,deadline]):deadline})
  if(!result.ok){
   await result.body?.cancel()
   throw new LinkError(result.status===401||result.status===403?'auth':kind)
  }
  if(options.empty){await result.body?.cancel();return true}
  const bytes=await limitedBytes(result,image?6*1024**2:1024**2)
  if(image){
   const mime=(result.headers.get('content-type')||'').split(';')[0].trim().toLowerCase()
   insist(mime==='image/jpeg'&&bytes[0]===255&&bytes[1]===216||
    mime==='image/png'&&bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a','camera')
   return {mime,bytes}
  }
  return JSON.parse(bytes.toString('utf8'))
 }catch(err){
  if(err instanceof LinkError)throw err
  throw new LinkError(kind)
 }
}
async function grant(host,fields,options={}){
 const body=new URLSearchParams({...fields,client_id:client})
 const r=await request(host,'/auth/token',{method:'POST',body},{...options,kind:'auth'})
 insist(secret(r?.access_token),'auth')
 if(fields.grant_type==='authorization_code')insist(secret(r.refresh_token),'auth')
 return {access:r.access_token,refresh:r.refresh_token||fields.refresh_token,
  expiry:Date.now()+Math.min(3600,Math.max(30,Number(r.expires_in)||1200))*1000}
}
async function revoke(host,refresh,options={}){
 if(!secret(refresh))return false
 try{return await request(host,'/auth/token',{method:'POST',body:new URLSearchParams({token:refresh,action:'revoke'})},
  {...options,timeout:6000,empty:true})}catch{return false}
}
function service(host,access,command,body,options={}){
 insist(command===provider+'/'+action||command==='button/press','missing')
 return request(host,'/api/services/'+command,{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}},
  {...options,access,kind:'cmd',timeout:95000,empty:true})
}
module.exports={LinkError,insist,provider,action,origin,authorization,callback,grant,revoke,secret,request,service}
