// An upload receipt is a local forecast. A printer job becomes associated
// only after an exact name and device match. Receipts never start a job.
import {normalize,binding,usageFor,assignUsage,isActive,signature,spoolBy} from './ledger.mjs'
import {receiptRelay} from './relay-use.mjs'
import {lengthFromMass,massFromLength} from './cost.mjs'
const positive=v=>Number.isFinite(+v)&&+v>0?+v:0
const fileKey=s=>String(s||'').trim().split(/[\\/]/).at(-1).toLowerCase()
const color=s=>/^#[0-9a-f]{6}$/i.test(s)?s.toUpperCase():null
const round=n=>Math.round(n*1e5)/1e5
export const lookupTransfer=(inv,j)=>j?.plan?inv.plans?.find(p=>p.id===j.plan&&p.device===j.device):null
const useLink=(inv,d,slot)=>{
 const s=d.status,box=d.type==='elegoo'?!!s?.canvas:d.type==='creality'&&(s?.cfs||s?.slots?.some(x=>x.loaded))
 const channel=box?s?.slots?.find(t=>t.slot===slot&&t.loaded&&!t.external):{key:'direct',slot:0}
 const link=channel&&binding(inv,d.id,channel.key)
 if(!link||link.signature!==signature(channel))return null
 return link
}
export function prediction(inv,d,values,refills){
 const {stats,tools}=values
 if(stats.pellet)return {pellet:true,usage:[],mm:0,grams:positive(stats.total),changes:0,seconds:positive(stats.seconds),layers:positive(stats.layerCount)}
 const usage=[]
 for(const [i,t] of (tools||[]).slice(0,32).entries()){
  const diameter=positive(stats.diameter?.[i])||1.75
  const density=positive(stats.density?.[i]??t.overrides?.density??t.density)||1.24
  const mm=positive(stats.lengths?.[i])||lengthFromMass(positive(stats.grams?.[i]),diameter,density)*1000
  if(!mm)continue
  const grams=positive(stats.grams?.[i])||massFromLength(mm,diameter,density)
  const link=useLink(inv,d,i+1)
  const material=String(t.material||'').slice(0,280)
  const type=String(t.type||'').slice(0,50)
  const compatible=sp=>sp&&!sp.archived&&Math.abs(+sp.diameter-diameter)<.05&&(!type||sp.type.toUpperCase()===type.toUpperCase())
  const requested=t.spool?spoolBy(inv,t.spool):null
  const actual=compatible(link?.spool)?link.spool:null
  const match=compatible(requested)?requested:actual&&color(actual.color)===color(t.color)?actual:null
  const confirmed=!!actual&&match===actual&&!!type&&!!color(t.color)&&color(actual.color)===color(t.color)&&!!link.link
  usage.push({slot:i+1,material,type,color:color(t.color),mm:round(mm),grams:round(grams),diameter,density,
   spool:match?.id||null,link:confirmed?link.link:null,conflict:!!link&&(!confirmed||!!t.spool&&t.spool!==link.spool.id)})
 }
 const result={usage,mm:round(usage.reduce((s,x)=>s+x.mm,0)),grams:round(usage.reduce((s,x)=>s+x.grams,0)),
  changes:positive(stats.changes),seconds:positive(stats.seconds),layers:positive(stats.layerCount)}
 if(stats.timing?.ticks?.length>0&&stats.timing.ticks.length<=96)result.timing=stats.timing
 const verified=receiptRelay(refills,result,inv)
 if(verified||values.refillCount||values.refillUnclear||stats.events?.some?.(ev=>ev.type==='pause')){
  result.manualChanges=true
  if(verified)result.relay=verified
  for(const item of usage){item.spool=null;item.link=null}
 }
 return result
}
export function canEstimate(d,plan){
 const one=plan?.usage?.[0]
 return !plan?.pellet&&!plan?.manualChanges&&!plan?.relay&&d?.type==='prusalink'&&plan?.usage?.length===1&&!!one.link&&!one.conflict&&one.mm>0&&one.grams>0&&!plan.changes
}
// The physical spool used for a direct start can differ from the logical
// tool in a project. No automatic stock change is made from this receipt.
function physicalUsage(inv,d,plan,routes){
 if(d.type!=='creality'||!Array.isArray(routes)||plan.manualChanges||plan.relay||plan.pellet)return plan
 const usage=plan.usage.map(row=>{
  const selected=routes.find(r=>r.tool===row.slot)
  if(!selected)return {...row,spool:null,link:null,conflict:true}
  const current=d.status?.slots?.find(s=>s.key===selected.key&&s.slot===selected.slot&&s.loaded&&!s.external)
  const link=current&&signature(current)===signature(selected)?binding(inv,d.id,current.key):null
  const roll=link?.spool
  const known=roll&&!roll.archived&&link.signature===signature(current)&&color(roll.color)===color(selected.color)
    &&roll.type.toUpperCase()===row.type.toUpperCase()&&Math.abs(roll.diameter-row.diameter)<.05
  return {...row,tool:row.slot,slot:selected.slot,color:color(selected.color),spool:known?roll.id:null,
   link:known?link.link:null,conflict:!known}
 })
 return {...plan,usage}
}
export function recordTransfer(inv,d,filename,values,{auto=false,now=Date.now(),prepared,routes}={}){
 normalize(inv)
 if(!filename||!fileKey(filename).endsWith('.gcode')||!d?.id)throw Error('Bestätigung der Druckdatei fehlt.')
 const draft=physicalUsage(inv,d,prepared||prediction(inv,d,values),routes)
 const plan={id:crypto.randomUUID(),device:d.id,deviceName:d.name,filename:String(filename),title:String(values.name||filename).slice(0,200),
  profile:d.profile,hardware:d.hardware||'',process:values.process||'',at:now,...draft,auto:!!auto&&canEstimate(d,draft)}
 inv.plans.push(plan)
 return plan
}
export function attachReceipt(inv,j,now=Date.now()){
 if(!j||!j.file||!j.device||j.local||j.plan||!inv.plans?.length)return null
 const key=fileKey(j.file)
 const candidates=inv.plans.filter(p=>p.device===j.device&&p.profile===j.profile&&fileKey(p.filename)===key&&p.at<=now&&p.at<=(j.start||0)+90000)
 if(candidates.length!==1)return null
 const plan=candidates[0]
 j.plan=plan.id
 if(plan.manualChanges)j.manualChanges=true
 if(plan.usage?.length>1)j.multi=true
 return plan
}
export function interruptReceipts(inv,device=''){
 let changed=false
 for(const p of inv.plans||[])if(p.auto&&!p.reviewed&&!p.interrupted&&(!device||p.device===device)){
  p.interrupted=true
  changed=true
 }
 return changed
}
export function observeReceipt(inv,d,j,now=Date.now()){
 if(!j)return {}
 const added=attachReceipt(inv,j,now)
 const plan=added||lookupTransfer(inv,j)
 if(!plan)return {}
 const current=d.status||{}
 if(isActive(j)&&current.online&&current.active&&String(current.jobId)===j.ref){
  if(current.state==='paused')j.wasPaused=true
  if(fileKey(current.file)===fileKey(plan.filename)&&j.start>=plan.at-15000){
   // Track one active print per opt-in. A reprint must be reviewed.
   if(plan.auto&&!plan.observed&&!plan.interrupted){
    plan.observed=j.id
    if(now-j.start>20000||now-j.start< -15000||j.start<plan.at-15000)plan.interrupted=true
   }
   if(plan.observed===j.id){
    if(plan.lastActive&&(now-plan.lastActive>20000||now<plan.lastActive))plan.interrupted=true
    plan.lastActive=now
   }
  }
  return {added}
 }
 const result={added}
 if(!plan.auto||plan.observed!==j.id||plan.reviewed||j.state!=='finished'||current.state!=='finished'||current.active||!current.online||String(current.jobId)!==j.ref)return result
 // A delayed history import must never book an old spool.
 plan.reviewed=now
 if(!plan.lastActive||plan.interrupted||now-plan.lastActive>20000||now<plan.lastActive||j.mm||j.manualMM||!canEstimate(d,plan)||usageFor(inv,j).entries.length||!j.seconds)return result
 if(fileKey(j.file)!==fileKey(plan.filename)||d.profile!==plan.profile||(d.hardware||'')!==plan.hardware)return result
 const expected=plan.usage[0],linked=useLink(inv,d,expected.slot)
 const spool=linked?.spool
 if(!spool||spool.id!==expected.spool||linked.link!==expected.link||color(spool.color)!==expected.color||Math.abs(spool.diameter-expected.diameter)>=.05||spool.type.toUpperCase()!==expected.type.toUpperCase())return result
 const need=massFromLength(expected.mm,spool.diameter,spool.density)
 if(!Number.isFinite(need)||need>spool.remaining||expected.mm>1e9)return result
 result.entry=assignUsage(inv,j,spool.id,expected.mm,'plan',now)
 j.mm=expected.mm;j.estimatedMM=true
 return result
}
// Suggest how to divide the *unassigned* remainder. Never modify a roll
// when merely inspecting a forecast or viewing a historical print.
export function proposeSplit(inv,j){
 const p=lookupTransfer(inv,j)
 if(!p||p.manualChanges||p.relay||j.state!=='finished'||!p.usage?.length||j.estimatedMM&&usageFor(inv,j).entries.length)return null
 const u=usageFor(inv,j)
 const total=j.mm>0?u.pending:p.mm
 if(total<=.5||!p.mm)return null
 const remaining=new Map()
 for(const row of p.usage){
  const spool=spoolBy(inv,row.spool)
  if(!spool||spool.archived||Math.abs(spool.diameter-row.diameter)>.05||row.type&&spool.type.toUpperCase()!==row.type.toUpperCase())return null
  const projected=row.mm*(j.mm>0?j.mm/p.mm:1)
  remaining.set(spool.id,(remaining.get(spool.id)||0)+projected)
 }
 for(const x of u.entries){
  if(!remaining.has(x.spool))return null
  remaining.set(x.spool,Math.max(0,remaining.get(x.spool)-x.mm))
 }
 const sum=[...remaining.values()].reduce((s,v)=>s+v,0)
 if(sum<.5)return null
 return [...remaining].map(([spool,value])=>({spool,mm:round(value*total/sum)})).filter(x=>x.mm>.00001)
}
export function comparing(inv,job){
 const plan=lookupTransfer(inv,job)
 if(!plan)return null
 const actual=job.mm>0&&!job.estimatedMM
 return {plan,finished:job.state==='finished',timeDiff:job.seconds&&plan.seconds?job.seconds-plan.seconds:null,
  lengthDiff:actual&&plan.mm?job.mm-plan.mm:null,actual}
}
function median(numbers){
 const values=[...numbers].sort((a,b)=>a-b),mid=Math.floor(values.length/2)
 return values.length%2?values[mid]:(values[mid-1]+values[mid])/2
}
export function learnedTime(inv,d,seconds){
 if(!d||!seconds)return null
 const plans=new Map((inv?.plans||[]).filter(p=>p.device===d.id&&p.profile===d.profile&&p.hardware===(d.hardware||'')&&p.seconds>=90).map(p=>[p.id,p]))
 if(plans.size<1)return null
 const data=[]
 for(const j of inv.jobs||[]){
  const p=j.plan&&plans.get(j.plan)
  if(!p||j.device!==d.id||j.state!=='finished'||j.wasPaused||j.seconds<60)continue
  const ratio=j.seconds/p.seconds
  if(ratio>=.5&&ratio<=2)data.push({ratio,start:j.start})
 }
 const ratios=data.sort((a,b)=>b.start-a.start).slice(0,24).map(v=>v.ratio)
 if(ratios.length<3)return null
 const factor=median(ratios)
 const spread=median(ratios.map(n=>Math.abs(n-factor)))
 return {factor,seconds:Math.round(factor*seconds),spread,count:ratios.length}
}
