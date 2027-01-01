import {materialIssue} from './material-guard.mjs'
import {materialAt} from './variant.mjs'
import {signature,binding} from './ledger.mjs'

// Printer observations supply material hints, never commands or calibration.
// A dialog is valid only for the same machine and the same occupied channels.
export const slotSnapshot=(device,max=32)=>{
 const rows=device?.status?.slots
 if(!device?.status?.online||!Array.isArray(rows))return []
 const eligible=rows.filter(x=>x&&!x.external&&Number.isInteger(x.slot)&&x.slot>=1&&x.slot<=max)
 if(new Set(eligible.map(x=>x.slot)).size!==eligible.length)return []
 return eligible
}
export const slotFingerprint=rows=>JSON.stringify(rows.map(x=>[x.key,x.slot,!!x.loaded,x.type,x.color,x.name,x.low,x.high]))
export const validColor=s=>typeof s==='string'&&/^#[a-fA-F0-9]{6}$/.test(s)
export function sourceLabel(device){
 return device?.type==='bambu'?'AMS':device?.type==='anycubic'?'ACE':device?.type==='elegoo'?'CANVAS':device?.type==='creality'?'CFS':'Filamentplätze'
}
export function pullSlots(device,inventory,meta,setup,rows,choices){
 const tools=structuredClone(setup.tools)
 const bySlot=new Map(slotSnapshot(device,meta.cap).map(x=>[x.slot,x]))
 if(device?.profile!==meta.id||!bySlot.size||slotFingerprint([...bySlot.values()])!==slotFingerprint(rows))throw Error('Die Belegung am Drucker hat sich geändert. Bitte erneut öffnen und vergleichen.')
 const take=rows.filter(x=>x.loaded&&choices[x.slot])
 if(!take.length)throw Error('Mindestens einen belegten Platz mit passendem Materialprofil wählen.')
 const high=Math.max(...take.map(x=>x.slot),tools.length)
 while(tools.length<high)tools.push({material:meta.fil,color:'#ADB6C2',overrides:{}})
 for(const x of take){
  const n=x.slot,material=choices[n],prev=tools[n-1]
  const m=materialAt(meta,material,n)
  if(!m||!x.type||m.type.toUpperCase()!==x.type.toUpperCase())throw Error('Kein passendes Material für Platz '+n+'.')
  if(!validColor(x.color))throw Error('Farbe für Platz '+n+' wird nicht eindeutig gemeldet.')
  const keep=prev.material===material
  const link=binding(inventory,device.id,x.key)
  const sp=link?.signature===signature(x)&&link.spool
  const same=sp&&sp.type.toUpperCase()===m.type.toUpperCase()&&Math.abs(sp.diameter-+(setup.machine?.feed||m.diameter))<.01&&sp.color.toUpperCase()===x.color.toUpperCase()
  const overrides={...(keep?prev.overrides:{}),...(same?{density:sp.density,price:sp.price}:{})}
  tools[n-1]={material,color:x.color.toUpperCase(),overrides,spool:same?sp.id:null,...(keep&&prev.profile?{profile:prev.profile}:{})}
  if(device.type==='elegoo'){
   for(const temp of [overrides.temp??m.temp,overrides.firstTemp??m.initial]){
    if(x.low!=null&&temp<x.low||x.high!=null&&temp>x.high)throw Error('Temperatur für Platz '+n+' passt nicht zu den Angaben von CANVAS.')
   }
  }
 }
 const used=new Set()
 for(const [i,t] of tools.entries()){
  if(t.spool&&used.has(t.spool))throw Error('Diese Spule ist schon für einen weiteren Platz vorgesehen. Verknüpfungen prüfen.')
  if(t.spool)used.add(t.spool)
  const problem=materialIssue(meta,materialAt(meta,t.material,i+1),setup.bed,t.overrides||{},tools.length)
  if(problem)throw Error('Platz '+(i+1)+' · '+problem)
 }
 return tools
}

// Give an early explanation in the UI. The native adapter repeats its checks
// against the immutable output and current device identity at confirmation.
export function uploadBlock(d,p){
 if(!d?.status?.online)return 'Gerät ist offline.'
 if(d.type!=='elegoo')return ''
 const s=d.status
 if(!s.canUpload)return s.uploadIssue||'Der Centauri Carbon ist noch nicht bereit.'
 if(p.tools?.length<=1)return ''
 if(!s.canvas||!s.slots?.length)return s.canvasNote||'Eine aktuelle CANVAS-Belegung fehlt.'
 const used=new Set(p.stats?.used||[])
 for(const [i,m] of (p.tools||[]).entries()){
  if(!used.has(i)&&!(p.stats?.grams?.[i]>0)&&!(p.stats?.lengths?.[i]>0))continue
  const actual=s.slots.find(x=>x.slot===i+1)
  const label='CANVAS · Platz '+(i+1)
  if(!actual?.loaded||!actual.type||!validColor(actual.color))return label+' ist nicht vollständig gemeldet.'
  if(actual.type?.toUpperCase()!==m.type?.toUpperCase())return label+' hat eine andere Materialart. Vor dem Versand prüfen.'
  if(actual.color.toUpperCase()!==m.color?.toUpperCase())return label+' hat eine andere Farbe. Vor dem Versand prüfen.'
 }
 return ''
}
