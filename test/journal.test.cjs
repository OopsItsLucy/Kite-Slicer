'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {normalize,putSpool,assignUsage,reverse,importHistory}=require('../core/ledger.mjs')
const {readCSV}=require('../core/table.mjs')
const {reviewOf,saveReview,removeReview,journalRows,selectJournal,priorPeriod,journalCSV}=require('../core/journal.mjs')
const {summarize,comparePrints,comparisonCSV,trendCSV}=require('../core/journal-report.mjs')
process.env.TZ='Europe/Berlin'
const day=(n,h=0)=>new Date(2026,2,31+n,h).getTime()
const now=day(0,12)
const seed={name:'Nacht',type:'PLA',brand:'Test',color:'#323331',diameter:1.75,density:1.24,price:22,threshold:100,tare:199.5,remaining:430,total:750,lot:'AC',location:'Regal A'}
const job=(id,offset,extra={})=>({id,device:'a',deviceName:'Studio',file:id+'.gcode',start:day(offset,10),mm:0,seconds:3600,state:'finished',profile:'unit',...extra})
function fixture(){
 const inv=normalize()
 putSpool(inv,seed,null,day(-90))
 putSpool(inv,{...seed,type:'PETG',color:'#FA5032',density:1.27,price:30},null,day(-90))
 putSpool(inv,{...seed,color:'#AAAAAA'},null,day(-90))
 inv.jobs.push(job('a',-3),job('b',-2,{state:'failed',seconds:1200}),job('c',-1,{device:'b',deviceName:'Atelier'}))
 return inv
}
function debit(inv,j,index,mm,method='auto'){
 const e=assignUsage(inv,j,inv.spools[index].id,mm,method,j.start+8000)
 j.mm+=mm
 return e
}
const by=(list,id)=>list.find(r=>r.id===id)
const options={from:day(-6),to:day(1),now}

test('saving and removing a diary entry never books stock or changes the printer result',()=>{
 const inv=fixture(),[a,b]=inv.jobs
 debit(inv,b,0,1000)
 const before=structuredClone(inv)
 const v=saveReview(inv,b.id,{rating:'3',issue:'adhesion',stage:'first',verdict:'rework',
  minutes:'8,5',scrap:'2,75',observation:'  Ecke abgelöst  ',next:'Rand vergleichen',tags:'Boden, Blau; blau',reference:a.id},now)
 assert.equal(v.minutes,8.5)
 assert.equal(v.scrap,2.75)
 assert.equal(v.observation,'Ecke abgelöst')
 assert.deepEqual(v.tags,['Boden','Blau'])
 assert.equal(v.reference,a.id)
 assert.equal(b.state,'failed')
 assert.equal(reviewOf(b).rating,3)
 saveReview(inv,b.id,{rating:'4'},now+1000)
 assert.equal(reviewOf(b).created,now)
 assert.equal(reviewOf(b).updated,now+1000)
 assert.equal(removeReview(inv,b.id),true)
 assert.equal(removeReview(inv,b.id),false)
 assert.deepEqual(inv,before)
})

test('refreshing imported history keeps the user diary and all old stock entries intact',()=>{
 const inv=fixture(),j=inv.jobs[0]
 j.ref='firmware-42'
 const e=debit(inv,j,0,500)
 delete e.type;delete e.color;delete e.cost
 const review=saveReview(inv,j.id,{rating:3,tags:'Versuch',issue:'adhesion',observation:'Rand offen'})
 const snapshot=structuredClone([inv.spools,inv.entries,review])
 const printer={id:j.device,name:'Test',type:'creality',profile:j.profile}
 const item={id:j.ref,state:'failed',start:j.start/1000,file:j.file,mm:500,seconds:3700}
 for(let i=0;i<2;i++)assert.equal(importHistory(inv,printer,[item],now),0)
 assert.equal(inv.jobs.length,3)
 assert.deepEqual([inv.spools,inv.entries,reviewOf(j)],snapshot)
 const row=by(journalRows(inv),'a')
 assert.equal(row.state,'failed')
 assert.equal(row.seconds,3700)
 assert.equal(row.usage.status,'legacy')
 assert.equal(row.usage.unpriced,e.grams)
 assert.equal(row.usage.name,'')
 assert.equal(row.usage.key,'')
 assert.equal(row.usage.pending,0)
})
test('unreported length cannot imply an overbooking and overdrawn grams remain visible',()=>{
 const inv=fixture(),j=inv.jobs[0]
 inv.spools[0].remaining=.2
 const e=debit(inv,j,0,1000)
 j.mm=0
 const rows=journalRows(inv),row=by(rows,j.id)
 assert.equal(row.usage.status,'unknown')
 assert.equal(row.usage.extra,0)
 assert.equal(row.usage.uncovered,e.uncovered)
 assert.ok(row.usage.uncovered>0)
 const r=comparePrints(rows,options)
 assert.equal(r.summary.over,0)
 assert.equal(r.summary.uncovered,e.uncovered)
 const [head,...lines]=readCSV(journalCSV(rows))
 const record=lines.find(line=>line[2]===j.file)
 assert.equal(+record[head.indexOf('Über_Bestand_g')].replace(',','.'),e.uncovered)
})

test('local time series separate missing observations, failed attempts, empty days and zero ratings data',()=>{
 const inv=fixture()
 debit(inv,inv.jobs[0],0,400)
 saveReview(inv,'a',{rating:5})
 saveReview(inv,'b',{rating:1,verdict:'scrap',scrap:0})
 inv.jobs.push(job('running',0,{state:'printing'}))
 const r=comparePrints(journalRows(inv),options)
 const {bins,unit}=r.trend
 assert.equal(unit,'day')
 assert.equal(bins.length,7)
 assert.deepEqual(bins.map(b=>b.from),[-6,-5,-4,-3,-2,-1,0].map(n=>day(n)))
 assert.deepEqual(bins.map(b=>b.summary.total),[0,0,0,1,1,1,1])
 assert.equal(bins.at(-1).to,now+1)
 assert.equal(bins[4].summary.quality,1)
 assert.equal(bins[4].summary.success,0)
 assert.equal(bins[5].summary.success,100)
 assert.equal(bins[6].summary.success,null)
 assert.equal(bins[0].summary.success,null)
 assert.equal(bins[5].summary.quality,null)
 assert.equal(bins.reduce((sum,b)=>sum+b.summary.seconds,0),r.summary.seconds)
 assert.equal(bins.reduce((sum,b)=>sum+b.summary.actual,0),r.summary.actual)
 const [head,...lines]=readCSV(trendCSV(r))
 assert.equal(lines.length,7)
 assert.equal(lines[0][head.indexOf('Abschlussquote_Prozent')],'')
 assert.equal(lines[4][head.indexOf('Abschlussquote_Prozent')],'0')
 assert.equal(lines[4][head.indexOf('Verworfen_g')],'0')
 assert.equal(lines[5][head.indexOf('Verworfen_g')],'')
 assert.equal(lines[5][head.indexOf('Zugeordnet_g')],'')
 assert.equal(lines[0][head.indexOf('Von')],'2026-03-25')
})
test('weekly, monthly and long histories preserve filtered membership once per period',()=>{
 const inv=fixture()
 for(let n=0;n<340;n++){
  const id='r-'+n
  inv.jobs.push(job(id,-n*7,{device:n%2?'a':'b'}))
 }
 const rows=journalRows(inv)
 for(const [days,expected] of [[90,'week'],[365,'month'],[2500,'month'],[0,'month']]){
  const r=comparePrints(rows,{...options,device:'a',from:days?day(-days+1):0})
  assert.equal(r.trend.unit,expected)
  const {bins}=r.trend
  assert.ok(bins.length<=24)
  assert.equal(bins.at(-1).to,now+1)
  for(let i=1;i<bins.length;i++)assert.equal(bins[i].from,bins[i-1].to)
  assert.deepEqual(bins.flatMap(b=>b.rows.map(row=>row.id)).sort(),r.rows.map(row=>row.id).sort())
  for(const b of bins)for(const row of b.rows)assert.ok(row.start>=b.from&&row.start<b.to)
 }
 const only=comparePrints(rows,{...options,from:day(-3),to:day(-2),device:'a'})
 assert.equal(only.trend.bins.length,1)
 assert.equal(only.trend.bins[0].rows.length,1)
 assert.equal(comparePrints(rows,{...options,device:'absent'}).trend.bins.length,0)
})

test('ambiguous, mistimed or mismatched receipts cannot supply historical process information',()=>{
 const inv=fixture(),j=inv.jobs[0]
 j.plan='receipt'
 const p={id:'receipt',profile:j.profile,device:j.device,process:'Qualität',filename:j.file,seconds:360,at:j.start-5000}
 const process=()=>by(journalRows(inv),'a').process
 inv.plans=[p]
 assert.equal(process(),'Qualität')
 for(const patch of [{at:j.start+91000},{device:'b'},{profile:'x'},{filename:'wrong.gcode'},{at:'defekt'}]){
  inv.plans=[{...p,...patch}]
  assert.equal(process(),'')
 }
 inv.plans=[p,{...p}]
 assert.equal(process(),'')
 inv.plans=[p]
 j.local=true
 assert.equal(process(),'')
})
test('comparison CSV distinguishes missing price, unknown quantities and an explicit zero',()=>{
 const inv=fixture()
 const e=debit(inv,inv.jobs[0],0,500)
 e.cost=0
 const [head,...lines]=readCSV(comparisonCSV(comparePrints(journalRows(inv),options)))
 const lookup=(i,label)=>lines[i][head.indexOf(label)]
 assert.equal(lookup(0,'Zugeordnet_ohne_Schätzung_EUR'),'0')
 assert.equal(lookup(0,'Offen_mm'),'0')
 assert.equal(lookup(1,'Zugeordnet_ohne_Schätzung_EUR'),'')
 assert.equal(lookup(1,'Dateischätzung_g'),'')
 assert.equal(lookup(1,'Ohne_Preis_g'),'')
 assert.equal(lookup(1,'Offen_mm'),'')
})
test('fields distinguish missing data from zero and reject invalid links and scores',()=>{
 const inv=fixture()
 for(const input of [{},{rating:0},{rating:1.5},{rating:6},{issue:'invalid'},{stage:'__proto__'},
  {minutes:-1},{scrap:Infinity},{scrap:-1},{reference:'b'},{reference:'c'},{reference:'missing'},
  {tags:'a,b,c,d,e,f,g,h,i'}])assert.throws(()=>saveReview(inv,'b',input))
 assert.throws(()=>saveReview(inv,'missing',{rating:5}))
 assert.equal(reviewOf({journal:{rating:8,issue:'toString'}}),null)
 const v=saveReview(inv,'a',{minutes:0,scrap:0})
 assert.equal(v.rating,null)
 assert.equal(v.scrap,0)
 const s=summarize(journalRows(inv))
 assert.equal(s.reportedScrap,1)
 assert.equal(s.reportedWork,1)
 assert.equal(s.quality,null)
 assert.equal(s.readyRate,null)
})
test('known results and user-rated usefulness use separate denominators',()=>{
 const inv=fixture()
 inv.jobs.push(job('d',-1,{state:'cancelled'}),job('e',-1,{state:'unfinished'}),job('f',0,{state:'printing'}),job('g',-2,{state:'unknown'}))
 saveReview(inv,'a',{rating:5,verdict:'ready'})
 saveReview(inv,'c',{rating:3,verdict:'scrap'})
 saveReview(inv,'f',{rating:2,verdict:'rework'})
 saveReview(inv,'g',{rating:1})
 const s=summarize(journalRows(inv))
 assert.equal(s.total,7)
 assert.equal(s.closed,5)
 assert.equal(s.finished,2)
 assert.equal(s.active,1)
 assert.equal(s.unknown,1)
 assert.equal(s.success,40)
 assert.equal(s.unsuccessful,3)
 assert.equal(s.reviewed,2)
 assert.equal(s.judged,2)
 assert.equal(s.quality,4)
 assert.equal(s.readyRate,50)
 assert.deepEqual(s.histogram,[0,0,1,0,1])
 assert.equal(s.reportedScrap,0)
 assert.equal(s.scrap,0)
})
test('multiple materials and colours do not duplicate time, success or cost',()=>{
 const inv=fixture(),[a,b,c]=inv.jobs
 const x=debit(inv,a,0,1500),y=debit(inv,a,1,1500,'manual')
 const z=debit(inv,b,0,500),w=debit(inv,b,2,500)
 debit(inv,c,1,1000)
 const rows=journalRows(inv)
 assert.equal(by(rows,'a').usage.name,'PETG + PLA')
 assert.equal(by(rows,'b').usage.name,'PLA')
 const result=comparePrints(rows,{...options,dimension:'material'})
 assert.equal(result.groups.length,3)
 assert.equal(result.groups.reduce((n,g)=>n+g.summary.total,0),3)
 assert.equal(result.groups.reduce((n,g)=>n+g.summary.closed,0),3)
 assert.equal(result.groups.reduce((n,g)=>n+g.summary.seconds,0),8400)
 assert.equal(result.materials.length,2)
 const pla=result.materials.find(t=>t.name==='PLA')
 assert.equal(pla.colours.size,2)
 assert.ok(Math.abs(pla.grams-x.grams-z.grams-w.grams)<1e-5)
 assert.ok(Math.abs(result.summary.manual-y.grams)<1e-5)
 assert.equal(result.summary.complete,3)
 assert.equal(selectJournal(rows,{material:by(rows,'a').usage.key}).length,1)
})
test('a later spool edit cannot silently rewrite the history of a material',()=>{
 const inv=fixture(),a=inv.jobs[0]
 const entry=debit(inv,a,0,1600)
 putSpool(inv,{type:'ABS',color:'#FA5032',price:55},inv.spools[0].id)
 const row=by(journalRows(inv),'a')
 assert.equal(row.usage.name,'PLA')
 assert.equal(row.usage.cost,entry.cost)
 assert.deepEqual([...row.usage.materials[0].colours],[seed.color])
})
test('old, partial and planned usage is labelled separately and kept out of material performance groups',()=>{
 const inv=fixture(),[a,b,c]=inv.jobs
 const legacy=debit(inv,a,0,500)
 delete legacy.type;delete legacy.color
 const known=debit(inv,b,1,500)
 b.mm+=1200
 const estimate=debit(inv,c,0,700,'manual')
 c.estimatedMM=true
 const rows=journalRows(inv)
 assert.equal(by(rows,'a').usage.status,'legacy')
 assert.equal(by(rows,'b').usage.status,'open')
 assert.equal(by(rows,'c').usage.status,'estimated')
 const r=comparePrints(rows,{...options,dimension:'material'})
 assert.equal(r.groups.length,1)
 assert.equal(r.groups[0].unclassified,true)
 assert.equal(r.summary.openMM,1200)
 assert.equal(r.summary.untyped,legacy.grams)
 assert.equal(r.summary.estimated,estimate.grams)
 assert.ok(Math.abs(r.summary.actual-known.grams-legacy.grams)<1e-5)
 assert.equal(r.materials.length,1)
 assert.equal(r.materials[0].name,'PETG')
 assert.equal(r.materials[0].grams,known.grams)
})
test('reversals, duplicated identifiers and unlinked stock adjustments are not counted twice',()=>{
 const inv=fixture(),a=inv.jobs[0]
 const entry=debit(inv,a,0,500)
 inv.jobs.push({...a})
 inv.entries.push({...entry},{spool:inv.spools[1].id,method:'use',grams:5})
 assert.equal(journalRows(inv).length,3)
 assert.equal(summarize(journalRows(inv)).actual,entry.grams)
 reverse(inv,entry,now)
 const s=summarize(journalRows(inv))
 assert.equal(s.actual,0)
 assert.equal(s.openMM,500)
})
test('hidden and absent print durations stay outside the median and lost time',()=>{
 const inv=fixture()
 inv.jobs[1].seconds=0
 inv.jobs[2].seconds=1200
 inv.jobs.push(job('d',-1,{state:'printing',seconds:2500}))
 const s=summarize(journalRows(inv))
 assert.equal(s.timed,2)
 assert.equal(s.seconds,4800)
 assert.equal(s.medianSeconds,2400)
 assert.equal(s.lostTimed,0)
 assert.equal(s.lostSeconds,0)
 assert.equal(s.withUsage,0)
})
test('forecast deviation requires an exact attached plan and a finished unpaused print',()=>{
 const inv=fixture(),[a,b,c]=inv.jobs
 for(const x of [a,b,c]){
  x.plan='p-'+x.id
  inv.plans.push({id:x.plan,device:x.device,profile:x.profile,filename:x.file,seconds:3000,process:'Schicht 0,2'})
 }
 c.wasPaused=true
 const good=summarize(journalRows(inv))
 assert.equal(good.comparable,1)
 assert.equal(good.deviation,20)
 inv.plans[0].filename='anderer.gcode'
 assert.equal(summarize(journalRows(inv)).deviation,null)
 const grouped=comparePrints(journalRows(inv),{...options,dimension:'process'})
 assert.equal(grouped.groups.length,2)
 assert.equal(grouped.groups.at(-1).unclassified,true)
})
test('manual repeat links compare only observed comparable values and can cross date windows',()=>{
 const inv=fixture()
 saveReview(inv,'a',{rating:2})
 saveReview(inv,'c',{rating:5,reference:'a'})
 const r=comparePrints(journalRows(inv),{...options,from:day(-1)})
 assert.equal(r.rows.length,1)
 assert.equal(r.attempts.length,1)
 assert.equal(r.attempts[0].ratingDelta,3)
 assert.equal(r.attempts[0].timeDelta,0)
 assert.equal(r.attempts[0].gramsDelta,null)
 inv.jobs.shift()
 assert.equal(comparePrints(journalRows(inv),options).attempts.length,0)
})
test('only actual recorded issues are ranked and journal filters intersect',()=>{
 const inv=fixture()
 saveReview(inv,'a',{rating:2,issue:'adhesion',tags:['Orange'],observation:'Rand angehoben'})
 saveReview(inv,'b',{issue:'adhesion',next:'Geometrie prüfen'})
 const rows=journalRows(inv),report=comparePrints(rows,options)
 assert.equal(report.issues.length,1)
 assert.equal(report.issues[0].lost,1)
 assert.equal(report.issues[0].count,2)
 assert.equal(report.summary.unexplained,0)
 assert.equal(selectJournal(rows,{query:'rand oraNge',issue:'adhesion',device:'a'}).length,1)
 assert.equal(selectJournal(rows,{query:'Geometrie',filter:'notFinished'}).length,1)
 assert.equal(selectJournal(rows,{filter:'todo'}).length,1)
 assert.equal(selectJournal(rows,{filter:'reviewed',device:'b'}).length,0)
})
test('the previous period uses local calendar days and the same cutoff, including a DST change',()=>{
 const inv=fixture()
 inv.jobs.push(job('old',-10),job('late',-7,{start:day(-7,13)}))
 const previous=priorPeriod(options.from,options.to,now)
 assert.equal(previous.from,day(-13))
 assert.equal(previous.to,day(-7,12)+1)
 assert.equal(priorPeriod(0,options.to,now),null)
 const r=comparePrints(journalRows(inv),options)
 assert.equal(r.prior.closed,1)
 assert.equal(r.summary.closed,3)
 assert.equal(r.groups.find(g=>g.key==='a').prior.closed,1)
 assert.equal(comparePrints(journalRows(inv),{...options,from:0}).prior,null)
})
test('journal CSV preserves formula-looking text as literals, units and unknown values',()=>{
 const inv=fixture()
 inv.jobs[0].seconds=0
 saveReview(inv,'a',{observation:'=A1+A2\n"Test"',scrap:0,minutes:12.5})
 const before=structuredClone(inv),rows=journalRows(inv)
 const [head,...lines]=readCSV(journalCSV(rows))
 const a=lines.find(l=>l[2]==='a.gcode')
 assert.equal(a[head.indexOf('Beobachtung')],"'=A1+A2\n\"Test\"")
 assert.equal(a[head.indexOf('Dauer_s')],'')
 assert.equal(a[head.indexOf('Verworfen_g')],'0')
 assert.equal(a[head.indexOf('Nacharbeit_min')],'12,5')
 assert.equal(a[head.indexOf('Live_g')],'')
 const [headers,...groups]=readCSV(comparisonCSV(comparePrints(rows,options)))
 assert.equal(groups.length,2)
 assert.equal(groups[0][headers.indexOf('Dauer_s')],'1200')
 assert.equal(groups[0][headers.indexOf('Verworfen_g')],'0')
 assert.equal(groups[1][headers.indexOf('Verworfen_g')],'')
 assert.deepEqual(inv,before)
})
