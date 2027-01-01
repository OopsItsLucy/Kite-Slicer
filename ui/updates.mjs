import { $, S, api, ic, h, btn, modal, use, call, toast, saveSoon } from './base.mjs'
import { isEnglish } from './language.mjs'

const t=(de,en)=>isEnglish()?en:de
const mb=bytes=>Math.ceil(bytes/1000000)+' MB'
const errors={
  integrity:['Die Datei stimmt nicht mit der Veröffentlichung überein. Sie wurde verworfen.','The file does not match the release. Kite discarded it.'],
  platform:['Für dieses System ist kein passendes Paket verfügbar.','No package is available for this system.'],
  incomplete:['Das Paket für dein System ist noch nicht verfügbar.','The package for your system is not available yet.'],
  metadata:['Die Versionsangaben konnten nicht bestätigt werden.','The release information could not be verified.'],
  unpublished:['Es gibt noch keine reguläre Veröffentlichung.','No stable version has been published yet.'],
  limit:['GitHub begrenzt die Anfragen gerade. Bitte später erneut versuchen.','GitHub is limiting requests. Please try again later.'],
  access:['Kite kann die Update-Datei nicht speichern.','Kite cannot save the update file.'],
  space:['Für das Update ist zu wenig Speicherplatz frei.','There is not enough space for the update.'],
  cancelled:['Download abgebrochen.','Download cancelled.'],
  network:['GitHub ist gerade nicht erreichbar. Offline kannst du normal weiterarbeiten.','Cannot reach GitHub. You can keep working offline.']
}
let dialog,info,timer,downloading=false
function badge(version){
  S.updateVersion=version||''
  const el=$('.home-version')
  if(!el)return
  el.classList.toggle('has-update',!!version)
  $('span',el).textContent=version?'Update '+version:'v'+S.boot.version
}
async function automatic(mode){
  if(S.config.autoUpdates===false||!S.config.introduced||dialog||downloading)return
  const result=await api.updateCheck(mode).catch(()=>null)
  if(!result||result.state==='error')return 'retry'
  if(result.state==='current')badge()
  if(dialog||S.config.autoUpdates===false||!result?.version)return
  badge(result.version)
  if(result.state==='available'&&S.config.downloadUpdates===true&&
     !S.working&&!S.devices.some(d=>d.status?.active)&&!document.querySelector('dialog[open]')){
    info=result
    return downloadPackage()
  }
  if(!document.querySelector('dialog[open]'))toast('Kite Slicer '+result.version+t(' ist verfügbar. Öffne das Kite-Menü für das Update.',' is available. Open the Kite menu to update.'),'info',9400)
}
function startupUpdates(){
  clearTimeout(timer)
  if(S.config.autoUpdates===false)return
  let startup=true
  timer=setTimeout(async function daily(){
    const outcome=await automatic(startup?'startup':true)
    startup=outcome==='retry'
    if(S.config.autoUpdates!==false)timer=setTimeout(daily,startup?900000:86400000)
  },1000)
}
function render(result){
  if(!dialog?.open)return
  const {state,version,size,notes,hash,code}=result
  const mac=S.boot.host.os==='darwin'
  const platform=mac?'macOS · Apple Silicon & Intel':'Windows · x64'
  const action=(id,label,icon='refresh-cw',primary=false)=>btn('updateAction',label,icon,primary?'primary':'',id)
  const close=btn('dismiss',t('Schließen','Close'))
  let title='',text='',icon='refresh-cw',details='',foot=close
  if(state==='checking'){
    title=t('Suche nach Updates …','Checking for updates…')
    text=t('Kite prüft die aktuelle Veröffentlichung auf GitHub.','Checking the latest release on GitHub.')
  }else if(state==='current'){
    icon='circle-check'
    title=t('Du bist auf dem neuesten Stand.','You’re up to date.')
    text=t('Es ist keine neuere reguläre Version verfügbar.','There is no newer stable release.')
    foot=action('check',t('Erneut prüfen','Check again'))+close
    info=null
    badge()
  }else if(state==='available'||state==='ready'){
    const ready=state==='ready'
    info=result
    badge(version)
    icon=ready?'circle-check':'download'
    title=ready?t('Update geprüft','Update verified'):t('Version ','Version ')+version+t(' ist verfügbar.',' is available.')
    text=ready?(mac?t('Öffne die DMG und ersetze Kite Slicer in „Programme“.','Open the DMG and replace Kite Slicer in Applications.'):
      t('Im Windows-Setup bestätigst du die Installation. Danach öffnest du Kite über das Startmenü.','Confirm installation in Windows Setup. Then open Kite from the Start menu.')):
      t('Deine Projekte, Drucker und Filamentdaten bleiben auf diesem Computer.','Your projects, printers and filament data stay on this computer.')
    const list=notes?.[isEnglish()?'en':'de']||[]
    details='<div class="update-file">'+ic('package',19)+'<b>Kite Slicer '+h(version)+'</b><span>'+h(platform)+' · '+mb(size)+'</span></div>'+
      (list.length&&!ready?'<ul class="update-notes">'+list.map(x=>'<li>'+h(x)+'</li>').join('')+'</ul>':'')+
      (ready?'<p class="copy">'+t('Kite fragt vor dem Beenden nach ungespeicherten Änderungen.','Kite asks about unsaved changes before quitting.')+'</p>':'')+
      '<details class="update-hash"><summary>'+t('Prüfsumme auf GitHub','Checksum on GitHub')+'</summary><code>SHA-256 · '+h(hash)+'</code></details>'
    foot=action('later',t('Später','Later'),'clock')+'<span class="grow"></span>'+
      (ready?action('show',t('Datei anzeigen','Show file'),'folder-open')+action('open',mac?t('Beenden und DMG öffnen','Quit and open DMG'):t('Beenden und Setup öffnen','Quit and open setup'),'download',true):
        action('get',t('Update laden und prüfen','Download and verify'),'download',true))
  }else if(state==='loading'){
    icon='download'
    title=t('Update wird geladen …','Downloading update…')
    text=t('Du kannst das Fenster schließen und weiterarbeiten.','You can close this window and keep working.')
    details='<progress class="update-progress" max="100" value="0"></progress><p class="small" id="update-bytes">0 MB / '+mb(info.size)+'</p>'
    foot=action('cancel',t('Download abbrechen','Cancel download'),'x')+close
  }else{
    title=t('Update pausiert','Update paused')
    icon='info'
    text=t(...(errors[code]||errors.network))
    foot=action('check',t('Erneut prüfen','Try again'))+close
  }
  $('.update-content',dialog).innerHTML='<div class="update-headline">'+ic(icon,22)+'<h3>'+h(title)+'</h3></div><p class="copy">'+h(text)+'</p>'+details
  $('.update-buttons',dialog).innerHTML=foot
}
async function check(){
  const initial=dialog
  render({state:'checking'})
  const result=await api.updateCheck(false).catch(()=>({state:'error'}))
  if(dialog===initial)render(result)
}
async function downloadPackage(){
  if(downloading||!info)return
  downloading=true
  render({state:'loading'})
  let result
  try{result=await api.updateDownload()}catch{result={state:'error',code:'network'}}
  finally{downloading=false}
  if(dialog?.open)render(result)
  else if(result.state==='ready'){
    info=result
    toast(t('Update geprüft. Zum Öffnen im Kite-Menü „Nach Updates suchen“ wählen.','Update verified. Choose “Check for updates” in the Kite menu to open it.'),'info',9000)
  }else if(result.state==='error'&&result.code!=='cancelled')toast(t(...(errors[result.code]||errors.network)),'warn',7600)
}
async function action(key){
  if(!dialog?.open)return
  if(key==='check')return check()
  if(key==='later'){
    await api.updateLater()
    badge()
    dialog?.close()
  }else if(key==='cancel'){
    await api.updateCancel()
  }else if(key==='get'&&!downloading){
    return downloadPackage()
  }else if(key==='show'){
    try{await api.updateReveal()}catch{render({state:'error',code:'integrity'})}
  }else if(key==='open'){
    if(S.working||S.devices.some(d=>d.status?.active)){
      toast(t('Bitte warte, bis Druck und Berechnung beendet sind.','Wait for printing and slicing to finish.'),'warn',6800)
      return
    }
    dialog.close()
    await call('closeApp','update')
  }
}
function updates(){
  if(dialog?.open)return
  const body='<div class="update-content" aria-live="polite"></div>'+
    '<label class="home-start"><input type="checkbox" id="daily-check"'+(S.config.autoUpdates===false?'':' checked')+'>'+t('Beim Start und täglich nach Updates suchen','Check for updates on launch and daily')+'</label>'+
    '<label class="home-start"><input type="checkbox" id="download-updates"'+(S.config.downloadUpdates===true?' checked':'')+(S.config.autoUpdates===false?' disabled':'')+'>'+t('Updates automatisch laden und prüfen','Automatically download and verify updates')+'</label>'+
    '<p class="small">'+t('Kite installiert ein Update erst mit deiner Bestätigung.','Kite always asks before installing an update.')+'</p>'+
    '<p class="small update-privacy">'+t('Kite fragt GitHub nach der neuesten Version. Projekte und Druckerdaten werden nicht gesendet.','Kite asks GitHub for the latest version. Projects and printer data are never sent.')+'</p>'
  const d=modal({title:t('Softwareupdate','Software update'),subtitle:'Kite Slicer '+S.boot.version,icon:'refresh-cw',width:576,cls:'update-panel',body,
    foot:'<div class="update-buttons"></div>',onClose:()=>{if(dialog===d)dialog=null}})
  dialog=d
  const autoDownload=$('#download-updates',d)
  autoDownload.onchange=()=>{
    S.config.downloadUpdates=autoDownload.checked
    const pref=$('dialog.app-preferences input[name=downloadUpdates]')
    if(pref)pref.checked=S.config.downloadUpdates
    saveSoon()
    if(autoDownload.checked&&info?.state==='available'&&$('.update-buttons [data-v="get"]',d)&&
       !S.working&&!S.devices.some(device=>device.status?.active))void downloadPackage()
  }
  $('#daily-check',d).onchange=e=>{
    S.config.autoUpdates=e.currentTarget.checked
    const intro=$('#intro-updates')
    if(intro){
      intro.checked=S.config.autoUpdates
      intro.dispatchEvent(new Event('change'))
    }
    const pref=$('dialog.app-preferences input[name=autoUpdates]')
    if(pref)pref.checked=S.config.autoUpdates
    saveSoon()
    autoDownload.disabled=!S.config.autoUpdates
    if(!S.config.autoUpdates)clearTimeout(timer)
    else startupUpdates()
  }
  if(downloading)render({state:'loading'})
  else void check()
}
export function registerUpdates(){
  use({updates,updateAction:action,startupUpdates})
  api.onUpdateProgress(({bytes,size,verifying})=>{
    if(!dialog?.open)return
    const progress=$('.update-progress',dialog)
    if(!progress)return
    progress.value=bytes*100/size
    $('#update-bytes',dialog).textContent=verifying?t('Prüfsumme wird verglichen …','Checking file integrity…'):mb(bytes)+' / '+mb(size)
  })
}
