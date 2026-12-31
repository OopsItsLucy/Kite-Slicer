'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {adjust,reverse,usageFor,assign,assignUsage,reconcile,importHistory}=require('../core/ledger.mjs')
const {describeJob}=require('../core/stats.mjs')
const {massFromLength}=require('../core/cost.mjs')
const {addOfflineCopies,recordProof,ignoreCopy,copyForJob,linkOfflineJob,unresolvedCopies}=require('../core/offline-records.mjs')
const {offlineReport,offlineTotals}=require('../core/offline-report.mjs')
const {offlinePrinters,offlineAmount,canCompleteOffline,countedSince,storageLink,previewOfflinePrint,postOfflinePrint}=require('../core/offline-usage.mjs')
const {now,hour,file,roll,profile,all,printer,seed,observed}=require('./offline-fixtures.cjs')
const round=x=>Math.round(x*1e6)/1e6
const series=inv=>inv.spools.map(s=>s.remaining)
const plan=rows=>({stock:true,rows})

test('offline · recording a result requires an actual event and never copies planned time or stock by default',()=>{
 const {inv,r,id,input,rows,review,confirm}=seed()
 const before=structuredClone(inv)
 const preview=review({seconds:0,rows})
 assert.equal(preview.draft.seconds,0)
 assert.equal(preview.estimated,0)
 assert.equal(preview.grams,0)
 assert.deepEqual(inv,before)
 assert.throws(()=>confirm(preview,{}),/bestätigen/)
 assert.deepEqual(inv,before)
 const {job,entries}=confirm(preview,{actual:true})
 assert.equal(job.id,input.key)
 assert.equal(job.start,input.start)
 assert.equal(job.seconds,0)
 assert.equal(job.mm,0)
 assert.equal(job.offline,id)
 assert.equal(job.local,true)
 assert.equal(job.manualMM,true)
 assert.equal(copyForJob(inv,job.id),id)
 assert.equal(unresolvedCopies(inv),0)
 assert.equal(entries.length,0)
 assert.deepEqual(inv.entries,before.entries)
 assert.deepEqual(inv.spools,before.spools)
 assert.deepEqual(inv.plans,before.plans)
 assert.equal(canCompleteOffline(inv,job,r),true)
 assert.throws(()=>confirm(preview),/bereits/)
 assert.equal(inv.jobs.length,1)
})

test('offline · a finished four-slot print books grams, metres, weight difference and an estimate atomically',()=>{
 const {inv,id,spools,rows,review,confirm}=seed([21,8,7.5,2])
 Object.assign(rows[0],{mode:'weigh',before:'629,5',after:'604.5'})
 Object.assign(rows[1],{mode:'m',amount:'2,125'})
 Object.assign(rows[2],{mode:'g',amount:'6.25'})
 const measuredLength=round(massFromLength(2125,spools[1].diameter,spools[1].density))
 const actual=round(25+measuredLength+6.25)
 const total=round(actual+2)
 const next=review(plan(rows))
 assert.equal(next.grams,total)
 assert.equal(next.measured,actual)
 assert.equal(next.estimated,2)
 assert.equal(next.charges[0].scaleGap,0)
 assert.equal(next.confirm.plan,true)
 const before=structuredClone(inv)
 assert.throws(()=>confirm(next,{actual:true}),/geschätzten/)
 assert.deepEqual(inv,before)
 const {job,entries}=confirm(next,{actual:true,plan:true})
 assert.equal(job.multi,true)
 assert.equal(job.estimatedMM,undefined)
 assert.equal(job.mm,next.mm)
 assert.equal(job.reconciledAt,now)
 assert.equal(new Set(entries.map(e=>e.batch)).size,1)
 assert.equal(job.offlineBatch,entries[0].batch)
 assert.equal(entries[0].before,629.5)
 assert.equal(entries[0].after,604.5)
 assert.equal(entries[1].mm,2125)
 assert.equal(entries[1].grams,measuredLength)
 assert.deepEqual(entries.map(e=>[e.slot,e.input,e.method]),[[1,'weigh','manual'],[2,'m','manual'],[3,'g','manual'],[4,'plan','plan']])
 assert.ok(entries.every(e=>e.job===job.id&&e.offline===id&&!e.uncovered&&e.delta===-e.grams))
 assert.deepEqual(series(inv),[405,round(180-measuredLength),43.75,428])
 const descriptor=describeJob(job,inv)
 assert.equal(descriptor.estimatedGrams,2)
 assert.equal(descriptor.total,total)
 assert.equal(descriptor.material,next.cost)
 assert.equal(descriptor.usage.pending,0)
 const totals=offlineTotals(offlineReport(inv).items)
 assert.equal(totals.grams,total)
 assert.equal(totals.estimated,2)
 assert.equal(totals.costs,next.cost)
 const persisted=JSON.parse(JSON.stringify(inv))
 assert.throws(()=>postOfflinePrint(persisted,next,all,{now}),/bereits/)
 assert.deepEqual(persisted,inv)
})

test('offline · failed and cancelled prints can use actual amounts, unused slots and a second spool',()=>{
 for(const state of ['cancelled','failed','unfinished']){
  const {inv,spools,rows,review,confirm}=seed()
  assert.throws(()=>review({...plan(rows),state}),/abgeschlossene Drucke/)
  const used=[{...rows[0],mode:'g',amount:'4,7'},{slot:2,mode:'skip'},{slot:0,spool:spools[2].id,mode:'g',amount:3.75}]
  const {job,entries}=confirm(review({state,...plan(used)}),{actual:true})
  assert.equal(job.state,state)
  assert.deepEqual(job.offlineSkipped,[2])
  assert.deepEqual(entries.map(e=>e.slot),[1,0])
  assert.deepEqual(series(inv),[425.3,180,46.25,430])
  const report=offlineReport(inv).items[0]
  assert.equal(report.booked,8.45)
  assert.equal(report.estimate,0)
  assert.equal(report.hasOpen,false)
 }
})

test('offline · a delayed supplement is one batch and cannot be repeated after an individual reversal',()=>{
 const {inv,id,r,rows,review,confirm}=seed()
 const {job}=confirm(review())
 job.star=true
 job.rating=4
 const next=previewOfflinePrint(inv,id,{job:job.id,...plan(rows)},{now})
 assert.equal(next.edit,true)
 assert.equal(next.confirm.separate,false)
 const done=confirm(next)
 assert.equal(done.job,job)
 assert.equal(done.job.rating,4)
 assert.equal(done.job.star,true)
 assert.equal(done.entries.length,2)
 assert.equal(inv.jobs.length,1)
 assert.equal(canCompleteOffline(inv,job,r),false)
 assert.throws(()=>confirm(next),/bereits erfasst/)
 reverse(inv,done.entries[0],now+1)
 assert.equal(usageFor(inv,job).pending>0,true)
 let result=offlineReport(inv).items[0]
 assert.equal(result.estimate,8)
 assert.equal(result.hasOpen,true)
 assert.throws(()=>confirm(next),/bereits erfasst/)
 reverse(inv,done.entries[1],now+2)
 assert.equal(canCompleteOffline(inv,job,r),false)
 assert.throws(()=>confirm(next),/bereits erfasst/)
 result=offlineReport(inv).items[0]
 assert.equal(result.booked,0)
 assert.equal(result.prints[0].voided,true)
 assert.deepEqual(series(inv),[430,180,50,430])
})

test('offline · other history allocations prevent a competing supplement',()=>{
 const {inv,id,spools,r,rows,review,confirm}=seed()
 const {job}=confirm(review())
 const pending=previewOfflinePrint(inv,id,{job:job.id,...plan(rows)},{now})
 reconcile(inv,job,[{spool:spools[0].id,mm:500}],now)
 assert.equal(canCompleteOffline(inv,job,r),false)
 const previous=structuredClone(inv)
 assert.throws(()=>confirm(pending),/bereits erfasst/)
 assert.deepEqual(inv,previous)
 const network=observed()
 inv.jobs.push(network)
 linkOfflineJob(inv,id,network.id,now)
 assert.throws(()=>review({job:network.id,...plan(rows)}),/Verlauf/)
})

test('offline · same copy can be printed twice with fresh IDs, explicit confirmation and non-overlapping times',()=>{
 const {inv,id,input,rows,review,confirm}=seed()
 const a=confirm(review(plan(rows)))
 const original=structuredClone(inv)
 for(const start of [input.start,input.start+500,input.start-1000,input.start+input.seconds*1000-1])
  assert.throws(()=>review({key:'new-key',start}),/bereits ein Druck/)
 const second=review({key:'new-key',...plan(rows),start:input.start+input.seconds*1000})
 assert.equal(second.confirm.separate,true)
 assert.throws(()=>confirm(second,{actual:true,plan:true}),/Doppelerfassung/)
 assert.deepEqual(inv,original)
 const b=confirm(second)
 assert.equal(a.job.device,b.job.device)
 assert.notEqual(a.job.id,b.job.id)
 assert.notEqual(a.job.offlineBatch,b.job.offlineBatch)
 assert.equal(copyForJob(inv,b.job.id),id)
 assert.equal(inv.jobs.length,2)
 assert.equal(offlineReport(inv).items[0].booked,58)
 assert.deepEqual(series(inv),[388,164,50,430])
})

test('offline · checks include another export of identical bytes under a different name',()=>{
 const {inv,p,input,review,confirm}=seed()
 const other=addOfflineCopies(inv,[{file:{...file,filename:'NewName.gcode',at:file.at+1},p}],now)
 confirm(review())
 const next=previewOfflinePrint(inv,other.ids[0],{...input,key:'other',printer:'custom',custom:'Zweiter Drucker'},{now})
 assert.equal(next.confirm.separate,true)
 assert.equal(next.matches[0].id,input.key)
 assert.throws(()=>postOfflinePrint(inv,next,{actual:true},{now}),/Doppelerfassung/)
 assert.equal(inv.jobs.length,1)
})

test('offline · late live jobs and matching printer entries must be checked before manual booking',()=>{
 const {inv,review,confirm}=seed()
 const old=review()
 const j=observed({state:'paused'})
 inv.jobs.push(j)
 assert.throws(()=>confirm(old),/geändert/)
 const current=review()
 assert.equal(current.matches[0].id,j.id)
 assert.equal(current.confirm.separate,true)
 assert.throws(()=>confirm(current,{actual:true}),/Doppelerfassung/)
 j.state='finished'
 assert.throws(()=>confirm(current),/geändert/)
 assert.equal(inv.jobs.length,1)
})

test('offline · file timestamp, start and actual duration are distinct and validated without conversion guesses',()=>{
 const {inv,review}=seed()
 const before=structuredClone(inv)
 for(const bad of [{start:now/1000},{start:file.at-90001},{start:NaN},{start:now+90001},{start:now,seconds:91},
  {seconds:-1},{seconds:1.5},{seconds:'120'},{seconds:5000*3600+1},{state:'printing'},{state:'unknown'},{state:''},
  {key:null},{key:'../../run'},{printer:'known@missing'},{printer:'custom',custom:' '}])
  assert.throws(()=>review(bad))
 assert.equal(review({start:file.at-90000,seconds:0}).draft.start,file.at-90000)
 assert.equal(review({start:now-120000,seconds:120}).draft.seconds,120)
 assert.deepEqual(inv,before)
})

test('offline · weighing uses gross differences, validates tare, and never overwrites an earlier balance',()=>{
 const s={...roll,id:'one'}
 const value=(before,after,spool=s)=>offlineAmount(spool,{mode:'weigh',before,after})
 const result=value('629,5','509.5')
 assert.equal(result.grams,120)
 assert.equal(result.balance,310)
 assert.equal(result.scaleGap,0)
 const unknown=value('700','690',{...s,tare:0})
 assert.equal(unknown.grams,10)
 assert.equal(unknown.scaleGap,null)
 const mismatch=value(700,690)
 assert.equal(mismatch.grams,10)
 assert.equal(mismatch.balance,420)
 assert.equal(mismatch.scaleGap,70.5)
 assert.equal(s.remaining,430)
 for(const pair of [[0,0],[4,4],[4,5],[200,199],[700,250],['','',''],[Infinity,260],[-10,1]])
  assert.throws(()=>value(pair[0],pair[1]))
 const {rows,review,confirm}=seed([10])
 const proposal=review(plan([{...rows[0],mode:'weigh',before:700,after:690}]))
 assert.equal(proposal.confirm.different,true)
 assert.throws(()=>confirm(proposal,{actual:true}),/Wiegewerte/)
 const done=confirm(proposal,{actual:true,different:true})
 assert.equal(done.entries[0].balance,420)
})

test('offline · grams and metres reject malformed, negative, nonfinite, zero and excessive quantities',()=>{
 const s={...roll,id:'one'}
 for(const bad of [false,null,{},'','  ','0',-1,'-0.1','1,2.4','12 g','1e2',NaN,Infinity,'99999999999','0.0000001']){
  for(const mode of ['g','m'])assert.throws(()=>offlineAmount(s,{mode,amount:bad}))
 }
 assert.equal(offlineAmount(s,{mode:'g',amount:',5'}).grams,.5)
 assert.equal(offlineAmount(s,{mode:'m',amount:'1,5'}).mm,1500)
 assert.equal(offlineAmount(s,{mode:'g',amount:'430'}).balance,0)
 assert.throws(()=>offlineAmount(s,{mode:'g',amount:'430,001'}))
 for(const invalid of [{archived:true},{density:0},{diameter:NaN},{tare:33000},{remaining:-1},{price:Infinity}])
  assert.throws(()=>offlineAmount({...s,...invalid},{mode:'g',amount:3}))
})

test('offline · all source slots must be covered, no duplicate spool or duplicate slot is allowed',()=>{
 const {inv,rows,review}=seed()
 const before=structuredClone(inv)
 const extra={slot:0,spool:inv.spools[2].id,mode:'g',amount:2}
 const cases=[[],[rows[1]],rows.map(l=>({...l,mode:'skip'})),[...rows,rows[0]],[...rows,{...extra,mode:'skip'}],
  [...rows,{...extra,mode:'plan'}],[rows[0],{...rows[1],mode:'g',amount:20,spool:rows[0].spool}],
  [...rows,{...extra,slot:44}],[rows[0],{...rows[1],spool:'absent'}],[...rows,null],Array(97).fill(extra)]
 for(const list of cases)assert.throws(()=>review(plan(list)))
 assert.deepEqual(inv,before)
 inv.spools.push({...inv.spools[0]})
 assert.throws(()=>review(plan(rows)),/Spule/)
})

test('offline · incomplete or mismatched plans never authorize an estimated debit',()=>{
 for(const bad of [{type:'PETG'},{color:'#FFFFFE'},{diameter:2.85},{type:''},{diameter:null}]){
  const {r,rows,review}=seed()
  Object.assign(r.usage[0],bad)
  assert.throws(()=>review(plan(rows)),/Materialart/)
 }
 for(const change of [{incomplete:true},{grams:200}]){
  const {r,rows,review}=seed()
  Object.assign(r,change)
  assert.throws(()=>review(plan(rows)),/Plangewicht/)
 }
 const {spools,rows,review,confirm}=seed([10])
 rows[0].spool=spools[2].id
 const next=review(plan(rows))
 assert.equal(next.confirm.different,true)
 assert.throws(()=>confirm(next,{actual:true,plan:true}),/Spulendaten/)
 spools[2].density=1.30
 const changed=review(plan(rows))
 assert.equal(changed.charges[0].densityGap,1.24)
 const {entries}=confirm(changed)
 assert.equal(entries[0].grams,10)
 assert.equal(entries[0].density,1.30)
})

test('offline · an unknown material plan can still receive a wholly manual measurement',()=>{
 const {inv,r,spools,review,confirm}=seed()
 r.incomplete=true
 r.usage=[]
 r.grams=null
 const entry={slot:0,spool:spools[0].id,mode:'g',amount:17}
 const measured=review(plan([entry]))
 assert.equal(measured.confirm.plan,false)
 assert.equal(measured.measured,17)
 const {job}=confirm(measured,{actual:true})
 assert.equal(usageFor(inv,job).grams,17)
 assert.equal(spools[0].remaining,413)
})

test('offline · active printer slots, active plans and live usage block extra charges',()=>{
 for(const lock of ['assigned','device','plan','usage']){
  const {inv,spools,rows,review,confirm}=seed()
  const pending=review(plan(rows))
  const job=observed({state:'paused',file:'running.gcode',plan:'live'})
  const devices=lock==='device'?[{id:job.device,status:{active:true}}]:[]
  if(lock!=='device')inv.jobs.push(job)
  if(lock==='assigned'||lock==='device')assign(inv,job.device,{key:'direct'},spools[0].id,true,now)
  if(lock==='plan')inv.plans.push({id:'live',usage:[{spool:spools[0].id}]})
  if(lock==='usage')assignUsage(inv,job,spools[0].id,500,'auto',now)
  const before=structuredClone(inv)
  assert.throws(()=>review(plan(rows),{devices}),/laufenden Druck/)
  assert.throws(()=>confirm(pending,all,{devices}),/laufenden Druck/)
  assert.deepEqual(before,inv)
 }
})

test('offline · stale review, altered preview and insufficient second spool leave all ledger rows untouched',()=>{
 for(const mutation of [
  ({spools})=>{spools[1].remaining=2},
  ({spools})=>{spools[1].price=400},
  ({spools})=>{spools[0].archived=true},
  ({spools})=>{spools[1].name='Neue Rolle'},
  ({r})=>{r.process='Anderes Profil'},
  ({r})=>{r.usage[0].grams=5},
  ({inv,id})=>ignoreCopy(inv,id,true,now),
  (env,preview)=>{preview.draft.seconds+=60},
  (env,preview)=>{preview.confirm.plan=false},
  (env,preview)=>{preview.charges[0].grams=1}
 ]){
  const env=seed(),next=env.review(plan(env.rows))
  mutation(env,next)
  const prior=structuredClone(env.inv)
  assert.throws(()=>env.confirm(next))
  assert.deepEqual(prior,env.inv)
 }
})

test('offline · later inventory counts and failed comparison need explicit independent decisions',()=>{
 const {inv,r,spools,rows,input,review,confirm}=seed()
 const baseline=review(plan(rows))
 const count=adjust(inv,spools[0].id,0,'weight',{observed:spools[0].remaining},now-1)
 assert.equal(countedSince(inv,input.start).get(spools[0].id),now-1)
 assert.throws(()=>confirm(baseline),/geändert/)
 const checked=review(plan(rows))
 assert.equal(checked.confirm.counted,true)
 assert.throws(()=>confirm(checked,{actual:true,plan:true}),/Bestandsänderung/)
 recordProof(r,false,now)
 assert.throws(()=>confirm(checked),/geändert/)
 const failed=review(plan(rows))
 assert.equal(failed.confirm.proof,true)
 assert.throws(()=>confirm(failed,{actual:true,plan:true,counted:true}),/Datei wich ab/)
 recordProof(r,true,now)
 reverse(inv,count,now)
 assert.equal(countedSince(inv,input.start).has(spools[0].id),false)
 const latest=review(plan(rows))
 assert.equal(latest.confirm.proof,false)
 assert.equal(latest.confirm.counted,false)
 confirm(latest,{actual:true,plan:true})
})

test('offline · device choices retain storage identity and never bind to a live network monitor',()=>{
 const net={id:'lan-id',type:'moonraker',name:'Drucker West',profile,ip:'private',token:'not-public'}
 const {inv,r,input,review,confirm}=seed([10],[printer,net,{...net,id:'wrong',name:'Other',profile:'another'}])
 const choices=offlinePrinters(inv,r,[printer,net])
 assert.deepEqual(choices.map(c=>c.value),['profile','storage@station-id','known@lan-id'])
 const own=confirm(review({printer:'storage@'+printer.id})).job
 assert.equal(own.device,printer.id)
 assert.equal(own.deviceName,printer.name)
 const network=confirm(review({key:'net',printer:'known@'+net.id})).job
 assert.notEqual(network.device,net.id)
 assert.match(network.deviceName,/Drucker West/)
 assert.doesNotMatch(JSON.stringify(network),/private|not-public|lan-id/)
 assert.throws(()=>review({key:'unknown',printer:'known@wrong'}))
 const first=structuredClone(network)
 const count=importHistory(inv,net,[{id:'current',start:input.start,file:network.file,state:'finished',mm:2200}],now)
 assert.equal(count,1)
 assert.deepEqual(first,network)
 assert.equal(inv.jobs.length,3)
 const subsequent=offlinePrinters(inv,r,[printer,net])
 assert.equal(subsequent.filter(c=>c.name===net.name).length,1)
 assert.equal(subsequent.find(c=>c.name===net.name).from,'Verlauf')
})

test('offline · manual slots changed after the print are warnings and are rechecked with the selected spool',()=>{
 const {inv,r,spools,rows,input,devices,review,confirm}=seed([9],[printer])
 const slot={slot:1,key:'slot1'}
 const enter=()=>review({printer:'storage@'+printer.id,...plan(rows)})
 assign(inv,printer.id,slot,spools[0].id,false,input.start-1000)
 assert.equal(storageLink(inv,r,printer.id,1,devices).spool,spools[0].id)
 assert.equal(storageLink(inv,r,printer.id,1,[{...printer,places:0}]),null)
 const first=enter()
 assert.equal(first.confirm.different,false)
 assign(inv,printer.id,slot,spools[0].id,false,input.start+500)
 assert.throws(()=>confirm(first),/geändert/)
 const late=enter()
 assert.equal(late.confirm.different,true)
 assert.equal(late.charges[0].changedLink,true)
 assert.throws(()=>confirm(late,{actual:true,plan:true}),/Spulendaten/)
 assign(inv,printer.id,slot,spools[2].id,false,input.start-1000)
 const changed=enter()
 assert.equal(changed.charges[0].link.spool,spools[2].id)
 assert.equal(changed.confirm.different,true)
 assign(inv,printer.id,slot,spools[2].id,true,input.start-1000)
 assert.equal(storageLink(inv,r,printer.id,1,devices),null)
 assert.throws(()=>confirm(changed),/geändert/)
})
