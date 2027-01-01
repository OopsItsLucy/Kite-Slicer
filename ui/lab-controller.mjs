import {S,api,$,uid,ic,btn,modal,hint,confirmFoot,submitBtn,ask,clamp,date,shortMat,clone,err,use,toast,saveSoon} from './base.mjs'
import {plateSetup} from './document.mjs'
import {bed,activeProcess,edit,select,checkPlate,job} from './document.mjs'
import {working,task,progress} from './tasks.mjs'
import {illustrated} from './thumbnails.mjs'
import {displayPrinter} from './sidebar.mjs'
import {navigate} from './shell.mjs'
import {MAX_PLATES} from '../core/plate-exchange.mjs'
import {labKinds,labContext,labDefaults,planLab,replayLab,labMatrixAt} from '../core/lab-plan.mjs'
import {labGeometry} from '../core/lab-geometry.mjs'
import {labProbe,verifySeries,checkRepeat} from '../core/lab-proof.mjs'
import {labControl,verifyControl} from '../core/lab-control.mjs'
import {labSheetSVG} from '../core/lab-sheet.mjs'
import {createLabRecord,isLabRecord,labReview,inspectLab,labDecision,currentLabResult,matchesLabMaterial,labCSV as exportCSV} from '../core/lab-log.mjs'
import {labPanel,labIcons,labDevice,filterLab,labSheetBody} from './lab-panel.mjs'
import {planBody,plannedView,recordBody,recordFoot,ratingBody,adoptionBody,exportBody} from './lab-forms.mjs'

let hooks
const selection={focus:'',filter:'',kind:'',offset:0}
const book=()=>Array.isArray(S.profiles.materialLab)?S.profiles.materialLab.filter(isLabRecord):[]
const identity=id=>book().find(r=>r.uid===id)
const spools=()=>S.inventory.spools||[]
const slot=()=>clamp(hooks.slot()||S.slot,1,S.tools.length)
const refresh=()=>{if(S.view==='workshop')hooks.render()}
const close=b=>b?.closest?.('dialog')?.close()
function record(id){
 const r=identity(id)
 if(!r)throw Error('Diese Versuchsreihe ist nicht mehr verfügbar.')
 return r
}

export function labNote(plate){
 const r=identity(plate?.calibration)
 return r?btn('labRecord','Versuch öffnen','flask-conical','ghost',r.uid)+'<span class="grow"></span>':''
}
function context(){
 // If the user is looking at a generated comparison plate, retain its original
 // scope. A bridge result must never silently update the trial process itself.
 const source=identity(S.plate?.calibration)
 const origin=source?.plan.device.plateId
 const plate=source?(origin?S.plates.find(p=>p.id===origin)||S.plate:null):S.plate
 const printer=S.profiles.machines?.find(x=>x.id===S.setup.preset)?.name||displayPrinter().replaceAll('_',' ')
 return labContext({meta:S.meta,setup:plateSetup(plate),source:activeProcess(plate),printer,area:bed(),slot:slot(),
  plateId:plate?.processProfile?plate.id:null,spools:spools()})
}
export function materialLabBody(){
 const linked=selection.focus?S.tools.findIndex(t=>t.spool===selection.focus):-1
 if(linked>=0&&S.tools[slot()-1]?.spool!==selection.focus)hooks.open(linked+1)
 const ctx=context(),n=slot()
 if(selection.filter==='spool'&&!ctx.materials[n-1].card.spool)selection.filter=''
 return {subtitle:labDevice(ctx.device),body:labPanel(ctx,n,selection,book(),spools().find(s=>s.id===selection.focus))}
}
async function materialLab(spoolId='',b){
 if(S.working)throw Error('Vor dem Wechsel die laufende Berechnung abschließen.')
 const focus=typeof spoolId==='string'?spoolId:''
 if(focus&&!spools().some(s=>s.id===focus))throw Error('Diese Spule ist nicht mehr verfügbar.')
 close(b)
 Object.assign(selection,{focus,filter:'',kind:'',offset:0})
 const found=focus?S.tools.findIndex(t=>t.spool===focus):-1
 hooks.open(found>=0?found+1:S.view==='workshop'&&!focus?slot():clamp(S.slot,1,S.tools.length))
 if(S.view==='workshop')refresh()
 else await navigate('workshop')
}

function labSheet(){
 const ctx=context(),n=slot(),t=ctx.materials[n-1].card
 const matching=filterLab(ctx,n,{filter:'setup'},book()).filter(({plan:p})=>matchesLabMaterial(p,t,true))
 const logs=(S.profiles.measurements||[]).filter(l=>l.printer===ctx.device.id&&+l.nozzle===ctx.device.nozzle&&
  l.material===t.material&&l.color?.toUpperCase()===t.color&&(l.spool||null)===t.spool&&
  (!t.variant&&ctx.meta.nozzles.length===1||l.slot===n))
 modal({title:'Materialdatenblatt',subtitle:labDevice(ctx.device),width:860,cls:'ml-modal ml-sheet',icon:'file-text',
  body:labSheetBody(ctx,n,matching,logs),foot:btn('dismiss','Schließen')})
}
function makePlate(plan,index){
 const plate=hooks.createTrial(labGeometry(plan,bed(),index))
 const blocking=checkPlate(plate).find(x=>x.level==='block')
 if(blocking)throw Error(blocking.text)
 return plate
}
function ready(){
 if(!S.boot.ready[S.meta.engine])throw Error('Das Rechenmodul für dieses Druckerprofil fehlt im Paket.')
}
async function labWorking(title,fn){
 if(S.working)throw Error('Eine andere Berechnung läuft.')
 const d=modal({title,cls:'ml-modal ml-busy',icon:'flask-conical',width:475,closable:false,
  body:'<div class="row">'+ic('loader-circle',20,'spin')+'<span id="task-info" role="status">Berechnung wird vorbereitet …</span></div>',
  foot:btn('abortWork','Abbrechen','x')})
 const cancel=$('[data-a=abortWork]',d)
 cancel.addEventListener('click',()=>setTimeout(()=>{if(d.open)cancel.disabled=true},0))
 try{return await working(title,fn)}finally{d.close()}
}
async function probe(ctx,plan,plate,index,check,retain,control){
 check()
 const issues=checkPlate(plate)
 const blocked=issues.find(x=>x.level==='block')
 if(blocked)throw Error(blocked.text)
 const request=job(plate)
 if(plan.kind==='purge')request.matrix=labMatrixAt(ctx,plan,index)
 const input=control===undefined?{plan,job:request}:labControl(plan,request,control)
 const data=retain?await illustrated(input.job):input.job
 check()
 const raw=await api.slice({...data,compact:plan.kind==='purge'})
 let keep=false
 try{
  check()
  const measures=plan.kind==='purge'?raw:await task('motion',{code:raw.code||await api.plateCode(raw.token)})
  check()
  const warnings=[...issues.map(i=>i.text),...raw.warnings]
  const page=labProbe(input.plan,{...measures,models:data.models,warnings},index)
  if(retain)keep=true
  return {page,token:raw.token,hasPacket:!!raw.hasPacket}
 }finally{
  if(!keep&&raw.token)await release(raw.token)
 }
}
async function release(token){
 if(token)await api.releasePlates([token]).catch(()=>{})
}
async function runStudy(plan){
 ready()
 const serial=S.serial,ctx=context(),total=plan.kind==='purge'?plan.count:1
 const pages=await labWorking('Probeschnitt prüfen',async check=>{
  const result=[]
  for(let i=0;i<total;i++){
   check()
   progress('Probeschnitt · '+(i+1)+' / '+total)
   const {page}=await probe(ctx,plan,makePlate(plan,i),i,check,false)
   result.push(page)
  }
  check()
  verifySeries(plan,result)
  if(plan.kind!=='purge'){
   progress('Referenz mit einzelnem Material vergleichen')
   const {page}=await probe(ctx,plan,makePlate(plan,0),0,check,false,null)
   result[0].reference=verifyControl(plan,result,page)
   if(plan.kind==='flow'&&ctx.materials.length>1){
    progress('Fluss auf Platz '+plan.slot+' kontrollieren')
    const edge=plan.count-1
    const direct=await probe(ctx,plan,makePlate(plan,0),0,check,false,edge)
    result[0].channel=verifyControl(plan,result,direct.page,edge)
   }
  }
  return result
 })
 if(serial!==S.serial)throw Error('Das Projekt hat sich während der Prüfung geändert. Erneut starten.')
 replayLab(context(),plan)
 const r=createLabRecord(plan,pages,uid())
 ;(S.profiles.materialLab??=[]).unshift(r)
 selection.filter='';selection.kind='';selection.offset=0
 saveSoon();refresh();labRecord(r.uid)
}

async function labPlan(kind,b,previous){
 if(!Object.hasOwn(labKinds,kind))throw Error('Unbekannte Versuchsreihe.')
 if(S.view!=='workshop'||!hooks.active())await materialLab()
 const n=slot(),ctx=context(),initial=labDefaults(ctx,kind,n)
 if(previous&&Number.isFinite(previous.step))for(const k of ['step','span','count','target'])if(previous[k]!=null)initial[k]=previous[k]
 if(selection.focus&&ctx.materials[n-1].card.spool!==selection.focus)throw Error('Die ausgewählte Spule zuerst einem Filamentplatz zuweisen.')
 const cfg=labKinds[kind]
 const d=modal({title:cfg.title+' prüfen',subtitle:labDevice(ctx.device)+' · Platz '+n,width:760,icon:labIcons[kind],cls:'ml-modal ml-plan',
  body:planBody(ctx,initial),foot:btn('dismiss','Schließen')+submitBtn('Lokal prüfen','scan-line'),submit:async f=>{
   const params=parameters(f),plan=planLab(context(),params)
   ready();makePlate(plan,0)
   d.close()
   try{await runStudy(plan)}catch(e){
    if(!/(?:Abgebrochen|Cancelled)$/i.test(err(e)))modal({title:'Reihe nicht bestätigt',subtitle:cfg.title,icon:'triangle-alert',cls:'ml-modal',
     body:hint(err(e),'triangle-alert','warn')+'<p>Es wurde kein Ergebnis gespeichert. Projekt und Spulen bleiben unverändert.</p>',
     foot:btn('dismiss','Schließen')+submitBtn('Einstellungen prüfen','settings-2'),submit:()=>labPlan(kind,null,params)})
   }
  }})
 function parameters(f){
  return {...initial,...Object.fromEntries([...f.entries()].map(([key,v])=>[key,+v]))}
 }
 function update(){
  const target=$('.ml-live',d),button=$('button[type=submit]',d)
  try{
   const plan=planLab(ctx,parameters(new FormData($('form',d))))
   target.innerHTML=plannedView(plan,labGeometry(plan,bed()))
   button.disabled=false
  }catch(e){button.disabled=true;target.innerHTML=hint(err(e),'triangle-alert','warn')}
 }
 d.onchange=update
 update()
}

function labRecord(id,b){
 const r=record(id),p=r.plan
 const report=verifySeries(p,r.pages)
 const active=currentLabResult(context(),r)
 let problem=''
 try{inspectLab(context(),r)}catch(e){problem=err(e)}
 if(b?.closest('.ml-sheet'))close(b)
 modal({title:labKinds[p.kind].title+' · '+date(r.time,true),subtitle:labDevice(p.device),width:860,icon:labIcons[p.kind],
  cls:'ml-modal ml-result',body:recordBody(r,report,problem,active,spools()),foot:recordFoot(r,problem,active&&hooks.active()&&S.view==='workshop')})
}
async function labRefine(id,b){
 const r=record(id),p=r.plan
 if(!currentLabResult(context(),r))throw Error('Der übernommene Ausgangswert ist nicht mehr aktuell.')
 const steps=labKinds[p.kind].steps
 const step=steps[Math.max(0,steps.indexOf(p.step)-1)]
 close(b)
 hooks.open(p.slot)
 if(selection.focus!==p.from.spool)selection.focus=''
 refresh()
 await labPlan(p.kind,null,{count:p.count,span:p.span,target:p.target,step})
}
function labRate(id,b){
 const r=record(id),p=r.plan
 modal({title:'Gedruckte Proben bewerten',subtitle:labKinds[p.kind].title+' · '+labDevice(p.device),width:680,
  cls:'ml-modal ml-review',icon:'clipboard-check',body:ratingBody(r),foot:confirmFoot('Befund speichern','check'),submit:(f,d)=>{
   const observations=p.rows.map((v,i)=>({state:f.get('s'+i),measure:f.get('m'+i)}))
   record(id).review=labReview(p,{observations,note:f.get('note'),selected:f.get('selected')})
   saveSoon();d.close();close(b);refresh();labRecord(id)
  }})
}

async function labUse(id,b){
 const ctx=context(),entry=record(id),serial=S.serial
 const initial=labDecision(ctx,entry),p=initial.plan
 const chosen=initial.change.selected-1,index=p.kind==='purge'?chosen:0
 let confirmation
 try{
  ready()
  confirmation=await labWorking('Gewählten Wert kontrollieren',async check=>{
   const {page}=await probe(ctx,p,makePlate(p,index),index,check,false,chosen)
   return verifyControl(p,entry.pages,page,chosen)
  })
 }catch(e){
  if(!/(?:Abgebrochen|Cancelled)$/i.test(err(e)))modal({title:'Übernahme nicht bestätigt',subtitle:labDevice(p.device),icon:'triangle-alert',
   body:hint(err(e),'triangle-alert','warn'),foot:btn('dismiss','Zurück')})
  return
 }
 const d=modal({title:labKinds[p.kind].title+' übernehmen?',subtitle:labDevice(p.device),icon:'check',width:630,cls:'ml-modal',
  body:adoptionBody(p,initial.change,confirmation),foot:confirmFoot('Im Projekt übernehmen'),submit:(f,d)=>{
   const r=record(id),{plan,change,matrix}=labDecision(context(),r)
   if(S.serial!==serial||JSON.stringify(change)!==JSON.stringify(initial.change))throw Error('Projekt oder Befund wurde geändert. Auswahl erneut prüfen.')
   const tool=S.tools[plan.slot-1]
   let saved
   if(f.has('saveProfile')&&plan.kind==='flow'){
    const name=String(f.get('profileName')||'').trim()
    if(!name||name.length>70)throw Error('Einen Namen für das neue Materialprofil angeben.')
    if(S.profiles.materials?.some(m=>m.id===S.meta.id&&m.name.toLowerCase()===name.toLowerCase()))throw Error('Dieser Profilname ist bereits vergeben.')
    saved={name,uid:uid(),id:S.meta.id,material:tool.material,color:tool.color,overrides:{...clone(tool.overrides),flow:change.after}}
   }
   edit('Materiallabor · '+labKinds[p.kind].title,()=>{
    if(plan.kind==='flow'){
     tool.overrides={...tool.overrides,flow:change.after}
     tool.profile=saved?.uid||null
    }else if(plan.kind==='purge')S.supply.matrix=matrix
    else{
     const target=plan.device.plateId?S.plates.find(a=>a.id===plan.device.plateId)?.processProfile:S.setup
     if(!target)throw Error('Ausgangsprozess nicht mehr verfügbar.')
     target.settings.bridge_flow=String(change.after)
     target.processUid=null
    }
   },'settings')
   if(saved)(S.profiles.materials??=[]).push(saved)
   r.changes.push({...change,time:Date.now(),profileName:saved?.name||null,confirmation})
   saveSoon();d.close();close(b);refresh()
   toast(labKinds[p.kind].title+' übernommen.'+(saved?' Neues Materialprofil gespeichert.':''))
  }})
 const box=$('[name=saveProfile]',d)
 if(box)box.onchange=()=>{$('.ml-profile',d).hidden=!box.checked}
}

async function recompute(id,index,b,forFile){
 const r=record(id),ctx=context()
 const {plan}=inspectLab(ctx,r)
 ready()
 if(!Number.isInteger(index)||index<0||index>=r.pages.length)throw Error('Unbekannte Probe.')
 const serial=S.serial,plate=makePlate(plan,index)
 let held
 close(b)
 try{
  const result=await labWorking('Testplatte erneut prüfen',async check=>{
   const out=await probe(ctx,plan,plate,index,check,forFile)
   if(forFile)held=out.token
   check()
   const report=checkRepeat(plan,r.pages,out.page)
   return {...out,report}
  })
  if(serial!==S.serial)throw Error('Das Projekt wurde während der Prüfung geändert.')
  inspectLab(context(),record(id))
  if(forFile){
   if(!held)throw Error('Druckdatei fehlt. Erneut prüfen.')
   const suffix=plan.kind==='purge'?plan.slot+' zu '+plan.target+' – Probe '+(index+1)+' – '+plan.rows[index].value+' mm3':plan.count+' Stufen – '+plan.step+' Prozent'
   const name=labKinds[plan.kind].title+' – '+shortMat(plan.from.material)+' – '+suffix
   await new Promise(resolve=>modal({title:'Geprüfte Testdatei speichern',subtitle:labDevice(plan.device),width:710,cls:'ml-modal',icon:'download',
    body:exportBody(plan,result.page,result.hasPacket,spools()),foot:confirmFoot('Datei speichern','download'),onClose:resolve,submit:async f=>{
     inspectLab(context(),record(id))
     const save=result.hasPacket&&f.get('format')==='packet'?api.packet:api.saveCode
     if(await save({name,token:held}))toast('Testdatei gespeichert.')
     else return false
    }}))
   if(identity(id))labRecord(id)
   return
  }
  if(S.plates.length>=MAX_PLATES)throw Error('Höchstens '+MAX_PLATES+' Platten pro Projekt.')
  plate.calibration=id
  edit('Testplatte hinzufügen',()=>{
   if(!S.dirty&&S.showcase&&S.plates.length===1){S.plates=[plate];S.current=0}
   else{S.plates.push(plate);S.current=S.plates.length-1}
   S.tool='select';S.showcase=false;S.analysis=false
   select(plate.models,false)
  },'plates')
  await navigate('prepare')
  S.renderer.view('focus');toast('Testplatte hinzugefügt. Über „Prüfplan“ kommst du zum Versuch.')
 }finally{await release(held)}
}
async function labPlate(id,b){
 if(record(id).plan.kind==='purge')throw Error('Die Matrix ist projektweit. Jede Spülstufe einzeln als Datei prüfen.')
 return recompute(id,0,b,false)
}
async function labFile(v,b){
 const at=v.lastIndexOf('@')
 if(at<1)throw Error('Ungültige Testdatei.')
 return recompute(v.slice(0,at),+v.slice(at+1),b,true)
}
async function labCSV(id){
 const records=id?[record(id)]:filterLab(context(),slot(),selection,book())
 if(!records.length)throw Error('Keine Versuche in der Auswahl.')
 if(await api.saveFile({name:'Materiallabor',format:'csv',data:exportCSV(records)}))toast('Versuche exportiert.')
}
function labWorksheet(id){
 const r=record(id),p=r.plan
 const data=labSheetSVG(r)
 const name='Messblatt – '+labKinds[p.kind].title+' – '+r.uid.slice(0,8).toUpperCase()
 modal({title:'Messblatt mit Probenkarten',subtitle:'A4 · Vektorgrafik für den Ausdruck',icon:'file-text',width:646,cls:'ml-modal ml-paper',
  body:'<img alt="Vorschau des Messblatts" src="data:image/svg+xml;charset=utf-8,'+encodeURIComponent(data)+'">'+
    '<small>Unter den Schreibzeilen stehen abtrennbare Karten für jede Probe. Das Blatt enthält die hinterlegten Spulen und Notizen. Lange Texte werden für den Ausdruck gekürzt.</small>',
  foot:confirmFoot('SVG speichern','download'),submit:async()=>{
   if(!await api.saveFile({name,format:'svg',data}))return false
   toast('Messblatt gespeichert.')
  }})
}
async function labRemove(id,b){
 const r=record(id)
 if(!await ask('Versuch entfernen?','Die Befunde und das Änderungsprotokoll dieses Versuchs werden gelöscht. Projekt, Testplatten und gespeicherte Profile bleiben erhalten.','Entfernen',true))return
 S.profiles.materialLab=S.profiles.materialLab.filter(x=>x!==r)
 saveSoon();close(b);refresh()
}
export function registerMaterialLab(adapter){
 hooks=adapter
 use({materialLab,labSheet,labPlan,labRecord,labRate,labUse,labFile,labPlate,labCSV,labRemove,labRefine,labWorksheet,
  labForSlot:async(kind,n,target)=>{
   if(!Object.hasOwn(labKinds,kind)||!Number.isInteger(n)||!S.tools[n-1])throw Error('Versuchsreihe und Filamentplatz prüfen.')
   if(target!=null&&(kind!=='purge'||!Number.isInteger(target)||target===n||!S.tools[target-1]))
    throw Error('Für die Spülreihe einen anderen belegten Zielplatz auswählen.')
   await materialLab()
   hooks.open(n)
   refresh()
   // Preselect only. The live form validates the exact pair and the user
   // still initiates both the local study and any later adoption separately.
   return labPlan(kind,null,target==null?null:{target,step:labKinds.purge.step})
  },
  labOffset:value=>{selection.offset=+value;refresh()}
 },{
  materialLabSlot:value=>{selection.focus='';selection.offset=0;hooks.open(+value);refresh()},
  labFilterBy:value=>{selection.filter=value;selection.offset=0;refresh()},
  labFilterKind:value=>{selection.kind=value;selection.offset=0;refresh()}
 })
}
