// A user's assessment of the part is independent of the printer's status.
// Editing a review never changes job state, machine settings or the ledger.
import {isActive,jobStates} from './ledger.mjs'
import {distinctJobs,effectiveEntries,receiptLookup} from './print-records.mjs'
import {variant} from './supply-orders.mjs'
import {csv} from './table.mjs'

export const ratings=['','Unbrauchbar','Deutliche Mängel','Brauchbar','Gut','Sehr gut']
export const verdicts={ready:'Direkt nutzbar',rework:'Nacharbeit',scrap:'Ausschuss'}
export const stages={first:'Erste Schicht',middle:'Während des Drucks',last:'Zum Druckende',removal:'Beim Ablösen',inspection:'Bei der Prüfung'}
export const issues={
 adhesion:'Haftung am Druckbett',warp:'Verzug',surface:'Oberfläche',stringing:'Fäden zwischen Teilen',
 overhang:'Überhang oder Brücke',support:'Stützmaterial',feed:'Filamentzufuhr',flow:'Unregelmäßige Extrusion',
 shift:'Schichtversatz',dimension:'Maßabweichung',colour:'Farbwechsel',model:'Modell oder Druckdatei',
 interruption:'Unterbrechung',planned:'Geplanter Abbruch',other:'Sonstiges'
}
export const recommendations={
 adhesion:'Vergleiche die erste Schicht in der Vorschau und den gewählten Druckplattentyp mit einem gelungenen Versuch.',
 warp:'Vergleiche die Auflagefläche im Modell. Halte die Bauteilausrichtung und den verwendeten Rand für den nächsten Versuchsvergleich fest.',
 surface:'Vergleiche die betroffene Fläche in der Schichtvorschau. Halte Schichthöhe und Ausrichtung beim nächsten Test fest.',
 stringing:'Vergleiche die Leerfahrten zwischen den betroffenen Bauteilen mit einem erfolgreichen Druck desselben Materials.',
 overhang:'Öffne die Überhanganalyse und vergleiche zwei Ausrichtungen desselben Modells.',
 support:'Vergleiche die Kontaktflächen der Stützen in der Vorschau und notiere, wo nachgearbeitet werden musste.',
 feed:'Prüfe, welche Spule und welcher Filamentplatz betroffen waren. Vergleiche die Buchungen mit der tatsächlichen Belegung.',
 flow:'Vergleiche Materialprofil und Spulendaten mit einem gelungenen Druck. Dokumentiere für den nächsten Versuch nur eine Änderung.',
 shift:'Vergleiche die betroffene Schicht mit der Vorschau und dokumentiere die Höhe oder Zeit, zu der der Versatz auftrat.',
 dimension:'Halte Sollmaß und gemessenes Maß in den Notizen fest. Vergleiche nur Teile mit derselben Messrichtung.',
 colour:'Vergleiche Farbfolge, Platzbelegung und Spülvorgänge in der Vorschau. Notiere den betroffenen Wechsel.',
 model:'Prüfe die Druckdatei in der Vorschau auf Lücken und fehlende Details. Verknüpfe die überarbeitete Variante mit diesem Versuch.',
 interruption:'Notiere den Zeitpunkt der Unterbrechung und vergleiche ihn mit den verfügbaren Druckermeldungen.',
 planned:'Prüfe, ob die geplanten Abbrüche Testläufe waren. Sie zählen als nicht abgeschlossene Drucke.',
 other:'Notiere die Beobachtung und die nächste Änderung. Verknüpfe den Folgedruck mit diesem Versuch.'
}
export const coverageLabels={complete:'Vollständig zugeordnet',open:'Verbrauch offen',excess:'Mehr als gemeldet',
 estimated:'Dateischätzung',legacy:'Frühere Buchung ohne Materialdaten',unknown:'Angaben fehlen'}
const text=(value,n=800)=>typeof value==='string'?value.trim().slice(0,n):''
const positive=value=>Number.isFinite(+value)&&+value>0?+value:0
const validDate=value=>positive(value)&&+value<8640000000000000?+value:0
const round=n=>Math.round(n*1e6)/1e6
const ensure=(test,message)=>{if(!test)throw Error(message)}
const known=(catalog,key)=>Object.hasOwn(catalog,key)?key:''
function readFields(input,strict){
 function choice(key,lookup){
  const value=text(input[key],32)
  if(strict&&value&&!known(lookup,value))throw Error('Auswahl prüfen.')
  return known(lookup,value)
 }
 function optional(key,lo,hi,label,whole=false){
  const raw=input[key]
  if(raw==null||raw==='')return null
  const n=typeof raw==='number'?raw:typeof raw==='string'&&raw.trim()?Number(raw.replace(',','.')):NaN
  if(!Number.isFinite(n)||n<lo||n>hi||whole&&!Number.isInteger(n)){
   if(strict)throw Error(label+' · Bitte einen Wert zwischen '+lo+' und '+hi+' eingeben.')
   return null
  }
  return round(n)
 }
 const tags=[],used=new Set()
 const words=Array.isArray(input.tags)?input.tags:text(input.tags,512).split(/[,;\n]/)
 for(const word of words){
  const name=text(word,32)
  if(!name||used.has(name.toLowerCase()))continue
  if(strict&&tags.length>=8)throw Error('Höchstens acht Stichwörter verwenden.')
  if(tags.length<8){tags.push(name);used.add(name.toLowerCase())}
 }
 return {
  rating:optional('rating',1,5,'Qualität',true),
  verdict:choice('verdict',verdicts),issue:choice('issue',issues),stage:choice('stage',stages),
  scrap:optional('scrap',0,1e7,'Verworfenes Filament'),minutes:optional('minutes',0,1e5,'Nacharbeit'),
  observation:text(input.observation,1200),next:text(input.next,650),tags,reference:text(input.reference,160)
 }
}
function hasContent(v){
 return !!(v.rating||v.verdict||v.issue||v.stage||v.scrap!=null||v.minutes!=null||
  v.observation||v.next||v.tags.length||v.reference)
}
export function reviewOf(job){
 const raw=job?.journal
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null
 const v=readFields(raw,false)
 return hasContent(v)?{...v,created:validDate(raw.created),updated:validDate(raw.updated)}:null
}
export function saveReview(inv,id,input,now=Date.now()){
 const job=inv.jobs.find(j=>j.id===id)
 ensure(job,'Druck nicht mehr im Verlauf.')
 const v=readFields(input,true)
 ensure(hasContent(v),'Mindestens eine Beobachtung oder Bewertung eintragen.')
 if(v.reference){
  const previous=inv.jobs.find(j=>j.id===v.reference)
  ensure(previous&&previous.id!==id&&previous.start>0&&previous.start<job.start,
   'Nur einen früheren Druck als Vergleich wählen.')
 }
 job.journal={...v,created:reviewOf(job)?.created||now,updated:now}
 return job.journal
}
export function removeReview(inv,id){
 const job=inv.jobs.find(j=>j.id===id)
 if(!job?.journal)return false
 delete job.journal
 return true
}

export function usageIndex(inv){
 const grouped=new Map()
 for(const entry of effectiveEntries(inv)){
  if(!entry.job||entry.method==='use')continue
  if(!grouped.has(entry.job))grouped.set(entry.job,[])
  grouped.get(entry.job).push(entry)
 }
 return grouped
}
function consumption(job,entries){
 let measured=0,manual=0,estimated=0,untyped=0,mm=0,cost=0,unpriced=0,uncovered=0,invalid=false
 const materials=new Map()
 for(const e of entries){
  const grams=positive(e.grams)
  if(!grams||!positive(e.mm))invalid=true
  mm+=positive(e.mm)
  uncovered+=positive(e.uncovered)
  if(e.method==='plan'||job.estimatedMM){
   estimated+=grams
   continue
  }
  if(e.method==='auto')measured+=grams
  else manual+=grams
  if(typeof e.cost==='number'&&Number.isFinite(e.cost)&&e.cost>=0)cost+=e.cost
  else unpriced+=grams
  const id=variant(e)
  if(!id){untyped+=grams;continue}
  const bucket=materials.get(id.type)||{type:id.type,grams:0,colours:new Set()}
  bucket.grams+=grams
  bucket.colours.add(id.color)
  materials.set(id.type,bucket)
 }
 const logged=positive(job.mm)
 const pending=logged-mm>=.5?logged-mm:0,extra=logged&&mm-logged>=.5?mm-logged:0
 const actual=round(measured+manual)
 const status=pending?'open':extra?'excess':estimated||job.estimatedMM?'estimated':
  !actual||!logged||invalid?'unknown':untyped?'legacy':'complete'
 const types=[...materials.keys()].sort()
 return {actual,measured:round(measured),manual:round(manual),estimated:round(estimated),untyped:round(untyped),
  bookedMM:round(mm),pending:round(pending),extra:round(extra),uncovered:round(uncovered),
  cost:round(cost),unpriced:round(unpriced),status,materials:[...materials.values()],
  key:status==='complete'?JSON.stringify(types):'',name:status==='complete'?types.join(' + '):''}
}
export function journalRows(inv,devices=[]){
 const names=new Map(devices.map(d=>[d.id,d.name])),bookings=usageIndex(inv),rows=[]
 const receiptFor=receiptLookup(inv)
 for(const j of distinctJobs(inv)){
  const receipt=receiptFor(j)
  const usage=consumption(j,bookings.get(j.id)||[])
  const active=isActive(j),finished=j.state==='finished'
  const state=known(jobStates,j.state)||'unknown'
  const closed=!active&&state!=='unknown'
  const seconds=positive(j.seconds),expected=positive(receipt?.seconds)
  const device=text(names.get(j.device))||text(j.deviceName)||(j.device==='manual'?'Manueller Eintrag':'Gerät ohne Namen')
  rows.push({
   id:j.id,start:+j.start,job:j,name:text(j.alias)||text(j.file)||'Druckauftrag',
   device,deviceId:j.device||'',state,finished,active,closed,seconds,usage,
   review:reviewOf(j),process:text(receipt?.process,256),expected,
   deviation:finished&&seconds&&expected&&!j.wasPaused?(seconds/expected-1)*100:null
  })
 }
 const index=new Map(rows.map(r=>[r.id,r]))
 for(const row of rows){
  const ref=index.get(row.review?.reference)
  if(ref&&ref.start<row.start)row.previousId=ref.id
 }
 return rows.sort((a,b)=>b.start-a.start)
}

export function selectJournal(rows,{from=0,to=Infinity,device='',material='',issue='',query='',filter=''}={}){
 const words=String(query||'').trim().toLowerCase().split(/\s+/).filter(Boolean)
 return rows.filter(r=>{
  if(r.start<from||r.start>=to||device&&device!==r.deviceId)return false
  if(material&&material!==(r.usage.key||'unclassified'))return false
  const v=r.review
  if(issue&&issue!==v?.issue)return false
  if(filter==='reviewed'&&!v||filter==='closed'&&!r.closed||filter==='todo'&&(!r.closed||v)||filter==='notFinished'&&(!r.closed||r.finished)||
   filter==='scrap'&&v?.verdict!=='scrap'||filter==='rework'&&v?.verdict!=='rework'||
   filter==='retry'&&!r.previousId||filter==='untagged'&&r.usage.key||
   filter==='problem'&&(!r.closed||r.finished&&!v?.issue&&!['scrap','rework'].includes(v?.verdict))||
   filter==='unexplained'&&(!r.closed||r.finished||v?.issue)||filter==='open'&&(!r.closed||!r.usage.pending))return false
  if(words.length){
   const hay=[r.name,r.device,r.job.file,r.job.note,r.process,r.usage.name,v?.observation,v?.next,
    verdicts[v?.verdict],issues[v?.issue],stages[v?.stage],...v?.tags||[]].join(' ').toLowerCase()
   return words.every(w=>hay.includes(w))
  }
  return true
 })
}
export function priorPeriod(from,to,now=Date.now()){
 if(!from||to<=from||from>now)return null
 const localDay=t=>{const d=new Date(t);return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())}
 const end=Math.min(to,now+1)
 const days=1+(localDay(end-1)-localDay(from))/86400000
 const prev=t=>{const d=new Date(t);d.setDate(d.getDate()-days);return +d}
 return {from:prev(from),to:prev(end)}
}
export function journalCSV(rows,all=rows){
 const names=new Map(all.map(r=>[r.id,r.name]))
 return csv([
  ['Beginn_UTC','Drucker','Datei','Bezeichnung','Gerätestatus','Dauer_s','Plan_s','Prozess','Materialgruppe','Materialstatus',
   'Live_g','Manuell_g','Dateischätzung_g','Ohne_Materialdaten_g','Noch_offen_mm','Gebucht_ohne_Schätzung_EUR','Ohne_Preis_g','Über_Bestand_g',
   'Qualität_1_5','Verwendbarkeit','Hauptgrund','Phase','Verworfen_g','Nacharbeit_min','Beobachtung','Nächster_Versuch','Stichwörter',
   'Vergleichsdruck','Notiz','Tagebuch_geändert_UTC'],
  ...rows.map(r=>{
   const u=r.usage,v=r.review
   return [new Date(r.start).toISOString(),r.device,r.job.file,r.job.alias,jobStates[r.state],r.seconds||null,
    r.expected||null,r.process,u.name,coverageLabels[u.status],u.measured||null,u.manual||null,u.estimated||null,
    u.untyped||null,u.pending||null,u.actual>u.unpriced?u.cost:null,u.unpriced||null,u.uncovered||null,
    v?.rating,verdicts[v?.verdict],issues[v?.issue],stages[v?.stage],v?.scrap,v?.minutes,
    v?.observation,v?.next,v?.tags.join(', '),names.get(r.previousId),r.job.note,
    v?.updated?new Date(v.updated).toISOString():'']
  })
 ])
}
