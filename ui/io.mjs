import {lx} from './language.mjs'
import {exportPlates} from './plate-exchange.mjs'
import {api,$,$$,S,use,h,fmt,uid,err,field,btn,ic,hint,ask,modal,toast,call,run,emit,on,saveSoon,clone,confirmFoot,opt} from './base.mjs'
import {startDoc,changed,record,putSetup,defaultSetup,resetHistory,snapshot,activeProcess} from './document.mjs'
import {task,working,progress} from './tasks.mjs'
import {incoming,restoreDoc,stl} from './import.mjs'
import {header,repaint} from './shell.mjs'
import {importSettings} from './preset-transfer.mjs'
import {importOrca} from './orca-import.mjs'

const projectData=()=>({plates:S.plates,current:S.current,setup:S.setup,name:S.name})
let saveTimer,checkpointJob,lockClose
async function autoSave(){
 if(!S.dirty||S.config.autosave===false||S.working||S.renderer?.press||S.renderer?.trans.dragging||checkpointJob)return
 const serial=S.serial
 checkpointJob=task('pack',{doc:projectData(),level:1},true)
 try{
  const bytes=await checkpointJob
  if(S.dirty&&S.serial===serial){await api.checkpoint(bytes);S.checkpointTime=Date.now();S.deferredRecovery=false;S.boot.recovery=null;if(S.view==='home')call('home')}
 }catch(e){toast((lx('Automatische Sicherung fehlgeschlagen ·')+' ')+err(e),'warn')}
 finally{checkpointJob=null}
}
function schedule(){
 clearTimeout(saveTimer)
 saveTimer=setTimeout(async()=>{
  if(S.working||S.renderer?.press||checkpointJob){schedule();return}
  await autoSave()
 },6000)
}
async function clearSave(){
 clearTimeout(saveTimer);S.dirty=false
 if(!S.deferredRecovery)try{await api.checkpoint(null)}catch{}
}
async function save(){
 if(S.working)return false
 const serial=S.serial
 const result=await working(lx('Projekt packen'),async check=>{
  const data=await task('pack',{doc:projectData(),level:5})
  check();progress(lx('Projekt speichern'))
  return api.saveFile({name:S.name,format:'slicer',data})
 })
 if(!result)return false
 S.boot.recent=result.recent
 if(S.serial===serial){await clearSave();header();call('recentPreview',result.recent?.[0])}
 if(S.view==='home')call('home')
 toast((lx('Gespeichert ·')+' ')+result.name)
 return true
}
function confirmReplace(){
 if(!S.dirty)return Promise.resolve(true)
 return new Promise(resolve=>{
  let done=false
  const d=modal({title:lx('Änderungen speichern?'),icon:'save',body:'<p class="copy">„'+h(S.name)+(lx('“ enthält ungespeicherte Änderungen. Möchtest du sie als bearbeitbares Projekt sichern?')+'</p>'),width:515,
   foot:('<div class="grow"><button class="btn red ghost" type="button" id="discard">'+lx('Verwerfen')+'</button></div>')+confirmFoot(lx('Speichern'),'save'),submit:async()=>{if(!await save())return false;done=true},onClose:()=>resolve(done)})
  $('#discard',d).onclick=()=>{done=true;d.close()}
 })
}
async function closeApp(reason){
 if(lockClose)return false
 lockClose=true
 try{
  if(S.working){
   if(!await ask(lx('Berechnung beenden?'),lx('Die aktuelle Aufgabe wird abgebrochen.'),lx('Abbrechen und schließen')))return false
   await call('abortWork')
   for(let i=0;i<60&&S.working;i++)await new Promise(r=>setTimeout(r,80))
   if(S.working){toast(lx('Bitte warten, bis der Abbruch abgeschlossen ist.'),'warn');return false}
  }
  if(!await confirmReplace())return false
  if(await call('beforeShutdown')===false)return false
  await saveSoon(true)
  clearTimeout(saveTimer)
  await api.close({discard:!S.deferredRecovery,update:reason==='update'});return true
 }catch(e){toast(err(e),'error');return false}
 finally{lockClose=false}
}
async function recover(){
 if(!S.boot.recovery)return
 let action=await new Promise(resolve=>{
  let d=modal({title:lx('Automatische Sicherung gefunden'),subtitle:new Date(S.boot.recovery.when).toLocaleString('de-DE'),icon:'history',body:('<p>'+lx('Beim letzten Beenden ist eine Arbeitskopie erhalten geblieben.')+'</p>'),foot:('<button type="button" class="btn ghost red" id="discard-old">'+lx('Verwerfen')+'</button><button type="button" class="btn" id="defer">'+lx('Später')+'</button><button class="btn primary" type="submit">'+lx('Wiederherstellen')+'</button>'),onClose:ret=>resolve(ret)})
  $('#discard-old',d).onclick=()=>d.close('discard')
  $('#defer',d).onclick=()=>d.close()
  $('form',d).onsubmit=e=>{e.preventDefault();d.close('yes')}
 })
 if(action==='yes'){
  S.deferredRecovery=true
  if(S.dirty&&!await confirmReplace())return
  const bytes=await api.recover()
  if(bytes){
   const doc=await working(lx('Sicherung lesen'),()=>task('unpack',bytes))
   if(await restoreDoc(doc,{recovered:true})){
    resetHistory();header();toast(lx('Arbeitskopie wiederhergestellt.'));S.deferredRecovery=false;S.boot.recovery=null;schedule()
   }
  }
 }else if(action==='discard'){S.deferredRecovery=false;S.boot.recovery=null;await api.checkpoint(null)}
 else S.deferredRecovery=true
 if(S.view==='home')call('home')
}
async function afterWelcome(tour=false,prepareNext=false){
 await recover()
 const opening=S.boot.opening
 S.boot.opening=null
 if(opening?.files?.length||opening?.error)await incoming(opening)
 if(prepareNext&&!opening?.files?.length)await call('navigate','prepare')
 else if(S.view==='home')call('home')
 if(tour===true)await call('startTour','first',true)
}
function exportSettings(){
 const p={format:'Slicer preset',version:2,printer:S.meta.machine,id:S.meta.id,process:activeProcess().process,settings:activeProcess().settings}
 return api.saveFile({name:S.name+'-Profil',format:'json',data:JSON.stringify(p,null,2)}).then(r=>r&&toast(lx('Profil gespeichert.')))
}
export async function fileOf(kind='backup'){
 const r=await api.chooseFiles(kind)
 if(!r?.files?.length)return null
 const text=new TextDecoder().decode(r.files[0].data).replace(/^\uFEFF/,'')
 return {name:r.files[0].name,text}
}
function parseObject(text){
 return JSON.parse(text,(key,value)=>['__proto__','prototype','constructor'].includes(key)?undefined:value)
}
async function backup(){
 const workspace=clone(S.workspace)
 // Device keys and endpoints are kept in a separate, local store.
 workspace.queue=[]
 delete workspace.config.device
 delete workspace.config.printerPictures
 const result=await api.saveFile({name:'Kite-Sicherung-'+new Date().toISOString().slice(0,10),format:'json',data:JSON.stringify({format:'Slicer backup',at:Date.now(),workspace},null,2)})
 if(result)toast((lx('Sicherung gespeichert ·')+' ')+result.name)
}
function containsField(x){
 return x&&typeof x==='object'&&!Array.isArray(x)
}
async function restoreBackup(){
 const file=await fileOf()
 if(!file)return
 const raw=parseObject(file.text),ws=raw.workspace
 if(raw.format!=='Slicer backup'||ws?.version!==2||!['profiles','inventory','config'].every(k=>containsField(ws[k])))throw Error(lx('Keine passende Sicherung für Kite Slicer.'))
 for(let f of ['spools','jobs','entries','plans'])if(ws.inventory[f]!=null&&!Array.isArray(ws.inventory[f]))throw Error(lx('Materialbestand hat ein ungültiges Format.'))
 const {assertMaterialBook}=await import('../core/material-book.mjs')
 assertMaterialBook(ws.inventory)
 for(const p of ws.inventory.plans||[])p.auto=false
 if(ws.config.notices)ws.config.notices.desktop=false
 delete ws.config.cameraTurn
 for(let f of ['machines','materials','processes'])if(ws.profiles[f]!=null&&!Array.isArray(ws.profiles[f]))throw Error(lx('Profilbibliothek hat ein ungültiges Format.'))
 if(!await ask(lx('Sicherung wiederherstellen?'),lx('Eigene Profile, Materialbestand und Verlauf werden ersetzt. Die Geräteverbindungen und die aktuelle Platte bleiben erhalten.'),lx('Wiederherstellen'),true))return
 ws.queue=S.queue
 ws.config.device=S.config.device
 ws.config.printerPictures=S.config.printerPictures
 ws.config.profile=S.meta.id;ws.config.lastSetup=clone(S.setup)
 if(!['dark','light','night'].includes(ws.config.theme))ws.config.theme='dark'
 if(!['easy','advanced','expert'].includes(ws.config.mode))ws.config.mode='easy'
 await api.saveState(ws)
 S.workspace=ws
 for(let k of ['inventory','config','queue','profiles'])S[k]=ws[k]
 S.mode=ws.config.mode
 call('refreshSettings');emit('backup-restored')
 for(let d of $$('dialog[open]'))d.close()
 repaint('all')
 if(!['prepare','preview'].includes(S.view))call(S.view)
 toast(lx('Sicherung wiederhergestellt.'))
}
export function registerIO(){
 use({fromFiles:incoming,confirmReplace,closeApp,save,exportSettings,importSettings,importOrca,backup,restoreBackup,afterWelcome,recover,resetHistory,
  new:async()=>{
   if(!await confirmReplace())return
   await clearSave();startDoc()
   if(S.view!=='prepare')await call('navigate','prepare')
   call('prepare');S.renderer?.view('home')
  },
  open:async()=>{const f=await api.chooseFiles('model');if(f)await incoming(f)},
  recent:async id=>incoming(await api.openRecent(id)),
  export3MF:()=>exportPlates(),
  export3MFOptions:()=>exportPlates(true),
  exportSTL:async()=>{
   const models=(S.chosen.length?S.chosen:S.models).filter(x=>x.role==='part'&&x.printable)
   if(!models.length)throw Error(lx('Mindestens ein druckbares Bauteil auswählen.'))
   if(S.models.some(x=>x.role==='negative')&&!await ask(lx('STL ohne Modifikatoren'),lx('Die Datei enthält die Ausgangsnetze. Aussparungen erst über eine boolesche Differenz dauerhaft einarbeiten.'),lx('Ausgangsnetze speichern')))return
   let result=await api.saveFile({name:models.length===1?models[0].name:S.name,format:'stl',data:stl(models)})
   if(result)toast((lx('STL gespeichert ·')+' ')+result.name)
  }
 })
 let dragCounter=0
 window.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='copy'})
 window.addEventListener('dragenter',e=>{
  if(!e.dataTransfer.types.includes('Files')||$('dialog[open]'))return
  e.preventDefault();dragCounter++;$('#drop-icon').innerHTML=ic('folder-input',37);$('#drop').hidden=false
 })
 window.addEventListener('dragleave',()=>{if(--dragCounter<=0){dragCounter=0;$('#drop').hidden=true}})
 const read=async list=>{
  const files=Array.from(list)
  if(files.reduce((n,f)=>n+f.size,0)>214*1024**2)throw Error(lx('Dateien über 214 MB bitte aufteilen.'))
  const input=[]
  for(let f of files)input.push({name:f.name,data:new Uint8Array(await f.arrayBuffer())})
  await incoming(input)
 }
 window.addEventListener('drop',e=>{
  e.preventDefault();dragCounter=0;$('#drop').hidden=true
  if(!$('dialog[open]'))read(e.dataTransfer.files).catch(e=>toast(err(e),'error'))
 })
 $('#hidden-file').onchange=e=>{read(e.target.files).catch(e=>toast(err(e),'error'));e.target.value=''}
 on('change',schedule)
 on('loaded',()=>{if(!S.dirty)clearSave();else schedule();header()})
}
