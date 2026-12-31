import {S,api,$,$$,uid,h,ic,ib,btn,act,opt,field,hint,tag,numberInput,toggle,modal,confirmFoot,menu,menuItem,textPrompt,ask,clone,clamp,fmt,grams,time,money,date,chip,readable,shortMat,run,use,emit,on,call,toast,saveSoon,color,err,empty} from './base.mjs'
import {machineKey,fitsDevice} from '../core/machine.mjs'
import {bed,edit,select,matchesCurrent} from './document.mjs'
import {header,footer,deviceStatus,navigate} from './shell.mjs'
import {printerImage,displayPrinter} from './sidebar.mjs'
import {activatePrinter} from './profiles.mjs'
import {normalize,binding,channel,signature,usageFor,isActive,importHistory,Monitor} from '../core/ledger.mjs'

const adapters={creality:'Creality LAN',moonraker:'Klipper · Moonraker',octoprint:'OctoPrint'}
const latestHistory=new Map(),sampleData=new Map()
const connections=new Map()
let stopped=new Set(),videoKey,lastStatus,lastUpdate=0,lastTrack=0,tracks,monitor=new Monitor()
const target=(id)=>S.devices.find(x=>x.id===id)||S.currentDevice
const catalog=d=>S.boot.catalog.find(x=>x.id===d.profile)
const sameBox=s=>s.slots?.find(t=>t.key===s.slotKey)
export function channelLabel(s){return s.external?'Extern':s.slot?'Platz '+s.slot:'Direkt'}
export function realSlots(d){
 const s=d?.status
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
  return '<button type="button" class="device-card '+(dev.id===d.id?'current':'')+'"'+act('chooseDevice',dev.id)+'>'+(e?printerImage(e):ic('printer'))+
   '<span class="grow"><b class="clip">'+h(dev.name)+'</b><small class="clip">'+h(e?.model||adapters[dev.type])+'</small><span class="card-state" data-for="'+h(dev.id)+'">'+statusLabel(dev,true)+'</span></span>'+ic('chevron-right',16)+'</button>'
 }).join('')
}
function devices(){
 if(S.view!=='devices')return
 normalize(S.inventory)
 releaseVideo()
 const d=S.currentDevice,online=S.devices.filter(d=>d.status?.online).length
 const root=$('#page')
 const bar='<div class="page-title"><div><h1>Drucker</h1><p id="online-count">'+(d?online+' von '+S.devices.length+' verbunden':'Geräte im lokalen Netzwerk')+'</p></div><div class="row">'+btn('navigate','Verlauf','history','','history')+btn('addDevice','Drucker hinzufügen','plus','primary')+'</div></div>'
 const side='<div class="device-list"><div class="column">'+pickerCards()+'</div><div class="device-notice">'+ic('shield-check',17)+'<p>Lokale Verbindung<br>Geräte und Schlüssel bleiben auf diesem Computer.</p></div></div>'
 const start='<div class="page-card">'+empty('printer','Deinen Drucker verbinden','Füge einen Netzwerkdrucker mit seiner lokalen IP-Adresse hinzu. Du kannst auch offline slicen und Druckdateien speichern.',btn('addDevice','Verbindung einrichten','plus','primary'))+'</div>'
 const header=d?'<div class="line dev-head"><div class="row gap12">'+printerImage(catalog(d)||{},'small')+'<div class="grow"><h2 class="clip">'+h(d.name)+'</h2><p class="clip">'+h(adapters[d.type])+' · '+h(d.ip)+'</p></div></div><div class="row gap4">'+(!matchesCurrent(d)?btn('useDeviceProfile','Profil laden','box','small',d.id):tag('Profil aktiv','good'))+ib('editDevice','settings-2','Verbindung bearbeiten',d.id)+ib('deviceMenu','ellipsis','Gerätemenü',d.id)+'</div></div>':''
 const content=d?'<div class="device-board"><div class="dev-camera page-card">'+header+'<div id="cam-slot"></div><div class="cam-buttons" id="cam-tools"></div></div><div class="page-card print-state" id="device-now"></div>'+
 '<div class="page-card slot-board" id="slot-board"></div><div class="page-card sensor-panel" id="sensor-panel"></div></div>':start
 root.innerHTML='<div class="page-wrap device-page">'+bar+'<div class="devices-body '+(S.devices.length>1?'has-many':'')+'">'+(S.devices.length>1?side:'')+'<div class="dev-body">'+content+'<div class="page-card queue-card" id="job-queue"></div></div></div></div>'
 videoKey='';lastStatus=''
 if(d)paintDevice(true)
 queueBox()
}
function historyWords(s){return s.online?'Seit '+time(s.elapsed):'Offline'}
function temperature(v,target){return '<b>'+fmt(v,0)+'°</b>'+(target>0?'<small> / '+fmt(target,0)+'°</small>':'')}
function statusBox(d){
 const s=d.status||{}
 if(!s.online)return '<div class="line"><h3>Druckstatus</h3>'+statusLabel(d)+'</div>'+empty('wifi-off',d.enabled?'Keine Verbindung':'Verbindung deaktiviert',s.message||'Prüfe, ob Gerät und Computer im selben Netzwerk erreichbar sind.',btn('reconnect','Erneut verbinden','refresh-cw','',d.id))
 const current=s.active||['finished','failed','cancelled'].includes(s.state)
 const percent=clamp(s.percent||0,0,100)
 const eta=s.active&&s.left>0?new Date(Date.now()+s.left*1000).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}):''
 const heading='<div class="line"><h3>Druckstatus</h3>'+statusLabel(d)+'</div>'
 let content=''
 if(current){
  content='<div class="current-title"><div class="icon-tile">'+ic('box',23)+'</div><div class="grow"><b class="clip" data-tip="'+h(s.file)+'">'+h(s.file||'Druckauftrag')+'</b><p>'+h(s.layers>0?'Schicht '+fmt(s.layer,0)+' von '+fmt(s.layers,0):s.model||'Datei vom Drucker')+'</p></div></div>'+
  '<div class="job-meter"><div class="line"><strong>'+fmt(percent,0)+' <span>%</span></strong><div><b>'+h(s.active&&s.left>0?'Noch '+time(s.left):deviceStatus(d))+'</b>'+(eta?'<p>Ende ca. '+eta+' Uhr</p>':'')+'</div></div><div class="meter"><i style="width:'+percent+'%"></i></div></div>'+
  '<div class="device-summary"><div><small>Laufzeit</small><b>'+time(s.elapsed)+'</b></div><div><small>Filament</small><b>'+(s.mm!=null?fmt(s.mm/1000,2)+' m':'–')+'</b></div><div><small>Tempo</small><b>'+(s.speed!=null?fmt(s.speed,0)+' mm/s':'–')+'</b></div></div>'
 }else content='<div class="idle-state">'+ic('circle-check',32)+'<h3>Kein aktiver Auftrag</h3><p>Druckdateien lassen sich aus der Vorschau übertragen.</p></div>'
 const buttons=s.active?'<div class="device-control">'+(s.state==='paused'?btn('deviceAction','Fortsetzen','play','',d.id+'|resume'):btn('deviceAction','Pausieren','pause','',d.id+'|pause'))+btn('deviceAction','Abbrechen','square','red',d.id+'|cancel')+'</div>':'<div class="row">'+btn('navigate','Modell vorbereiten','box','full','prepare')+'</div>'
 return heading+content+(s.error>0?hint('Gerät meldet Fehler '+s.error,'triangle-alert','warn'):'')+buttons
}
function sensors(d){
 const s=d.status||{}
 const temp=(label,icon,value,goal,cls)=>'<div class="sensor-chip '+(cls||'')+'"><span>'+ic(icon,16)+label+'</span><div>'+(s.online&&value!=null?temperature(value,goal):'<b>–</b>')+'</div></div>'
 return '<div class="line"><h3>Temperaturen</h3>'+btn('tempDetail','Verlauf','chart-spline','ghost small',d.id,'Verlauf dieser Sitzung')+'</div>'+
  '<div class="sensor-tile">'+temp('Düse','thermometer',s.nozzle,s.targetNozzle,'nozzle')+temp('Bett','heater',s.bed,s.targetBed,'bed')+(s.chamber!=null?temp('Kammer','box',s.chamber,0,'chamber'):'')+'</div>'+
  '<div class="sensor-note"><div>'+ic('fan',16)+' Lüfter <b>'+(s.online&&s.fan!=null?fmt(s.fan,0)+' %':'–')+'</b></div><div>'+ic('waves',16)+' Fluss <b>'+(s.online&&s.flow!=null?fmt(s.flow,1)+' mm³/s':'–')+'</b></div></div>'
}
export function deviceSpools(d){
 const s=d.status||{},slots=realSlots(d)
 const src=slots.find(t=>!t.external)
 const top='<div class="line"><h3>'+(s.cfs?'CFS · Filament':'Filamentzufuhr')+'</h3><div class="row gap12">'+(src?.humidity!=null?'<small class="row gap4">'+ic('droplet',13)+fmt(src.humidity,0)+' %</small>':'')+(src?.temperature!=null?'<small class="row gap4">'+ic('thermometer',13)+fmt(src.temperature,0)+' °C</small>':'')+ib('navigate','spool','Filamentbestand','filaments','tiny')+'</div></div>'
 if(!s.online)return top+'<p class="copy">Warte auf die Verbindung zum Drucker.</p>'
 if(!slots.length)return top+'<p class="copy">Plätze werden abgefragt …</p>'
 const cards=slots.map(x=>{
  const active=x.selected&&s.active,assigned=binding(S.inventory,d.id,x.key)
  const mismatch=assigned&&assigned.signature!==signature(x)
  const sp=assigned?.spool
  const label=x.type||sp?.type||(x.loaded?'Spule zuordnen':'Leer')
  const txt=mismatch?'Zuordnung prüfen':sp?grams(sp.remaining):x.loaded?'Verknüpfen':'Kein Filament'
  return '<button type="button" class="slot-tile '+(active?'active':'')+'"'+act('linkSlot',d.id+'|'+x.key,(x.name||channelLabel(x))+(sp?' · '+sp.name:'')+(x.reported!=null?' · Gerät meldet '+fmt(x.reported,0)+' %':''))+'>'+
   '<div class="slot-top">'+chip(x.color||sp?.color||'#485465',x.slot||'–')+'<b class="clip">'+h(label)+'</b>'+(active?'<i class="led on"></i>':'')+'</div>'+
   '<span class="mini-wind" style="--fil:'+color(x.color||sp?.color,'#44505c')+'"></span>'+
   '<div class="slot-caption"><small class="clip">'+(active?'In Gebrauch':channelLabel(x))+'</small><b class="'+(mismatch?'warn':sp?'':'accent')+' clip">'+h(txt)+'</b></div></button>'
 }).join('')
 return top+'<div class="slot-grid '+(slots.length<=2?'few':'')+'">'+cards+'</div>'+(s.cfs&&matchesCurrent(d)?'<div class="line"><small>Vom Drucker gemeldet</small>'+btn('syncColors','Auf Platte übernehmen','refresh-cw','ghost small')+'</div>':'')
}
function releaseVideo(){
 const image=$('#camera-live')
 if(image){image.onload=null;image.onerror=null;image.removeAttribute('src');image.remove()}
 videoKey=''
}
function camera(d,force=false){
 const slot=$('#cam-slot')
 if(!slot)return
 const active=!!d.status?.online&&!!d.cameraPath&&!stopped.has(d.id)
 const key=d.id+active+(d.status?.online?'on':'off')
 if(videoKey===key&&!force)return
 releaseVideo();videoKey=key
 const placeholder=stopped.has(d.id)?'Kamera angehalten':!d.status?.online?'Drucker offline':'Keine Kamera eingerichtet'
 slot.innerHTML='<div id="video-frame" class="camera-frame"><div class="cam-placeholder">'+ic(active?'loader-circle':'video-off',34,active?'spin':'')+'<span>'+h(active?'Kamera wird verbunden …':placeholder)+'</span></div></div>'
 if(!active)return
 const frame=$('#video-frame')
 const img=new Image()
 img.id='camera-live';img.alt='Livebild von '+d.name
 img.hidden=true;img.draggable=false
 frame.append(img)
 img.onload=()=>{
  if(!img.isConnected)return
  img.hidden=false
  $('.cam-placeholder',frame)?.remove()
  if(!$('.live-label',frame))frame.insertAdjacentHTML('beforeend','<span class="live-label"><i></i>LIVE</span>'+ib('cameraFull','maximize','Vollbild','','cam-zoom'))
 }
 img.onerror=()=>{
  if(!frame.isConnected)return
  img.remove()
  frame.innerHTML='<div class="cam-placeholder">'+ic('video-off',32)+'<span>Kein Kamerabild erreichbar</span>'+btn('retryCamera','Neu verbinden','refresh-cw','small')+'</div>'
 }
 img.src='/video/'+encodeURIComponent(d.id)+'?v='+Date.now()
}
function cameraTools(d){
 let off=stopped.has(d.id)
 const toggle=btn('cameraStop',off?'Kamera starten':'Kamera anhalten',off?'video':'video-off','ghost small',d.id,'',!d.cameraPath||!d.status?.online)
 const light=d.type==='creality'?btn('deviceAction',d.status?.light?'Licht an':'Licht aus',d.status?.light?'lightbulb':'lightbulb-off','ghost small '+(d.status?.light?'lit':''),d.id+'|'+(d.status?.light?'lightOff':'lightOn'),'Beleuchtung umschalten',!d.status?.online):''
 return '<div class="row gap4">'+toggle+ib('retryCamera','refresh-cw','Kamera erneut laden','','tiny',!d.cameraPath||!d.status?.online)+ib('cameraShot','camera','Kamerabild speichern','','tiny',off||!d.cameraPath||!d.status?.online)+'</div>'+light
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
 replaceIfChanged('#online-count',S.devices.filter(d=>d.status?.online).length+' von '+S.devices.length+' verbunden')
 replaceIfChanged('#device-now',statusBox(d))
 replaceIfChanged('#sensor-panel',sensors(d))
 replaceIfChanged('#slot-board',deviceSpools(d))
 replaceIfChanged('#cam-tools',cameraTools(d))
 camera(d)
}
function deviceMenu(id,b){
 const d=target(id)
 menu(b,menuItem('editDevice','Verbindung bearbeiten','settings-2',d.id)+menuItem('reconnect','Neu verbinden','refresh-cw',d.id)+menuItem('useDeviceProfile','Druckerprofil laden','box',d.id)+menuItem('deviceHistory','Verlauf abrufen','history',d.id,'',!d.status?.online||d.type==='octoprint')+'<hr>'+menuItem('unlink','Verbindung entfernen','unlink',d.id),244)
}
async function cameraShot(){
 const img=$('#camera-live')
 if(!img?.naturalWidth)throw Error('Noch kein Kamerabild empfangen.')
 const c=document.createElement('canvas')
 c.width=img.naturalWidth;c.height=img.naturalHeight
 c.getContext('2d').drawImage(img,0,0)
 const blob=await new Promise(r=>c.toBlob(r,'image/png'))
 if(!blob)throw Error('Kein Bild gespeichert.')
 if(await api.saveFile({name:'Kamera-'+Date.now(),data:new Uint8Array(await blob.arrayBuffer()),format:'png'}))toast('Kamerabild gespeichert.')
}

async function applyDevice(value){
 const prev=value.id?target(value.id):null
 const result=await api.setDevice(value)
 if(prev&&(value.ip!==prev.ip||value.type!==prev.type)){
  for(let [key,item] of Object.entries(S.inventory.assignments||{}))if(item.device===prev.id)delete S.inventory.assignments[key]
  latestHistory.delete(prev.id)
 }
 monitor.forget(result.id)
 S.config.device=result.id;S.devices=result.list
 saveSoon()
 header();footer();call('sidebar');devices()
}
function editor(id){
 const dev=id&&target(id)
 const variant=dev?dev.variant:S.setup.preset
 const choice=variant?'variant@'+variant:(dev?.profile||S.meta.id)
 const type=dev?.type||((S.meta.v==='Creality'||S.meta.k1)?'creality':'moonraker')
 const originals=S.boot.catalog.filter(x=>!x.block)
 const variants=(S.profiles.machines||[]).flatMap(item=>{
  const e=originals.find(x=>x.id===item.setup.id)
  if(!e)return []
  try{return [{...e,key:'variant@'+item.id,variant:item.id,custom:item.name,hardware:machineKey(e,item.setup.machine)}]}catch{return []}
 })
 const picks=[...variants,...originals]
 const match=x=>(x.custom?'★ '+x.custom+' · ':'')+(x.machine||x.label||x.model+' · '+fmt(x.nozzle,2)+' mm')
 const body='<div class="grid2">'+field('Name','<input name="name" required maxlength="60" value="'+h(dev?.name||displayPrinter())+'">')+
 field('Verbindung','<select name="type">'+Object.entries(adapters).map(([v,n])=>opt(v,n,type)).join('')+'</select>')+'</div>'+
 '<div class="mt20">'+field('Druckerprofil','<input type="search" name="modelQuery" placeholder="Modell oder Hersteller suchen">')+
 '<select class="mt6 full" aria-label="Druckerprofil auswählen" name="profile" required></select></div>'+
 '<div class="grid2 mt20">'+field('Lokale IPv4-Adresse','<input name="ip" value="'+h(dev?.ip||'')+'" placeholder="192.168.1.25" maxlength="45" required autocomplete="off">')+
 field('HTTP-Port',numberInput('port',dev?.port|| (type==='moonraker'?7125:80),1,65535,1,'','required'))+'</div>'+
 '<div id="device-key" class="mt">'+field('API-Schlüssel','<input name="apiKey" type="password" maxlength="1024" autocomplete="off" placeholder="'+(dev?.hasKey?'Gespeichert · leer lassen zum Behalten':'Optional')+'">','Nach einer Änderung von Adresse oder Port bitte erneut eingeben.')+(dev?.hasKey?'<div class="mt">'+toggle('clearKey',false,'Gespeicherten Schlüssel entfernen')+'</div>':'')+'</div>'+
 '<div class="mt20">'+toggle('cam',dev?!!dev.cameraPath:true,'Kamera anzeigen')+'</div><div class="grid2 mt" id="camera-fields">'+
 field('Kamerapfad','<input name="cameraPath" value="'+h(dev?.cameraPath||(type==='creality'?'/?action=stream':'/webcam/?action=stream'))+'" maxlength="255">')+
 field('Kameraport',numberInput('cameraPort',dev?.cameraPort||(type==='creality'?8080:80),1,65535,1))+'</div>'+
 '<div class="mt20">'+toggle('enabled',dev?.enabled!==false,'Beim Start verbinden')+'</div><div class="mt">'+hint('Nur im vertrauenswürdigen Heimnetz verwenden. Die Geräteverbindung läuft über lokales HTTP. Der Kameraweg beginnt mit /.')+'</div>'
 const d=modal({title:dev?'Verbindung bearbeiten':'Drucker verbinden',icon:'wifi',width:585,body,foot:confirmFoot(dev?'Speichern':'Hinzufügen'),submit:async f=>{
  const data=Object.fromEntries(f)
  const selected=picks.find(x=>(x.key||x.id)===data.profile)
  if(!selected)throw Error('Profil auswählen.')
  data.profile=selected.id
  data.variant=selected.variant||''
  data.hardware=selected.hardware||''
  if(dev&&dev.profile===data.profile&&dev.hardware!==data.hardware&&!await ask('Maschineneinstellungen geändert','Diese Variante ändert die Zuordnung zum Drucker. Vergleiche Bauraum, Nullpunkt und Firmware mit der Maschine.','Neu zuordnen'))return false
  if(data.cam&&!data.cameraPath)throw Error('Kamerapfad angeben oder Kamera deaktivieren.')
  if(dev&&(dev.ip!==data.ip||dev.type!==data.type)&&!await ask('Adresse ändern?','Die bisherigen Zuordnungen zwischen Filamentplätzen und Spulen werden gelöst. Bereits erfasste Aufträge bleiben erhalten.','Adresse ändern'))return false
  await applyDevice({...data,id:dev?.id,enabled:!!data.enabled,cameraPath:data.cam?data.cameraPath:''})
  if(S.view!=='devices')await navigate('devices')
 }})
 const inp=name=>$('[name='+name+']',d)
 const draw=()=>{
  const keys=inp('modelQuery').value.toLowerCase().split(/\s+/)
  const list=picks.filter(x=>keys.every(k=>(match(x)+' '+x.v+' '+x.model+' '+x.nozzle).toLowerCase().includes(k)))
  const missing=!picks.some(x=>(x.key||x.id)===choice)
  inp('profile').innerHTML=(missing&&list.length?opt('','Variante fehlt · bitte neu auswählen'):'')+list.map(x=>opt(x.key||x.id,match(x),choice)).join('')||'<option value="">Kein Treffer</option>'
 }
 inp('modelQuery').oninput=draw;draw()
 function fields(){
  $('#device-key',d).hidden=inp('type').value==='creality'
  $('#camera-fields',d).hidden=!inp('cam').checked
 }
 inp('type').onchange=()=>{
  const kind=inp('type').value
  inp('port').value=kind==='moonraker'?7125:80
  inp('cameraPort').value=kind==='creality'?8080:80
  inp('cameraPath').value=kind==='creality'?'/?action=stream':'/webcam/?action=stream'
  fields()
 }
 inp('cam').onchange=fields;fields()
}
function deviceChanged(){
 header();footer();call('sidebar');devices()
}
async function unlink(id){
 const d=target(id)
 if(!await ask('Verbindung entfernen?','„'+d.name+'“ wird auf diesem Computer getrennt. Bisherige Drucke bleiben im Verlauf erhalten.','Entfernen',true))return
 S.devices=await api.unlink(d.id)
 monitor.forget(d.id)
 for(let [key,item] of Object.entries(S.inventory.assignments))if(item.device===id)delete S.inventory.assignments[key]
 if(S.config.device===id)S.config.device=S.devices[0]?.id
 saveSoon();deviceChanged()
}
function queueBox(){
 if(!$('#job-queue'))return
 const items=S.queue
 const head='<div class="line"><h3>Vorgemerkte Aufträge <small> · '+items.length+'</small></h3>'+btn('navigate','Zur Druckplatte','box','ghost small','prepare')+'</div>'
 const html=items.map((j,i)=>{
  const left=j.device&&S.devices.find(dev=>dev.id===j.device)
  const live=left||S.devices.find(dev=>fitsDevice(dev,j.profile,j.hardware)&&dev.status?.online)
  const disabled=!live?.status?.online||!fitsDevice(live,j.profile,j.hardware)
  return '<div class="queue-line"><span>'+(i+1)+'</span><div class="grow"><b class="clip">'+h(j.name)+'</b><small class="clip">'+h(left?.name||j.printer||'Druckdatei')+' · '+date(j.when)+'</small></div><div class="row gap4 queue-clr">'+(j.tools||[]).map((t,n)=>j.stats.grams[n]>0?chip(t.color,n+1,'tiny'):'').join('')+'</div><span class="queue-time">'+time(j.stats.seconds)+'</span><span class="queue-size">'+grams(j.stats.total)+'</span><div class="row gap4">'+ib('queueMove','arrow-up','In der Liste nach oben',i,'tiny',i===0)+ib('queueMove','arrow-down','In der Liste nach unten',-i-1,'tiny',i===items.length-1)+ib('queueOpen','eye','Vorschau',j.id)+ib('queueSave','download','Datei speichern',j.id)+ib('queueTransfer','send','Druckdatei übertragen',j.id,'',disabled)+ib('queueForget','trash-2','Entfernen',j.id,'red')+'</div></div>'
 }).join('')
 $('#job-queue').innerHTML=head+(html||'<div class="queue-empty">'+ic('list-plus',22)+'<p>Speichere berechnete Platten über „Für später vormerken“ in der Vorschau.</p></div>')
}
async function queueOpen(id,what){
 const item=S.queue.find(j=>j.id===id)
 if(!item)throw Error('Auftrag nicht gefunden.')
 const data=await api.openQueue(id)
 if(what==='save'){
  if(await api.saveFile({name:item.name,format:'gcode',data:data.code}))toast('Druckdatei gespeichert.')
 }else if(what==='send'){
  if(!data.token||data.id!==item.profile||typeof data.hardware!=='string'||data.hardware!==item.hardware)throw Error('Die Zuordnung dieser älteren Druckdatei ist unbekannt. Bitte neu slicen.')
  const list=S.devices.filter(d=>fitsDevice(d,data.id,data.hardware)&&d.status?.online)
  if(!list.length)throw Error('Kein passender Drucker verbunden.')
  const d=modal({title:'Auftrag übertragen',subtitle:item.name,icon:'send',width:475,
   body:field('Zielgerät','<select name="id">'+list.map(x=>opt(x.id,x.name+' · '+x.ip,item.device)).join('')+'</select>')+
   '<div class="mt">'+hint('Vor dem Druck prüfen, ob Düse, Bett und Material noch zur vorbereiteten Datei passen. Der Druck startet nicht automatisch.')+'</div>'+
   '<div class="mt column">'+(item.tools||[]).map((t,i)=>item.stats.grams[i]>0?'<span class="row">'+chip(t.color,i+1)+h(t.material)+' · '+grams(item.stats.grams[i])+'</span>':'').join('')+'</div>',
   foot:confirmFoot('Weiter'),submit:async f=>{
    const v=await api.upload({id:f.get('id'),token:data.token,name:item.name})
    if(!v)return false
    item.sent={at:Date.now(),device:f.get('id'),file:v};saveSoon();toast('Druckdatei übertragen.')
   }})
 }else await call('externalCode',data.code,item.name,{tools:item.tools,process:item.process,profile:item.printer,warnings:['Vorgemerkter Auftrag. Änderungen am Projekt wirken sich nicht auf diese Druckdatei aus.']})
}
function moveQueue(v){
 let i=+v>=0?+v:-v-1,j=i+(+v>=0?-1:1)
 if(!S.queue[i]||!S.queue[j])return
 ;[S.queue[i],S.queue[j]]=[S.queue[j],S.queue[i]]
 saveSoon();queueBox()
}
async function queueForget(id){
 const j=S.queue.find(j=>j.id===id)
 if(!j||!await ask('Auftrag entfernen?','Die lokale Druckdatei „'+j.name+'“ aus der Liste löschen. Separat gespeicherte Dateien bleiben erhalten.','Entfernen',true))return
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
   '<text x="'+x+'" y="'+(h-5)+'" text-anchor="middle">'+new Date(base+i/5*selected).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})+'</text>'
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
 box.innerHTML='<svg viewBox="0 0 '+w+' '+h+'" style="font:11px Inter;fill:var(--muted)" role="img" aria-label="Temperaturverlauf">'+entries+'</svg>'
 $('#temp-meta').innerHTML=series.map(([key,label,shade])=>data.at(-1)?.[key]!=null?'<span class="row gap6"><span class="dot-square" style="--key:var('+shade+')"></span>'+label+' · '+fmt(data.at(-1)[key],1)+' °C</span>':'').join('')
}
function tempDetail(id){
 const d=target(id)
 const modalEl=modal({title:'Temperaturverlauf',subtitle:d.name+' · In dieser Sitzung gemessen',icon:'chart-spline',width:740,body:'<div class="line"><div class="row gap16" id="temp-meta"></div><select id="temp-scale">'+[1,5,15,30,60].map(n=>opt(n,n+' min',5)).join('')+'</select></div><div class="mt20" id="temp-chart" data-device="'+h(d.id)+'"></div>',foot:btn('dismiss','Fertig','','primary')})
 $('#temp-scale',modalEl).onchange=()=>drawHistory(d.id)
 drawHistory(d.id)
}
export async function fetchHistory(id,quiet=false){
 let d=target(id)
 if(!d||!d.status?.online||d.type==='octoprint'){
  if(quiet)return 0
  throw Error('Verlauf ist nur bei verbundenen Geräten mit Druckhistorie verfügbar.')
 }
 if(connections.has(d.id))return connections.get(d.id)
 latestHistory.set(d.id,Date.now())
 const request=(async()=>{
  try{
   const data=await api.history(d.id)
   const n=importHistory(S.inventory,d,data)
   await saveSoon(true)
   emit('historyLoaded',{device:d.id,count:n})
   if(!quiet)toast(n?n+' neue Druckaufträge erfasst.':'Der Verlauf ist aktuell.')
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
  if(!!was?.online!==!!s.online)queueBox()
 }
 const inv=normalize(S.inventory)
 if(S.config.logJobs===false)return
 const {job,entry,changed}=monitor.apply(inv,d,s)
 const now=Date.now()
 if(job&&(changed||entry||now-lastTrack>18000)){
  lastTrack=now
  saveSoon()
  if(entry)emit('stock',{job,entry})
  if(changed)emit('historyChange',job)
 }
 const first=!latestHistory.has(d.id)
 const periodic=now-(latestHistory.get(d.id)||0)>15*60000
 if(s.online&&d.type!=='octoprint'&&(first||periodic||(!was?.online&&now-(latestHistory.get(d.id)||0)>30000)||was?.active&&!s.active))fetchHistory(d.id,true).catch(()=>{})
 if(changed&&was?.active&&!s.active&&S.config.printNotice!==false)toast(d.name+' · '+deviceStatus(d),s.state==='finished'?'done':'info')
}
export function registerDevices(){
 use({devices,addDevice:()=>editor(),editDevice:editor,deviceMenu,unlink,
  chooseDevice:id=>{if(S.config.device!==id){S.config.device=id;saveSoon();deviceChanged()}},
  reconnect:id=>applyDevice({...target(id),enabled:true}),
  useDeviceProfile:async id=>{
   const d=target(id),e=catalog(d)
   const item=S.profiles.machines?.find(x=>x.id===d.variant&&x.setup.id===d.profile)
   if(!e||d.variant&&!item||!fitsDevice(d,e.id,machineKey(e,item?.setup.machine))){
    toast('Variante wurde geändert oder gelöscht. Bitte in der Verbindung neu zuordnen.','warn')
    return editor(id)
   }
   if(await activatePrinter(d.profile,item)!==false){S.config.device=d.id;saveSoon();await navigate('prepare')}
  },
  deviceHistory:id=>fetchHistory(id),tempDetail,
  deviceAction:async v=>{let [id,cmd]=v.split('|');if(await api.action({id,cmd}))toast('Befehl gesendet. Gerätestatus wird aktualisiert.','info')},
  cameraStop:id=>{stopped.has(id)?stopped.delete(id):stopped.add(id);paintDevice(true)},
  retryCamera:()=>{const d=S.currentDevice;stopped.delete(d.id);camera(d,true);paintDevice(true)},
  cameraShot,cameraFull:()=>{const el=$('#video-frame');return document.fullscreenElement?document.exitFullscreen():el.requestFullscreen()},
  queueSave:id=>queueOpen(id,'save'),queueOpen:id=>queueOpen(id,'open'),queueForget,queueTransfer:id=>queueOpen(id,'send'),queueMove:moveQueue,
  refreshDevice:()=>paintDevice(true),
  monitorReset:()=>{monitor=new Monitor();latestHistory.clear()},
  startMonitor:()=>{normalize(S.inventory);for(const d of S.devices)if(d.status?.online)observe({d,status:d.status})}
 })
 on('printer',observe)
 on('cleanup',previous=>{if(previous==='devices')releaseVideo()})
 on('backup-restored',()=>{monitor=new Monitor();latestHistory.clear();normalize(S.inventory)})
}
