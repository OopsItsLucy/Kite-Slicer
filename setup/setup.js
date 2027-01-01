'use strict'
const $=id=>document.getElementById(id)
let info,english=false,busy=false,progress=null,local=false,cancelling=false
const tr=(de,en)=>english?en:de
const mb=bytes=>Math.round(bytes/1e6)+' MB'
function failure(code){
  switch(code){
    case 'CANCEL':case undefined:return ''
    case 'HASH':return tr('Eine Datei ist unvollständig oder hat eine andere Prüfsumme. Bitte lade sie erneut.','A file is incomplete or has a different checksum. Please download it again.')
    case 'NETWORK':case 'SOURCE':return tr('Download fehlgeschlagen. Prüfe deine Internetverbindung oder wähle den Ordner mit den Installationsdateien.','Download failed. Check your connection or choose a folder with the installation files.')
    case 'OFFLINE':return tr('Die Installationsdateien fehlen oder passen nicht. Wähle einen anderen Ordner oder starte den Download.','The setup files are missing or do not match. Choose another folder or start the download.')
    case 'SPACE':return tr('Zu wenig Speicherplatz. Gib bitte 3 GB frei und versuche es erneut.','Low on storage. Free 3 GB of disk space and try again.')
    case 'ACCESS':return tr('Kite konnte im Benutzerordner keine Dateien ablegen. Bitte prüfe die Schreibrechte.','Kite could not save files to your user folder. Please check write permissions.')
    case 'DETACH':return tr('Das Laufwerk ist noch in Benutzung. Schließe offene Fenster des Laufwerks und versuche es erneut.','The disk is busy. Close any open windows for it and try again.')
    default:return tr('Kite Slicer konnte nicht installiert werden. Bitte versuche es erneut.','Could not install Kite Slicer. Please try again.')
  }
}
function drawProgress(){
  const p=progress
  const total=p?.total??info.items.reduce((n,a)=>n+a.size,0)
  const bytes=Math.min(total,Math.max(0,p?.completed||0))
  const installing=busy&&!!p&&(local||p.phase==='prepare'||bytes===total)
  const checking=busy&&p?.phase==='unpack'&&!installing
  const downloading=busy&&!local&&!installing
  $('title').textContent=cancelling?tr('Installation wird abgebrochen …','Cancelling setup…'):
    installing?tr('Kite Slicer wird installiert','Installing Kite Slicer'):
    downloading?tr('Kite Slicer wird heruntergeladen','Downloading Kite Slicer'):
    tr('Kite Slicer installieren','Install Kite Slicer')
  $('intro').textContent=busy?tr('Kite startet nach der Installation automatisch.','Kite will launch when installation is complete.'):
    tr('Nach der Installation kannst du auch ohne Internet slicen. Halte etwa 3 GB Speicherplatz frei.','Once installed, you can slice offline. Allow about 3 GB of free space.')
  $('bytes').textContent=installing?'':(p?mb(bytes)+' / ':'')+mb(total)
  $('phase').textContent=cancelling?tr('Abbrechen …','Cancelling…'):
    !busy?tr('Einmaliger Download','One-time download'):
    !p?(local?tr('Ordner auswählen','Choose a folder'):tr('Verbindung wird aufgebaut …','Connecting…')):
    installing?tr('Installation läuft …','Installing…'):
    checking?tr('Dateien werden geprüft …','Verifying files…'):
    'Download · '+Math.floor(100*bytes/Math.max(1,total))+' %'
  $('bar').setAttribute('aria-label',$('title').textContent)
  if(busy&&(!p||installing||cancelling))$('bar').removeAttribute('value')
  else $('bar').value=total?bytes/total:0
}
let update=null,updateAction='',transfer=null
function drawUpdate(){
  const area=$('update'),button=$('updateButton')
  area.hidden=!info.checkUpdates||busy
  if(area.hidden)return
  const state=update?.state,version=update?.version
  const loading=updateAction==='updateDownload',opening=updateAction==='updateOpen'
  const ready=state==='ready'
  let title='Kite Slicer '+info.version
  let text=''
  if(loading)title=transfer?.verifying?tr('Update wird geprüft …','Verifying update…'):
    tr('Update wird geladen …','Downloading update…')+(transfer?' '+Math.floor(transfer.bytes*100/transfer.size)+' %':'')
  else if(opening)title=tr('Update wird geöffnet …','Opening update…')
  else if(!update)title=tr('Suche nach Updates …','Checking for updates…')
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
  $('security').textContent=tr('Kite prüft alle Installationsdateien automatisch.','Kite verifies all installation files automatically.')
  const updating=updateAction==='updateDownload'||updateAction==='updateOpen'
  $('later').textContent=busy||updating?tr('Abbrechen','Cancel'):tr('Beenden','Quit')
  $('offline').textContent=tr('Ordner wählen …','Choose folder…')
  $('start').textContent=failure(info.error)?tr('Erneut versuchen','Retry'):tr('Herunterladen und starten','Download and start')
  $('details').textContent=tr('Offline installieren','Install offline')
  $('detailText').textContent=tr('Wähle den Ordner mit den Installationsdateien für dein System. Die Dateiliste steht in der Installationsanleitung von Kite Slicer.','Select the folder containing the installation files for your system. See the Kite Slicer installation guide for the file list.')
  $('details').parentElement.hidden=busy||updating
  $('error').textContent=busy?'':failure(info.error)
  $('error').hidden=!$('error').textContent
  $('start').hidden=$('offline').hidden=busy||updating
  $('later').disabled=cancelling||updateAction==='updateOpen'
  drawProgress()
  drawUpdate()
}
async function run(command){
  if(busy||updateAction==='updateDownload'||updateAction==='updateOpen')return
  busy=true;progress=null;local=command==='offline'
  draw()
  try{
    const next=await installer.run(command)
    if(next)info=next
  }catch{info={...info,error:'INCOMPLETE'}}
  finally{busy=false;cancelling=false;progress=null;draw()}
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
