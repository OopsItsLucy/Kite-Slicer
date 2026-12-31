import {illustrated} from './thumbnails.mjs'
import {api,$,$$,S,use,h,fmt,uid,err,field,btn,ic,hint,ask,modal,toast,call,run,emit,on,saveSoon,clone,confirmFoot,opt} from './base.mjs'
import {startDoc,job,changed,record,putSetup,defaultSetup,edit,resetHistory,snapshot,process,activeProcess} from './document.mjs'
import {task,working,progress} from './tasks.mjs'
import {incoming,restoreDoc,stl} from './import.mjs'
import {header,repaint} from './shell.mjs'
import {readIni,processInput} from '../core/interchange.mjs'

const projectData=()=>({plates:S.plates,current:S.current,setup:S.setup,name:S.name})
let saveTimer,checkpointJob,lockClose
async function autoSave(){
 if(!S.dirty||S.config.autosave===false||S.working||S.renderer?.press||S.renderer?.trans.dragging||checkpointJob)return
 const serial=S.serial
 checkpointJob=task('pack',{doc:projectData(),level:1},true)
 try{
  const bytes=await checkpointJob
  if(S.dirty&&S.serial===serial){await api.checkpoint(bytes);S.checkpointTime=Date.now()}
 }catch(e){toast('Automatische Sicherung fehlgeschlagen · '+err(e),'warn')}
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
 try{await api.checkpoint(null)}catch{}
}
async function save(){
 if(S.working)return false
 const serial=S.serial
 const result=await working('Projekt packen',async check=>{
  const data=await task('pack',{doc:projectData(),level:5})
  check();progress('Projekt speichern')
  return api.saveFile({name:S.name,format:'slicer',data})
 })
 if(!result)return false
 S.boot.recent=result.recent
 if(S.serial===serial){await clearSave();header()}
 toast('Gespeichert · '+result.name)
 return true
}
function confirmReplace(){
 if(!S.dirty)return Promise.resolve(true)
 return new Promise(resolve=>{
  let done=false
  const d=modal({title:'Änderungen speichern?',icon:'save',body:'<p class="copy">„'+h(S.name)+'“ enthält ungespeicherte Änderungen. Möchtest du sie als bearbeitbares Projekt sichern?</p>',width:515,
   foot:'<div class="grow"><button class="btn red ghost" type="button" id="discard">Verwerfen</button></div>'+confirmFoot('Speichern','save'),submit:async()=>{if(!await save())return false;done=true},onClose:()=>resolve(done)})
  $('#discard',d).onclick=()=>{done=true;d.close()}
 })
}
async function closeApp(){
 if(lockClose)return false
 lockClose=true
 try{
  if(S.working){
   if(!await ask('Berechnung beenden?','Die aktuelle Aufgabe wird abgebrochen.','Abbrechen und schließen'))return false
   await call('abortWork')
   for(let i=0;i<60&&S.working;i++)await new Promise(r=>setTimeout(r,80))
   if(S.working){toast('Bitte warten, bis der Abbruch abgeschlossen ist.','warn');return false}
  }
  if(!await confirmReplace())return false
  if(await call('beforeShutdown')===false)return false
  await saveSoon(true)
  clearTimeout(saveTimer)
  await api.close({discard:!S.deferredRecovery});return true
 }catch(e){toast(err(e),'error');return false}
 finally{lockClose=false}
}
async function recover(){
 if(!S.boot.recovery)return
 let action=await new Promise(resolve=>{
  let d=modal({title:'Automatische Sicherung gefunden',subtitle:new Date(S.boot.recovery.when).toLocaleString('de-DE'),icon:'history',body:'<p>Beim letzten Beenden ist eine Arbeitskopie erhalten geblieben.</p>',foot:'<button type="button" class="btn ghost red" id="discard-old">Verwerfen</button><button type="button" class="btn" id="defer">Später</button><button class="btn primary" type="submit">Wiederherstellen</button>',onClose:ret=>resolve(ret)})
  $('#discard-old',d).onclick=()=>d.close('discard')
  $('#defer',d).onclick=()=>d.close()
  $('form',d).onsubmit=e=>{e.preventDefault();d.close('yes')}
 })
 if(action==='yes'){
  const bytes=await api.recover()
  if(bytes){
   const doc=await working('Sicherung lesen',()=>task('unpack',bytes))
   if(await restoreDoc(doc,{recovered:true})){
    resetHistory();header();toast('Arbeitskopie wiederhergestellt.');S.deferredRecovery=false;schedule()
   }
  }
 }else if(action==='discard'){await clearSave();S.boot.recovery=null;S.deferredRecovery=false}
 else S.deferredRecovery=true
}
async function afterWelcome(){
 await recover()
 if(S.boot.opening?.files?.length)await incoming(S.boot.opening)
}
function exportSettings(){
 const p={format:'Slicer preset',version:2,printer:S.meta.machine,id:S.meta.id,process:activeProcess().process,settings:activeProcess().settings}
 return api.saveFile({name:S.name+'-Profil',format:'json',data:JSON.stringify(p,null,2)}).then(r=>r&&toast('Profil gespeichert.'))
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
async function importSettings(){
 const file=await fileOf();if(!file)return
 let raw
 if(/\.ini$/i.test(file.name)){
  raw=readIni(file.text)
 }else raw=parseObject(file.text)
 if(!containsField(raw))throw Error('Das Druckprofil ist ungültig.')
 const {settings,ignored}=processInput(raw.settings||raw,S.meta,S.tools.length)
 const sameProcess=S.meta.processes.some(x=>x.name===raw.process)
 if(!Object.keys(settings).length&&!sameProcess)throw Error('Keine passenden Prozesseinstellungen gefunden.')
 if(!await ask('Druckprofil einlesen?',Object.keys(settings).length+' anwendbare Werte · '+ignored.length+' übersprungen.\nNur geprüfte Prozessfelder werden übernommen. Druckerbefehle und Skripte bleiben bei der Vorlage.','Übernehmen'))return
 edit('Einstellungen einlesen',()=>{
  if(sameProcess)activeProcess().process=raw.process
  activeProcess().settings=settings;activeProcess().intent=null;activeProcess().processUid=null
 },'settings')
}
async function backup(){
 const workspace=clone(S.workspace)
 // Device keys and endpoints are kept in a separate, local store.
 workspace.queue=[]
 delete workspace.config.device
 const result=await api.saveFile({name:'Slicer-Sicherung-'+new Date().toISOString().slice(0,10),format:'json',data:JSON.stringify({format:'Slicer backup',at:Date.now(),workspace},null,2)})
 if(result)toast('Sicherung gespeichert · '+result.name)
}
function containsField(x){
 return x&&typeof x==='object'&&!Array.isArray(x)
}
async function restoreBackup(){
 const file=await fileOf()
 if(!file)return
 const raw=parseObject(file.text),ws=raw.workspace
 if(raw.format!=='Slicer backup'||ws?.version!==2||!['profiles','inventory','config'].every(k=>containsField(ws[k])))throw Error('Keine passende Slicer-Sicherung.')
 for(let f of ['spools','jobs','entries','plans'])if(ws.inventory[f]!=null&&!Array.isArray(ws.inventory[f]))throw Error('Materialbestand hat ein ungültiges Format.')
 for(const p of ws.inventory.plans||[])p.auto=false
 if(ws.config.notices)ws.config.notices.desktop=false
 delete ws.config.cameraTurn
 for(let f of ['machines','materials','processes'])if(ws.profiles[f]!=null&&!Array.isArray(ws.profiles[f]))throw Error('Profilbibliothek hat ein ungültiges Format.')
 if(!await ask('Sicherung wiederherstellen?','Eigene Profile, Materialbestand und Verlauf werden ersetzt. Die Geräteverbindungen und die aktuelle Platte bleiben erhalten.','Wiederherstellen',true))return
 ws.queue=S.queue
 ws.config.device=S.config.device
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
 toast('Sicherung wiederhergestellt.')
}
export function registerIO(){
 use({fromFiles:incoming,confirmReplace,closeApp,save,exportSettings,importSettings,backup,restoreBackup,afterWelcome,recover,resetHistory,
  new:async()=>{
   if(!await confirmReplace())return
   await clearSave();startDoc(false)
   if(S.view!=='prepare')await call('navigate','prepare')
   call('prepare');S.renderer?.view('home')
  },
  open:async()=>{const f=await api.chooseFiles('model');if(f)await incoming(f)},
  recent:async id=>incoming(await api.openRecent(id)),
  export3MF:async()=>{
   if(!S.models.some(m=>m.printable))throw Error('Keine druckbaren Objekte.')
   let result=await working('3MF erstellen',async()=>api.export3MF({name:S.name,job:await illustrated(job(),true)}))
   if(result)toast('3MF gespeichert · '+result.name)
  },
  exportSTL:async()=>{
   const models=(S.chosen.length?S.chosen:S.models).filter(x=>x.role==='part'&&x.printable)
   if(!models.length)throw Error('Mindestens ein druckbares Bauteil auswählen.')
   if(S.models.some(x=>x.role==='negative')&&!await ask('STL ohne Modifikatoren','Die Datei enthält die Ausgangsnetze. Aussparungen erst über eine boolesche Differenz dauerhaft einarbeiten.','Ausgangsnetze speichern'))return
   let result=await api.saveFile({name:models.length===1?models[0].name:S.name,format:'stl',data:stl(models)})
   if(result)toast('STL gespeichert · '+result.name)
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
  if(files.reduce((n,f)=>n+f.size,0)>214*1024**2)throw Error('Dateien über 214 MB bitte aufteilen.')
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
