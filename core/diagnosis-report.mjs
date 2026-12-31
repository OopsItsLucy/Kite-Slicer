// Narrow export: per-layer evidence, the one setting varied and entered
// measurements. Do not serialize machine programs, file paths or diary notes.
import {diagnosisCases,diagnosisChoice} from './diagnosis-cases.mjs'
import {diagnosisMetrics} from './diagnosis-motion.mjs'
import {csv} from './table.mjs'

const applicable=(value,expected)=>value&&expected?value===expected?'same':'different':'unknown'
export function historicalMatch(record,receipt,ctx){
 if(!record||ctx.external)return null
 const {device,card}=ctx
 const assigned=Array.isArray(receipt?.usage)?receipt.usage.filter(m=>m?.slot===ctx.slot):[]
 const actual=assigned.length===1?assigned[0]:null
 const facts=[
  ['Druckerprofil',applicable(record.job?.profile,device.id)],
  // machineKey() returns an explicit empty string for stock hardware.
  ['Hardware',typeof receipt?.hardware==='string'&&typeof device.hardware==='string'?
   receipt.hardware===device.hardware?'same':'different':'unknown'],
  ['Prozess',applicable(receipt?.process,device.process)]
 ]
 facts.push(['Geplantes Filament auf Platz '+ctx.slot,!actual||actual.conflict||!actual.material||!actual.color?'unknown':
  actual.material===card.material&&String(actual.color).toUpperCase()===card.color?'same':'different'])
 const different=facts.filter(x=>x[1]==='different').map(x=>x[0])
 const unknown=facts.filter(x=>x[1]==='unknown').map(x=>x[0])
 return {different,unknown,sameProfile:!different.length&&!unknown.length}
}
export function diagnosisSource(ctx){
 if(ctx.external)return {type:'Druckdatei'}
 return {type:ctx.example?'Beispielplatte':'Projektplatte',device:ctx.device.id,process:ctx.device.process,nozzle:ctx.card.nozzle,
  material:ctx.card.material,color:ctx.card.color}
}
const scalar=v=>v==null?null:Number.isFinite(+v)?+v:v
export function diagnosisCSV(result){
 const {input,plan,before,after,proof,source,when}=result
 const measure=plan?.measure
 const choice=diagnosisChoice(input.kind,input.answer)
 const header=['Zeit UTC','Quelle','Druckerprofil','Prozess','Düse mm','Ausgewählter Platz','Materialprofil','Farbe',
  'Beobachtung','Einordnung','Option','Vergleich','Bestätigung im G-Code','Begründung','Bezugsmaß mm','Ist X oder unten mm','Ist Y mm','Achse','Änderung je Seite mm',
  'Durchgang','Einstellwert','Einheit der Vorgabe','Bereich','Messgröße','Signaleinheit','Schicht','Z mm','Signal je Schicht','Anzahl Abschnitte','Strecke XY mm',
  'Spitzentempo mm/s','Volumenstrom Spitze mm³/s','Beginn Außenwand X mm','Beginn Außenwand Y mm','Größte Kontur X mm','Größte Kontur Y mm',
  'Schätzung Platte s','Schätzung Platte g','Schicht der Prüfung','Geprüfte Kontur mm','Verschobene Ansätze','Verglichene Ansätze',
  'Wechsel ab Platz','Wechsel zu Platz','Anzahl Wechsel','Erster Wechsel in Schicht','Spülmatrix je Wechsel mm³','Soll je Wechsel mm³']
 const rows=[header]
 for(const [index,s] of [before,after].entries()){
  if(!s)continue
  const [signal,unit]=diagnosisMetrics[s.metric]
  const scope=s.global?'Platte':'Filamentplatz'
  const run=index?'Variante':'Ausgangslage'
  const value=plan?scalar(index?plan.after:plan.before):null
  const fixed=[new Date(when).toISOString(),source.type,source.device,source.process,source.nozzle,s.slot,source.material,source.color,
   diagnosisCases[input.kind].title,choice[1],plan?.key,plan?.title,proof?proof.proven?'Ja':'Nein':'',proof?.reason,
   measure?.target,measure?.x,measure?.y,measure?.axis,measure?.offset]
  const regular=[run,value,plan?.unit,scope,signal,unit]
  const blank=Array(fixed.length).fill(null)
  for(const [i,l] of s.series.entries()){
   const c=l.contour,spot=proof?.spot===l.n,data=proof?.data
   rows.push([...(i?blank:fixed),...regular,l.n,l.z,l.value,l.count,l.length,l.peak,l.flow,c?.x,c?.y,c?.dx,c?.dy,
    i?null:s.seconds,i?null:s.grams,spot?l.n:null,spot&&data?index?data.after:data.before:null,
    spot&&index?data?.moved:null,spot&&index?data?.comparable:null,null,null,null,null,null,null])
  }
  for(const e of s.changes||[]){
   const row=[...blank,...regular]
   rows.push([...row,...Array(header.length-6-row.length).fill(null),e.from,e.to,e.count,e.first,e.volume,e.target])
  }
 }
 return csv(rows)
}
