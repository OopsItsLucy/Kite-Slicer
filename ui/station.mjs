import {S,h,ic,tag,btn,chip,act,fmt,time,grams,call,toast,modal,hint,opt,confirmFoot,date,clone} from './base.mjs'
import {plateSetup} from './document.mjs'
import {reshapeMaterials} from '../core/plate-materials.mjs'
import {acceptsCloud} from '../core/anycubic-cloud.mjs'
import {canShare} from './anycubic.mjs'
import {lx,isEnglish} from './language.mjs'
import {stationMaterials,manualSlots,manualTool} from '../core/station.mjs'
import {offlineReceipts} from '../core/offline-records.mjs'
import {binding} from '../core/ledger.mjs'
import {materialIssue} from '../core/material-guard.mjs'
import {materialAt} from '../core/variant.mjs'
import {growMatrix} from '../core/channels.mjs'
import {palette} from './channels.mjs'
import {edit,matchesCurrent} from './document.mjs'
import {printerImage} from './sidebar.mjs'
const entry=d=>S.boot.catalog.find(e=>e.id===d.profile)
export function stationPoster(d){
 const e=entry(d)
 const size=S.profiles.machines?.find(m=>m.id===d.variant&&m.setup.id===d.profile)?.setup.machine?.size
 const dims=size?[size.width,size.depth,size.height]:e?[e.W,e.D,e.H]:[]
 return '<div class="station-poster"><div class="station-cover">'+(e?printerImage(e,'',true,d):ic('printer',54))+'</div><div class="station-details">'+tag(d.cloud==='anycubic'?'Anycubic Cloud · WLAN':lx('USB / Speicherkarte'))+
 '<h2>'+h(e?.model||'Druckerprofil prüfen')+'</h2><p>'+h(dims.map(n=>fmt(n)).join(' × '))+' mm · Düse '+fmt(e?.nozzle,2)+' mm</p>'+
 '<p>'+fmt(d.places,0)+(d.places===1?' Filamentplatz':' Filamentplätze')+(d.places>1&&e?.system?' · '+h(e.system):'')+'</p>'+
 '<div class="mt">'+btn('editDevice','Separate Kamera einrichten','video','small outline',d.id)+'</div></div></div>'
}
export function stationOverview(d){
 const match=matchesCurrent(d)
 const sliced=match&&S.previews.get(S.plate?.id)
 const ready=!!sliced?.token&&!sliced.external
 if(acceptsCloud(d)){
  const t=(de,en)=>isEnglish()?en:de
  const send=ready&&canShare(sliced)
  const title=send?sliced.name:!match?t('Profil auswählen','Select profile'):t('Druck vorbereiten','Prepare a print')
  const share=send?btn('shareCloud',t('G-Code an Anycubic Cloud','Share to Anycubic Cloud'),'cloud-upload','primary full'):
   match?btn('navigate',t('Druck vorbereiten','Prepare a print'),'box','primary full','prepare'):btn('useDeviceProfile',t('Druckerprofil laden','Load profile'),'box','primary full',d.id)
  return '<div class="line"><h3>Anycubic Cloud</h3>'+ic('cloud',20,'accent')+'</div><div class="station-job">'+
   (ready?'<small>'+h(t('Berechnete Platte','Sliced plate'))+'</small>':'')+'<h3 class="clip">'+h(title)+'</h3>'+
   (ready?'<div class="row gap12">'+ic('clock',16)+time(sliced.stats.seconds)+ic('spool',16)+grams(sliced.stats.total)+'</div>':'')+
   '<p class="copy">'+h(ready&&!send?t('Mehrere Filamente bitte lokal übertragen.','Use local transfer for multiple filaments.'):
   t('Übertrage G-Code per WLAN ohne IP-Adresse. Starte den Druck in der Anycubic-App. USB bleibt verfügbar.','Send G-code over Wi-Fi without an IP. Start the job in the Anycubic app. You can still use USB.'))+
   '</p></div><div class="column">'+share+btn('openCloud',t('Konto und Dateien','Account and files'),'cloud','full',d.profile)+
   (ready?btn('printMedia',t('Auf USB-Stick kopieren','Copy to USB'),'usb','full'):'')+btn('offline',lx('Offline-Aufträge'),'receipt-text','full')+'</div>'
 }
 const primary=match?ready?btn('printMedia','Auf Datenträger kopieren','usb','primary full'):btn('navigate','Druck vorbereiten','box','primary full','prepare'):btn('useDeviceProfile','Druckerprofil laden','box','primary full',d.id)
 return '<div class="line"><h3>Druck über Datei</h3>'+ic('hard-drive',18,'dim')+'</div><div class="station-job">'+
 (ready?'<small>Berechnete Platte</small><h3 class="clip">'+h(sliced.name)+'</h3><div class="row gap12">'+ic('clock',16)+time(sliced.stats.seconds)+ic('spool',16)+grams(sliced.stats.total)+'</div>':'<h3>Direkt am Gerät starten</h3>')+
 '<p class="copy">Wähle die Datei am Drucker aus. Temperatur und Fortschritt werden nicht übertragen. Trage das Ergebnis nach dem Druck bei den Offline-Aufträgen ein.</p></div><div class="column">'+primary+
 btn('offline','Offline-Aufträge','receipt-text','full')+'</div>'
}
export function stationCopies(d){
 const recent=offlineReceipts(S.inventory).filter(r=>r.profile===d.profile).sort((a,b)=>b.at-a.at)
 return '<div class="line"><h3>Kopien für dieses Profil</h3><small>'+fmt(recent.length,0)+'</small></div>'+
 (recent.length?'<div class="station-copies">'+recent.slice(0,3).map(r=>'<button type="button" class="row gap12"'+act('offline',r.id)+'>'+ic('file-check',17,'accent')+'<span class="grow"><b class="clip">'+h(r.filename)+'</b><small>'+date(r.at,true)+'</small></span>'+ic('chevron-right',15)+'</button>').join('')+'</div>':
 '<p class="copy mt">Geprüfte Kopien siehst du hier nach dem ersten Export über „Datenträger“.</p>')
}
export function stationSpools(d){
 const slots=manualSlots(d)
 const attached=slots.map(x=>binding(S.inventory,d.id,x.key)?.spool)
 const can=matchesCurrent(d)&&attached.some(Boolean)
 return '<div class="line"><h3>Spulen am Drucker</h3>'+btn('navigate','Lager','spool','ghost small','filaments')+'</div><div class="station-spools">'+
 slots.map((x,i)=>{
  const spool=attached[i]
  return '<button type="button" class="row gap12"'+act('linkSlot',d.id+'|'+x.key,'Platz '+x.slot+' · Zuordnung von Hand')+'>'+chip(spool?.color||'#54677A',x.slot)+'<span class="grow"><b class="clip">'+h(spool?.name||'Spule zuordnen')+'</b><small class="clip">'+h(spool?spool.type+' · '+grams(spool.remaining):'Platz '+x.slot)+'</small></span>'+ic(spool?'link-2':'plus',16)+'</button>'
 }).join('')+'</div><div class="line gap12"><small>Manuell zugeordnet · kein automatischer Abzug</small>'+btn('stationSync','Ins Projekt übernehmen','arrow-up-right','outline small',d.id,'Materialprofile und Plätze abgleichen',!can)+'</div>'
}
export function stationSync(id){
 const d=S.devices.find(x=>x.id===id)
 if(!d||!matchesCurrent(d))throw Error('Zuerst das richtige Druckerprofil wählen.')
 const rows=stationMaterials(d,S.inventory,S.meta,plateSetup()).filter(r=>r.spool)
 if(!rows.length)throw Error('Zuerst eine Spule verknüpfen.')
 const serial=S.serial
 const fields=rows.map(({slot,spool:s,choices,selected})=>{
  const options=choices.filter(c=>!c.issue)
  return '<div class="station-map">'+chip(s.color,slot)+'<div class="grow"><b class="clip">'+h(s.name)+'</b><small>'+h(s.type)+' · '+grams(s.remaining)+'</small></div>'+
  '<select name="slot'+slot+'" aria-label="Materialprofil für Platz '+slot+'">'+opt('','Nicht ändern',selected||'')+options.map(c=>opt(c.name,c.name.split('@')[0].trim(),selected)).join('')+'</select></div>'+
  (!options.length?hint(choices[0]?.issue||'Für diese Materialart und den Durchmesser fehlt ein passendes Druckprofil.','triangle-alert','warn'):'')
 }).join('')
 const body='<div class="column">'+fields+'</div><div class="mt">'+hint('Jede Spule behält ihre Platznummer. Die Auswahl übernimmt Farbe, Preis und Dichte. Vorhandene Anpassungen bleiben bei identischem Materialprofil erhalten. Prüfe bei Farbwechseln anschließend die Spülmatrix.')+'</div>'+
 (rows.at(-1).slot>S.tools.length?'<div class="mt">'+hint('Fehlende Zwischenplätze werden mit dem Standardfilament angelegt. Setze unbestückte Plätze nicht für die Druckdatei ein.','triangle-alert','warn')+'</div>':'')
 modal({title:'Spulen ins Projekt übernehmen',subtitle:d.name,icon:'spool',width:670,cls:'station-transfer',body,
  foot:confirmFoot('Im Projekt verwenden','check'),submit:async f=>{
   if(serial!==S.serial||!matchesCurrent(d)||!S.devices.includes(d))throw Error('Drucker oder Platte hat sich geändert. Auswahl erneut öffnen.')
   const tools=clone(S.tools)
   let changed=0
   for(const row of rows){
    const name=f.get('slot'+row.slot)
    if(!name)continue
    if(binding(S.inventory,d.id,'slot'+row.slot)?.spool!==row.spool)throw Error('Spule wurde geändert. Auswahl erneut öffnen.')
    while(tools.length<row.slot)tools.push({material:S.meta.fil,color:palette[tools.length%palette.length],overrides:{}})
    tools[row.slot-1]=manualTool(row,name);changed++
   }
   if(!changed)throw Error('Mindestens ein Material wählen.')
   if(tools.length>S.meta.cap)throw Error('Zu viele Filamentplätze für dieses Profil.')
   const spools=new Set()
   for(const [i,t] of tools.entries()){
    if(t.spool&&spools.has(t.spool))throw Error('Eine Spule ist mehreren Plätzen im Projekt zugeordnet. Zuordnung im Filamentmenü prüfen.')
    if(t.spool)spools.add(t.spool)
    const issue=materialIssue(S.meta,materialAt(S.meta,t.material,i+1),S.setup.bed,t.overrides||{},tools.length)
    if(issue)throw Error('Platz '+(i+1)+' · '+issue)
   }
   const matrix=growMatrix(S.supply.matrix,tools.map(t=>t.color),null,S.meta.flush)
   await call('navigate','prepare')
   edit('Spulen vom Drucker übernehmen',()=>reshapeMaterials(S.plates,S.plate,S.setup,tools,matrix,null,S.meta.flush),'settings')
   toast(changed===1?'Eine Spule übernommen.':changed+' Spulen übernommen.')
  }})
}
