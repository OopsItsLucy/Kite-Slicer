import {S,api,$,$$,uid,h,ic,btn,field,hint,opt,modal,grams,time,fmt,use,call,toast,err,chip,shortProcess} from './base.mjs'

import {stationCheckList} from '../core/station.mjs'
import {fitsDevice} from '../core/machine.mjs'

const size=n=>n>=1024**3?fmt(n/1024**3,2)+' GB':n>=1024**2?fmt(n/1024**2,2)+' MB':n>=1024?fmt(n/1024,1)+' KB':fmt(n,0)+' B'
const iconText=(icon,l)=>ic(icon,16)+h(l)
const action=(id,label,icon,cls='')=>'<button type="button" class="btn '+cls+'" data-media="'+id+'">'+iconText(icon,label)+'</button>'
const workingBody=()=>'<div class="media-progress" aria-live="polite"><div class="line"><strong data-status>Datei vorbereiten</strong><small data-value></small></div><progress max="1" value="0" aria-label="Kopierfortschritt"></progress><p data-printfile></p></div>'
const updateProgress=(d,p)=>{
 const el=$('.media-progress',d)
 if(!el)return
 const label=({write:'Druckdatei schreiben',publish:'Auf Datenträger kopieren',read:'Kopie zurücklesen und prüfen'})[p.step]||'Datenträger prüfen'
 $('[data-status]',el).textContent=(p.total>1?p.index+' / '+p.total+' · ':'')+label
 $('[data-value]',el).textContent=size(p.bytes)+' / '+size(p.max)
 $('[data-printfile]',el).textContent=p.filename||''
 $('progress',el).value=p.max>0?p.bytes/p.max:0
}

export async function offlineProof(proof){
 const task=uid()
 const d=modal({title:'Datei mit Beleg vergleichen',subtitle:proof.filename,icon:'file-check',width:520,cls:'media-dialog',closable:false,
  body:workingBody(),foot:action('stop','Abbrechen','x')})
 const cancel=()=>{
  $('[data-media=stop]',d).disabled=true
  api.media({op:'stop',task}).catch(e=>toast(err(e),'error'))
 }
 d.addEventListener('cancel',cancel)
 $('[data-media=stop]',d).onclick=cancel
 const unsubscribe=api.onMedia(p=>{if(p.task===task)updateProgress(d,p)})
 try{return await api.media({op:'proof',proof,task})}
 finally{unsubscribe();d.close()}
}
function entry(row,file,finished=false){
 const p=row.raw
 const colors=p.tools?.map((t,i)=>p.stats.grams?.[i]>0?chip(t.color,i+1,'tiny'):'').join('')||''
 const info=[p.process?shortProcess(p.process):'',grams(p.stats.total),time(p.stats.seconds)].filter(Boolean).join(' · ')
 const name=file?file.filename:'Zielordner wählen'
 const title=finished?'Prüfsumme der gesamten Datei · SHA-256':'Dateiname auf dem Datenträger'
 return '<div class="media-row"><b class="media-num">'+String(row.index).padStart(2,'0')+'</b>'+
 '<div class="media-name"><b class="clip" title="'+h(row.name)+'">'+h(row.name)+'</b><small class="clip">'+h(info)+'</small></div>'+
 '<div class="media-colors">'+colors+'</div>'+
 '<div class="media-filename"><b class="clip" title="'+title+'">'+h(name)+'</b><small>'+
 (file?(file.adjusted?'Name schon belegt · ':finished?ic('check',13)+'Geprüft · ':'')+size(file.bytes):size(p.bytes||0))+'</small></div></div>'
}
function currentRows(){
 const raw=S.view==='preview'?S.preview:S.previews.get(S.plate?.id)
 if(!raw?.token||raw.external)throw Error('Zuerst eine eigene Druckplatte slicen.')
 const index=Math.max(1,S.plates.findIndex(x=>x.id===raw.plate)+1)
 return [{index,name:raw.name||S.name,raw}]
}

function stockList(d,rows){
 if(!d)return '<p>Wähle einen Drucker, um die zugeordneten Spulen mit der Planung zu vergleichen.</p>'
 const needs=stationCheckList(d,rows.map(r=>r.raw),S.inventory)
 if(!needs?.length)return '<p>Für diesen Auftrag fehlen vergleichbare Materialangaben.</p>'
 return needs.map(t=>'<div>'+chip(t.color||'#81909f',t.slot,'tiny')+'<strong class="clip">'+h(t.name||t.material||'Platz '+t.slot)+'</strong><span>'+h(grams(t.grams)+(t.spool?' / '+grams(t.remaining):''))+'</span><small class="'+(t.issues.length?'warning':'')+'">'+
 (t.issues.length?h(t.issues.join(' · ')):ic('check',13)+' '+(t.twin?'Zweiter Kopf · geplante Spule':'Bedarf / Restmenge · nach Zuordnung'))+'</small></div>').join('')
}
export function printMedia(rows,initialStation){
 if(S.working)throw Error('Berechnung läuft noch.')
 if(!Array.isArray(rows))rows=currentRows()
 if(!rows.length||rows.some(r=>!r.raw?.token||r.raw.external))throw Error('Zuerst die ausgewählten Platten slicen.')
 if($('.media-dialog[open]'))return
 call('stopPreview')
 const first=rows[0].raw
 if(rows.some(r=>first.id!==r.raw.id||first.hardware!==r.raw.hardware))throw Error('Nur Platten für dieselbe Druckervariante zusammen kopieren.')
 const anycubic=first.id?.startsWith('Anycubic/')
 const k2=first.id?.includes('Kobra 2 Pro ')
 const packets=!anycubic&&rows.every(r=>r.raw.hasPacket)
 const prefer=packets&&first.id?.startsWith('BBL/')?'packet':'code'
 rows=rows.map((r,i)=>({...r,order:r.order??i+1,digits:r.digits??(rows.length>=100?3:2)}))
 const items=rows.map(({raw,index,name,order,digits})=>({index,token:raw.token,name,order,digits}))
 const stations=S.devices.filter(d=>d.type==='storage'&&fitsDevice(d,first.id,first.hardware))
 const station=stations.find(d=>typeof initialStation==='string'&&d.id===initialStation)||(stations.length===1?stations[0]:S.view==='devices'?stations.find(d=>d.id===S.currentDevice?.id):null)
 const compare=stations.length?'<div class="media-station">'+field('Spulen abgleichen','<select name="station">'+opt('','Ohne Abgleich',station?.id||'')+stations.map(x=>opt(x.id,x.name,station?.id)).join('')+'</select>','Lokale Zuordnungen · ohne Abzug')+'<div class="media-stock" aria-live="polite">'+stockList(station,rows)+'</div></div>':''
 const total=rows.reduce((s,v)=>s+v.raw.stats.total,0)
 const body='<div class="media-setup"><div class="media-destination"><div class="media-disk">'+ic('hard-drive',24)+'</div><div class="grow"><b class="clip" data-target>USB-Stick, Speicherkarte oder Ordner</b><small data-space>Nur der ausgewählte Ordner wird verwendet.</small></div>'+action('folder','Ordner wählen','folder-open','outline')+'</div>'+
 '<div class="media-fields">'+field('Kurzname für alle Platten · optional','<input name="prefix" placeholder="Namen der Platten verwenden" maxlength="60" autocomplete="off">')+
 field('Dateiformat','<select name="format"'+(packets?'':' disabled')+'>'+opt('code','G-Code (.gcode)',prefer)+(packets?opt('packet','Druckpaket (.gcode.3mf)',prefer):'')+'</select>')+'</div>'+
 '<div class="media-list"></div><div class="media-sum line"><div><b>'+rows.length+(rows.length===1?' Druckdatei':' Druckdateien')+'</b> · '+grams(total)+'</div><b data-total></b></div>'+
 compare+'<div class="media-message" role="status"></div><div class="media-fine">'+
 (k2?'<p><b>Kobra 2 Pro</b> · Am besten direkt auf den Stick schreiben. Nutze höchstens zwei Ordnerebenen und die Endung .gcode.</p>':'')+
 '<p>Die Dateinamen beginnen mit der Druckreihenfolge und enden mit einer kurzen Kennung. Vorhandene Dateien bleiben erhalten. Die Kopie wird mit der berechneten Datei verglichen.</p></div></div>'+
 '<div class="media-running" hidden>'+workingBody()+'<p class="copy">Lass den Datenträger bis zum Abschluss angeschlossen. Beim Abbrechen bleiben bereits geprüfte Dateien erhalten.</p></div>'+
 '<div class="media-result" hidden></div>'
 let target,plan,task,working=false,checking=false,choosing=false,closed=false,revision=0,timer,unsubscribe
 const foot=action('back','Zurück','arrow-left','ghost')+'<span class="grow"></span>'+action('copy','Kopieren und prüfen','hard-drive-download','primary')
 const d=modal({title:'Auf Datenträger kopieren',subtitle:first.profile||first.machine,icon:'usb',cls:'media-dialog',body,width:765,foot,closable:false,onClose:()=>{
  closed=true;unsubscribe?.();clearTimeout(timer)
  if(!checking&&target)api.media({op:'forget',key:target.key}).catch(()=>{})
 }})
 unsubscribe=api.onMedia(p=>{if(p.task===task)updateProgress(d,p)})
 const q=selector=>$(selector,d)
 const control=id=>q('[data-media='+id+']')
 const message=html=>q('.media-message').innerHTML=html
 const list=()=>{q('.media-list').innerHTML=rows.map((r,i)=>entry(r,plan?.rows[i])).join('')}
 const buttons=()=>{if(control('folder'))control('folder').disabled=choosing||checking||working
  if(control('copy'))control('copy').disabled=choosing||checking||working||!plan||plan.required>plan.free}
 const schedule=(delay=180)=>{
  if(closed||working)return
  revision++;plan=null;clearTimeout(timer);buttons()
  if(!target||choosing||checking)return
  timer=setTimeout(inspect,delay)
 }
 async function inspect(){
  if(!target||choosing||checking||closed||working)return
  const serial=revision
  checking=true;buttons()
  try{
   const proposed=await api.media({op:'plan',key:target.key,prefix:q('[name=prefix]').value,format:q('[name=format]').value,items})
   if(serial!==revision||closed)return
   plan=proposed;list()
   q('[data-total]').textContent=size(plan.bytes)
   q('[data-space]').textContent=size(plan.free)+' frei · '+size(plan.required)+' mit Platz für die Zwischenkopie erforderlich'
   const warnings=[]
   if(plan.free<plan.required)warnings.push('Freier Speicherplatz reicht nicht für die Kopie aus.')
   if(anycubic&&target.depth>2)warnings.push('Der Zielordner liegt tiefer als zwei Ebenen. Am Drucker kann der Dateiname fehlen.')
   if(plan.rows.some(r=>r.adjusted))warnings.push('Bereits vorhandene Dateinamen haben für diese Kopie einen Zusatz bekommen.')
   message(warnings.length?hint(warnings.join(' '),'triangle-alert','warn'):'')
  }catch(e){if(serial===revision&&!closed){message(hint(err(e),'triangle-alert','warn'));list()}}
  finally{
   checking=false;buttons()
   if(closed)api.media({op:'forget',key:target.key}).catch(()=>{})
   else if(serial!==revision)schedule(20)
  }
 }
 async function folder(){
  if(checking||choosing||working)return
  choosing=true;buttons()
  try{
   const selection=await api.media({op:'folder'})
   if(selection){
    target=selection
    q('[data-target]').textContent=target.name;q('[data-target]').title=target.name
    q('[data-space]').textContent=size(target.free)+' frei'
    control('folder').innerHTML=iconText('folder-open','Ändern')
   }
  }catch(e){toast(err(e),'error')}
  finally{choosing=false;schedule(0)}
 }
 const cancel=()=>{
  if(working&&control('stop')){
   control('stop').disabled=true
   api.media({op:'stop',task}).catch(e=>toast(err(e),'error'))
  }else if(!working&&!choosing)d.close()
 }
 async function start(){
  if(choosing||checking||working||!plan||plan.free<plan.required)return
  working=true;task=uid()
  clearTimeout(timer)
  q('.media-setup').hidden=true
  q('.media-running').hidden=false
  q('.dialog-foot').innerHTML=action('stop','Abbrechen','x')
  control('stop').onclick=cancel
  let result
  try{
   result=await api.media({op:'copy',key:target.key,id:plan.id,task})
  }catch(e){toast(err(e),'error')}
  finally{q('.media-running').hidden=true}
  if(!result){
   working=false
   q('.media-setup').hidden=false;q('.dialog-foot').innerHTML=foot;bindFoot()
   schedule(0)
   return
  }
  const done=result.files||[],copied=done.map(file=>({file,p:rows.find(r=>r.index===file.index).raw}))
  const pending=rows.filter(r=>!done.some(f=>f.index===r.index))
  let receipt,recordWarning=''
  if(done.length)try{receipt=await call('recordOffline',copied)}
  catch(e){recordWarning='Kopie gespeichert. Der lokale Beleg konnte nicht gespeichert werden. '+err(e)}
  working=false
  const ok=!pending.length
  const box=q('.media-result')
  box.innerHTML='<div class="media-feedback '+(ok?'':'incomplete')+'">'+ic(ok?'circle-check-big':'circle-alert',29)+
   '<div><h3>'+h(ok?(done.length===1?'Druckdatei geprüft':done.length+' Druckdateien geprüft'):result.cancelled?'Kopieren abgebrochen':'Kopie unvollständig')+'</h3>'+
   '<p>'+h(ok?'Alle Dateien stimmen mit den vorbereiteten Daten überein.':(done.length+' von '+rows.length+' Dateien geprüft.'))+'</p></div></div>'+
   (result.error&&!result.cancelled?hint('Platte '+result.failed+' · '+result.error,'triangle-alert','warn'):'')+
   (done.length?'<div class="media-list">'+done.map(f=>entry(rows.find(r=>r.index===f.index),f,true)).join('')+'</div>':'')+
   (recordWarning?hint(recordWarning,'triangle-alert','warn'):'')+
   (done.length?'<details class="media-hashes"><summary>Prüfsummen anzeigen</summary>'+done.map(f=>'<div><b>'+h(f.filename)+'</b><code>'+h(f.sha256)+'</code></div>').join('')+'</details>':'')+
   '<div class="media-fine"><p><b>'+h(target.name)+'</b> · Externe Datenträger über das Betriebssystem auswerfen, bevor du sie abziehst.</p>'+
   (done.length?'<p>Die Dateiprüfung bestätigt die Kopie. Kontrolliere vor dem Start am Drucker die Maschine, Düse und eingelegten Materialien. Es wurde kein Filament abgebucht.</p>':'')+'</div>'
  box.hidden=false
  q('.dialog-foot').innerHTML=(receipt?.ids?.length?action('receipts','Offline-Aufträge','receipt-text','ghost'):'')+
   (done.length?action('proof','Noch einmal prüfen','file-check','ghost'):'')+'<span class="grow"></span>'+
   (pending.length?action('retry','Restliche kopieren','refresh-cw'):'')+action('done','Fertig','check','primary')
  control('done').onclick=()=>d.close()
  if(control('receipts'))control('receipts').onclick=()=>{d.close();call('offline',receipt.ids.length===1?receipt.ids[0]:undefined)}
  if(control('retry'))control('retry').onclick=()=>{d.close();printMedia(pending,q('[name=station]')?.value)}
  if(control('proof'))control('proof').onclick=async()=>{
   let item=done[0]
   if(done.length>1){
    item=await new Promise(resolve=>modal({title:'Datei zum Prüfen auswählen',width:460,icon:'file-check',body:field('Erwartete Datei','<select name="file">'+done.map((f,i)=>opt(i,f.filename,0)).join('')+'</select>'),foot:btn('dismiss','Zurück')+'<button type="submit" class="btn primary">Weiter</button>',
      submit:f=>{resolve(done[+f.get('file')])},onClose:()=>resolve(null)}))
   }
   if(!item)return
   try{
    const equal=await offlineProof(item)
    if(equal!==null)toast(equal?'Die ausgewählte Datei stimmt mit der Kopie überein.':'Die Datei stimmt nicht überein. Prüfe, ob du die richtige Datei ausgewählt hast.',equal?'done':'warn')
   }catch(e){toast(err(e),'error')}
  }
 }
 function bindFoot(){
  control('back').onclick=cancel
  control('copy').onclick=()=>start().catch(e=>{working=false;toast(err(e),'error')})
 }
 d.addEventListener('cancel',cancel)
 const compareStation=q('[name=station]')
 if(compareStation)compareStation.onchange=()=>{q('.media-stock').innerHTML=stockList(stations.find(x=>x.id===compareStation.value),rows)}
 q('[name=prefix]').oninput=()=>schedule()
 q('[name=format]').onchange=()=>schedule(0)
 control('folder').onclick=folder
 bindFoot();list();buttons()
}
export function registerMedia(){use({printMedia,offlineProof})}
