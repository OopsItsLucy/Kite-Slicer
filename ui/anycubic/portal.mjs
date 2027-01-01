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
label('#reload','refresh-cw',t('Dateibereich','Cloud files'))
label('#forget','log-out',t('Sitzung löschen','Clear session'))
label('#save','download',t('Kopie speichern','Save a copy'))
text('#review span',t('Modell, Düse und Material stimmen. Ich möchte diese Datei an Anycubic übergeben.','The model, nozzle and material match. Share this file with Anycubic.'))
text('#local',t('Das Konto bleibt für diese Kite-Sitzung verfügbar. „Sitzung löschen“ entfernt die Anmeldung hier auf dem Computer.','Your sign-in lasts for this Kite session. Clear session removes the local sign-in.'))
text('#hosts','cloud-universe.anycubic.com  ·  uc.makeronline.com')
const steps=job?[
 [t('Bei Anycubic anmelden','Sign in to Anycubic'),t('Verwende das Konto, mit dem dein Drucker gekoppelt ist.','Use the account paired with your printer.')],
 [t('Datei übertragen','Transfer file'),t('Öffne rechts den Dateibereich und gib die Datei hier frei. Prüfe danach, ob der Name in der Cloud erscheint.','Open Cloud files on the right, share this file here, then check its name appears in the cloud.')],
 [t('Druck starten','Start printing'),t('Wähle die Datei und den richtigen Drucker in der Anycubic-App. Prüfe, ob die Platte frei ist, und bestätige den Start dort.','In the Anycubic app, choose this file and printer, check the bed is clear and confirm the start there.')]
]:[
 [t('Drucker mit WLAN verbinden','Connect your printer to Wi-Fi'),t('Am Drucker unter Einstellungen → Cloud-Plattform das WLAN einrichten.','On the printer, go to Settings → Cloud Platform and set up Wi-Fi.')],
 [t('Drucker koppeln','Pair your printer'),t('In der Anycubic-App „Drucker hinzufügen“ wählen und den QR-Code am Drucker scannen. Das ist nur einmal nötig.','In the Anycubic app, select Add printer and scan the QR code on the printer once.')],
 [t('Dasselbe Konto verwenden','Use the same account'),t('Melde dich rechts an. Nach dem Slicen kannst du in der Vorschau „Anycubic Cloud“ wählen.','Sign in on the right. After slicing, select Anycubic Cloud in Preview.')]
]
function show(s){
 const complete=['offered','unknown'].includes(s.transfer)
 const busy=s.transfer==='sending'||s.page==='clearing'
 const files=s.page==='files'
 const current=job?(complete?2:files?1:0):(s.page==='intro'?0:2)
 $('#guide').innerHTML='<ol id="ac-steps">'+steps.map(([title,copy],i)=>'<li class="'+(current===i?'active':'')+'"><span>'+(i+1)+'</span><div><b>'+h(title)+'</b><p>'+h(copy)+'</p></div></li>').join('')+'</ol>'
 const waiting=['loading','clearing'].includes(s.page)
 const error=s.page==='error'
 const start=s.page==='intro'
 $('#connect').hidden=waiting
 $('#reload').hidden=start||s.page==='clearing'
 $('#forget').hidden=start&&!s.reopen
 for(const el of ['#close','#reload','#forget','#connect','#save'])$(el).disabled=busy
 label('#host',s.host?'lock-keyhole':'shield-check',s.host||t('Lokale Ansicht','Local view'))
 label('#connect',error?'refresh-cw':s.reopen?'folder-open':'log-in',error?t('Erneut versuchen','Try again'):s.reopen?t('Dateibereich öffnen','Open cloud files'):t('Bei Anycubic anmelden','Sign in to Anycubic'))
 text('#title',error?t('Anycubic ist nicht erreichbar','Could not reach Anycubic'):waiting?t('Einen Moment …','One moment …'):
  job?t('G-Code per WLAN übertragen','Transfer G-code via Wi-Fi'):t('Dein Drucker in der Anycubic Cloud','Your printer in Anycubic Cloud'))
 text('#info',error?t('Prüfe deine Internetverbindung. Deine lokale Druckdatei bleibt verfügbar.','Check your internet connection. Your local file is still available.'):
  waiting?t('Kite bereitet das geschützte Fenster vor.','Preparing the isolated window.'):
  t('Die Anmeldung erfolgt direkt bei Anycubic. Deine Druckdatei bleibt bis zu deiner Freigabe auf diesem Computer. Den Druck startest du anschließend in der Anycubic-App.','Sign in directly with Anycubic. Your file stays on this computer until you share it. Start the print afterwards in the Anycubic app.'))
 $('#controls').hidden=!job
 if(!job)return
 $('#review').hidden=d.manual||complete
 $('#handoff').hidden=d.manual||complete
 $('#ok').disabled=busy
 $('#handoff').disabled=!files||busy||!$('#ok').checked||s.transfer==='invalid'
 label('#handoff','cloud-upload',busy?t('Wird übergeben …','Sharing …'):s.transfer==='missing'?t('Erneut versuchen','Try again'):t('G-Code übergeben','Share G-code'))
 const feedback={
  missing:t('Keine eindeutige Dateiauswahl gefunden. Öffne rechts den Upload-Bereich und versuche es erneut oder speichere eine Kopie und wähle sie dort aus.','No single file selector found. Open the upload area and retry or save a copy and select it there.'),
  invalid:t('Datei geändert. Bitte neu slicen.','File changed. Slice again.'),
  offered:t('Datei an die Seite übergeben. Bestätige den Upload dort, falls nötig. Warte, bis die Datei in der Liste steht.','Shared with the page. Confirm the upload there if needed. Wait for the file to appear in the list.'),
  unknown:t('Status unklar. Prüfe die Cloud-Dateien, bevor du es erneut versuchst.','Status unclear. Check Cloud files before trying again.')
 }
 text('#feedback',d.manual?t('Über 96 MB. Speichere eine Kopie und wähle sie rechts über „Upload“ aus.','Over 96 MB. Save a copy and select it using Upload on the right.'):
  feedback[s.transfer]||(!files?t('Die Übergabe wird im Dateibereich verfügbar.','Sharing becomes available on the Cloud files page.'):t('Die Website kann sofort mit dem Upload beginnen.','The site may start uploading immediately.')))
 $('#feedback').dataset.tone=feedback[s.transfer]?(s.transfer==='offered'?'offered':'warn'):''
 $('#saved').hidden=!s.copy
 text('#saved',s.copy==='saved'?t('Wähle deine Kopie rechts über „Upload“ aus.','Select your copy on the right using Upload.'):t('Speichern fehlgeschlagen.','Could not save.'))
}
let last=state
api.onState(s=>{if(last.page!==s.page&&s.page!=='files')$('#ok').checked=false;show(last=s)})
$('#ok').onchange=()=>show(last)
$('#connect').onclick=$('#reload').onclick=()=>api.open()
$('#close').onclick=()=>api.close()
$('#save').onclick=()=>api.save()
$('#forget').onclick=()=>api.forget()
$('#handoff').onclick=()=>{if($('#ok').checked){$('#handoff').disabled=true;api.send()}}
window.addEventListener('keydown',e=>{if(e.key==='Escape')api.close()})
show(state)
$('#portal').hidden=false
$('#connect').focus()
