'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readCSV}=require('../core/table.mjs')
const {assignUsage,reverse}=require('../core/ledger.mjs')
const {addOfflineCopies,validOfflineReceipt,offlineReceipts,offlineReceipt,offlineProofData,recordProof,setCopyNote,
 offlineIndex,offlineCandidates,ignoreCopy,linkOfflineJob,unlinkOfflineJob,unresolvedCopies,copyForJob}=require('../core/offline-records.mjs')
const {mayUsePlan}=require('../core/offline-usage.mjs')
const {offlineReport,filterOffline,offlineTotals,plannedCost,offlineCSV}=require('../core/offline-report.mjs')
const {now,hour,file,inventory,plate,seed,observed}=require('./offline-fixtures.cjs')

test('offline · a verified file snapshots the plan and never posts usage or retains transport data',()=>{
 const inv=inventory(),before=structuredClone(inv),p=plate(inv)
 Object.assign(p,{name:'/folders/private/Schubladengriff',token:'hidden',hardware:'secret-variant',ip:'private',code:'G1 X99'})
 p.tools[0].uri='file:///not-public'
 p.stats.materialMM=[['must not leak']]
 const proof={...file,path:'/folders/private',serial:'private'}
 const result=addOfflineCopies(inv,[{file:proof,p}],now)
 const r=offlineReceipt(inv,result.ids[0])
 assert.deepEqual(result,{added:1,skipped:0,duplicates:0,ids:[r.id]})
 assert.equal(validOfflineReceipt(r),true)
 assert.deepEqual({...inv,offline:undefined},{...before,offline:undefined})
 assert.doesNotMatch(JSON.stringify(r),/private|folders|hidden|secret-|G1 X99|not-public|must not leak/)
 assert.equal(r.title,'Schubladengriff')
 assert.equal(r.seconds,p.stats.seconds)
 assert.equal(r.grams,29)
 assert.equal(r.changes,9)
 assert.equal(r.layers,129)
 assert.equal(plannedCost(r),.616)
 assert.equal(r.usage[0].price,20)
 assert.equal(r.usage[0].spool,inv.spools[0].id)
 assert.deepEqual(r.usage.map(l=>l.mm),p.stats.lengths)
 assert.deepEqual(offlineProofData(r),{filename:file.filename,bytes:file.bytes,sha256:file.sha256})
 assert.equal(unresolvedCopies(inv),1)
 const original=structuredClone(r)
 p.stats.grams[0]=400
 p.tools[0].color='#bbddff'
 inv.spools[0].price=400
 proof.bytes=3
 assert.deepEqual(r,original)
 assert.deepEqual(offlineReceipts(JSON.parse(JSON.stringify(inv))),[original])
})

test('offline · repeated callbacks are idempotent while a later copy remains a separate receipt',()=>{
 const inv=inventory(),row={file,p:plate(inv)}
 const first=addOfflineCopies(inv,[row,row],now)
 assert.deepEqual(first,{added:1,duplicates:1,skipped:0,ids:[inv.offline[0].id]})
 const replay=JSON.parse(JSON.stringify(inv))
 const again=addOfflineCopies(replay,[{file:{...file,filename:file.filename.toUpperCase()},p:plate(inv,[12])}],now)
 assert.deepEqual(again,{added:0,duplicates:1,skipped:0,ids:first.ids})
 assert.deepEqual(replay,inv)
 const newFile={...file,at:file.at+1}
 const later=addOfflineCopies(inv,[{file:newFile,p:row.p}],now)
 assert.equal(later.added,1)
 assert.notEqual(later.ids[0],first.ids[0])
 const data=offlineReport(inv)
 assert.equal(data.items[0].r.id,later.ids[0])
 assert.deepEqual(data.items.map(t=>t.similar),[1,1])
 assert.equal(offlineTotals(data.items).grams,0)
 assert.equal(inv.jobs.length,0)
 assert.equal(inv.plans.length,0)
})

test('offline · invalid names, paths, units, extension pairs, external code and malformed proof are rejected',()=>{
 const inv=inventory(),p=plate(inv)
 const invalid=[{at:Math.floor(file.at/1000)},{at:now+121000},{sha256:'00'},{bytes:0},{bytes:NaN},{bytes:3.5},{bytes:0x100000000},
  {index:0},{index:1.9},{index:1000},{filename:'../USB.gcode'},{filename:'H:\\USB.gcode'},{filename:'Gear.zip'},
  {filename:'abc.gcode.3mf'},{filename:'a'.repeat(29)+'.gcode'},{format:'packet'}]
 const records=[...invalid.map(bad=>({file:{...file,...bad},p})),null,{file},{file,p:{...p,external:true}},{file,p:{stats:42}}]
 assert.deepEqual(addOfflineCopies(inv,records,now),{added:0,skipped:records.length,duplicates:0,ids:[]})
 assert.equal(inv.offline,undefined)
 assert.throws(()=>addOfflineCopies({offline:{}},[records[0]],now))
 assert.throws(()=>addOfflineCopies(inv,records,Math.floor(now/1000)))
 const packet={...file,filename:'Batch91.gcode.3mf',format:'packet'}
 const missing={stats:{},name:'Platte'}
 const accepted=addOfflineCopies(inv,[{file:packet,p:missing}],now)
 assert.equal(accepted.added,1)
 const r=inv.offline[0]
 assert.equal(r.incomplete,true)
 assert.equal(r.grams,null)
 assert.equal(mayUsePlan(r),false)
 assert.equal(plannedCost(r),null)
 assert.equal(offlineReport(inv).items[0].status,'open')
})

test('offline · unknown fields stay empty, explicit zero prices stay zero and a failed recheck is recorded',()=>{
 const {inv,r}=seed([23])
 r.usage[0].price=null
 assert.equal(plannedCost(r),null)
 r.usage[0].price=0
 assert.equal(plannedCost(r),0)
 recordProof(r,true,now)
 assert.deepEqual(r.lastCheck,{equal:true,at:now})
 assert.throws(()=>recordProof(r,false,file.at-5*hour))
 assert.throws(()=>recordProof(r,null,now+1))
 assert.deepEqual(r.lastCheck,{equal:true,at:now})
 recordProof(r,false,now+1)
 assert.deepEqual(r.lastCheck,{equal:false,at:now+1})
 const p=offlineProofData(r)
 setCopyNote(r,'  Werkstatt links  ')
 assert.equal(r.note,'Werkstatt links')
 assert.throws(()=>setCopyNote(r,'X'.repeat(1201)))
 assert.deepEqual(offlineProofData(r),p)
 assert.equal(inv.jobs.length,0)
 assert.equal(unresolvedCopies(inv),1)
})

test('offline · per-tool quantities preserve sparse numbering and never split an ambiguous total',()=>{
 const inv=inventory()
 const record=p=>{
  const result=addOfflineCopies(inv,[{file:{...file,at:file.at+(inv.offline?.length||0)},p}],now)
  return offlineReceipt(inv,result.ids[0])
 }
 const sparse=plate(inv,[0,0,9])
 const r=record(sparse)
 assert.deepEqual(r.usage.map(l=>[l.slot,l.grams]),[[3,9]])
 assert.equal(mayUsePlan(r),true)
 delete sparse.stats.grams
 assert.equal(record(sparse).usage[0].grams,9)
 delete sparse.stats.lengths
 assert.equal(record(sparse).usage[0].grams,9)
 const p=plate(inv)
 delete p.stats.grams
 delete p.stats.lengths
 const missing=record(p)
 assert.equal(missing.grams,29)
 assert.deepEqual(missing.usage.map(l=>l.grams),[null,null])
 assert.equal(mayUsePlan(missing),false)
 const variants=[{total:40},{grams:[-1,8]},{used:[1,70]},{lengths:[Infinity,1]},{estimate:true,density:[]},{estimate:true,diameter:[]}]
 for(const v of variants){
  const q=plate(inv)
  Object.assign(q.stats,v)
  const x=record(q)
  assert.equal(mayUsePlan(x),false)
  if(v.estimate)assert.equal(x.grams,null)
 }
 const estimated=plate(inv)
 estimated.stats.estimate=true
 assert.equal(mayUsePlan(record(estimated)),true)
})

test('offline · a filename is a hint, only a confirmed compatible completed record can be linked',()=>{
 const {inv,id,r,spools}=seed()
 const j=observed({file:'Media\\'+file.filename.toUpperCase()+'.3MF'})
 inv.jobs.push(j,observed({id:'busy',state:'printing'}),observed({id:'paused',state:'paused'}),observed({id:'early',start:file.at-90001}),
  observed({id:'other',file:'another.gcode'}),observed({id:'unknown',state:'unknown'}),observed({id:'wrong',profile:'another'}))
 const e=assignUsage(inv,j,spools[0].id,j.mm,'auto',now-1)
 const before=structuredClone(inv)
 const options=offlineCandidates(inv,r)
 assert.deepEqual(options.filter(x=>!x.reason).map(x=>x.job.id),[j.id])
 assert.equal(options.length,5)
 for(const key of ['busy','paused','early','other','unknown','wrong','missing'])assert.throws(()=>linkOfflineJob(inv,id,key,now))
 assert.deepEqual(before,inv)
 linkOfflineJob(inv,id,j.id,now)
 assert.throws(()=>linkOfflineJob(inv,id,j.id,now))
 assert.throws(()=>ignoreCopy(inv,id,true,now))
 assert.equal(copyForJob(inv,j.id),id)
 assert.equal(unresolvedCopies(inv),0)
 const data=offlineReport(inv)
 const usage=data.items[0].prints[0]
 assert.equal(usage.linked,true)
 assert.equal(usage.partial,false)
 assert.equal(usage.measured,e.grams)
 assert.equal(usage.cost,e.cost)
 assert.equal(usage.estimated,0)
 assert.equal(offlineTotals(data.items).grams,e.grams)
 unlinkOfflineJob(inv,id,j.id)
 assert.equal(copyForJob(inv,j.id),null)
 assert.equal(unresolvedCopies(inv),1)
 assert.deepEqual(before,inv)
})

test('offline · ambiguous owners, deleted jobs and duplicated identities fail closed and remain repairable',()=>{
 const {inv,r,id,p}=seed()
 const j=observed()
 inv.jobs.push(j)
 const next=addOfflineCopies(inv,[{file:{...file,at:file.at+1},p}],now)
 const r2=offlineReceipt(inv,next.ids[0])
 linkOfflineJob(inv,id,j.id,now)
 assert.throws(()=>linkOfflineJob(inv,r2.id,j.id,now))
 r2.links.push({job:j.id,at:now})
 const blocked=offlineReport(inv)
 assert.deepEqual(blocked.items.map(t=>t.status),['check','check'])
 assert.equal(copyForJob(inv,j.id),null)
 assert.equal(offlineTotals(blocked.items).prints,0)
 unlinkOfflineJob(inv,r2.id,j.id)
 assert.equal(copyForJob(inv,j.id),id)
 inv.jobs.push({...j})
 assert.equal(offlineIndex(inv).broken.has(id),true)
 assert.equal(copyForJob(inv,j.id),null)
 inv.jobs.length=0
 assert.equal(offlineIndex(inv).broken.has(id),true)
 unlinkOfflineJob(inv,id,j.id)
 assert.equal(unresolvedCopies(inv),2)
 assert.equal(offlineIndex(inv).broken.size,0)
 const sameId=structuredClone(inv)
 sameId.offline.push({...r,at:file.at+2})
 assert.throws(()=>offlineReceipt(sameId,id))
 assert.equal(offlineReport(sameId).unreadable,2)
 const sameProof=structuredClone(inv)
 sameProof.offline.push({...r,id:'clone'})
 assert.equal(offlineReport(sameProof).unreadable,2)
 assert.equal(addOfflineCopies(sameProof,[{file,p}],now).skipped,1)
 assert.equal(sameProof.offline.length,3)
})

test('offline · pending, archived and printed receipts have independent date, type and text filters',()=>{
 const {inv,p,r,id,review,confirm}=seed()
 const packet={...file,at:file.at+2,filename:'03alt.gcode.3mf',index:3,format:'packet',sha256:'c'.repeat(64)}
 addOfflineCopies(inv,[{file:packet,p:{...p,name:'Probeteil · Blau'}},{file:{...file,at:file.at+1},p}],now)
 const archived=inv.offline[1]
 setCopyNote(archived,'Regal rechts')
 ignoreCopy(inv,archived.id,true,now)
 assert.equal(archived.ignoredAt,now)
 assert.equal(unresolvedCopies(inv),2)
 confirm(review({alias:'Probestück',note:'Prüfung Süd'}))
 const {items}=offlineReport(inv)
 assert.equal(unresolvedCopies(inv),1)
 const ids=opts=>filterOffline(items,opts).map(v=>v.r.id)
 assert.deepEqual(ids({filter:'ignored',format:'packet',query:'BlAu rechts PLA'}),[archived.id])
 assert.deepEqual(ids({query:'cccccccc',filter:'ignored'}),[archived.id])
 assert.deepEqual(ids({query:'Prüfung Probestück',filter:'printed'}),[id])
 assert.deepEqual(ids({filter:'open'}),[inv.offline[2].id])
 assert.deepEqual(ids({filter:'unbooked'}),[id])
 assert.deepEqual(ids({filter:'estimated'}),[])
 assert.deepEqual(ids({from:r.at,to:r.at+2}),[inv.offline[2].id,id])
 assert.deepEqual(ids({from:now}),[])
 assert.equal(offlineTotals(items).partial,1)
 assert.equal(offlineTotals(items).withCost,0)
 ignoreCopy(inv,archived.id,false,now)
 assert.equal(unresolvedCopies(inv),2)
})

test('offline · export omits names, identifiers, notes and hashes and reports costs and plan only once',()=>{
 const {inv,id,r,rows,review,confirm}=seed()
 const key='sensitive-run'
 setCopyNote(r,'=private')
 const measured=rows.map((row,i)=>({...row,mode:'g',amount:i?'11,4':'7'}))
 const first=confirm(review({key,printer:'custom',custom:'private station',alias:'private title',stock:true,rows:measured}))
 const second=confirm(review({key:'new-id',start:now-hour,seconds:0,stock:true,rows,note:'private note'}))
 const items=offlineReport(inv).items
 const text=offlineCSV(items)
 for(const secret of [key,r.sha256,r.filename,r.title,r.printer,r.profile,id,'private',first.job.device,second.job.id,rows[0].spool])
  assert.equal(text.includes(secret),false)
 const table=readCSV(text)
 assert.equal(table.length,3)
 const [head,a,b]=table
 assert.equal(head.length,18)
 assert.equal(a.length,head.length)
 assert.equal(b.length,head.length)
 assert.deepEqual(a.slice(0,8),['1',new Date(r.at).toISOString(),'2','G-Code','Erfasst','1661','29','0,616'])
 assert.equal(a[10],new Date(now-hour).toISOString())
 assert.deepEqual(a.slice(12),['','0','29','0,616','Nein','2'])
 assert.deepEqual(b.slice(0,8),['1','','','','','','',''])
 assert.deepEqual(b.slice(12),['1901','18,4','0','0,4193','Nein','2'])
 const totals=offlineTotals(items)
 assert.deepEqual(totals,{copies:1,open:0,prints:2,done:2,partial:0,measured:18.4,estimated:29,grams:47.4,costs:1.0353,withCost:2})
 assert.equal(filterOffline(items,{filter:'estimated'}).length,1)
})

test('offline · summaries count effective entries once, omit missing prices and respect reversals',()=>{
 const {inv,r,id,spools}=seed()
 const j=observed({estimatedMM:true})
 inv.jobs.push(j)
 const entry=assignUsage(inv,j,spools[0].id,j.mm,'manual',now)
 linkOfflineJob(inv,id,j.id,now)
 inv.entries.push({...entry})
 const report=()=>offlineReport(inv).items[0]
 assert.equal(report().estimate,entry.grams)
 assert.equal(report().booked,entry.grams)
 delete entry.cost
 assert.equal(report().cost,null)
 assert.equal(offlineTotals([report()]).withCost,0)
 reverse(inv,entry,now+1)
 assert.equal(report().booked,0)
 assert.equal(report().prints[0].voided,true)
 assert.equal(report().hasOpen,true)
 assert.equal(report().r,r)
})

test('offline · many historical copies stay grouped by proof and do not synthesize print jobs',()=>{
 const inv=inventory()
 const p=plate(inv,[12])
 const records=Array.from({length:750},(_,i)=>({file:{...file,at:file.at-i*1000},p}))
 const added=addOfflineCopies(inv,records,now)
 assert.equal(added.added,750)
 assert.equal(addOfflineCopies(inv,records,now).duplicates,750)
 const {items}=offlineReport(inv)
 assert.equal(items.length,750)
 assert.equal(items[10].similar,749)
 assert.equal(offlineTotals(items).open,750)
 assert.equal(inv.jobs.length,0)
 assert.equal(readCSV(offlineCSV(items)).length,751)
})
