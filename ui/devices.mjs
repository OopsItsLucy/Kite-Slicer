import {connectHome} from './ac-connect.mjs'
import {acceptsCloud} from '../core/anycubic-cloud.mjs'
import {lx,labels,numberLocale} from './language.mjs'
import {S,api,$,$$,uid,h,ic,ib,btn,act,opt,field,hint,tag,numberInput,toggle,modal,confirmFoot,menu,menuItem,textPrompt,ask,clone,clamp,fmt,grams,time,money,date,chip,readable,shortMat,run,use,emit,on,call,toast,saveSoon,color,err,empty} from './base.mjs'
import {printerQuery,kobraTwo} from '../core/printer-finder.mjs'
import {discovery} from './printer-discovery.mjs'
import {isDuet,allowsDuet,duetFileProfile,duetUploadBlock} from '../core/duet-profile.mjs'
import {allowsElegoo} from '../core/elegoo-lan-profile.mjs'
import {stationPoster,stationOverview,stationCopies,stationSpools,stationSync} from './station.mjs'
import {manualSlots,cameraOnly} from '../core/station.mjs'
import {deviceShelf} from './device-shelf.mjs'
import {registerAlerts} from './alerts.mjs'
import {registerWatch,parkCameras,syncCameras,watchTools} from './watch.mjs'
import {registerTransfers,sendPlate} from './transfers.mjs'
import {attachReceipt,interruptReceipts,observeReceipt} from '../core/transfers.mjs'
import {machineKey,fitsDevice} from '../core/machine.mjs'
import {bed,edit,select,matchesCurrent} from './document.mjs'
import {header,footer,deviceStatus,navigate} from './shell.mjs'
import {printerImage,displayPrinter} from './sidebar.mjs'
import {activatePrinter} from './profiles.mjs'
import {normalize,binding,channel,signature,usageFor,isActive,importHistory,Monitor} from '../core/ledger.mjs'

import {isKobraLan,kobraProfile,bambuProfile,canTransfer,canRequestPrint,startSupported,dualBambu} from '../core/print-capability.mjs'
const allowsKobra=x=>!!x&&!x.variant&&!x.hardware&&isKobraLan(kobraProfile(x.id))
const allowsBambu=x=>!!x&&!x.variant&&!x.hardware&&!!bambuProfile(x.id)
const hasHistory=d=>d.type==='creality'||d.type==='moonraker'
const adapters=labels({storage:'USB oder Speicherkarte',acfiles:'Anycubic Cloud · WLAN',acbridge:'Anycubic · Home Assistant',creality:'Creality · WLAN/LAN',bambu:'Bambu Lab · WLAN/LAN',anycubic:'Anycubic · WLAN/LAN',elegoo:'Elegoo · Centauri Carbon',duet:'Duet · RepRapFirmware 3.5+',dsf:'Duet 3 · SBC mit DSF',prusalink:'PrusaLink',moonraker:'Klipper · Moonraker',octoprint:'OctoPrint'})
const latestHistory=new Map(),sampleData=new Map()
const connections=new Map()
let lastUpdate=0,lastTrack=0,tracks,monitor=new Monitor()
const target=(id)=>S.devices.find(x=>x.id===id)||S.currentDevice
const catalog=d=>S.boot.catalog.find(x=>x.id===d.profile)
const sameBox=s=>s.slots?.find(t=>t.key===s.slotKey)
export function channelLabel(s){return s.external?lx('Extern'):s.slot?(lx('Platz')+' ')+s.slot:lx('Direkt')}
export function realSlots(d){
 if(d?.type==='storage')return manualSlots(d)
 const s=d?.status
 if(d?.type==='bambu'||d?.type==='anycubic')return (s?.slots||[]).filter(x=>!x.external||x.loaded||binding(S.inventory,d.id,x.key))
 if(d?.type==='elegoo'&&s?.canvas)return s.slots||[]
 if(d?.type==='creality'&&(s?.cfs||s?.slots?.some(x=>x.loaded))){
  return (s.slots||[]).filter(x=>!x.external||x.loaded||binding(S.inventory,d.id,x.key))
 }
 return [{key:'direct',slot:0,loaded:true,selected:!!s?.active,direct:true}]
}
function statusLabel(d,compact=false){
 const s=d.status
 return '<span class="device-state '+(s?.online?'up':'')+'"><i class="led '+(s?.online?'on':'')+'"></i>'+h(deviceStatus(d))+(compact&&s?.online&&s.active?' · '+fmt(s.percent,0)+' %':'')+'</span>'
}
function pickerCards(){
 const d=S.currentDevice
 return S.devices.map(dev=>{
  const e=catalog(dev)
  return '<button type="button" class="device-card '+(dev.id===d.id?'current':'')+'"'+act('chooseDevice',dev.id)+'>'+(e?printerImage(e,'',true,dev):ic('printer'))+
   '<span class="grow"><b class="clip" data-device-label="'+h(dev.id)+'">'+h(dev.name)+'</b><small class="clip">'+h(e?.model||adapters[dev.type])+'</small><span class="card-state" data-for="'+h(dev.id)+'">'+statusLabel(dev,true)+'</span></span>'+ic('chevron-right',16)+'</button>'
 }).join('')
}
function counts(){
 const all=S.devices
 const local=all.filter(d=>d.type==='storage').length
 const cloud=all.filter(d=>d.cloud==='anycubic').length
 const live=all.filter(d=>d.status?.online).length
 const parts=[]
 if(all.length>local)parts.push(live+' '+lx('von')+' '+(all.length-local)+(' '+lx('im Netzwerk verbunden')))
 if(cloud)parts.push(cloud+' · Anycubic Cloud')
 if(local>cloud)parts.push((local-cloud)+(' '+lx('per Datenträger')))
 return parts.join(' · ')||lx('Netzwerk oder Datenträger')
}
function devices(){
 if(S.view!=='devices')return
 normalize(S.inventory)
 parkCameras()
 const d=S.currentDevice,manual=d?.type==='storage'
 const root=$('#page')
 const bar=('<div class="page-title"><div><h1>'+lx('Drucker')+'</h1><p id="online-count">')+counts()+'</p></div><div class="row">'+(d&&!manual&&!['elegoo','bambu','anycubic','acbridge'].includes(d.type)?btn('deviceShelf',lx('Dateien'),'hard-drive','',d.id,lx('Druckerspeicher öffnen')):'')+btn('openDesk',lx('Druckmonitor'),'monitor','',d?.id||'',lx('Eigenes Statusfenster öffnen'),!d||manual&&!cameraOnly(d))+btn('reels',lx('Aufnahmen'),'film')+btn('navigate',lx('Verlauf'),'history','','history')+btn('addDevice',lx('Drucker hinzufügen'),'plus','primary')+'</div></div>'
 const side='<div class="device-list"><div class="column">'+pickerCards()+'</div><div class="device-notice">'+ic('shield-check',17)+('<p>'+lx('Lokale Verbindung')+'<br>'+lx('Geräte und Schlüssel bleiben auf diesem Computer.')+'</p></div></div>')
 const start='<div class="page-card">'+empty('printer',lx('Wie möchtest du drucken?'),lx('Mit USB-Stick oder Speicherkarte brauchst du keine IP-Adresse. Für einen unterstützten Netzwerkdrucker kannst du eine lokale Verbindung einrichten.'),btn('addStation',lx('Über Datenträger'),'usb','primary')+btn('addNetwork',lx('Im Netzwerk'),'wifi','outline'))+'</div>'
 const header=d?'<div class="line dev-head"><div class="row gap12">'+printerImage(catalog(d)||{},'small',true,d)+'<div class="grow"><h2 class="clip" data-device-label="'+h(d.id)+'">'+h(d.name)+'</h2><p class="clip">'+h(adapters[d.cloud==='anycubic'?'acfiles':d.type])+(d.ip?' · '+h(d.ip):'')+'</p></div></div><div class="row gap4">'+(!matchesCurrent(d)?btn('useDeviceProfile',lx('Profil laden'),'box','small',d.id):tag(lx('Profil aktiv'),'good'))+ib('renamePrinter','pencil',lx('Drucker umbenennen'),d.id)+ib('editDevice','settings-2',lx('Verbindung bearbeiten'),d.id)+ib('deviceMenu','ellipsis',lx('Gerätemenü'),d.id)+'</div></div>':''
 const content=d?'<div class="device-board"><div class="dev-camera page-card">'+header+(manual&&!cameraOnly(d)?stationPoster(d):'<div id="cam-slot"></div><div class="cam-buttons" id="cam-tools"></div>')+'</div><div class="page-card print-state" id="device-now"></div>'+
 '<div class="page-card slot-board" id="slot-board"></div><div class="page-card sensor-panel" id="sensor-panel"></div></div>':start
 root.innerHTML='<div class="page-wrap device-page">'+bar+'<div class="devices-body '+(S.devices.length>1?'has-many':'')+'">'+(S.devices.length>1?side:'')+'<div class="dev-body">'+content+'<div class="page-card queue-card" id="job-queue"></div></div></div></div>'
 if(d)paintDevice(true)
 else syncCameras()
 queueBox()
}
function historyWords(s){return s.online?(lx('Seit')+' ')+time(s.elapsed):lx('Offline')}
function temperature(v,target){return '<b>'+fmt(v,0)+'°</b>'+(target>0?'<small> / '+fmt(target,0)+'°</small>':'')}
import {etaText} from './eta.mjs'
function statusBox(d){
 if(d.type==='storage')return stationOverview(d)
 const s=d.status||{}
 if(!s.online)return ('<div class="line"><h3>'+lx('Druckstatus')+'</h3>')+statusLabel(d)+'</div>'+empty('wifi-off',d.enabled?lx('Keine Verbindung'):lx('Verbindung deaktiviert'),s.message||lx(d.type==='acbridge'?s.error||'Auf aktuellen Druckerstatus warten.':'Prüfe, ob Gerät und Computer im selben Netzwerk erreichbar sind.'),btn('reconnect',lx('Erneut verbinden'),'refresh-cw','',d.id))
 const current=s.active||['finished','failed','cancelled'].includes(s.state)
 const percent=clamp(s.percent||0,0,100)
 const estimate=etaText(s),eta=estimate?.end||''
 const heading=('<div class="line"><h3>'+lx('Druckstatus')+'</h3>')+statusLabel(d)+'</div>'
 let content=''
 if(current){
  content='<div class="current-title"><div class="icon-tile">'+ic('box',23)+'</div><div class="grow"><b class="clip" data-tip="'+h(s.file)+'">'+h(s.file||lx('Druckauftrag'))+'</b><p>'+h(s.layers>0?(lx('Schicht')+' ')+fmt(s.layer,0)+' '+lx('von')+' '+fmt(s.layers,0):s.model||lx('Datei vom Drucker'))+'</p></div></div>'+
  '<div class="job-meter"><div class="line"><strong>'+fmt(percent,0)+' <span>%</span></strong><div'+(estimate?.details?' data-tip="'+h(estimate.details)+'"':'')+'><b>'+h(estimate?.title||deviceStatus(d))+'</b>'+(eta?('<p>'+lx('Ende ca.')+' ')+eta+(' '+lx('Uhr')+'</p>'):'')+'</div></div><div class="meter"><i style="width:'+percent+'%"></i></div></div>'+
  ('<div class="device-summary"><div><small>'+lx('Laufzeit')+'</small><b>')+time(s.elapsed)+('</b></div><div><small>'+lx('Filament')+'</small><b>')+(s.mm!=null?fmt(s.mm/1000,2)+' m':'–')+('</b></div><div><small>'+lx('Tempo')+'</small><b>')+(s.speed!=null?fmt(s.speed,0)+' mm/s':s.speedPercent!=null?fmt(s.speedPercent,0)+' %':'–')+'</b></div></div>'
 }else content='<div class="idle-state">'+ic('circle-check',32)+('<h3>'+lx('Kein aktiver Auftrag')+'</h3><p>'+lx('Druckdateien lassen sich aus der Vorschau übertragen.')+'</p></div>')
 if(!current&&(s.busy||s.attention||s.state==='unknown'))content='<div class="idle-state">'+ic(s.attention?'triangle-alert':'info',30)+'<h3>'+h(deviceStatus(d))+('</h3><p>'+lx('Status direkt am Drucker prüfen.')+'</p></div>')
 if(isDuet(d.type)){
  const issue=duetUploadBlock(d,S.boot.catalog.find(e=>e.id===d.profile))
  const note=s.active?lx('Pausieren, fortsetzen und beenden direkt am Drucker.'):issue||lx('Einfarbige Aufträge kannst du aus der Vorschau starten.')
  const details=[s.board,s.firmware,s.dsfVersion?'DSF '+s.dsfVersion:''].filter(Boolean).join(' · ')
  if(!current&&!s.busy&&!s.attention&&s.state!=='unknown')content='<div class="idle-state">'+ic('cpu',30)+'<h3>'+h(s.phase||lx('Kein aktiver Auftrag'))+'</h3><p>'+h(s.canList?lx('Ordner 0:/gcodes verfügbar'):lx('G-Code-Ordner nicht verfügbar'))+'</p></div>'
  return heading+content+(details?'<p class="copy mb">'+h(details)+'</p>':'')+hint(note,s.active||!issue?'info':'triangle-alert',s.active||!issue?'':'warn')
 }
 if(d.type==='elegoo'){
  const note=s.active?lx('Pausieren, fortsetzen und beenden direkt am Drucker.'):s.uploadIssue||(s.canvas?lx('Mit CANVAS den Druck am Gerät starten.'):lx('Einfarbige Aufträge kannst du aus der Vorschau starten.'))
  return heading+content+hint(note,s.active||s.canUpload?'info':'triangle-alert',s.active||s.canUpload?'':'warn')
 }
 if(d.type==='acbridge'){
  if(!current)return heading+'<div class="idle-state">'+ic(s.canStart?'circle-check':'info',30)+'<h3>'+h(s.model||d.name)+'</h3><p>'+h(s.canStart?lx('Einfarbige Aufträge kannst du aus der Vorschau starten.'):lx(s.startIssue||'Status direkt am Drucker prüfen.'))+'</p></div>'
  const labels={pause:lx('Pausieren'),resume:lx('Fortsetzen'),cancel:lx('Abbrechen')}
  const controls=(s.controls||[]).map(k=>btn('deviceAction',labels[k],{pause:'pause',resume:'play',cancel:'square'}[k],k==='cancel'?'red':'',d.id+'|'+k)).join('')
  return heading+content+(controls?'<div class="device-control">'+controls+'</div>':hint(lx('Nur Anzeige. Diesen Drucker direkt am Gerät bedienen.')))
 }
 if(d.type==='bambu'||d.type==='anycubic'){
  if(!current&&!s.busy&&!s.attention){
   const status=s.canStart?lx('Nach dem Slicen kannst du den Druck aus der Vorschau starten.'):
    s.canUpload?lx('Dateien lassen sich übertragen. Den Druck am Gerät starten.'):
    d.type==='bambu'&&!d.bambuFiles?lx('Aktiviere die Dateiübertragung unter „Verbindung bearbeiten“.'):lx(s.uploadIssue||'Bitte die Meldung direkt am Drucker prüfen.')
   content='<div class="idle-state">'+ic('printer',30)+'<h3>'+h(s.model||d.name)+'</h3><p>'+h(status)+'</p></div>'
  }
  if(s.commandPending)return heading+content+hint(lx('Warte auf die Bestätigung des Druckers …'),'info')
  if(s.readOnly&&!s.attention&&!s.canUpload)return heading+content+hint(lx('Nur Anzeige. Diesen Drucker direkt am Gerät bedienen.'),'info')
 }
 const buttons=s.blocked?hint(lx('Bitte die Meldung direkt am Drucker prüfen.'),'triangle-alert','warn'):s.active?'<div class="device-control">'+(s.state==='paused'?btn('deviceAction',lx('Fortsetzen'),'play','',d.id+'|resume'):btn('deviceAction',lx('Pausieren'),'pause','',d.id+'|pause'))+btn('deviceAction',lx('Abbrechen'),'square','red',d.id+'|cancel')+'</div>':'<div class="row">'+btn('navigate',lx('Modell vorbereiten'),'box','full','prepare')+'</div>'
 return heading+content+(s.error>0?hint((lx('Gerät meldet Fehler')+' ')+s.error,'triangle-alert','warn'):'')+buttons
}
function sensors(d){
 if(d.type==='storage')return stationCopies(d)
 const s=d.status||{}
 const temp=(label,icon,value,goal,cls)=>'<div class="sensor-chip '+(cls||'')+'"><span>'+ic(icon,16)+label+'</span><div>'+(s.online&&value!=null?temperature(value,goal):'<b>–</b>')+'</div></div>'
 return ('<div class="line"><h3>'+lx('Temperaturen')+'</h3>')+btn('tempDetail',lx('Verlauf'),'chart-spline','ghost small',d.id,lx('Verlauf dieser Sitzung'))+'</div>'+
  '<div class="sensor-tile">'+temp(lx('Düse'),'thermometer',s.nozzle,s.targetNozzle,'nozzle')+temp(lx('Bett'),'heater',s.bed,s.targetBed,'bed')+(s.chamber!=null?temp(lx('Kammer'),'box',s.chamber,0,'chamber'):'')+'</div>'+
  '<div class="sensor-note"><div>'+ic('fan',16)+(' '+lx('Lüfter')+' <b>')+(s.online&&s.fan!=null?fmt(s.fan,0)+' %':s.online&&s.fanRpm!=null?fmt(s.fanRpm,0)+(' '+lx('U/min')):'–')+'</b></div><div>'+ic('waves',16)+(' '+lx('Fluss')+' <b>')+(s.online&&s.flow!=null?fmt(s.flow,1)+' mm³/s':s.online&&s.flowPercent!=null?fmt(s.flowPercent,0)+' %':'–')+'</b></div></div>'
}
export function deviceSpools(d){
 if(d.type==='storage')return stationSpools(d)
 const s=d.status||{},slots=realSlots(d)
 const src=slots.find(t=>!t.external)
 const top='<div class="line"><h3>'+(s.ams?'AMS · Filament':s.ace?'ACE · Filament':s.canvas?'CANVAS · Filament':s.cfs?'CFS · Filament':lx('Filamentzufuhr'))+'</h3><div class="row gap12">'+(src?.humidity!=null?'<small class="row gap4">'+ic('droplet',13)+fmt(src.humidity,0)+' %</small>':src?.humidityLevel?'<small class="row gap4">'+ic('droplet',13)+lx('Stufe')+' '+fmt(src.humidityLevel,0)+'/5</small>':'')+(src?.temperature!=null?'<small class="row gap4">'+ic('thermometer',13)+fmt(src.temperature,0)+' °C</small>':'')+ib('navigate','spool',lx('Filamentbestand'),'filaments','tiny')+'</div></div>'
 if(!s.online)return top+('<p class="copy">'+lx('Warte auf die Verbindung zum Drucker.')+'</p>')
 if(d.type==='acbridge')return top+'<p class="copy">'+lx('Keine Filamentbelegung gemeldet.')+'</p>'
 if(!slots.length)return top+'<p class="copy">'+h(s.canvasNote||(d.type==='bambu'?lx('Keine Filamentbelegung gemeldet.'):lx('Plätze werden abgefragt …')))+'</p>'
 const cards=slots.map(x=>{
  const active=x.selected&&s.active,assigned=binding(S.inventory,d.id,x.key)
  const mismatch=assigned&&assigned.signature!==signature(x)
  const sp=assigned?.spool
  const label=x.type||sp?.type||(x.loaded?lx('Spule zuordnen'):lx('Leer'))
  const txt=mismatch?lx('Zuordnung prüfen'):sp?grams(sp.remaining):x.loaded?lx('Verknüpfen'):lx('Kein Filament')
  return '<button type="button" class="slot-tile '+(active?'active':'')+'"'+act('linkSlot',d.id+'|'+x.key,(x.name||channelLabel(x))+(sp?' · '+sp.name:'')+(x.reported!=null?(' '+lx('· Gerät meldet')+' ')+fmt(x.reported,0)+' %':''))+'>'+
   '<div class="slot-top">'+chip(x.color||sp?.color||'#485465',x.slot||'–')+'<b class="clip">'+h(label)+'</b>'+(active?'<i class="led on"></i>':'')+'</div>'+
   '<span class="mini-wind" style="--fil:'+color(x.color||sp?.color,'#44505c')+'"></span>'+
   '<div class="slot-caption"><small class="clip">'+(active?lx('In Gebrauch'):channelLabel(x))+'</small><b class="'+(mismatch?'warn':sp?'':'accent')+' clip">'+h(txt)+'</b></div></button>'
 }).join('')
 return top+'<div class="slot-grid '+(slots.length<=2?'few':'')+'">'+cards+'</div>'+(s.canvasNote?'<small>'+h(s.canvasNote)+'</small>':'')+((s.cfs||s.canvas||s.ams)&&matchesCurrent(d)&&slots.some(t=>t.loaded)?('<div class="line"><small>'+lx('Vom Drucker gemeldet')+'</small>')+btn('syncColors',lx('Auf Platte übernehmen'),'refresh-cw','ghost small')+'</div>':'')
}
function replaceIfChanged(id,s){
 const el=$(id)
 if(!el||el.lastHTML===s)return
 el.innerHTML=s;el.lastHTML=s
}
function paintDevice(force=false){
 if(S.view!=='devices'||!S.currentDevice)return
 const d=S.currentDevice,s=d.status||{}
 if(!force&&Date.now()-lastUpdate<450)return
 lastUpdate=Date.now()
 for(const tile of $$('.card-state')){
  const dev=target(tile.dataset.for)
  if(dev)tile.innerHTML=statusLabel(dev,true)
 }
 replaceIfChanged('#online-count',counts())
 replaceIfChanged('#device-now',statusBox(d))
 replaceIfChanged('#sensor-panel',sensors(d))
 replaceIfChanged('#slot-board',deviceSpools(d))
 replaceIfChanged('#cam-tools',watchTools(d))
 syncCameras()
}
function deviceMenu(id,b){
 const d=target(id)
 if(d.type==='storage')return menu(b,menuItem('renamePrinter',lx('Drucker umbenennen'),'pencil',d.id)+menuItem('editDevice',lx('Drucker bearbeiten'),'settings-2',d.id)+menuItem('useDeviceProfile',lx('Druckerprofil laden'),'box',d.id)+menuItem('offline',lx('Offline-Aufträge'),'receipt-text')+'<hr>'+menuItem('unlink',lx('Drucker entfernen'),'unlink',d.id),244)
 menu(b,menuItem('renamePrinter',lx('Drucker umbenennen'),'pencil',d.id)+menuItem('editDevice',lx('Verbindung bearbeiten'),'settings-2',d.id)+menuItem('reconnect',lx('Neu verbinden'),'refresh-cw',d.id)+menuItem('useDeviceProfile',lx('Druckerprofil laden'),'box',d.id)+(['elegoo','bambu','anycubic','acbridge'].includes(d.type)?'':menuItem('deviceShelf',lx('Druckerspeicher'),'hard-drive',d.id)+(hasHistory(d)?menuItem('deviceHistory',lx('Verlauf abrufen'),'history',d.id,'',!d.status?.online):''))+'<hr>'+menuItem('unlink',lx('Verbindung entfernen'),'unlink',d.id),244)
}
async function applyDevice(value,attached){
 const prev=value.id?target(value.id):null
 const result=attached||await api.setDevice(value)
 if(prev)await call('cameraChanged',prev.id)
 const fresh=result.list.find(d=>d.id===result.id)
 if(prev&&(fresh.ip!==prev.ip||fresh.type!==prev.type||fresh.type==='bambu'&&fresh.serial!==prev.serial||fresh.type==='storage'&&fresh.profile!==prev.profile)){
  for(let [key,item] of Object.entries(S.inventory.assignments||{}))if(item.device===prev.id)delete S.inventory.assignments[key]
  latestHistory.delete(prev.id)
 }
 if(fresh.type==='storage'){
  const keep=new Set(manualSlots(fresh).map(t=>t.key))
  for(const [key,item] of Object.entries(S.inventory.assignments||{}))if(item.device===fresh.id&&!keep.has(item.key))delete S.inventory.assignments[key]
 }
 interruptReceipts(S.inventory,result.id)
 monitor.forget(result.id)
 S.config.device=result.id;S.devices=result.list
 saveSoon()
 header();footer();call('sidebar');devices()
}
function editor(id,pref,setup=false,found=null){
 setup=setup===true
 const dev=id&&target(id)
 const bridge=parent=>connectHome({parent,prior:dev,onlyProfile:setup?S.meta.id:null,done:async result=>{
  await applyDevice({id:dev?.id},result)
  if(!setup&&S.view!=='devices')await navigate('devices')
 }})
 if(dev?.type==='acbridge')return bridge()
 const variant=dev?dev.variant:S.setup.preset
 let choice=variant?'variant@'+variant:(dev?.profile||S.meta.id)
 const type=dev?.cloud==='anycubic'||pref==='acfiles'?'acfiles':dev?.type||found?.type||(pref==='storage'?'storage':pref==='network'&&kobraTwo(S.meta)?'octoprint':
  allowsKobra(S.meta)&&!variant?'anycubic':allowsBambu(S.meta)&&!variant?'bambu':
  (S.meta.v==='BBL'||S.meta.v==='Anycubic')?'storage':
  (S.meta.v==='Creality'||S.meta.k1)&&startSupported('creality',S.meta.model)?'creality':
  allowsElegoo(S.meta)&&!variant?'elegoo':allowsDuet(S.meta)&&!variant?'duet':/^Prusa/i.test(S.meta.v)?'prusalink':
  S.meta.firmware==='klipper'?'moonraker':pref==='network'?'octoprint':'storage')
 const originals=S.boot.catalog.filter(x=>!x.block)
 const variants=(S.profiles.machines||[]).flatMap(item=>{
  const e=originals.find(x=>x.id===item.setup.id)
  if(!e)return []
  try{return [{...e,key:'variant@'+item.id,variant:item.id,custom:item.name,hardware:machineKey(e,item.setup.machine)}]}catch{return []}
 })
 const picks=[...variants,...originals].filter(x=>!setup||(x.key||x.id)===choice)
 const match=x=>(x.custom?'★ '+x.custom+' · ':'')+(x.machine||x.label||x.model+' · '+fmt(x.nozzle,2)+' mm')
 const body=(!dev&&!setup&&pref!=='storage'?'<div id="device-find"></div>':'')+
 '<div class="grid2">'+field('Name','<input name="name" required maxlength="60" value="'+h(dev?.name||found?.nickname||displayPrinter())+'">')+
 field(lx('Verbindung'),'<select name="type">'+Object.entries(adapters).filter(([v])=>v!=='acbridge'||!dev&&(!setup||acceptsCloud(S.meta))).map(([v,n])=>opt(v,n,type)).join('')+'</select>')+'</div>'+
 '<div class="mt20">'+field(lx('Druckerprofil'),('<input type="search" name="modelQuery" placeholder="'+lx('Modell oder Hersteller suchen')+'">'))+
 ('<select class="mt6 full" aria-label="'+lx('Druckerprofil auswählen')+'" name="profile" required></select></div>')+
 '<div id="send-method" class="mt small" aria-live="polite"></div>'+
 '<div id="storage-fields" class="mt20"><div class="grid2">'+field(lx('Eingerichtete Filamentplätze'),'<select name="places"></select>')+'<div id="storage-model" class="row gap12"></div></div><div class="mt">'+hint(lx('Speichere Druckdateien auf USB-Stick oder Speicherkarte. Am Drucker selbst starten. Ohne zusätzliche Kamera bleibt die Einrichtung vollständig offline.'),'usb')+'</div></div>'+
 '<div id="duet-fields" class="mt20">'+hint(lx('Nur im vertrauenswürdigen Heimnetz verwenden. Duet überträgt das Passwort beim Anmelden unverschlüsselt per HTTP. Beim Standalone-Betrieb RepRapFirmware wählen, beim Einplatinencomputer DSF.'),'info')+'<div class="mt" id="duet-model"></div></div>'+
 '<div id="elegoo-fields" class="mt20">'+hint(lx('Für den ursprünglichen Centauri Carbon. Einfarbige Aufträge ohne CANVAS lassen sich direkt starten. Zum Pausieren und Abbrechen den Drucker bedienen.'),'info')+'</div>'+
 '<div id="address-fields" class="grid2 mt20">'+field(lx('Lokale IPv4-Adresse'),'<input name="ip" value="'+h(dev?.ip||found?.ip||'')+'" placeholder="192.168.1.25" maxlength="45" required autocomplete="off">')+
 field(lx('HTTP-Port'),numberInput('port',dev?.port||found?.port||(type==='bambu'?8883:type==='anycubic'?18910:type==='moonraker'?7125:80),1,65535,1,'','required'))+'</div>'+
 '<div id="kobra-fields" class="mt20">'+hint(lx('Aktiviere den LAN-Modus am Kobra. Das geht auch über WLAN. Verwende nur ein vertrauenswürdiges Netz. Anmeldung und Druckdateien laufen über lokales HTTP.'))+
 '<div class="mt">'+toggle('uploadOnly',dev?.uploadOnly===true,lx('Nur übertragen und am Drucker starten'))+'</div>'+
 (dev?.type==='anycubic'?toggle('kobraPair',false,lx('Drucker und Zertifikat erneut prüfen')):'')+'</div>'+
 '<div id="bambu-fields" class="mt20">'+field(lx('Seriennummer'),'<input name="serial" autocomplete="off" required maxlength="32" value="'+h(dev?.serial||found?.serial||'')+'">')+
 '<div class="mt">'+hint(lx('Nutze den LAN-Zugangscode vom Drucker. Für den Direktstart muss die Firmware lokale Druckbefehle zulassen. Je nach Modell ist dafür der Entwicklermodus nötig.'))+'</div>'+
 '<div class="mt">'+toggle('bambuFiles',dev?.bambuFiles===true,lx('Dateiübertragung und Druckstart über LAN einrichten'))+'</div>'+
 (dev?.type==='bambu'?'<details class="mt"><summary>'+lx('Vertrauenswürdige Verbindung')+'</summary><p style="overflow-wrap:anywhere" class="small">SHA-256 · '+h(dev.fingerprint)+'</p>'+(dev.cameraFingerprint?'<p style="overflow-wrap:anywhere" class="small">'+lx('Kamera')+' · '+h(dev.cameraFingerprint)+'</p>':'')+(dev.fileFingerprint?'<p style="overflow-wrap:anywhere" class="small">FTPS · '+h(dev.fileFingerprint)+'</p>':'')+toggle('pairAgain',false,lx('Zertifikat erneut prüfen und Zugangscode neu eingeben'))+'</details>':'')+'</div>'+
 '<div id="prusa-fields" class="grid2 mt">'+field(lx('Anmeldung'),'<select name="auth">'+opt('digest',lx('Benutzername und Passwort'),dev?.auth)+opt('key',lx('API-Schlüssel'),dev?.auth)+'</select>')+field(lx('Benutzername'),'<input name="user" maxlength="80" autocomplete="off" value="'+h(dev?.user||'maker')+'">')+'</div>'+
 '<div id="device-key" class="mt">'+field(lx('API-Schlüssel'),'<input name="apiKey" type="password" maxlength="1024" autocomplete="off" placeholder="'+(dev?.hasKey?lx('Gespeichert · leer lassen zum Behalten'):lx('Optional'))+'">',lx('Bei geänderter Adresse oder Anmeldung erneut eingeben.'))+(dev?.hasKey?'<div class="mt">'+toggle('clearKey',false,lx('Gespeicherte Zugangsdaten entfernen'))+'</div>':'')+'</div>'+
 '<div id="camera-check" class="mt20">'+toggle('cam',dev?!!dev.cameraPath:!['prusalink','storage','acfiles','elegoo','duet','dsf','bambu','anycubic'].includes(type),lx('Kamera anzeigen'))+'</div><div class="mt" id="camera-address">'+field(lx('Lokale IPv4-Adresse der separaten Kamera'),'<input name="cameraIp" maxlength="45" placeholder="192.168.1.50" value="'+h(dev?.cameraIp||'')+'" autocomplete="off">',lx('Unabhängige HTTP-Kamera im eigenen Netzwerk. Zugangsdaten gehören nicht in die Adresse oder den Pfad.'))+'</div><div class="grid2 mt" id="camera-fields">'+
 field(lx('Kamerapfad'),'<input name="cameraPath" value="'+h(dev?.cameraPath||(['storage','elegoo','duet','dsf'].includes(type)?'/':type==='creality'?'/?action=stream':type==='prusalink'?'/api/v1/cameras/snap':'/webcam/?action=stream'))+'" maxlength="255">')+
 field(lx('Kameraport'),numberInput('cameraPort',dev?.cameraPort||(type==='creality'?8080:80),1,65535,1))+
 field(lx('Bildquelle'),'<select name="cameraMode">'+opt('stream',lx('Live-Stream (MJPEG)'),dev?.cameraMode)+opt('snap',lx('Einzelbilder'),dev?.cameraMode||(type==='prusalink'?'snap':'stream'))+'</select>')+
 field(lx('Aktualisieren'),'<select name="cameraRate">'+[2,5,10,15,30,60].map(sec=>opt(sec,(lx('Alle')+' ')+sec+(' '+lx('Sekunden')),dev?.cameraRate||10)).join('')+'</select>')+'</div>'+
 '<div class="mt20" id="adapter-enabled">'+toggle('enabled',dev?.enabled!==false,lx('Beim Start verbinden'))+'</div><div class="mt" id="adapter-note">'+hint(lx('Nur im vertrauenswürdigen Heimnetz verwenden. Die Geräteverbindung läuft über lokales HTTP. Der Kameraweg beginnt mit /.'))+'</div>'
 const d=modal({title:dev?lx('Drucker bearbeiten'):lx('Drucker hinzufügen'),cls:'device-editor',icon:'printer',width:615,body,foot:confirmFoot(dev?lx('Speichern'):lx('Hinzufügen')),submit:async f=>{
  const data=Object.fromEntries(f)
  const selected=picks.find(x=>(x.key||x.id)===data.profile)
  if(!selected)throw Error(lx('Profil auswählen.'))
  data.profile=selected.id
  if(data.type==='acfiles'){
   if(!acceptsCloud(selected))throw Error(lx('Ein kompatibles Anycubic-Druckerprofil wählen.'))
   data.type='storage';data.cloud='anycubic'
  }
  if(data.type==='storage'){
   data.ip='';data.apiKey='';data.enabled=!!data.cam
   if(dev?.type==='storage'&&(dev.profile!==data.profile||+data.places<dev.places)&&Object.values(S.inventory.assignments||{}).some(a=>a.device===dev.id&&(dev.profile!==data.profile||a.slot>+data.places))&&!await ask(lx('Plätze ändern?'),lx('Die Zuordnung der betroffenen Spulen wird gelöst. Bisherige Drucke bleiben erhalten.'),lx('Ändern')))return false
  }
  data.variant=selected.variant||''
  data.hardware=selected.hardware||''
  if(dev&&dev.profile===data.profile&&dev.hardware!==data.hardware&&!await ask(lx('Maschineneinstellungen geändert'),lx('Diese Variante ändert die Zuordnung zum Drucker. Vergleiche Bauraum, Nullpunkt und Firmware mit der Maschine.'),lx('Neu zuordnen')))return false
  const credentialChange=!!dev&&(dev.ip!==data.ip||dev.type!==data.type||+dev.port!==+data.port||data.type==='prusalink'&&(dev.auth!==data.auth||data.auth==='digest'&&dev.user!==data.user))
  if(data.type==='prusalink'&&data.auth==='digest'&&!data.user?.trim())throw Error(lx('PrusaLink-Benutzername angeben.'))
  if(data.type==='prusalink'&&data.enabled&&(!data.apiKey&&(!dev?.hasKey||credentialChange)||data.clearKey))throw Error(lx('Für PrusaLink die am Gerät eingerichteten Zugangsdaten angeben.'))
  if(data.type==='anycubic'){
   data.uploadOnly=!!data.uploadOnly
   data.pairAgain=!!data.kobraPair
  }
  if(data.type==='bambu'){
   data.bambuFiles=!!data.bambuFiles
   data.cameraPath=data.cam?'/snapshot':''
   data.cameraRate=dev?.cameraRate||5
   if(data.enabled&&!data.apiKey&&(data.pairAgain||data.clearKey||!dev?.hasKey||credentialChange||String(data.serial).toUpperCase()!==dev.serial))throw Error(lx('Den LAN-Zugangscode vom Drucker eingeben.'))
  }
  if(data.cam&&!data.cameraPath)throw Error(lx('Kamerapfad angeben oder Kamera deaktivieren.'))
  if(dev&&(dev.ip!==data.ip||dev.type!==data.type||data.type==='bambu'&&String(data.serial).toUpperCase()!==dev.serial)&&!await ask(lx('Adresse ändern?'),lx('Die bisherigen Zuordnungen zwischen Filamentplätzen und Spulen werden gelöst. Bereits erfasste Aufträge bleiben erhalten.'),lx('Adresse ändern')))return false
  await applyDevice({...data,id:dev?.id,enabled:!!data.enabled,cameraPath:data.cam?data.cameraPath:''})
  if(!setup&&S.view!=='devices')await navigate('devices')
 }})
 const inp=name=>$('[name='+name+']',d)
 let autoName=dev||setup?null:inp('name').value
 inp('name').oninput=()=>{autoName=null}
 let original=dev?.places||Math.max(1,S.tools.length),last=choice
 const showMethod=()=>{
  const selected=picks.find(x=>(x.key||x.id)===inp('profile').value)
  const kind=inp('type').value
  const method=$('#send-method',d)
  const preview={type:kind,profile:selected?.id,variant:selected?.variant,hardware:selected?.hardware,
   fileFingerprint:inp('bambuFiles').checked,uploadOnly:inp('uploadOnly').checked}
  let label=''
  if(selected&&kind==='acfiles'){
   label=lx('Kein zweiter Slicer erforderlich. Melde dich über „Anycubic Cloud“ an. Den Druck startest du in der Anycubic-App.')
  }else if(selected&&kind==='storage'){
   if(kobraTwo(selected))label=lx('Ohne IP einrichten. Wähle für WLAN die Anycubic Cloud oder speichere den G-Code auf einen USB-Stick.')
   else if(selected.v==='Anycubic'&&!allowsKobra(selected))label=lx('Dieses Profil nutzt USB oder Speicherkarte. Einen vorhandenen OctoPrint- oder Moonraker-Server kannst du separat auswählen.')
  }else if(selected&&!isDuet(kind)&&kind!=='elegoo'){
   if(!canTransfer(preview))label=lx('Nur Status und Bedienung. Für Druckdateien die LAN-Übertragung aktivieren.')
   else if(kind==='bambu'&&dualBambu(selected.model))label=lx('Druckpaket übertragen. Düse und Start am Gerät bestätigen.')
   else if(canRequestPrint(preview,selected.model))label=lx('Übertragen und direkt drucken, wenn die Firmware den Start erlaubt.')
   else label=lx('Dateien lassen sich übertragen. Den Druck am Gerät starten.')
  }
  method.textContent=label
  if(acceptsCloud(selected)&&['storage','acfiles'].includes(kind)){
   method.innerHTML+='<div class="mt row">'+btn('openCloud','Anycubic Cloud','cloud','small outline',selected.id)+'</div>'
  }
  method.hidden=!label
 }
 inp('bambuFiles').onchange=showMethod
 inp('uploadOnly').onchange=showMethod
 const showPrinter=()=>{
  showMethod()
  const bambu=inp('type').value==='bambu',canCamera=inp('type').value!=='anycubic'&&(!bambu||/^BBL\/Bambu Lab (?:A1|P1)/.test(inp('profile').value))
  $('#camera-check',d).hidden=!canCamera
  inp('cam').disabled=!canCamera
  if(!canCamera)inp('cam').checked=false
  const selected=picks.find(x=>(x.key||x.id)===inp('profile').value)
  $('#duet-model',d).innerHTML=isDuet(inp('type').value)&&selected?hint(duetFileProfile(selected)?lx('Kite prüft den Bauraum und legt die Datei unter 0:/gcodes ab. Direktstart für einfarbige Aufträge.'):lx('Für diese Vorlage sind nur Status und Dateiliste verfügbar.'),'hard-drive'):''
  if(!selected){$('#storage-model',d).innerHTML='';return}
  if(autoName!==null){
   autoName=String(selected.custom||selected.model||selected.machine).slice(0,60)
   inp('name').value=autoName
  }
  const cap=selected.cap
  if(last!==inp('profile').value)original=1
  last=inp('profile').value
  inp('places').innerHTML=Array.from({length:cap},(_,i)=>opt(i+1,i+1===1?lx('1 · Einzelfilament'):(i+1)+' · '+(selected.system||lx('Plätze')),Math.min(original,cap))).join('')
  $('#storage-model',d).innerHTML=printerImage(selected,'small')+'<small>'+[selected.W,selected.D,selected.H].map(v=>fmt(v)).join(' × ')+' mm</small>'
 }
 inp('places').onchange=()=>{original=+inp('places').value}
 const draw=()=>{
  const matches=printerQuery(inp('modelQuery').value)
  const list=picks.filter(x=>inp('type').value==='acfiles'?acceptsCloud(x):inp('type').value==='anycubic'?allowsKobra(x):inp('type').value==='bambu'?allowsBambu(x):isDuet(inp('type').value)?allowsDuet(x):inp('type').value!=='elegoo'||allowsElegoo(x)).filter(x=>matches([match(x),x.v,x.model],x.system))
  const missing=!picks.some(x=>(x.key||x.id)===choice)
  inp('profile').innerHTML=(missing&&list.length?opt('',lx('Variante fehlt · bitte neu auswählen')):'')+list.map(x=>opt(x.key||x.id,match(x),choice)).join('')||('<option value="">'+lx('Kein Treffer')+'</option>')
  showPrinter()
 }
 const offlineChoice=()=>{
  const selected=picks.find(x=>(x.key||x.id)===inp('profile').value)
  if(dev||setup||!kobraTwo(selected)||inp('type').value!=='creality')return
  inp('type').value='storage'
  inp('type').onchange()
 }
 inp('profile').onchange=()=>{showPrinter();offlineChoice()}
 inp('modelQuery').oninput=()=>{draw();if(inp('profile').options.length===1)offlineChoice()}
 draw()
 function fields(){
  const storage=['storage','acfiles'].includes(inp('type').value)
  const bambu=inp('type').value==='bambu'
  const kobra=inp('type').value==='anycubic'
  const elegoo=inp('type').value==='elegoo'
  const duet=isDuet(inp('type').value)
  const cam=inp('cam').checked
  const prusa=inp('type').value==='prusalink'
  const group=(id,visible)=>{
   const el=$('#'+id,d);el.hidden=!visible
   for(const node of $$('input,select',el))node.disabled=!visible
  }
  group('address-fields',!storage)
  group('elegoo-fields',elegoo)
  group('duet-fields',duet)
  group('bambu-fields',bambu)
  group('kobra-fields',kobra)
  inp('port').readOnly=elegoo||bambu||kobra
  inp('port').closest('label').querySelector('span').textContent=bambu?lx('MQTT-Port'):lx('HTTP-Port')
  group('storage-fields',storage)
  $('#storage-fields > .mt',d).hidden=inp('type').value==='acfiles'
  group('camera-address',(storage||duet)&&cam)
  group('camera-fields',cam&&!bambu)
  group('adapter-enabled',!storage)
  group('adapter-note',!storage&&!duet&&!bambu&&!kobra)
  group('prusa-fields',prusa)
  group('device-key',!storage&&!elegoo&&!kobra&&inp('type').value!=='creality')
  inp('cameraIp').required=(storage||duet)&&cam
  const digest=prusa&&inp('auth').value==='digest'
  inp('user').closest('label').hidden=!digest
  inp('apiKey').placeholder=dev?.hasKey&&dev.type===inp('type').value?lx('Gespeichert · leer lassen zum Behalten'):bambu?lx('Zugangscode vom Drucker'):lx('Optional')
  $('#device-key .field span',d).textContent=bambu?lx('LAN-Zugangscode'):duet?lx('Duet-Passwort'):digest?lx('PrusaLink-Passwort'):lx('API-Schlüssel')
  inp('cameraRate').closest('label').hidden=inp('cameraMode').value!=='snap'
 }
 let beforeBridge=type
 inp('type').onchange=()=>{
  const kind=inp('type').value
  if(kind==='acbridge'){
   inp('type').value=beforeBridge
   bridge(d)
   return
  }
  beforeBridge=kind
  const was=inp('profile').value
  if(kind==='acfiles'&&!picks.some(x=>x.id===was&&acceptsCloud(x)))inp('modelQuery').value=''
  if(kind==='bambu'&&!picks.some(x=>x.id===was&&allowsBambu(x)))inp('modelQuery').value=''
  if(kind==='anycubic'&&!picks.some(x=>x.id===was&&allowsKobra(x)))inp('modelQuery').value=''
  if(isDuet(kind)&&!picks.some(x=>x.id===was&&allowsDuet(x)))inp('modelQuery').value=''
  if(kind==='elegoo'&&!picks.some(x=>x.id===was&&allowsElegoo(x)))inp('modelQuery').value=''
  draw()
  if(Array.from(inp('profile').options).some(x=>x.value===was)){
   inp('profile').value=was
   showPrinter()
  }else if(isDuet(kind)){
   if(Array.from(inp('profile').options).some(x=>x.value===S.meta.id))inp('profile').value=S.meta.id
   showPrinter()
  }else if(kind==='elegoo'){
   const usual=picks.find(x=>allowsElegoo(x)&&x.nozzle===.4)
   if(usual&&Array.from(inp('profile').options).some(x=>x.value===usual.id)){inp('profile').value=usual.id;showPrinter()}
  }
  if(kind==='acfiles'&&!picks.some(x=>x.id===was&&acceptsCloud(x))){
   const usual=picks.find(x=>acceptsCloud(x)&&x.model==='Anycubic Kobra 2 Pro')
   if(usual&&Array.from(inp('profile').options).some(x=>x.value===usual.id)){inp('profile').value=usual.id;showPrinter()}
  }
  if(kind==='bambu'&&!/^BBL/.test(was)){
   const usual=picks.find(x=>allowsBambu(x)&&x.nozzle===.4)
   if(usual&&Array.from(inp('profile').options).some(x=>x.value===usual.id)){inp('profile').value=usual.id;showPrinter()}
  }
  if(kind==='anycubic'&&!picks.some(x=>x.id===was&&allowsKobra(x))){
   const usual=picks.find(x=>allowsKobra(x)&&x.model==='Anycubic Kobra S1'&&x.nozzle===.4)
   if(usual&&Array.from(inp('profile').options).some(x=>x.value===usual.id)){inp('profile').value=usual.id;showPrinter()}
  }
  inp('port').value=kind==='bambu'?8883:kind==='anycubic'?18910:kind==='moonraker'?7125:80
  inp('cameraPort').value=kind==='creality'?8080:80
  inp('apiKey').value=''
  inp('cam').checked=!['prusalink','storage','acfiles','elegoo','duet','dsf','bambu','anycubic'].includes(kind)
  inp('cameraMode').value=kind==='prusalink'?'snap':'stream'
  inp('cameraPath').value=['storage','acfiles','elegoo','duet','dsf'].includes(kind)?'/':kind==='creality'?'/?action=stream':kind==='prusalink'?'/api/v1/cameras/snap':'/webcam/?action=stream'
  fields()
 }
 inp('cam').onchange=inp('cameraMode').onchange=fields
 inp('auth').onchange=()=>{inp('apiKey').value='';fields()};fields()
 if(!dev&&!setup&&pref!=='storage'){
  const found=discovery($('#device-find',d),{automatic:true,preferred:()=>inp('profile').value,
   choose:(row,profile)=>{
    inp('type').value=row.type
    inp('modelQuery').value=''
    inp('bambuFiles').checked=false
    inp('uploadOnly').checked=false
    inp('auth').value='digest'
    inp('user').value='maker'
    inp('type').onchange()
    inp('ip').value=row.type==='storage'?'':row.ip
    inp('port').value=String(row.port||80)
    inp('serial').value=row.serial||''
    if(profile&&Array.from(inp('profile').options).some(o=>o.value===profile.id)){
     choice=profile.id
     inp('profile').value=choice
    }else{
     // A server or an unidentified model cannot confirm a hardware profile.
     // Require an explicit selection instead of accepting the first option.
     choice=''
     draw()
     inp('profile').selectedIndex=-1
     if(autoName!==null)inp('name').value=''
    }
    showPrinter()
    fields()
   }
  })
  for(const field of ['ip','port','serial','type']){
   inp(field).addEventListener('input',()=>found?.select(null))
  }
 }
 if(setup){
  inp('modelQuery').closest('label').hidden=true
  inp('profile').setAttribute('aria-readonly','true')
  inp('profile').onchange=()=>{inp('profile').value=choice;showPrinter()}
 }
 return d
}
function deviceChanged(){
 header();footer();call('sidebar');devices()
}
async function unlink(id){
 const d=target(id)
 if(!await ask(lx('Verbindung entfernen?'),'„'+d.name+lx('“ wird auf diesem Computer getrennt. Bisherige Drucke bleiben im Verlauf erhalten.'),lx('Entfernen'),true))return
 const detached=await api.unlink(d.id)
 S.devices=Array.isArray(detached)?detached:detached.list
 if(detached.revoked===false)toast(lx('Lokal entfernt. Bitte widerrufe die Kite-Sitzung auch in Home Assistant.'),'warn',11000)
 if(S.config.printerPictures)delete S.config.printerPictures['device/'+d.id]
 await call('cameraChanged',d.id)
 interruptReceipts(S.inventory,d.id)
 monitor.forget(d.id)
 for(let [key,item] of Object.entries(S.inventory.assignments))if(item.device===id)delete S.inventory.assignments[key]
 if(S.config.device===id)S.config.device=S.devices[0]?.id
 saveSoon();deviceChanged()
}
function queueBox(){
 if(!$('#job-queue'))return
 const items=S.queue
 const head=('<div class="line"><h3>'+lx('Vorgemerkte Aufträge')+' <small> · ')+items.length+'</small></h3><div class="row gap4">'+btn('offline',lx('Offline-Aufträge'),'usb','ghost small')+btn('receipts',lx('Übertragungen'),'send','ghost small')+btn('navigate',lx('Zur Druckplatte'),'box','ghost small','prepare')+'</div></div>'
 const html=items.map((j,i)=>{
  const left=j.device&&S.devices.find(dev=>dev.id===j.device)
  const live=left||S.devices.find(dev=>fitsDevice(dev,j.profile,j.hardware)&&dev.status?.online)
  const disabled=!live?.status?.online||!canTransfer(live)||['elegoo','anycubic','bambu'].includes(live.type)&&!live.status?.canUpload||isDuet(live.type)&&!!duetUploadBlock(live,S.boot.catalog.find(e=>e.id===live.profile))||!fitsDevice(live,j.profile,j.hardware)
  return '<div class="queue-line"><span>'+(i+1)+'</span><div class="grow"><b class="clip">'+h(j.name)+'</b><small class="clip">'+h(left?.name||j.printer||lx('Druckdatei'))+' · '+date(j.when)+'</small></div><div class="row gap4 queue-clr">'+(j.tools||[]).map((t,n)=>j.stats.grams[n]>0?chip(t.color,n+1,'tiny'):'').join('')+'</div><span class="queue-time">'+time(j.stats.seconds)+'</span><span class="queue-size">'+grams(j.stats.total)+'</span><div class="row gap4">'+ib('queueMove','arrow-up',lx('In der Liste nach oben'),i,'tiny',i===0)+ib('queueMove','arrow-down',lx('In der Liste nach unten'),-i-1,'tiny',i===items.length-1)+ib('queueOpen','eye',lx('Vorschau'),j.id)+ib('queueSave','download',lx('Datei speichern'),j.id)+ib('queueMedia','usb',lx('Auf Datenträger kopieren'),j.id)+ib('queueTransfer','send',lx('Druckdatei übertragen'),j.id,'',disabled)+ib('queueForget','trash-2',lx('Entfernen'),j.id,'red')+'</div></div>'
 }).join('')
 $('#job-queue').innerHTML=head+(html||'<div class="queue-empty">'+ic('list-plus',22)+('<p>'+lx('Speichere berechnete Platten über „Für später vormerken“ in der Vorschau.')+'</p></div>'))
}
async function queueOpen(id,what){
 const item=S.queue.find(j=>j.id===id)
 if(!item)throw Error(lx('Auftrag nicht gefunden.'))
 const data=await api.openQueue(id)
 if(what==='save'){
  if(data.issue&&!await ask(lx('Nur als Archivkopie speichern?'),data.issue,lx('Archivkopie speichern')))return
  if(await (data.token?api.saveCode({name:item.name,token:data.token}):api.saveFile({name:item.name,format:'gcode',data:data.code})))toast(lx('Druckdatei gespeichert.'))
 }else if(what==='media'){
  if(data.issue)throw Error(data.issue)
  if(!data.token||data.id!==item.profile||!item.stats||data.hardware!==item.hardware)throw Error(lx('Die Zuordnung dieser älteren Druckdatei ist unbekannt. Bitte neu slicen.'))
  const raw={...item,id:data.id,profile:item.printer,token:data.token,machine:data.machine,bytes:data.bytes}
  call('printMedia',[{index:1,name:item.name,raw}])
 }else if(what==='send'){
  if(data.issue)throw Error(data.issue)
  if(!data.token||data.id!==item.profile||typeof data.hardware!=='string'||data.hardware!==item.hardware)throw Error(lx('Die Zuordnung dieser älteren Druckdatei ist unbekannt. Bitte neu slicen.'))
  const result=await sendPlate({...item,id:data.id,profile:item.printer,token:data.token,machine:data.machine,hardware:data.hardware},{deviceId:item.device})
  if(result){item.sent={at:Date.now(),device:result.id,file:result.filename};saveSoon()}
 }else await call('externalCode',data.code,item.name,{tools:item.tools,process:item.process,profile:item.printer,review:data.issue,queued:data.token,warnings:[...(data.issue?[data.issue]:[]),lx('Vorgemerkter Auftrag. Änderungen am Projekt wirken sich nicht auf diese Druckdatei aus.')]})
}
function moveQueue(v){
 let i=+v>=0?+v:-v-1,j=i+(+v>=0?-1:1)
 if(!S.queue[i]||!S.queue[j])return
 ;[S.queue[i],S.queue[j]]=[S.queue[j],S.queue[i]]
 saveSoon();queueBox()
}
async function queueForget(id){
 const j=S.queue.find(j=>j.id===id)
 if(!j||!await ask(lx('Auftrag entfernen?'),lx('Die lokale Druckdatei „')+j.name+lx('“ aus der Liste löschen. Separat gespeicherte Dateien bleiben erhalten.'),lx('Entfernen'),true))return
 await api.dequeue(id);S.queue.splice(S.queue.indexOf(j),1)
 await saveSoon(true);queueBox()
}

function collectTemps(d,s){
 if(!s.online)return
 let log=sampleData.get(d.id)
 if(!log)sampleData.set(d.id,log=[])
 if(log.length&&Date.now()-log.at(-1).time<1900)return
 log.push({time:Date.now(),nozzle:s.nozzle,bed:s.bed,chamber:s.chamber,targetNozzle:s.targetNozzle,targetBed:s.targetBed})
 if(log.length>1800)log.shift()
 if($('#temp-chart')?.dataset.device===d.id)drawHistory(d.id)
}
const series=[['nozzle','Düse','--warm'],['bed','Bett','--sky'],['chamber','Kammer','--accent']]
function drawHistory(id){
 const seriesLog=sampleData.get(id)||[],box=$('#temp-chart')
 if(!box)return
 const selected=+$('#temp-scale').value*60000,base=Date.now()-selected
 const data=seriesLog.filter(x=>x.time>=base)
 let w=684,h=300
 const temp=Math.max(50,Math.ceil(Math.max(0,...data.map(x=>Math.max(x.nozzle||0,x.bed||0,x.chamber||0,x.targetNozzle||0)))/50)*50)
 const xat=t=>42+(t-base)/selected*(w-58),yat=v=>h-28-v/temp*(h-46)
 let entries=''
 for(let i=0;i<6;i++){
  const y=yat(temp*i/5),x=xat(base+i/5*selected)
  entries+='<path stroke="var(--line)" d="M42 '+y+'H'+(w-12)+'"/><text x="34" y="'+(y+4)+'" text-anchor="end">'+fmt(temp*i/5,0)+'°</text>'+
   '<text x="'+x+'" y="'+(h-5)+'" text-anchor="middle">'+new Date(base+i/5*selected).toLocaleTimeString(numberLocale(),{hour:'2-digit',minute:'2-digit'})+'</text>'
 }
 for(const [key,label,color] of series){
  let path='',prior=0
  for(const s of data){
   if(s[key]==null)continue
   path+=(s.time-prior>16000?'M':'L')+xat(s.time).toFixed(1)+' '+yat(s[key]).toFixed(1);prior=s.time
  }
  entries+='<path stroke="var('+color+')" stroke-linecap="round" stroke-linejoin="round" fill="none" stroke-width="2.7" d="'+path+'"/>'
  if(data.at(-1)?.[key]!=null)entries+='<circle fill="var('+color+')" cx="'+xat(data.at(-1).time)+'" cy="'+yat(data.at(-1)[key])+'" r="3"/>'
 }
 box.innerHTML='<svg viewBox="0 0 '+w+' '+h+('" style="font:11px Inter;fill:var(--muted)" role="img" aria-label="'+lx('Temperaturverlauf')+'">')+entries+'</svg>'
 $('#temp-meta').innerHTML=series.map(([key,label,shade])=>data.at(-1)?.[key]!=null?'<span class="row gap6"><span class="dot-square" style="--key:var('+shade+')"></span>'+label+' · '+fmt(data.at(-1)[key],1)+' °C</span>':'').join('')
}
function tempDetail(id){
 const d=target(id)
 const modalEl=modal({title:lx('Temperaturverlauf'),subtitle:d.name+(' '+lx('· In dieser Sitzung gemessen')),icon:'chart-spline',width:740,body:'<div class="line"><div class="row gap16" id="temp-meta"></div><select id="temp-scale">'+[1,5,15,30,60].map(n=>opt(n,n+' min',5)).join('')+'</select></div><div class="mt20" id="temp-chart" data-device="'+h(d.id)+'"></div>',foot:btn('dismiss',lx('Fertig'),'','primary')})
 $('#temp-scale',modalEl).onchange=()=>drawHistory(d.id)
 drawHistory(d.id)
}
export async function fetchHistory(id,quiet=false){
 let d=target(id)
 if(!d||!d.status?.online||!hasHistory(d)){
  if(quiet)return 0
  throw Error(lx('Verlauf ist nur bei verbundenen Geräten mit Druckhistorie verfügbar.'))
 }
 if(connections.has(d.id))return connections.get(d.id)
 latestHistory.set(d.id,Date.now())
 const request=(async()=>{
  try{
   const data=await api.history(d.id)
   const n=importHistory(S.inventory,d,data)
   if(S.inventory.plans?.length)for(const j of S.inventory.jobs)if(j.device===d.id&&!j.plan)attachReceipt(S.inventory,j)
   await saveSoon(true)
   emit('historyLoaded',{device:d.id,count:n})
   if(!quiet)toast(n?n+(' '+lx('neue Druckaufträge erfasst.')):lx('Der Verlauf ist aktuell.'))
   return n
  }finally{connections.delete(d.id)}
 })()
 connections.set(d.id,request)
 return request
}
function observe({d,status:s,was}){
 collectTemps(d,s)
 if(S.view==='devices'){
  paintDevice(!!was?.online!==!!s.online||s.state!==was?.state||s.slotKey!==was?.slotKey)
  if(!!was?.online!==!!s.online||was?.canUpload!==s.canUpload)queueBox()
 }
 const inv=normalize(S.inventory)
 if(S.config.logJobs===false)return
 if(!s.online&&interruptReceipts(inv,d.id))saveSoon()
 let {job,entry,changed}=monitor.apply(inv,d,s)
 const now=Date.now()
 if(job&&inv.plans.length){
  const tracking=observeReceipt(inv,d,job,now)
  if(tracking.entry){entry=tracking.entry;toast((lx('Verbrauch aus Druckdatei geschätzt ·')+' ')+grams(entry.grams),'info')}
  changed=changed||!!tracking.added
 }
 if(job&&(changed||entry||now-lastTrack>18000)){
  lastTrack=now
  saveSoon()
  if(entry)emit('stock',{job,entry})
  if(changed)emit('historyChange',job)
 }
 const first=!latestHistory.has(d.id)
 const periodic=now-(latestHistory.get(d.id)||0)>15*60000
 if(s.online&&hasHistory(d)&&(first||periodic||(!was?.online&&now-(latestHistory.get(d.id)||0)>30000)||was?.active&&!s.active))fetchHistory(d.id,true).catch(()=>{})
}
export function registerDevices(){
 registerTransfers();registerWatch();registerAlerts()
 use({devices,deviceShelf,stationSync,setupDevice:(id,kind,found)=>editor(id,kind,true,found),addStation:()=>editor(null,'storage'),addNetwork:()=>editor(null,'network'),addDevice:()=>editor(),editDevice:editor,deviceMenu,unlink,
  chooseDevice:id=>{if(S.config.device!==id){S.config.device=id;saveSoon();deviceChanged()}},
  reconnect:id=>target(id).type==='acbridge'?editor(id):applyDevice({...target(id),enabled:true}),
  useDeviceProfile:async id=>{
   const d=target(id),e=catalog(d)
   const item=S.profiles.machines?.find(x=>x.id===d.variant&&x.setup.id===d.profile)
   if(!e||d.variant&&!item||!fitsDevice(d,e.id,machineKey(e,item?.setup.machine))){
    toast(lx('Variante wurde geändert oder gelöscht. Bitte in der Verbindung neu zuordnen.'),'warn')
    return editor(id)
   }
   if(await activatePrinter(d.profile,item)!==false){S.config.device=d.id;saveSoon();await navigate('prepare')}
  },
  deviceHistory:id=>fetchHistory(id),tempDetail,
  deviceAction:async v=>{let [id,cmd]=v.split('|');if(await api.action({id,cmd}))toast(lx('Befehl gesendet. Gerätestatus wird aktualisiert.'),'info')},
  redrawFoot:footer,
  queueMedia:id=>queueOpen(id,'media'),queueSave:id=>queueOpen(id,'save'),queueOpen:id=>queueOpen(id,'open'),queueForget,queueTransfer:id=>queueOpen(id,'send'),queueMove:moveQueue,
  refreshDevice:()=>paintDevice(true),
  monitorReset:()=>{monitor=new Monitor();latestHistory.clear();interruptReceipts(S.inventory)},
  startMonitor:()=>{normalize(S.inventory);call('seedSignals');if(interruptReceipts(S.inventory))saveSoon();for(const d of S.devices)if(d.status?.online)observe({d,status:d.status})}
 })
 on('printer',observe)
 on('cleanup',previous=>{if(previous==='devices')parkCameras()})
 on('backup-restored',()=>{monitor=new Monitor();latestHistory.clear();normalize(S.inventory)})
}
