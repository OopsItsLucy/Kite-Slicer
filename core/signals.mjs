// Device observations belong to the current session. A lost connection,
// missing job or an idle state is never evidence for a successful print.
export const signals=Object.freeze({
 start:['Druck gestartet','play','good'],
 finish:['Druck erfolgreich beendet','circle-check','good'],
 pause:['Druck pausiert','pause','warn'],
 resume:['Druck fortgesetzt','play','good'],
 attention:['Am Drucker prüfen','triangle-alert','warn'],
 failed:['Druck fehlgeschlagen','circle-alert','bad'],
 cancelled:['Druck abgebrochen','square','warn'],
 unknown:['Auftrag beendet · Ergebnis prüfen','info',''],
 offline:['Verbindung während des Drucks verloren','wifi-off','warn'],
 online:['Drucker wieder verbunden','wifi','good'],
 stock:['Filament unter der Warnschwelle','spool','warn'],
 slot:['Aktives Filament gewechselt','spool',''],
 test:['Hinweise sind eingerichtet','bell','good']
})
export const defaultSignals=Object.freeze({finish:true,attention:true,failed:true,cancelled:true,pause:true,offline:true,stock:true,unknown:true})
export const quietAt=(settings,now=new Date())=>{
 const minutes=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?+v.slice(0,2)*60 + +v.slice(3):null
 if(!settings?.quiet)return false
 const a=minutes(settings.from),b=minutes(settings.to)
 if(a==null||b==null||a===b)return false
 const m=now.getHours()*60+now.getMinutes()
 return a<b?m>=a&&m<b:m>=a||m<b
}
export function alertEnabled(c,kind,date){
 if(!Object.hasOwn(signals,kind)||c.printNotice===false&&['finish','failed','cancelled','unknown'].includes(kind))return false
 return (c.notices?.types?.[kind]??defaultSignals[kind]??false)&&!quietAt(c.notices,date)
}
const ref=s=>s.jobId!=null&&s.jobId!==''?String(s.jobId):''
const alert=s=>!!(s.attention||s.error>0)
const terminal=s=>s.state==='finished'?'finish':s.state==='failed'?'failed':s.state==='cancelled'?'cancelled':'unknown'
function tick(s){
 return {state:s.state,active:!!s.active,jobId:ref(s),slot:s.slot,attention:alert(s),error:+s.error||0}
}
export class WatchLog{
 constructor(){
  this.devices=new Map()
  this.stock=new Map()
 }
 reset(id){
  this.devices.delete(id)
  for(const key of this.stock.keys())if(key.startsWith(id+'|'))this.stock.delete(key)
 }
 advance(id,now=Date.now()){
  const info=this.devices.get(id)
  if(info?.lost!=null&&!info.warned&&now-info.lost>=25000){
   info.warned=true
   return ['offline']
  }
  return []
 }
 change(id,s,now=Date.now()){
  const prev=this.devices.get(id)
  if(!s?.online){
   if(prev?.active&&prev.lost==null)prev.lost=now
   return this.advance(id,now)
  }
  const next=tick(s)
  this.devices.set(id,next)
  if(!prev)return []
  const out=[]
  if(prev.warned)out.push('online')
  const same=!(prev.jobId&&next.jobId&&prev.jobId!==next.jobId)
  if(prev.active&&!next.active){
   if(!next.attention||next.state==='failed'||next.state==='cancelled')out.push(same?terminal(next):'unknown')
  }else if(next.active&&(!prev.active||!same)){
   out.push('start')
  }else if(next.active&&prev.active){
   if(next.state==='paused'&&prev.state!=='paused'&&!next.attention)out.push('pause')
   if(next.state==='printing'&&prev.state==='paused')out.push('resume')
   if(prev.slot!=null&&next.slot!=null&&prev.slot!==next.slot)out.push('slot')
  }
  if(next.attention&&(!prev.attention||next.error!==prev.error)&&!out.includes('failed'))out.push('attention')
  return out
 }
 consumption(id,spool,job){
  if(!spool||spool.archived||!job?.id)return []
  const key=id+'|'+spool.id
  if(spool.remaining>spool.threshold){this.stock.delete(key);return []}
  if(this.stock.get(key)===job.id)return []
  this.stock.set(key,job.id)
  return ['stock']
 }
}
