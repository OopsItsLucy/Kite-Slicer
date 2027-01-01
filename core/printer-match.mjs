// Suggestions only. Never infer a model from a custom name, IP or serial.
// A print server identifies the endpoint but not the machine behind it.
import {bambuProfile, kobraProfile, crealityName, isKobraLan, startSupported} from './print-capability.mjs'
import {kobraTwo} from './printer-finder.mjs'
import {allowsElegoo} from './elegoo-lan-profile.mjs'

export function matchesAnnouncement(row,profile){
 if(!row?.model||!profile||profile.block||profile.personal||profile.variant||profile.custom||profile.hardware)return false
 if(row.type==='creality')return profile.v==='Creality'&&startSupported('creality',row.model)&&
  crealityName(profile.model)===crealityName(row.model)
 if(profile.model!==row.model)return false
 if(row.type==='storage')return kobraTwo(profile)&&profile.nozzle===.4
 if(row.type==='bambu')return bambuProfile(profile.id)===row.model
 if(row.type==='anycubic')return isKobraLan(row.model)&&kobraProfile(profile.id)===row.model
 if(row.type==='elegoo')return allowsElegoo(profile)
 return false
}
export function matchingProfiles(row,catalog,preferred){
 const clean=name=>String(name||'').replace(/^Creality[ _-]+/i,'').toLowerCase().replace(/[-_ ]/g,'')
 const score=p=>(clean(row.model)===clean(p.model)?0:16)+
  (p.id===preferred?0:8)+(p.nozzle===.4?0:4)+(/CFS/i.test(p.model)?1:0)+(/20\d\d/.test(p.model)?2:0)
 return catalog.filter(p=>matchesAnnouncement(row,p)).sort((a,b)=>score(a)-score(b)||a.nozzle-b.nozzle||a.id.localeCompare(b.id))
}
export function acceptsProfile(row,p,preset){
 if(!row)return true
 if(row.model)return !preset&&matchesAnnouncement(row,p)
 if(row.type==='creality')return p?.v==='Creality'&&startSupported(row.type,p.model)
 if(row.type==='bambu')return !preset&&!!bambuProfile(p?.id)
 return ['moonraker','octoprint','prusalink'].includes(row.type)
}
export function existingPrinter(row,devices){
 return devices.find(d=>d.type===row.type&&d.ip===row.ip&&Number(d.port)===Number(row.port))
}
