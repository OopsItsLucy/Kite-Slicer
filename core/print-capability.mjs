import {duetTemplate,isDuet} from './duet-profile.mjs'
import {carbonModel,carbonProfile} from './elegoo-lan-profile.mjs'

// Profile, live machine identity and local transport are separate checks.
// A profile (or just having an IP address) never grants permission to start.
const crealityIds=Object.freeze({
  F001:'Ender-3 V3', F002:'Ender-3 V3 Plus', F003:'CR-10 SE',
  F004:'Ender-5 Max', F005:'Ender-3 V3 KE', F008:'K2 Plus', F012:'K2 Pro',
  F016:'K2 SE', F021:'K2', F022:'SPARKX i7'
})
export function crealityName(value) {
  const name=String(value??'').trim().toUpperCase().replace(/^CREALITY[ _-]+/,'')
  const known=Object.hasOwn(crealityIds,name)?crealityIds[name].toUpperCase():name
  return known.replace(/(?:[ _-]CFS[-_]?C?|[ _-]COMBO|[ _-]PRINTER)$/,'')
    .replace(/^(K1(?:C| MAX| SE)?)[ _-]20\d\d$/,'$1').replace(/[-_ ]/g,'')
}
export const isKobraLan=model=>/^Anycubic Kobra (?:3(?: Max)?(?: V2)?|S1(?: Max)?|X|4)$/.test(model||'')
export const kobraProfile=id=>typeof id==='string'&&/^Anycubic\/(Anycubic Kobra .+) 0\.(?:2|25|4|6|8) nozzle$/.exec(id)?.[1]||''
export const dualBambu=model=>/^Bambu Lab (?:H2C|H2D(?: Pro)?|X2D)$/.test(model||'')
export const isBambuLan=model=>dualBambu(model)||/^Bambu Lab (?:A1(?: mini)?|A2L|H2S|P1[PS]|P2S|X1(?: Carbon|E)?)$/.test(model||'')
export function bambuProfile(id) {
  const name=typeof id==='string'&&/^BBL\/(Bambu Lab .+) 0\.[2468] nozzle$/.exec(id)?.[1]
  return isBambuLan(name)?name:''
}
export function startSupported(type,model) {
  if(type==='creality')return /^(?:K1(?:C|SE|MAX)?|K2(?:PLUS|PRO|SE)?|HI|ENDER3V3(?:KE|PLUS)?|ENDER5MAX|CR10SE|SPARKXI7)$/.test(crealityName(model))
  if(type==='elegoo')return model===carbonModel
  if(isDuet(type))return true
  if(type==='bambu')return isBambuLan(model)&&!dualBambu(model)
  if(type==='anycubic')return isKobraLan(model)
  return ['moonraker','octoprint','prusalink'].includes(type)
}
export function canTransfer(d) {
  return ['creality','moonraker','octoprint','prusalink','bambu','anycubic','elegoo','duet','dsf'].includes(d?.type)&&
    (d.type!=='bambu'||!!d.fileFingerprint)
}
export function canRequestPrint(d,model,slots=1) {
  if(d?.type==='acbridge')return /^Anycubic Kobra 2 (Pro|Plus|Max)$/.test(model)&&kobraProfile(d.profile)===model&&
    d.model===model&&!d.variant&&!d.hardware&&slots===1
  if(isDuet(d?.type))return duetTemplate(d.profile)?.model===model&&!d.variant&&!d.hardware&&slots===1
  if(d?.type==='elegoo')return !d.status?.canvas&&carbonProfile(d.profile)?.model===model&&!d.variant&&!d.hardware&&slots===1
  return canTransfer(d)&&startSupported(d.type,model)&&!(d.type==='anycubic'&&d.uploadOnly)
}
export const feederName=type=>({creality:'CFS',bambu:'AMS',anycubic:'ACE'})[type]||''
