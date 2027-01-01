// Display and export refer to the current selection. An ambient measurement
// shared by several rolls is one sample and several explicit associations.
import {materialDensities} from './ledger.mjs'
import {csv} from './table.mjs'
import {careKinds,dayNumber} from './material-book.mjs'
import {eventNotes,packagingNames} from './storage-care.mjs'

const stamp=t=>Number.isFinite(t)?new Date(t).toISOString():''
const day=v=>dayNumber(v)==null?'':v
const reasonLabels={link:'Zuordnung',date:'Datum',check:'Sichtprüfung auffällig',missingAir:'Luftmessung fehlt',
 highAir:'Luftgrenze überschritten',cycle:'Trocknungszyklus',first:'Erste Sichtprüfung',interval:'Prüfintervall'}
const polymer=v=>{
 const key=String(v||'').trim().toUpperCase()
 return Object.hasOwn(materialDensities,key)?key:'Andere'
}
const ordinal=()=>{
 const order=new Map()
 return key=>{
  if(!key)return null
  if(!order.has(key))order.set(key,order.size+1)
  return order.get(key)
 }
}
export function locationSummary(index){
 const history=new Map()
 for(const e of index.events){
  if(e.kind!=='air'||e.cancel||!e.location)continue
  if(!history.has(e.location))history.set(e.location,new Map())
  const map=history.get(e.location)
  const point=map.get(e.group)
  if(point)point.count++
  else map.set(e.group,{at:e.at,rh:e.rh,ambient:e.ambient,count:1})
 }
 const keys=new Set([...index.locations.keys(),...history.keys()])
 return [...keys].filter(Boolean).map(name=>{
  const rows=index.locations.get(name)||[]
  const samples=[...(history.get(name)?.values()||[])].reverse()
  return {name,rows,samples,last:samples.at(-1),due:rows.filter(v=>v.due).length,
   above:rows.filter(v=>v.reasons.some(r=>r.code==='highAir')).length}
 }).sort((a,b)=>b.due-a.due||b.rows.length-a.rows.length||a.name.localeCompare(b.name,'de'))
}
export function profileCheck(r,materials){
 if(!r.grade)return []
 const rules=r.grade.rules
 return materials.filter(x=>x.card.spool===r.s.id).map(x=>{
  const card=x.card
  const lines=[
   ['Düse · erste Schicht',card.firstTemp,rules.nozzleMin,rules.nozzleMax],['Düse · danach',card.temp,rules.nozzleMin,rules.nozzleMax],
   ['Bett · erste Schicht',card.firstPlate,rules.bedMin,rules.bedMax],['Bett · danach',card.plate,rules.bedMin,rules.bedMax]
  ].map(([label,value,min,max])=>{
   const known=Number.isFinite(value)&&(min!=null||max!=null)
   const outside=known&&(min!=null&&value<min||max!=null&&value>max)
   return {label,value,min,max,known,outside}
  })
  return {slot:card.slot,material:card.material,nozzle:card.nozzle,alerts:[x.issue,x.spoolIssue].filter(Boolean),lines}
 })
}

// Only expose fixed labels, ordinals local to this file, quantities and
// observation times. Even a free-text polymer name could carry a private ID.
export function gradeCSV(grades){
 const header=['Sorte in Auswahl','Materialgruppe','Durchmesser mm','Dichte g/cm³','Nenngewicht g','Spulen mit Rest',
  'Geöffnet oder angebrochen','Original verschlossen','Status unbekannt','Übrig g','Prüfbedarf','Zuordnung prüfen',
  'Luftgrenze % rF','Sichtprüfung alle Tage','Filament höchstens °C','Spulenkörper höchstens °C','Dauer ab min','Dauer bis min',
  'Düse ab °C','Düse bis °C','Bett ab °C','Bett bis °C']
 return csv([header,...grades.map(({t,totals:s,stale},i)=>{
  const r=t.rules
  return [i+1,polymer(t.type),t.diameter,t.density,t.total,s.count,s.open,s.sealed,s.unknown,s.grams,s.due,stale,
   r.maxRH,r.checkDays,r.dryMaxC,r.bodyMaxC,r.dryMinMinutes,r.dryMaxMinutes,r.nozzleMin,r.nozzleMax,r.bedMin,r.bedMax]
 })])
}
export function careCSV(rows){
 const grade=ordinal(),place=ordinal()
 const head=['Spule in Auswahl','Sorte in Auswahl','Ort in Auswahl','Materialgruppe','Status','Rest g','Geöffnet am',
  'Letzte Trocknung','Sichtprüfung','Nächste Sichtprüfung','Messung UTC','Luft % rF','Luft °C','Luftgrenze % rF','Prüfbedarf','Gründe']
 return csv([head,...rows.map((v,i)=>[i+1,grade(v.grade?.id),place(v.location),polymer(v.s.type),packagingNames[v.state],Number.isFinite(v.s.remaining)?v.s.remaining:null,
  day(v.s.opened),day(v.s.dried),v.check?.day,v.dueDate,stamp(v.air?.at),v.air?.rh,v.air?.ambient,v.grade?.rules.maxRH,v.due?'Ja':'Nein',
   [...new Set(v.reasons.map(x=>reasonLabels[x.code]))].join(' · ')])])
}
export function careLogCSV(events){
 const roll=ordinal(),grade=ordinal(),place=ordinal(),batch=ordinal()
 const head=['Vorgang in Auswahl','Spule in Auswahl','Sorte in Auswahl','Version','Ort in Auswahl','Art','Zeitpunkt UTC',
  'Erfasst UTC','Luft % rF','Luft °C','Luftgrenze % rF','Ergebnis Sichtprüfung','Zyklus min','Zyklus °C',
  'Zyklus vorher % rF','Zyklus nachher % rF','Filament höchstens °C','Spulenkörper höchstens °C',
  'Dauer ab min','Dauer bis min','Auffälligkeiten','Berichtigt UTC']
 return csv([head,...events.map(e=>{
  const air=e.kind==='air'?e:null,dry=e.kind==='dry'?e:null
  return [batch(e.group),roll(e.spool),grade(e.template),e.revision,place(e.location),careKinds[e.kind],
   stamp(e.at),stamp(e.logged),air?.rh,air?.ambient,air?.maxRH,e.kind==='check'?e.outcome==='ok'?'Unauffällig':'Auffällig':null,
   dry?.minutes,dry?.temperature,dry?.beforeRH,dry?.afterRH,dry?.dryMaxC,dry?.bodyMaxC,
   dry?.dryMinMinutes,dry?.dryMaxMinutes,eventNotes(e).length,stamp(e.cancel?.at)]
 })])
}
