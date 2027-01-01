import {lx,message} from './language.mjs'
import {S,api,fmt,uid,clone,toast} from './base.mjs'
import {bed,world,newPlate,copyModels,copyProcess,process,makeModel,groupOf,job,checkPlate,edit,select,arrange} from './document.mjs'
import {copyPlateSupply} from './document.mjs'
import {working} from './tasks.mjs'
import {bracesSample} from '../core/braces-sample.mjs'
import {braceProcess,profileBraces,checkBraceBudget} from '../core/braces-profile.mjs'
import {BraceRun} from '../core/braces-run.mjs'
import {matchBraces,saveBraces} from '../core/braces-record.mjs'

const mm=v=>fmt(v,3)+' mm'
const clearSettings=m=>{
 m.settings={};m.volumeSettings={};m.heights=[];m.ranges=[]
 m.paint.support={}
 if(m.paint.detail)delete m.paint.detail.support
 m.hidden=false;m.locked=false
 return m
}
function parts(sample,restored){
 if(sample)return [makeModel(bracesSample(),lx('Brücke mit Ausleger'),{slot:S.slot||1})]
 const chosen=restored||(S.chosen.length?[...new Set(S.chosen.flatMap(m=>groupOf(m)))]:S.models.filter(m=>!m.hidden))
 const selected=chosen.filter(m=>m.printable)
 if(!selected.some(m=>m.role==='part'))throw Error(lx('Ein Druckteil wählen oder die Abreißstützen am Prüfkörper testen.'))
 const assembly=new Set(selected.flatMap(m=>groupOf(m)))
 if([...assembly].some(m=>m.printable&&['modifier','negative'].includes(m.role)))
  throw Error(lx('Aussparungen und Modifikatoren zuerst als geschlossenes Bauteil aufbereiten.'))
 const source=selected.filter(m=>m.role==='part')
 checkBraceBudget(source.reduce((n,m)=>n+m.points.length,0)/9)
 return copyModels(source,true).map(m=>{
  m.points=m.points.slice()
  return clearSettings(m)
 })
}
function check(plate){
 const blocked=checkPlate(plate).find(x=>x.level==='block')
 if(blocked)throw Error(blocked.text)
 return plate
}
function bedData(machine){
 const keys=['minX','minY','maxX','maxY','area','H','W','D','cx','cy','rectangle','circle','keepOut','exclusion','multiExclusion']
 return Object.fromEntries(keys.map(k=>[k,machine[k]]))
}
function warnings(items){
 return [...new Set(items.map(x=>typeof x==='string'?x:x.message||x.text).filter(Boolean).map(message))]
}

export async function makeBraceStudy(sample){
 if(S.plates.length>=96)throw Error(lx('Für die Kopie wird eine freie Druckplatte benötigt.'))
 const original=S.plate,serial=S.serial,machine=bed()
 const settings=profileBraces(S.meta,process())
 const saved=!sample&&original.braces
 const group=S.chosen.length?[...new Set(S.chosen.flatMap(m=>groupOf(m)))]:S.models
 const restored=saved?await matchBraces(saved,group,settings):null
 if(S.serial!==serial||S.plate!==original)throw Error(lx('Das Projekt hat sich geändert. Stützen erneut öffnen.'))
 const initial=parts(sample,restored?.parts)
 const assembly=uid()
 for(const m of initial)m.group=assembly
 const label=sample?lx('Brücke mit Ausleger'):initial.length===1?initial[0].name:initial.length+(' '+lx('Bauteile'))
 const profile=copyProcess()
 const slot=restored?.supports[0]?.slot||initial.find(m=>m.slot===S.picked?.slot)?.slot||initial[0].slot
 const valid=()=>{
  if(S.serial!==serial||S.plate!==original)throw Error(lx('Das Projekt hat sich geändert. Stützen erneut öffnen.'))
 }
 const plate=(design,params=settings,automatic=false)=>{
  const page=newPlate(((lx('Abreißstützen ·')+' ')+label).slice(0,100))
  copyPlateSupply(page)
  page.processProfile=clone(profile)
  Object.assign(page.processProfile.settings,braceProcess(params,automatic))
  page.models=initial.slice()
  if(design)for(const t of design.trees){
   const name=(lx('Abreißstütze')+' ')+t.id+' · '+t.tips.map(p=>'P'+p.id).join(' + ')
   page.models.push(makeModel(t.points,name,{slot,placed:true,group:assembly}))
  }
  return page
 }
 const baseline=plate(null)
 if(sample&&checkPlate(baseline).some(x=>x.level==='block'))arrange(baseline,{only:initial,rotate:false,gap:3})
 check(baseline)
 const source={models:initial.map(m=>({id:m.id,name:m.name,points:world(m),slot:m.slot})),
  bed:bedData(machine),tools:S.tools.length}
 const run=new BraceRun({api,lock:working,valid,worker:()=>new Worker('/ui/braces-worker.mjs',{type:'module'})})
 const study={settings,source,label,slot,profile,sample,run,automatic:null,reference:null,
  restored:restored?.edit,stale:!!saved&&!restored,rescaled:restored?.rescale||restored?.heights}
 study.start=stage=>run.execute(lx('Unterseiten prüfen'),async()=>{
  run.ready=false
  stage(lx('Netz und Bauraum prüfen …'))
  await run.ask('open',{source})
  stage(lx('Ausgangsbahnen ohne Stützen berechnen …'))
  const base=await run.slice(job(baseline),'baseline',{settings})
  study.reference={...base.result,warnings:warnings(base.warnings)}
  run.ready=true
  return study.reference
 })
 study.project=point=>run.ask('project',{point})
 study.preview=(families,values,version)=>run.ask('layout',{families,settings:values,version})
 study.compare=(design,edit,withAuto,stage)=>run.execute(lx('Stützpunkte prüfen'),async()=>{
  if(!run.ready)throw Error(lx('Ausgangsbahnen zuerst berechnen.'))
  const {settings:params,version}=design
  const candidate=check(plate(design,params))
  stage(lx('Spitzen, Luftspalte und reale Bahnen prüfen …'))
  const verified=await run.slice(job(candidate),'prove',{version})
  const notes=[...study.reference.warnings,...verified.warnings]
  const record=await saveBraces(edit,candidate.models)
  run.check()
  if(record)candidate.braces=record
  else notes.push(lx('Der Entwurf bleibt als Gruppe druckbarer Körper gespeichert. Parameterdaten konnten nicht hinzugefügt werden.'))
  let automatic=null,issue=''
  if(withAuto){
   if(study.automatic?.gap===params.gap)automatic=study.automatic
   else{
    stage(lx('Mit automatischen Stützen vergleichen …'))
    try{
     const variant=check(plate(null,params,true))
     const auto=await run.slice(job(variant),'auto',{settings:params})
     automatic=study.automatic={...auto.result,gap:params.gap,warnings:warnings(auto.warnings)}
    }catch(error){run.check();issue=message(error.message)}
   }
   if(automatic)notes.push(...automatic.warnings)
  }
  return {...verified.result,automatic,issue,warnings:warnings(notes),candidate,version}
 })
 study.apply=(design,proof)=>{
  run.check()
  if(!proof||proof.version!==design?.version||!run.ready)throw Error(lx('Diese Fassung zuerst prüfen.'))
  if(S.plates.length>=96)throw Error(lx('Keine freie Druckplatte für die Kopie.'))
  const page=check(proof.candidate),v=design.settings,before=study.reference.summary,after=proof.summary
  page.note=[
   (lx('Abreißstützen ·')+' ')+design.trees.length+(' '+lx('Stämme ·')+' ')+design.tips.length+(' '+lx('Kontakte')),
   (lx('Feste Schichten')+' ')+mm(v.layer)+(' '+lx('· Anfang')+' ')+mm(v.first)+(' '+lx('· Luftspalt')+' ')+mm(v.gap*v.layer),
   (lx('Bahnprüfung bei Übernahme ·')+' ')+fmt(after.area,2)+(' '+lx('mm² zusätzliche projizierte Auflage')),
   (lx('Brücke')+' ')+mm(before.longest)+' → '+mm(after.longest)+(' '+lx('· einseitig frei')+' ')+mm(before.longestLoose)+' → '+mm(after.longestLoose),
   (lx('Gesamtmasse')+' ')+fmt(before.grams,2)+' g → '+fmt(after.grams,2)+' g',
   lx('Stützen sind druckbare Teile der Gruppe. Nach Änderungen Auflage und Luftspalt neu prüfen.')
  ].join(' · ')
  edit(lx('Kopie mit Abreißstützen'),()=>{
   S.plates.push(page);S.current=S.plates.length-1
   S.showcase=false;S.tool='select';select(page.models,false)
  })
  S.renderer?.view('focus')
  toast((lx('Geprüfte Kopie auf neuer Platte ·')+' ')+design.tips.length+(' '+lx('Stützpunkte')))
 }
 return study
}
