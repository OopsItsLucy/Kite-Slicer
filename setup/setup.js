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
function draw(){
  document.documentElement.lang=english?'en':'de'
  $('lang').textContent=tr('English','Deutsch')
  $('step').textContent=tr('Erster Start','First launch')
  $('title').textContent=tr('Kite zum Slicen einrichten','Get Kite ready to slice')
  $('intro').textContent=tr('Kite lädt die Rechenmodule direkt in deinen Benutzerordner. Danach kannst du offline arbeiten. Deine Modelle und Druckerdaten bleiben auf diesem Computer.','Kite downloads the slicing components to your user folder. You can then work offline. Models and printer data stay on this computer.')
  $('security').textContent=tr('Originalquellen auf GitHub · Prüfung mit SHA-256','Official releases on GitHub · Verified with SHA-256')
  $('later').textContent=busy?tr('Abbrechen','Cancel'):tr('Beenden','Quit')
  $('offline').textContent=tr('Ordner wählen','Choose folder')
  $('start').textContent=failure(info.error)?tr('Erneut versuchen','Retry'):tr('Herunterladen und starten','Download and start')
  $('details').textContent=tr('Benötigte Dateien und Offline-Einrichtung','Required files and offline setup')
  $('detailText').textContent=tr('Kite nutzt Komponenten von Creality Print und OrcaSlicer. Du brauchst kein Konto. Wenn du die Originaldateien bereits hast, wähle ihren Ordner.','Kite uses components from Creality Print and OrcaSlicer. No account is needed. If you have the original files, select their folder.')
  $('files').replaceChildren(...info.items.map(({file})=>Object.assign(document.createElement('li'),{textContent:file})))
  $('error').textContent=busy?'':failure(info.error)
  $('error').hidden=!$('error').textContent
  $('start').hidden=$('offline').hidden=busy
  $('later').disabled=cancelling
  drawProgress()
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
  installer.onProgress(p=>{progress=p;drawProgress()})
  $('lang').onclick=()=>{english=!english;draw()}
  $('start').onclick=()=>run('online')
  $('offline').onclick=()=>run('offline')
  $('later').onclick=()=>{
    if(!busy)return installer.run('exit')
    cancelling=true;draw();installer.run('cancel')
  }
  draw()
}
init()
