import {S,api,fmt,uid,clone,toast} from './base.mjs'
import {bed,world,newPlate,copyModels,copyProcess,process,makeModel,job,checkPlate,edit,select,arrange,hasTower,towerRect} from './document.mjs'
import {copyPlateSupply} from './document.mjs'
import {working} from './tasks.mjs'
import {earsSample} from '../core/ears-sample.mjs'
import {earProcess,profileEars} from '../core/ears-shape.mjs'
import {attachEars,separateEars} from '../core/ears-build.mjs'
import {BraceRun as StudyRun} from '../core/braces-run.mjs'

const bedFields=['minX','minY','maxX','maxY','area','H','W','D','cx','cy','rectangle','circle','keepOut','exclusion','multiExclusion']
const warnings=items=>[...new Set(items.map(x=>typeof x==='string'?x:x.message||x.text).filter(Boolean))]
function check(page){
 const blocked=checkPlate(page).find(x=>x.level==='block')
 if(blocked)throw Error(blocked.text)
 return page
}
function snapshot(models,settings){
 if(!models.length||models.length>180||models.reduce((n,m)=>n+m.points.length,0)>5400000)
  throw Error('Für Haftohren 1 bis 180 Druckteile mit insgesamt höchstens 600.000 Dreiecken auf die Platte legen.')
 const fixed=Object.keys(earProcess(settings))
 return copyModels(models,true).map(m=>{
  if(m.role!=='part')throw Error('Für diese Prüfung zuerst Aussparungen und Modifikatoren in geschlossene Bauteile überführen.')
  m.points=m.points.slice()
  m.hidden=false
  for(const scope of [m.settings,m.volumeSettings,...m.ranges.map(r=>r.settings)])
   if(scope)for(const key of fixed)delete scope[key]
  return m
 })
}

export async function makeEarStudy(sample=false){
 if(S.plates.length>=200)throw Error('Für die Kopie wird eine freie Druckplatte benötigt.')
 const original=S.plate,serial=S.serial,machine=bed()
 const settings=profileEars(machine,process()),profile=copyProcess()
 const valid=()=>{
  if(S.serial!==serial||S.plate!==original)throw Error('Das Projekt hat sich geändert. Haftohren erneut öffnen.')
 }
 const selected=sample?(await earsSample(machine.cx,machine.cy)).map(m=>makeModel(m.points,m.name,{slot:S.slot||1,placed:true})):
  original.models.filter(m=>m.printable)
 valid()
 if(!selected.length)throw Error('Zuerst ein Druckteil freigeben oder die Haftohren am Beispiel testen.')
 if(selected.some(m=>m.ears?.type==='geometry'&&(!m.group||!selected.some(b=>m.group===b.group&&b.ears?.type!=='geometry'))))
  throw Error('Einer Lasche fehlt das druckbare Basisteil. Gruppe wiederherstellen oder die verwaiste Lasche entfernen.')
 const split=separateEars(selected,world)
 const sourceModels=snapshot(split.source,settings)
 const label=sample?'Winkelplatte mit Distanzfuß':sourceModels.length===1?sourceModels[0].name:sourceModels.length+' Druckteile'
 const notices=[]
 if(!sample&&selected.length!==original.models.length)notices.push('Teile ohne Druckfreigabe bleiben auf der Ausgangsplatte.')
 if(selected.some(m=>m.hidden))notices.push('Ausgeblendete Druckteile erscheinen auf der Kopie sichtbar.')
 if(split.stale)notices.push('Geänderte Geometrie bleibt erhalten. Veraltete Punktdaten werden ausgelassen.')
 const editing=selected.some(m=>m.ears)
 const plate=(design,auto='')=>{
  const page=newPlate(('Haftung · '+label).slice(0,120))
  copyPlateSupply(page)
  page.processProfile=clone(profile)
  Object.assign(page.processProfile.settings,earProcess(settings,auto))
  if(!sample){page.tower=clone(original.tower);page.events=clone(original.events)}
  page.models=design?attachEars(sourceModels,design,settings,{positions:world,makePart:makeModel,group:uid}):sourceModels.slice()
  return page
 }
 const baseline=plate(null)
 if(sample&&checkPlate(baseline).some(x=>x.level==='block'))arrange(baseline,{only:sourceModels,rotate:false,gap:12})
 check(baseline)
 const source={
  models:sourceModels.map(m=>({name:m.name,points:world(m),slot:m.slot,group:m.group,role:m.role})),
  bed:Object.fromEntries(bedFields.map(k=>[k,machine[k]])),tools:S.tools.length,
  tower:hasTower(baseline)?towerRect(baseline):null
 }
 const run=new StudyRun({api,lock:working,valid,worker:()=>new Worker('/ui/ears-worker.mjs',{type:'module'})})
 const study={settings,source,label,profile,sample,run,editing,notices,automatic:{},reference:null}
 study.start=stage=>run.execute('Erste Schicht prüfen',async()=>{
  run.ready=false
  study.automatic={}
  stage('Bodenflächen und Bohrungen ermitteln …')
  study.layout=await run.ask('open',{source,settings})
  stage('Erste Schicht ohne Rand berechnen …')
  const raw=await run.slice(job(baseline),'baseline',{entries:split.entries})
  const ref=study.reference={...raw.result,warnings:warnings(raw.warnings)}
  study.layout=ref.layout
  run.ready=true
  return ref
 })
 study.preview=(points,version)=>run.ask('layout',{points,version})
 study.compare=(design,stage)=>run.execute('Haftflächen prüfen',async()=>{
  if(!run.ready)throw Error('Zuerst die Ausgangsbahnen berechnen.')
  const candidate=check(plate(design))
  stage('Kontakt und Auflage an den Druckbahnen prüfen …')
  const verified=await run.slice(job(candidate),'prove',{version:design.version})
  const notes=[...study.reference.warnings,...verified.warnings]
  const automatic={}
  for(const [key,label] of [['outer','5 mm Außenrand'],['corners','automatische Haftohren']]){
   if(!study.automatic[key]){
    stage('Vergleich für '+label+' …')
    try{
     const variant=check(plate(null,key))
     const result=await run.slice(job(variant),'auto',{key})
     study.automatic[key]={...result.result,warnings:warnings(result.warnings)}
    }catch(error){
     run.check()
     notes.push('Vergleich für '+label+' ausgefallen. '+error.message)
    }
   }
   if(study.automatic[key]){
    automatic[key]=study.automatic[key]
    notes.push(...automatic[key].warnings)
   }
  }
  const coverage=await run.ask('coverage',{version:design.version})
  for(const key of Object.keys(automatic))automatic[key]={...automatic[key],coverage:coverage[key]}
  return {...verified.result,automatic,warnings:warnings(notes),candidate,version:design.version}
 })
 study.apply=(design,proof,empty=false)=>{
  run.check()
  if(!run.ready||run.active||(!empty&&(!proof||proof.version!==design?.version))||empty&&!editing)
   throw Error('Diese Fassung zuerst an den Druckbahnen prüfen.')
  if(S.plates.length>=200)throw Error('Keine freie Druckplatte für die Kopie.')
  const page=check(empty?baseline:proof.candidate)
  const before=study.reference.summary
  page.note=(empty?'Kopie ohne Haftohren · '+fmt(before.grams,2)+' g':[
   design.items.length+' lokale Haftohren · erste Schicht '+fmt(settings.first,3)+' mm',
   'Zusammenhängende Zusatzfläche ca. '+fmt(proof.area,1)+' mm² · Kontaktstrecke ca. '+fmt(proof.contact,1)+' mm',
   'Gesamtmasse '+fmt(before.grams,2)+' g → '+fmt(proof.summary.grams,2)+' g',
   'Bodenhaftung hängt auch von Material, Druckbett und Temperatur ab. Nach Änderungen neu prüfen.'
  ].join(' · ')).slice(0,2300)
  edit(empty?'Kopie ohne Haftohren':'Kopie mit Haftohren',()=>{
   S.plates.push(page);S.current=S.plates.length-1
   S.showcase=false;S.tool='select';select(page.models,false)
  })
  S.renderer?.view('focus')
  toast(empty?'Neue Platte ohne Haftohren':'Geprüfte Kopie auf neuer Platte · '+design.items.length+' Haftohren')
 }
 return study
}
