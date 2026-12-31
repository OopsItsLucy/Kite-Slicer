import {labKinds,labMatrix,labMatrixAt,replayLab,labRound} from './lab-plan.mjs'
import {verifySeries} from './lab-proof.mjs'
import {csv} from './table.mjs'

export const labFindings={
 flow:{ok:'Eben und geschlossen',low:'Sichtbare Lücken',high:'Raue Wülste',other:'Nicht beurteilbar'},
 bridge:{ok:'Sauber gespannt',sag:'Hängt durch',broken:'Bahnen gerissen',other:'Nicht beurteilbar'},
 purge:{ok:'Saubere Zielfarbe',tint:'Farbschleier',gap:'Lücken nach Wechsel',other:'Nicht beurteilbar'}
}
export const labSignals={
 flow:['Deckbahnen','mm³/mm'],bridge:['Brückenbahnen','mm³/mm'],
 flush:['Spülabschnitte','mm Filament'],tower:['Zielfarbe am Turm','mm Filament']
}
export const labScopes={slot:'Filamentplatz im Projekt',matrix:'Gerichtete Matrixzelle',plate:'Prozess der Ausgangsplatte',process:'Gemeinsamer Projektprozess'}
const timestamp=t=>Number.isFinite(t)&&t>0&&t<8.64e15
const iso=t=>timestamp(t)?new Date(t).toISOString():''
const label=s=>String(s??'').trim()

export function createLabRecord(plan,pages,uid,time=Date.now()){
 verifySeries(plan,pages)
 if(!uid||!timestamp(time))throw Error('Ungültiger Eintrag.')
 return {uid,time,plan,pages,review:null,changes:[]}
}

// Do not trust a restored notebook as a source of print parameters. This quick
// check is for displaying the list only. replayLab validates the actual recipe.
export function isLabRecord(record){
 const p=record?.plan
 return typeof record?.uid==='string'&&timestamp(record.time)&&p?.version===1&&p.from&&p.device&&
  Object.hasOwn(labKinds,p.kind)&&labKinds[p.kind].counts.includes(p.count)&&Array.isArray(p.rows)&&p.rows.length===p.count&&
  Array.isArray(record.pages)&&Array.isArray(record.changes)&&(!record.review||Array.isArray(record.review.observations))
}
export function matchesLabSpool(plan,id){
 return !!id&&(plan.from.spool===id||plan.to?.spool===id)
}

// A two-drive machine can map the same named material to different melt zones.
// Include both directions of a purge study when matching a selected material.
function sameMaterial(a,card,exactSpool){
 return a&&a.material===card.material&&a.type===card.type&&a.color===card.color&&
  a.diameter===card.diameter&&a.nozzle===card.nozzle&&a.variant===card.variant&&(!a.variant||a.slot===card.slot)&&
  (!exactSpool||a.spool===card.spool&&a.lot===card.lot)
}
export function matchesLabMaterial(p,card,exactSpool=false){
 return [p.from,p.to].some(a=>sameMaterial(a,card,exactSpool))
}

// Quote the material side of the test only. Prices come from the captured
// spool or explicit override. A live book balance is not a reservation.
export function labUsage(plan,pages,spools=[]){
 const rows=[plan.from,plan.to].filter(Boolean).map(t=>{
  const amounts=pages.map(p=>p.usage?.find(x=>x.slot===t.slot)?.grams)
  const grams=amounts.length&&amounts.every(v=>Number.isFinite(v)&&v>0)?labRound(amounts.reduce((a,b)=>a+b,0)):null
  const live=t.spool?spools.find(s=>!s.archived&&s.id===t.spool&&s.type?.toUpperCase()===t.type.toUpperCase()&&
   s.color?.toUpperCase()===t.color&&(s.lot||'')===t.lot&&Math.abs(s.diameter-t.diameter)<.01):null
  const stock=Number.isFinite(live?.remaining)?live.remaining:null
  const price=Number.isFinite(t.price)&&t.price>=0?t.price:null
  const cost=grams!=null&&price!=null?labRound(grams*price/1000,7):null
  return {slot:t.slot,material:t,grams,price,cost,stock,short:grams!=null&&stock!=null&&grams>stock}
 })
 const cost=rows.every(r=>r.cost!=null)?labRound(rows.reduce((a,r)=>a+r.cost,0),7):null
 return {rows,cost}
}

export function labReview(plan,input,time=Date.now()){
 const {kind,count}=plan
 const findings=labFindings[kind]
 if(!Array.isArray(input.observations)||input.observations.length!==count||!timestamp(time))throw Error('Beobachtungen vollständig laden.')
 const selected=input.selected==null||input.selected===''?null:Number(input.selected)
 const observations=plan.rows.map(({n},i)=>{
  const raw=input.observations[i]
  const state=label(raw?.state)
  if(state&&!Object.hasOwn(findings,state))throw Error('Befund für Probe '+n+' prüfen.')
  let measure=null
  if(raw?.measure!=null&&label(raw.measure)!==''){
   measure=Number(label(raw.measure).replace(',','.'))
   if(!Number.isFinite(measure)||(kind==='bridge'?measure<0||measure>10:!Number.isInteger(measure)||measure<1||measure>5))
    throw Error('Probe '+n+' · '+(kind==='bridge'?'Durchhang zwischen 0 und 10 mm eintragen.':'Bewertung von 1 bis 5 wählen.'))
  }
  return {n,state,measure}
 })
 if(selected!==null&&(!Number.isInteger(selected)||selected<1||selected>count||observations[selected-1].state!=='ok'))
  throw Error('Für die Auswahl einen positiven Befund der gedruckten Probe bestätigen oder die Auswahl offenlassen.')
 const note=label(input.note)
 if(note.length>1200)throw Error('Die Notiz darf bis zu 1.200 Zeichen enthalten.')
 if(!observations.some(x=>x.state||x.measure!==null)&&!note)throw Error('Mindestens einen Befund, Messwert oder eine Notiz eintragen.')
 return {time,selected,note,observations}
}

export function inspectLab(ctx,record){
 if(!isLabRecord(record))throw Error('Ungültiger Versuchseintrag.')
 const plan=replayLab(ctx,record.plan)
 const report=verifySeries(plan,record.pages)
 return {plan,report}
}

export function labDecision(ctx,record){
 const {plan}=inspectLab(ctx,record)
 if(!record.review)throw Error('Zuerst die gedruckten Proben bewerten.')
 const review=labReview(plan,record.review,record.review.time)
 if(!review.selected)throw Error('Eine gedruckte Probe mit positivem Befund auswählen.')
 const index=review.selected-1
 const row=plan.rows[index]
 if(plan.base===row.value)throw Error('Der Referenzwert ist bereits eingestellt.')
 const scope=plan.kind==='flow'?'slot':plan.kind==='purge'?'matrix':plan.device.plateId?'plate':'process'
 const change={kind:plan.kind,scope,slot:plan.slot,target:plan.target,before:plan.base,after:row.value,
  selected:row.n,observation:review.observations[index],note:review.note,reviewed:review.time}
 return {plan,change,matrix:plan.kind==='purge'?labMatrixAt(ctx,plan,index):null}
}

export function labStatus(record){
 if(record.changes.length)return 'Übernahme protokolliert'
 if(record.review?.selected)return 'Probe '+record.review.selected+' gewählt'
 if(record.review)return 'Beobachtungen'
 return 'Probeschnitt'
}
// A historical adoption remains in the notebook after Undo. Only describe a
// live value as active when the same slot, material(s), device and value recur.
export function currentLabResult(ctx,r){
 const last=r.changes.at(-1),p=r.plan
 if(!last||ctx.blocked||!Number.isFinite(last.after))return false
 const d=p.device,e=ctx.device
 if(d.id!==e.id||d.hardware!==e.hardware||d.engine!==e.engine||d.bed!==e.bed||d.plateId!==e.plateId||d.process!==e.process)return false
 const from=ctx.materials[p.slot-1],to=p.to&&ctx.materials[p.target-1]
 if(!from||from.issue||from.spoolIssue||!sameMaterial(p.from,from.card,true))return false
 if(p.to&&(!to||to.issue||to.spoolIssue||!sameMaterial(p.to,to.card,true)))return false
 // At a limit a repeat with the old step may be impossible even though the
 // selected value is active. The new, finer plan will validate its own range.
 try{
  const value=p.kind==='flow'?from.card.flow:p.kind==='bridge'?+ctx.current.bridge_flow:
   labMatrix(ctx.meta,ctx.setup)[(p.slot-1)*ctx.materials.length+p.target-1]
  return value===last.after
 }catch{return false}
}

export function labResultHint(plan,review){
 if(!review)return ''
 const observations=review.observations||[]
 const good=observations.filter(o=>o.state==='ok')
 if(!observations.some(o=>o.state))return 'Noch ohne Befund. Du kannst die Beobachtungen später ergänzen.'
 if(!good.length)return 'Bisher kein positiver Befund. Ausgangsprofil und Druckbedingungen prüfen, dann erneut testen.'
 if(plan.kind==='purge'&&review.selected&&good.some(o=>o.n<review.selected))
  return 'Auch eine kleinere Stufe war farbrein. Für einen belastbaren Vergleich den Wechsel mit beiden Mengen wiederholen.'
 if(plan.kind==='purge'&&review.selected)
  return 'Die Gegenrichtung benötigt eine eigene Reihe. Durchscheinendes Material kann die Grundfarbe auch nach einem sauberen Wechsel zeigen.'
 if([1,plan.count].includes(review.selected))
  return 'Die Wahl liegt am Rand der Reihe. Nach einer Übernahme den neuen Mittelpunkt mit kleineren Schritten prüfen.'
 if(good.length>1)return 'Mehrere Stufen sind brauchbar. Eine feinere Reihe um den bevorzugten Wert kann die Auswahl erleichtern.'
 return ''
}

const chamberHeader=prefix=>['Platz','Materialprofil','Materialtyp','Farbe','Spulen-ID','Spule','Marke','Charge','Durchmesser mm','Dichte g/cm³','Düse °C','Düse erste Schicht °C','Bett °C','Bett erste Schicht °C','Materialfluss ×','Grenze mm³/s','Lüfter min %','Lüfter max %'].map(x=>prefix+' '+x)
const chamberValues=t=>[t?.slot,t?.material,t?.type,t?.color,t?.spool,t?.spoolName,t?.brand,t?.lot,t?.diameter,t?.density,t?.temp,t?.firstTemp,t?.plate,t?.firstPlate,t?.flow,t?.volumetric,t?.fanMin,t?.fanMax]
export function labCSV(records){
 const rows=[[
  'Versuch','Zeit UTC','Reihe','Drucker','Druckerprofil','Hardwarevariante','Düse mm','Druckplatte','Prozess','Schicht mm','Erste Schicht mm','Freie Strecke mm',
  ...chamberHeader('A'),...chamberHeader('B'),
  'Stufe','Schritt zur Referenz %','Ausgangswert','Prüfwert','Einheit','Prozessfaktor ×','Objektwert oder Sollmenge','Einheit der Vorgabe',
  'Bahnnachweis','Signalwert','Signaleinheit','Bahnen','Strecke mm','Bahntempo mm/s','Schicht Wechsel','Spülabschnitte mm Filament','Zielfarbe am Turm mm Filament',
  'Platte Nr.','Schichten je Platte','Schätzung je Platte g','Schätzung je Platte s','Bewertung UTC','Befund','Wertung 1–5','Durchhang mm','Ausgewählt','Notiz',
  'Übernahmen dieser Stufe','Letzte Übernahme UTC','Vorher','Nachher','Geltungsbereich','Neues Materialprofil',
  'Referenz im G-Code','Kontrollschnitt bei Übernahme','Einheit Kontrollwert',
  'A je Platte g','A Preis €/kg','A Preisquelle','A je Platte €','B je Platte g','B Preis €/kg','B Preisquelle','B je Platte €'
 ]]
 for(const r of records){
  const {plan:p,pages,review}=r,c=p.conditions,d=p.device,cfg=labKinds[p.kind]
  const report=verifySeries(p,pages)
  const [signal,unit]=labSignals[report.key]
  const purge=p.kind==='purge',bridge=p.kind==='bridge'
  for(const [i,row] of p.rows.entries()){
   const page=pages[purge?i:0]
   const lines=page.readings?.[i],t=page.transition
   const o=review?.observations?.[i]
   const changes=r.changes.filter(x=>x.selected===row.n),change=changes.at(-1)
   const [a,b]=labUsage(p,[page]).rows
   // Shared plate totals are emitted once so summing the columns is meaningful.
   const first=purge||!i
   rows.push([
    r.uid,iso(r.time),cfg.title,d.printer,d.id,d.hardware,d.nozzle,d.bed,d.process,+c.layer_height,+c.initial_layer_print_height,p.span,
    ...chamberValues(p.from),...chamberValues(p.to),
    row.n,row.change,p.base,row.value,cfg.unit,purge?p.scale:+c.print_flow_ratio,row.setting,purge?'mm³':'×',
    signal,report.values[i],unit,lines?.lines,lines?.length,lines?.speed,t?.layer,t?.flush,t?.tower,
    page.index+1,first?page.layers:null,first?page.grams:null,first?page.seconds:null,iso(review?.time),labFindings[p.kind][o?.state],
    bridge?null:o?.measure,bridge?o?.measure:null,review?.selected===row.n?'Ja':'',review?.note,
    changes.length,iso(change?.time),change?.before,change?.after,labScopes[change?.scope],change?.profileName,
    page.reference?.n===row.n?page.reference.actual:null,change?.confirmation?.actual,
    page.reference?.n===row.n||change?.confirmation?unit:null,
    first?a.grams:null,a.price,a.material.priceSource,first?a.cost:null,
    first?b?.grams:null,b?.price,b?.material.priceSource,first?b?.cost:null
   ])
  }
 }
 return csv(rows)
}
