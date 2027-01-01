import { $,h,ic,loadIcons,fmt,time,grams,shortMat } from '../base.mjs'
import { setLanguage,isEnglish } from '../language.mjs'
import { accentFor } from '../../core/workspace-style.mjs'
const api=window.kiteCloud
const t=(de,en)=>isEnglish()?en:de
const root=document.documentElement
const [{details:d,settings,state}]=await Promise.all([api.info(),loadIcons()])
setLanguage(settings.language)
root.dataset.theme=settings.theme
if(settings.accent){
 const c=accentFor(settings.accent,settings.theme)
 root.style.setProperty('--accent',c.accent)
 root.style.setProperty('--hot',c.accent)
 root.style.setProperty('--on',c.on)
}
const job=!!d.filename
const label=(id,icon,copy)=>$(id).innerHTML=ic(icon,16)+h(copy)
const text=(id,copy)=>$(id).textContent=copy
const summary=[shortMat(d.material),d.grams>0?grams(d.grams):'',d.seconds?time(d.seconds):''].filter(Boolean).join(' · ')
const size=d.bytes<1024*1024?fmt(Math.ceil(d.bytes/1024),0)+' KB':fmt(d.bytes/1024**2,1)+' MB'
$('#job').innerHTML='<h2>'+h(d.model)+'</h2><small>'+h(t('Düse','Nozzle')+' '+fmt(d.nozzle,2)+' mm'+(job?' · '+summary:''))+'</small>'+
 (job?'<div class="filename">'+ic('file-code-2',21)+'<span>'+h(d.filename)+'<small>'+h(size)+'</small></span></div>':'')+
 (d.warnings?.length?'<details open><summary>'+h(t('Druckhinweise','Print checks'))+'</summary>'+d.warnings.map(x=>'<p>'+h(x)+'</p>').join('')+'</details>':'')
$('#path').innerHTML='<img src="/assets/mark.svg" height="44" width="44" alt=""><i></i><span>'+ic('cloud-upload',41)+'</span><i></i>'+ic('printer',38)
label('#close','x',t('Schließen','Close'))
label('#reload','refresh-cw',t('Dateien','Files'))
$('#reload').title=t('Dateibereich neu laden','Reload cloud files')
label('#forget','log-out',t('Abmelden','Sign out'))
$('#forget').title=t('Anmeldung auf diesem Gerät entfernen','Remove this sign-in from this device')
label('#usb','usb',t('Auf USB-Stick kopieren','Copy to USB'))
label('#save','download',t('Kopie speichern','Save a copy'))
label('#verify','check',t('Datei ist in der Liste','I see the file in the list'))
label('#done','check',t('Fertig','Done'))
text('#remember-choice span',t('Auf diesem Gerät angemeldet bleiben','Keep me signed in on this device'))
text('#review span',t('Drucker, Düse und Material stimmen.','The printer, nozzle and material match.'))
text('#hosts','cloud-universe.anycubic.com  ·  uc.makeronline.com')
for(const [id,title] of [['#smaller',t('Verkleinern','Zoom out')],['#fit',t('An Fenster anpassen','Fit to window')],['#bigger',t('Vergrößern','Zoom in')]]){
 $(id).title=title;$(id).setAttribute('aria-label',title)
}
const app=t('Öffne in der Anycubic-App diese Datei. Wähle den Drucker, prüfe die freie Druckplatte und bestätige den Start dort.','In the Anycubic app, open this file, select the printer, check the bed is clear and confirm the start there.')
const login=t('Verwende das Konto, mit dem dein Drucker gekoppelt ist.','Use the account paired with your printer.')
const steps=job?[
 [t('Bei Anycubic anmelden','Sign in to Anycubic'),login],
 [t('G-Code übertragen','Share G-code'),''],
 [t('Datei prüfen','Check the file'),''],
 [t('In der Anycubic-App starten','Start in the Anycubic app'),app]
]:[
 [t('Drucker koppeln','Pair your printer'),t('Richte WLAN am Drucker ein. Scanne den QR-Code einmal unter „Drucker hinzufügen“ in der Anycubic-App.','Connect the printer to Wi-Fi. Scan its QR code once under Add printer in the Anycubic app.')],
 [t('Bei Anycubic anmelden','Sign in to Anycubic'),login],
 [t('Druck vorbereiten','Prepare a print'),'']
]
let verified=false,slow=false,delayed
function show(s){
 const complete=['offered','unknown'].includes(s.transfer)
 const busy=s.transfer==='sending'||s.page==='clearing'
 const files=s.page==='files'&&s.ready
 const visible=['files','other','login'].includes(s.page)
 const waiting=['loading','clearing'].includes(s.page)
 const error=s.page==='error'||s.page==='clearError'
 const start=s.page==='intro'
 const first=job?(verified?3:complete?2:files?1:0):(start?0:files?2:1)
 const returnEditor=s.context==='editor'
 const preview=s.context==='preview'
 const manual=d.manual||files&&!s.canUpload
 const copy=s.copy==='saved'
 const ready=files&&s.canUpload&&!d.manual&&!complete&&!verified
 const check=!verified&&(complete||copy&&files)
 $('#guide').innerHTML='<ol id="ac-steps">'+steps.map(([title,copy],i)=>{
  if(i===2&&!job&&returnEditor)title=t('Einrichtung abschließen','Finish setup')
  if(i===2&&!job&&preview)title=t('Zur Druckvorschau','Open preview')
  if(i===1&&!job&&files||i===0&&job&&(files||complete||verified))title=t('Dateibereich geöffnet','Cloud files open')
  const active=i===first
  return '<li class="'+(active?'active':i<first?'past':'')+'"'+(active?' aria-current="step"':'')+'><span>'+(i+1)+'</span><div><b>'+h(title)+'</b>'+(copy&&active?'<p>'+h(copy)+'</p>':'')+'</div></li>'
 }).join('')+'</ol>'
 $('#connect').hidden=waiting
 $('#reload').hidden=start||s.page==='clearing'
 $('#forget').hidden=start&&!s.reopen
 $('#zoom').hidden=!visible
 $('#remember-choice').hidden=!start||s.reopen
 $('#fit').classList.toggle('automatic',s.auto)
 text('#fit',s.zoom+' %')
 $('#smaller').disabled=s.zoom<=40
 $('#bigger').disabled=s.zoom>=150
 for(const el of ['#close','#reload','#forget','#connect','#save','#next'])$(el).disabled=busy
 label('#host',s.host?'lock-keyhole':'shield-check',s.host||t('Lokale Ansicht','Local view'))
 $('#host').title=s.host
 label('#connect',error?'refresh-cw':s.reopen?'folder-open':'log-in',error?t('Erneut versuchen','Try again'):s.reopen?t('Dateibereich öffnen','Open cloud files'):t('Bei Anycubic anmelden','Sign in to Anycubic'))
 text('#local',s.persistenceError?t('Anmeldung bleibt nur bis zum Beenden von Kite erhalten. Speichern war nicht möglich.','Kite could not save the sign-in. It will last until you quit Kite.'):
  start?t('Auf einem gemeinsam genutzten Computer den Haken entfernen.','On a shared computer, clear the checkbox.'):
  s.remember?t('„Abmelden“ entfernt die Anmeldung auf diesem Gerät. Anycubic kann eine erneute Anmeldung verlangen.','Sign out removes the sign-in from this device. Anycubic may ask you to sign in again.'):
  t('Deine Anmeldung gilt bis zum Beenden von Kite.','You stay signed in until you quit Kite.'))
 text('#title',s.page==='clearError'?t('Abmeldung unvollständig','Sign-out incomplete'):error?t('Anycubic ist nicht erreichbar','Could not reach Anycubic'):waiting?t('Einen Moment …','One moment …'):
  job?t('G-Code an Anycubic senden','Share G-code with Anycubic'):t('Anycubic-Konto öffnen','Open your Anycubic account'))
 text('#info',s.page==='clearError'?t('Kite konnte die lokalen Anmeldedaten nicht vollständig entfernen. Versuche es erneut.','Kite could not remove all local sign-in data. Try again.'):
  error?t('Prüfe deine Internetverbindung. Deine lokale Druckdatei bleibt verfügbar.','Check your internet connection. Your local file is still available.'):
  waiting?s.page==='clearing'?t('Die lokale Anmeldung wird entfernt.','Removing the local sign-in.'):t('Der Dateibereich wird geöffnet.','Opening cloud files.'):
  job?t('Melde dich bei Anycubic an. Erst nach deiner Freigabe erhält die Seite die Datei. Den Druck startest du in der Anycubic-App.','Sign in with Anycubic. The site only receives the file after your approval. Start printing in the Anycubic app.'):
  t('Bei Anycubic meldest du dich mit dem Konto deines Druckers an. Wenn du deine Dateien siehst, kannst du in Kite weiterarbeiten.','Sign in with the account paired with your printer. Once you see your files, continue in Kite.'))
 $('#next-step').hidden=job||!files
 if(!job&&files){
  label('#next','arrow-right',returnEditor?t('Zurück zur Einrichtung','Back to setup'):preview?t('Zur Vorschau','Go to preview'):t('Druck vorbereiten','Prepare a print'))
  text('#next-copy',returnEditor?t('Siehst du deine Dateien? Kehre zurück und speichere den Drucker.','Can you see your files? Go back and save the printer.'):
   preview?t('Deine Platte ist bereits geslict. Wähle in der Vorschau „Anycubic Cloud“.','Your plate is sliced. Choose Anycubic Cloud in Preview.'):
   t('Siehst du deine Dateien? Importiere ein Modell in Kite, slice die Platte und wähle in der Vorschau „Anycubic Cloud“.','Can you see your files? Import a model in Kite, slice the plate and choose Anycubic Cloud in Preview.'))
 }
 $('#controls').hidden=!job
 if(!job)return
 $('#review').hidden=!ready
 $('#handoff').hidden=!ready
 $('#verify').hidden=!check||busy||!files
 $('#done').hidden=!verified
 $('#usb').hidden=busy||verified||complete||!(error||d.manual||manual&&slow)
 $('#save').hidden=verified||complete||ready&&!copy
 $('#ok').disabled=busy
 $('#handoff').disabled=!ready||busy||!$('#ok').checked||s.transfer==='invalid'
 label('#handoff','cloud-upload',busy?t('Wird übergeben …','Sharing …'):s.transfer==='missing'?t('Erneut versuchen','Try again'):t('G-Code an Anycubic übergeben','Share G-code with Anycubic'))
 const feedback={
  missing:t('Die Dateiauswahl hat sich geändert. Öffne rechts den Upload-Bereich und versuche es erneut.','The file selector changed. Open the upload area on the right and try again.'),
  invalid:t('Datei geändert. Bitte neu slicen.','File changed. Slice again.'),
  sending:t('Kite prüft die Datei und übergibt sie an Anycubic …','Kite is checking the file and sharing it with Anycubic …'),
  offered:t('Datei übergeben. Bestätige den Upload rechts, falls Anycubic danach fragt. Warte, bis der Dateiname oben in der Liste erscheint.','File handed over. Confirm on the right if Anycubic asks. Wait until the filename appears in the list.'),
  unknown:t('Status unklar. Prüfe zuerst die Dateiliste, damit du nichts doppelt hochlädst.','Status unclear. Check the file list first to avoid uploading twice.')
 }
 const missing=t('Kite findet keine Dateiauswahl. Öffne rechts „Upload“, falls vorhanden. Fehlt der Upload, kannst du die Datei hier auf einen USB-Stick kopieren.','No file selector detected. Open Upload on the right if available. If there is no upload option, copy the file to USB here.')
 text('#feedback',verified?t('Datei von dir bestätigt. Der Druck wurde noch nicht gestartet.','You confirmed the file. Printing has not started yet.'):
  feedback[s.transfer]||(d.manual?t('Über 96 MB. Speichere eine Kopie und wähle sie bei Anycubic über „Upload“ aus, falls verfügbar.','Over 96 MB. Save a copy and select it using Upload if available.'):
  !files?t('Deine Datei bleibt bis zur Freigabe auf diesem Computer.','Your file stays on this computer until you share it.'):
  manual?slow?missing:t('Kite sucht die Dateiauswahl …','Looking for the file selector …'):
  t('Bereit. Die Website kann direkt nach deiner Freigabe mit dem Upload beginnen.','Ready. The website may start uploading as soon as you share.')))
 $('#feedback').dataset.tone=verified||s.transfer==='offered'||ready&&s.transfer==='idle'?'offered':(files&&manual&&slow||['missing','unknown','invalid'].includes(s.transfer))?'warn':''
 $('#saved').hidden=!s.copy||verified
 text('#saved',copy?t('Kopie gespeichert. Wähle sie im Upload-Dialog aus oder nutze USB.','Copy saved. Select it in the upload dialog or use USB.'):t('Speichern fehlgeschlagen.','Could not save.'))
}
let last=state
api.onState(s=>{
 if(last.page!==s.page||s.canUpload!==last.canUpload||last.ready!==s.ready){
  if(!s.canUpload)$('#ok').checked=false
  clearTimeout(delayed)
  slow=false
  if(s.page==='files'&&s.ready&&!s.canUpload)delayed=setTimeout(()=>{slow=true;show(last)},1600)
 }
 if(s.page==='intro'&&last.page==='clearing'){$('#remember').checked=false;verified=false}
 show(last=s)
})
$('#ok').onchange=()=>show(last)
$('#connect').onclick=()=>last.page==='clearError'?api.forget():api.open($('#remember').checked)
$('#reload').onclick=()=>api.open(last.remember)
$('#close').onclick=$('#done').onclick=()=>api.close()
$('#next').onclick=()=>api.next()
$('#usb').onclick=()=>api.usb()
$('#save').onclick=()=>api.save()
$('#forget').onclick=()=>api.forget()
$('#verify').onclick=()=>{verified=true;show(last);$('#done').focus()}
$('#handoff').onclick=()=>{if($('#ok').checked){$('#handoff').disabled=true;api.send()}}
$('#smaller').onclick=()=>api.zoom(-1)
$('#fit').onclick=()=>api.zoom(0)
$('#bigger').onclick=()=>api.zoom(1)
window.addEventListener('keydown',e=>{if(e.key==='Escape')api.close()})
show(state)
$('#portal').hidden=false
if(state.reopen)api.open(state.remember)
else $('#connect').focus()
