'use strict'
// A renderer can request a probe for a local printer, but cannot supply
// the TLS identity to trust or silently extend trust to a second service.
const {randomUUID}=require('node:crypto')
const {probeFileService}=require('./bambu-transport.cjs')
const {bambuSerial,bambuPin,bambuCode,bambuModel,bambuHasCamera,probeBambu}=require('./bambu-lan.cjs')
const problem='Eine unveränderte Bambu-Vorlage und Port 8883 wählen.'
function configuration(value){
 const serial=bambuSerial(value.serial)
 const profile=value.profile
 if(!bambuModel(profile)||value.hardware||value.variant||Number(value.port??8883)!==8883)throw Error(problem)
 const camera=!!value.cameraPath
 if(camera&&!bambuHasCamera(profile))throw Error('Kamerabilder über Bambu LAN sind für A1 und P1 verfügbar.')
 return {serial,ip:String(value.ip||'').trim(),profile,port:8883,camera,files:value.bambuFiles===true}
}
function samePrinter(target,prior){
 return prior?.type==='bambu'&&target.ip===prior.ip&&target.serial===prior.serial&&prior.port===8883&&
  bambuModel(target.profile)===bambuModel(prior.profile)
}
function record(value,prior={}){
 const o=configuration(value)
 const fingerprint=bambuPin(value.fingerprint)
 const cameraFingerprint=o.camera?bambuPin(value.cameraFingerprint):''
 const fileFingerprint=o.files?bambuPin(value.fileFingerprint):''
 const unchanged=samePrinter(o,prior)&&fingerprint===prior.fingerprint
 const name=String(value.name||'').replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,60)
 return {id:prior.id||randomUUID(),type:'bambu',ip:o.ip,port:o.port,serial:o.serial,
  profile:o.profile,name:name||'Bambu Lab '+bambuModel(o.profile),variant:'',hardware:'',
  enabled:value.enabled!==false,auth:'lan',fingerprint,cameraFingerprint,bambuFiles:o.files,fileFingerprint,cameraMode:'snap',
  cameraPath:o.camera?'/snapshot':'',cameraPort:6000,cameraRate:[2,5,10,15,30,60].includes(+value.cameraRate)?+value.cameraRate:5,
  secret:unchanged?prior.secret:undefined}
}
async function pair(value,prior,confirm,language='de',probe=probeBambu,fileProbe=probeFileService){
 const o=configuration(value)
 const keep=samePrinter(o,prior)&&!!prior.fingerprint&&!value.pairAgain
 const cameraKnown=keep&&prior.cameraPath&&prior.cameraFingerprint
 const filesKnown=keep&&prior.bambuFiles&&prior.fileFingerprint
 const existing=keep&&prior.secret&&!value.clearKey
 const enabled=value.enabled!==false
 const apiKey=value.apiKey&&!value.clearKey?bambuCode(value.apiKey):''
 if(enabled&&!existing&&!apiKey)throw Error('Den LAN-Zugangscode vom Drucker eingeben.')
 if(!enabled&&!keep)throw Error('Für die erste Kopplung den Drucker verbinden.')
 const check=async port=>{
  const result=await (port===990?fileProbe:probe)({ip:o.ip,serial:o.serial,port})
  if(result.ip!==o.ip||result.port!==port||result.serial!==o.serial)throw Error('Druckeradresse oder Seriennummer hat sich geändert.')
  return bambuPin(result.fingerprint)
 }
 const fingerprint=keep?bambuPin(prior.fingerprint):await check(8883)
 const cameraFingerprint=!o.camera?'':cameraKnown?bambuPin(prior.cameraFingerprint):await check(6000)
 const fileFingerprint=!o.files?'':filesKnown?bambuPin(prior.fileFingerprint):await check(990)
 if(!keep||o.camera&&!cameraKnown||o.files&&!filesKnown){
  const en=language==='en'
  const note=[o.ip+' · '+o.serial,'',
   en?'Compare these SHA-256 fingerprints with an independently trusted source before allowing Kite to send your LAN code. Cancel if unsure.':'Vergleiche die SHA-256-Fingerabdrücke mit einer unabhängigen, vertrauenswürdigen Quelle. Erst nach der Bestätigung sendet Kite den LAN-Code. Brich bei Unsicherheit ab.',
   '', 'MQTT · 8883',fingerprint]
  if(fileFingerprint)note.push('',(en?'Files and print start':'Dateien und Druckstart')+' · FTPS · 990',fileFingerprint)
  if(cameraFingerprint)note.push('',(en?'Camera':'Kamera')+' · 6000',cameraFingerprint)
  const approved=await confirm(en?'Trust this Bambu printer?':'Diesem Bambu-Drucker vertrauen?',note.join('\n'),en?'Fingerprints verified':'Fingerabdrücke geprüft')
  if(!approved)throw Error('Kopplung abgebrochen. Es wurde kein Zugangscode gesendet.')
 }
 return {...value,apiKey,ip:o.ip,serial:o.serial,fingerprint,cameraFingerprint,bambuFiles:o.files,fileFingerprint}
}
module.exports={pair,record}
