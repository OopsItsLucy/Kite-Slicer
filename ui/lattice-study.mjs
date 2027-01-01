import {S,api,fmt,clone,toast,time} from './base.mjs'
import {bed,world,newPlate,copyProcess,process,makeModel,job,checkPlate,edit,select,groupOf} from './document.mjs'
import {copyPlateSupply} from './document.mjs'
import {working} from './tasks.mjs'
import {extent} from '../core/inspect.mjs'
import {latticeSample} from '../core/lattice-sample.mjs'
import {latticeFacetLimit} from '../core/lattice-surfaces.mjs'
import {latticeProcess,profileLattice} from '../core/lattice-profile.mjs'
import {BraceRun as StudyRun} from '../core/braces-run.mjs'

function check(page){
 const blocked=checkPlate(page).find(x=>x.level==='block')
 if(blocked)throw Error(blocked.text)
 return page
}
function singlePart(){
 const parts=S.models.filter(m=>m.role==='part'&&m.printable&&!m.hidden)
 const selected=S.chosen.length?S.chosen:parts
 if(selected.length!==1||!parts.includes(selected[0]))
  throw Error('Ein einzelnes sichtbares Druckteil auswählen oder „Leichtbau testen“ öffnen.')
 const m=selected[0]
 if(groupOf(m).length>1||m.ears?.type==='geometry')throw Error('Zuerst ein einzelnes Bauteil ohne Gruppierung wählen.')
 if(!m.points?.length||m.points.length>9*latticeFacetLimit)
  throw Error('Für den Leichtbau ein Modell mit höchstens 320.000 Dreiecken wählen.')
 return m
}

export function makeLatticeStudy(kind){
 if(S.plates.length>=200)throw Error('Für die Kopie wird eine freie Druckplatte benötigt.')
 const sample=kind==='sample'||kind==='flat'
 const selected=sample?null:singlePart()
 const machine=bed(),settings=profileLattice(machine,process()),profile=copyProcess()
 Object.assign(profile.settings,latticeProcess(settings))
 const serial=S.serial,original=S.plate
 const valid=()=>{
  if(S.serial!==serial||S.plate!==original)throw Error('Das Projekt hat sich geändert. Leichtbau erneut öffnen.')
 }
 const slot=selected?.slot||S.slot||1
 const label=sample?'Montageplatte mit Querkanal':selected.name
 const plate=points=>{
  const page=newPlate(('Leichtbau · '+label).slice(0,120))
  copyPlateSupply(page)
  page.processProfile=clone(profile)
  page.models=[makeModel(points,label,{slot,placed:true})]
  return check(page)
 }
 const run=new StudyRun({api,lock:working,valid,worker:()=>new Worker('/ui/lattice-worker.mjs',{type:'module'})})
 const study={settings,profile,slot,label,sample,run,standing:kind!=='flat'}
 const load=async standing=>{
  run.ready=false
  study.reference=null
  const p=sample?await latticeSample(machine.cx,machine.cy,standing):world(selected).slice()
  run.check()
  const z=extent(p).minZ
  if(Math.abs(z)>.00001)for(let k=2;k<p.length;k+=3)p[k]-=z
  const base=plate(p)
  study.points=world(base.models[0])
  study.base=base
  study.standing=standing
  const start=await run.ask('open',{points:study.points,settings})
  run.ready=true
  return start
 }
 study.start=load
 study.preview=data=>run.ask('plan',data)
 study.layer=(version,layer,before)=>run.ask('layer',{version,layer,before})
 study.compare=(design,stage)=>run.execute('Leichtbau prüfen',async()=>{
  if(!run.ready||!design?.build)throw Error('Zuerst die Geometrie prüfen.')
  const candidate=plate(design.build.points)
  if(!study.reference){
   stage('Ausgangsmodell ohne Stützen slicen …')
   study.reference=await run.slice(job(study.base),'base')
  }
  stage('Öffnungen und Auflage an den Bahnen prüfen …')
  const {version}=design
  const tested=await run.slice(job(candidate),'compare',{version})
  const warnings=[...new Set([...study.reference.warnings,...tested.warnings]
   .map(item=>typeof item==='string'?item:item.message||item.text).filter(Boolean))]
  return {...tested.result,warnings,candidate,version}
 })
 study.apply=(design,result,field)=>{
  run.check()
  if(!run.ready||run.active||!result?.proof?.ok||!design?.build||result.version!==design.version)
   throw Error('Die Öffnungen dieser Fassung zuerst an den Druckbahnen prüfen.')
  if(S.plates.length>=200)throw Error('Keine freie Druckplatte für die Kopie.')
  const page=check(result.candidate)
  const {grid,count}=design.layout
  const {before,after,proof}=result
  page.note=[
   'Leichtbau · '+count+(grid.kind==='hex'?' Waben':' Fünfecke')+' durch '+fmt(field.frame.depth,3)+' mm',
   'Breite '+fmt(grid.width,2)+' mm · Stege ≥ '+fmt(grid.web,2)+' mm · Rand ≥ '+fmt(grid.rim,2)+' mm',
   'Dach '+fmt(grid.roof,1)+'° · '+fmt(proof.checked,0)+' geprüfte Querschnitte',
   fmt(before.grams,2)+' g → '+fmt(after.grams,2)+' g · '+time(before.seconds,true)+' → '+time(after.seconds,true),
   'Einzelteil ohne Stützen. Änderungen neu prüfen. Keine Festigkeitsberechnung.'
  ].join(' · ')
  edit('Leichtbau auf neuer Platte',()=>{
   S.plates.push(page);S.current=S.plates.length-1
   S.showcase=false;S.tool='select';select(page.models,false)
  })
  S.renderer?.view('focus')
  toast('Leichtbau auf neuer Platte · '+count+' Öffnungen')
 }
 return study
}
