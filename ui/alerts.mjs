import {S,api,$,$$,uid,h,ic,ib,btn,act,opt,field,hint,tag,numberInput,toggle,modal,confirmFoot,menu,menuItem,ask,clamp,fmt,time,date,use,emit,on,call,run,toast,saveSoon,err,empty} from './base.mjs'
import {signals,WatchLog,alertEnabled,quietAt,defaultSignals} from '../core/signals.mjs'
import {spoolBy} from '../core/ledger.mjs'
const log=[]
let watcher=new WatchLog()
const find=id=>S.devices.find(d=>d.id===id)
const selected=()=>S.currentDevice
const elapsed=at=>new Date(at).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',second:'2-digit'})
const categories={start:'Druckstart',finish:'Druckende',pause:'Pause',resume:'Fortsetzen',attention:'Eingriff erforderlich',failed:'Fehler',cancelled:'Druckabbruch',unknown:'Ergebnis unbekannt',offline:'Verbindungsverlust',online:'Erneut verbunden',stock:'Wenig Filament',slot:'Filamentwechsel'}
function notifications(){
 const c=S.config.notices||{}
 const state=key=>c.types?.[key]??defaultSignals[key]??false
 const title='<p class="copy mb">Wähle die Ereignisse, die dir direkt angezeigt werden. Die Glocke sammelt Statuswechsel auch während der Ruhezeit.</p>'
 const flags=Object.entries(categories).map(([key,title])=>toggle('notice-'+key,state(key)&&(!['finish','failed','cancelled','unknown'].includes(key)||S.config.printNotice!==false),title)).join('')
 const body=title+'<div class="grid2 signal-flags">'+flags+'</div><hr><h3>Außerhalb von Kite Slicer</h3>'+
  '<div class="column gap12 mt">'+toggle('desktop',!!c.desktop,'Kurze Hinweise über anderen Fenstern einblenden')+toggle('private',c.anonymous!==false,'Druckernamen in Desktop-Hinweisen verbergen')+'</div>'+
  '<div class="line mt"><small>Nur solange Kite Slicer läuft. Keine Dateinamen oder Bilder.</small>'+btn('sampleAlert','Beispiel','bell-ring','small')+'</div><hr>'+
  '<div class="line">'+toggle('quiet',!!c.quiet,'Ruhezeit')+'<div class="row gap6"><input name="from" type="time" aria-label="Ruhezeit ab" value="'+h(c.from||'22:00')+'"><span class="muted small">bis</span><input name="to" type="time" aria-label="Ruhezeit bis" value="'+h(c.to||'07:00')+'"></div></div>'
 const d=modal({title:'Druckerhinweise einrichten',subtitle:'Einstellungen für alle verbundenen Geräte',icon:'bell-ring',body,width:582,foot:confirmFoot('Speichern'),submit:async f=>{
  const types=Object.fromEntries(Object.keys(categories).map(key=>[key,f.has('notice-'+key)]))
  const quiet=f.has('quiet')
  const from=f.get('from'),to=f.get('to')
  if(quiet&&(!from||!to||from===to))throw Error('Beginn und Ende der Ruhezeit prüfen.')
  S.config.notices={types,desktop:f.has('desktop'),anonymous:f.has('private'),quiet,from,to}
  S.config.printNotice=['finish','cancelled','unknown','failed'].some(k=>types[k])
  await saveSoon(true)
  updateLog()
 }})
 $('input[name=quiet]',d).onchange=e=>{for(const t of $$('input[type=time]',d))t.readOnly=!e.target.checked}
 $('input[name=quiet]',d).dispatchEvent(new Event('change'))
 return d
}
function refreshBadge(){
 S.unread=log.filter(x=>x.unread).length
 const b=$('.event-bell')
 if(!b)return
 b.classList.toggle('unread',!!S.unread)
 const title='Druckerhinweise'+(S.unread?' · '+S.unread+' ungelesen':'')
 b.setAttribute('aria-label',title);b.dataset.tip=title
}
function updateLog(){
 const d=$('dialog.alerts[open]')
 if(!d)return
 const quiet=quietAt(S.config.notices)
 const id=$('#signal-device',d).value
 const list=log.filter(x=>!id||x.device===id)
 for(const x of list)x.unread=false
 refreshBadge()
 $('#signal-status',d).innerHTML=tag(quiet?'Ruhezeit bis '+S.config.notices.to:S.config.notices?.desktop?'Desktop-Hinweise aktiv':'Nur in Kite Slicer',quiet?'warn':'')+'<small>'+list.length+' von '+log.length+'</small>'
 const body=list.map(x=>{
  const [title,icon,cls]=signals[x.kind]
  return '<button type="button" class="signal-line"'+act('showSignal',x.device)+(!find(x.device)?' disabled':'')+'><span class="signal-box '+cls+'">'+ic(icon,17)+'</span><div class="grow"><b class="clip">'+h(title)+'</b><small class="clip">'+h(x.name)+(x.detail?' · '+h(x.detail):'')+'</small></div><small>'+h(elapsed(x.at))+'</small>'+ic('chevron-right',16)+'</button>'
 }).join('')
 $('#signal-list',d).innerHTML=body||empty('bell','Noch keine Hinweise','Statuswechsel angeschlossener Geräte erscheinen hier für die Dauer dieser Sitzung. Du kannst festlegen, wann du eine Meldung sehen möchtest.')
 const clear=$('[data-a=clearSignals]',d);if(clear)clear.disabled=!list.length
}
function eventsLog(){
 const html='<div class="line"><select id="signal-device" aria-label="Gerätefilter">'+opt('','Alle Drucker')+S.devices.map(d=>opt(d.id,d.name)).join('')+'</select><div class="row gap12" id="signal-status"></div></div><div id="signal-list"></div>'
 const d=modal({title:'Druckerhinweise',subtitle:'Aktuelle Sitzung · bis zu 150 Ereignisse',icon:'bell',cls:'alerts',body:html,width:648,foot:btn('clearSignals','Ausblenden','check-check','ghost')+'<span class="grow"></span>'+btn('notifications','Hinweise einrichten','settings-2')+btn('dismiss','Fertig','','primary')})
 $('#signal-device',d).onchange=updateLog
 updateLog()
}
function incoming(d,kind,detail=''){
 if(!Object.hasOwn(signals,kind))return
 const item={kind,device:d.id,name:d.name,detail,unread:true,at:Date.now()}
 log.unshift(item)
 if(log.length>150)log.length=150
 refreshBadge()
 updateLog()
 if(!alertEnabled(S.config,kind))return
 const [title,,type]=signals[kind]
 toast(d.name+' · '+title+(detail?' · '+detail:''),type==='warn'||type==='bad'?'warn':'info',5700)
 const c=S.config.notices
 if(c?.desktop)api.deskNotice({id:d.id,kind,theme:(S.uiTheme||S.config.theme),anonymous:c.anonymous!==false}).catch(()=>{})
}
async function showDevice(id){
 const d=find(id)
 if(!d)throw Error('Verbindung nicht mehr vorhanden.')
 if($('dialog[open]')||S.working){toast(d.name+' · Gerät nach Abschluss im Bereich „Drucker“ öffnen.','info');return}
 if(selected()!==d)call('chooseDevice',d.id)
 await call('navigate','devices')
}
export function registerAlerts(){
 S.unread=0
 api.onDesk(({op,id})=>{if(op==='show'&&id)run('jumpDevice',id)})
 use({
  eventsLog,notifications,jumpDevice:showDevice,
  sampleAlert:(id,b)=>api.deskNotice({id:selected()?.id||'',kind:'test',theme:(S.uiTheme||S.config.theme),anonymous:!!$('[name=private]',b.closest('dialog'))?.checked}),
  openDesk:id=>{
   const d=find(id)||selected()
   if(!d)throw Error('Bitte zuerst einen Drucker verbinden.')
   return api.deskOpen({id:d.id,theme:(S.uiTheme||S.config.theme)})
  },
  showSignal:(id,b)=>{b.closest('dialog').close();return showDevice(id)},
  clearSignals:()=>{
   const id=$('#signal-device').value
   for(let i=log.length-1;i>=0;i--)if(!id||log[i].device===id)log.splice(i,1)
   updateLog()
  },
  seedSignals:()=>{for(const d of S.devices)watcher.change(d.id,d.status)},
  clearObserved:id=>watcher.reset(id)
 })
 on('printer',({d,status})=>{
  for(const kind of watcher.change(d.id,status))incoming(d,kind,kind==='slot'?(status.slot?'Platz '+status.slot:'Extern'):kind==='attention'&&status.error>0?'Gerätefehler '+status.error:'')
 })
 on('stock',({job,entry})=>{
  const d=find(job?.device),spool=spoolBy(S.inventory,entry?.spool)
  if(d&&spool)for(const kind of watcher.consumption(d.id,spool,job))incoming(d,kind,spool.name+' · '+fmt(spool.remaining,1)+' g')
 })
 setInterval(()=>{
  for(const d of S.devices)for(const kind of watcher.advance(d.id))incoming(d,kind)
 },3000)
}
