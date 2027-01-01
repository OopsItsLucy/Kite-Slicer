// An AC Cloud file can be prepared without a network connection. A profile
// must never be treated as evidence of a bound printer or an active job.
import {isKobraLan,kobraProfile} from './print-capability.mjs'

export function cloudModel(profile) {
  const name=kobraProfile(profile)
  return isKobraLan(name)||/^Anycubic Kobra 2 (?:Pro|Plus|Max)$/.test(name)?name:''
}
export function acceptsCloud(entry) {
  return !!entry&&!entry.variant&&!entry.hardware&&!entry.block&&!!cloudModel(entry.profile||entry.id)
}
export const filesURL='https://cloud-universe.anycubic.com/file'
export const uploadLimit=96*1024*1024
export const uploadPart=512*1024

// Coordinates are already in Electron's device-independent pixels. The
// vendor's desktop layout has fixed-width content and a different login UI.
export function portalGeometry(width,height){
 const x=width<1100?290:332,y=54
 return {x,y,width:Math.max(1,width-x),height:Math.max(1,height-y)}
}
export function portalZoom(width,page,required=0,manual=0){
 if(Number.isFinite(manual)&&manual>0)return Math.max(.4,Math.min(1.5,manual))
 const minimum=page==='login'?1024:1400
 const target=Math.max(minimum,Math.min(2048,Number.isFinite(required)?required:0))
 return Math.min(1,Math.max(.4,Math.floor((width-2)*100/target)/100))
}

function parse(value) {
  try {
    const u=new URL(value)
    if(u.protocol==='https:'&&!u.port&&!u.username&&!u.password)return u
  } catch {}
}
export function portalPage(value) {
  const u=parse(value)
  if(!u)return ''
  if(u.hostname==='uc.makeronline.com')return 'login'
  if(u.hostname!=='cloud-universe.anycubic.com')return ''
  return /^\/file\/?$/.test(u.pathname)?'files':'other'
}
export function allowResource({url,resourceType}) {
  if(resourceType==='mainFrame')return !!portalPage(url)
  if(typeof url!=='string')return false
  if(url.startsWith('data:')||url.startsWith('blob:'))return !['subFrame','object'].includes(resourceType)
  const host=parse(url)?.hostname
  if(!host||resourceType==='object')return false
  // Only the two top-level sites are used for sign in. Third-party loads
  // are scoped to the publisher, its sign-in challenge and upload storage.
  if(/(^|\.)(anycubic\.com|makeronline\.com|dun\.163\.com|dun\.163yun\.com|dun\.126\.net)$/.test(host)||
    ['cstaticdun.126.net','cstaticdun.163yun.com','cstaticdun.163.com'].includes(host))return true
  return ['xhr','other','image','ping'].includes(resourceType)&&
    /^(?:[a-z0-9.-]+\.)?s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/.test(host)
}
