'use strict'
const $=id=>document.getElementById(id)
let info,english=false,busy=false,progress=null,local=false,cancelling=false
const tr=(de,en)=>english?en:de
const mb=bytes=>Math.round(bytes/1e6)+' MB'
const label=key=>key==='cp'?'Creality Print':'OrcaSlicer'
function failure(code){
  switch(code){
    case 'CANCEL':case undefined:return ''
    case 'HASH':return tr('Eine Datei ist unvollständig oder hat eine andere Prüfsumme. Bitte lade sie erneut.','A file is incomplete or has a different checksum. Please download it again.')
    case 'NETWORK':case 'SOURCE':return tr('Download fehlgeschlagen. Prüfe deine Internetverbindung oder wähle den Ordner mit den Originaldateien.','Download failed. Check your connection or choose a folder with the original files.')
    case 'OFFLINE':return tr('Im Ordner fehlen Dateien. Die genauen Namen findest du unter „Benötigte Dateien“.','Some files are missing. See “Required files” for the exact names.')
    case 'SPACE':return tr('Zu wenig Speicherplatz. Gib bitte 3 GB frei und versuche es erneut.','Low on storage. Free 3 GB of disk space and try again.')
    case 'ACCESS':return tr('Kite konnte im Benutzerordner keine Dateien ablegen. Bitte prüfe die Schreibrechte.','Kite could not save files to your user folder. Please check write permissions.')
    case 'DETACH':return tr('Das Laufwerk ist noch in Benutzung. Schließe offene Fenster des Laufwerks und versuche es erneut.','The disk is busy. Close any open windows for it and try again.')
    default:return tr('Kite konnte die Komponenten nicht entpacken. Bitte starte die Einrichtung neu.','Kite could not extract the components. Please restart setup.')
  }
}
function drawProgress(){
  const p=progress
  const total=p?.total??info.items.reduce((n,a)=>n+a.size,0)
  $('bytes').textContent=(p?mb(p.completed)+' / ':'')+mb(total)
  $('phase').textContent=cancelling?tr('Wird abgebrochen …','Cancelling…'):
    !busy?tr('Einmaliger Download','One-time download'):
    !p?(local?tr('Ordner auswählen','Choose a folder'):tr('Verbindung wird aufgebaut …','Connecting…')):
    p.phase==='prepare'?tr('Druckerprofile werden vorbereitet …','Preparing printer profiles…'):
    p.phase==='unpack'?tr('Komponente wird eingerichtet','Setting up component')+' · '+label(p.key):
    (local?tr('Datei wird geprüft','Checking file'):'Download')+' · '+label(p.key)
  if(busy&&p?.phase!=='download')$('bar').removeAttribute('value')
  else $('bar').value=total?(p?.completed||0)/total:1
}
let update=null,updateAction='',transfer=null
function drawUpdate(){
  const area=$('update'),button=$('updateButton')
  area.hidden=!info.checkUpdates
  if(area.hidden)return
  const state=update?.state,version=update?.version
  const loading=updateAction==='updateDownload',opening=updateAction==='updateOpen'
  const ready=state==='ready'
  let title='Kite '+info.version
  let text=''
  if(loading)title=transfer?.verifying?tr('Update wird geprüft …','Verifying update…'):
    tr('Update wird geladen …','Downloading update…')+(transfer?' '+Math.floor(transfer.bytes*100/transfer.size)+' %':'')
  else if(opening)title=tr('Update wird geöffnet …','Opening update…')
  else if(!update)title=tr('Suche bei GitHub nach Updates …','Checking GitHub for updates…')
  else if(ready){
    title=tr('Update geprüft','Update verified')+' · '+version
    text=info.mac?tr('Beenden und DMG öffnen','Quit and open DMG'):tr('Beenden und Setup öffnen','Quit and open setup')
  }else if(version){
    title=tr('Neue Version','New version')+' · '+version
    text=tr('Update laden und prüfen','Download and verify update')
  }else if(state==='current')title+=tr(' ist aktuell',' is up to date')
  else if(state==='error'){
    title=update.code==='integrity'?tr('Updateprüfung fehlgeschlagen','Verification failed'):
      update.code==='open'?tr('Update konnte nicht geöffnet werden','Could not open update'):
      update.code==='space'?tr('Zu wenig Speicherplatz','Low on disk space'):
      tr('Update nicht verfügbar','Update unavailable')
    text=tr('Erneut prüfen','Retry')
  }
  $('updateText').textContent=title
  button.textContent=text
  button.hidden=!text
  button.disabled=busy||!!updateAction
  area.classList.toggle('available',!!version||loading)
}
async function requestUpdate(command){
  if(!info.checkUpdates||busy||updateAction)return
  const download=command==='updateDownload',open=command==='updateOpen'
  updateAction=command
  transfer=null
  if(!download&&!open)update=null
  draw()
  let response
  try{response=await installer.run(command)}catch{}
  updateAction=''
  if(download||open)cancelling=false
  if(response?.code!=='cancelled')update=response||{state:'error'}
  draw()
}
function draw(){
  document.documentElement.lang=english?'en':'de'
  $('lang').textContent=tr('English','Deutsch')
  $('step').textContent=tr('Erster Start','First launch')
  $('title').textContent=tr('Kite zum Slicen einrichten','Get Kite ready to slice')
  $('intro').textContent=tr('Kite lädt die Rechenmodule direkt in deinen Benutzerordner. Danach kannst du offline arbeiten. Deine Modelle und Druckerdaten bleiben auf diesem Computer.','Kite downloads the slicing components to your user folder. You can then work offline. Models and printer data stay on this computer.')
  $('security').textContent=tr('Originalquellen auf GitHub · Prüfung mit SHA-256','Official releases on GitHub · Verified with SHA-256')
  const updating=updateAction==='updateDownload'||updateAction==='updateOpen'
  $('later').textContent=busy||updating?tr('Abbrechen','Cancel'):tr('Beenden','Quit')
  $('offline').textContent=tr('Ordner wählen','Choose folder')
  $('start').textContent=failure(info.error)?tr('Erneut versuchen','Retry'):tr('Herunterladen und starten','Download and start')
  $('details').textContent=tr('Benötigte Dateien und Offline-Einrichtung','Required files and offline setup')
  $('detailText').textContent=tr('Kite nutzt Komponenten von Creality Print und OrcaSlicer. Du brauchst kein Konto. Wenn du die Originaldateien bereits hast, wähle ihren Ordner.','Kite uses components from Creality Print and OrcaSlicer. No account is needed. If you have the original files, select their folder.')
  $('files').replaceChildren(...info.items.map(({file})=>Object.assign(document.createElement('li'),{textContent:file})))
  $('error').textContent=busy?'':failure(info.error)
  $('error').hidden=!$('error').textContent
  $('start').hidden=$('offline').hidden=busy||updating
  $('later').disabled=cancelling||updateAction==='updateOpen'
  drawProgress()
  drawUpdate()
}
async function run(command){
  if(busy)return
  busy=true;progress=null;local=command==='offline'
  draw()
  const next=await installer.run(command)
  if(next)info=next
  busy=false;cancelling=false;progress=null
  draw()
}
async function init(){
  info=await installer.run('info')
  english=info.lang==='en'
  installer.onUpdate(value=>{transfer=value;drawUpdate()})
  $('updateButton').onclick=()=>requestUpdate(update?.state==='ready'?'updateOpen':update?.version?'updateDownload':'updateCheck')
  installer.onProgress(p=>{progress=p;drawProgress()})
  $('lang').onclick=()=>{english=!english;draw()}
  $('start').onclick=()=>run('online')
  $('offline').onclick=()=>run('offline')
  $('later').onclick=()=>{
    if(!busy&&updateAction!=='updateDownload')return installer.run('exit')
    cancelling=true;draw();installer.run('cancel')
  }
  draw()
  if(info.checkUpdates)void requestUpdate('updateCheck')
}
init()
