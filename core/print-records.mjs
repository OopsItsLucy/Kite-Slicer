// Read-only indices shared by stock planning and the diary. Never infer
// yesterday's material or file from today's device or spool settings.
const filename=s=>typeof s==='string'?s.trim().split(/[\\/]/).at(-1).toLowerCase():''

export function distinctJobs(inv){
 const seen=new Set()
 return inv.jobs.filter(job=>{
  if(!job?.id||seen.has(job.id)||!(+job.start>0&&+job.start<8640000000000000))return false
  seen.add(job.id)
  return true
 })
}

export function receiptLookup(inv){
 const plans=new Map()
 for(const plan of inv.plans||[]){
  if(!plan?.id)continue
  plans.set(plan.id,plans.has(plan.id)?null:plan)
 }
 return job=>{
  const plan=plans.get(job?.plan)
  if(!plan||job.local||!job.device||!job.profile||job.device!==plan.device||job.profile!==plan.profile)return null
  const name=filename(job.file)
  if(!name||name!==filename(plan.filename))return null
  // The original association allows a 90-second device clock offset.
  if(plan.at!=null&&(!Number.isFinite(+plan.at)||+plan.at<=0||!(+job.start>0)||+plan.at>+job.start+90000))return null
  return plan
 }
}

export function effectiveEntries(inv){
 const reversed=new Set(),seen=new Set(),entries=[]
 for(const e of inv.entries)if(e?.reverts)reversed.add(e.reverts)
 for(const e of inv.entries){
  if(!e||e.void||reversed.has(e.id)||e.id&&seen.has(e.id))continue
  if(!['auto','manual','plan','use'].includes(e.method))continue
  if(e.id)seen.add(e.id)
  entries.push(e)
 }
 return entries
}
