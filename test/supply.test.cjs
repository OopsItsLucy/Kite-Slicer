'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {normalize,adjust,reverse,putSpool,assignUsage,assign}=require('../core/ledger.mjs')
const {recordTransfer,attachReceipt}=require('../core/transfers.mjs')
const {readCSV}=require('../core/table.mjs')
const {massFromLength}=require('../core/cost.mjs')
const {variant}=require('../core/supply-orders.mjs')
const {supplyReport,stockGoal,supplyPrefs,shoppingCSV,allocationCSV}=require('../core/supply.mjs')
process.env.TZ='Europe/Berlin'
const now=new Date(2026,2,31,10).getTime()
const days=(n,h=0)=>new Date(2026,2,31+n,h).getTime()
const base={name:'Nacht',type:'PLA',brand:'Test',color:'#323331',diameter:1.75,density:1.24,price:22,threshold:100,tare:199.5,remaining:430,total:750,lot:'AC',location:'Regal A'}
const printer={id:'k1',name:'K1',profile:'unit',hardware:'4'}
const fixture=(...sizes)=>{
 const inv=normalize()
 for(const s of sizes)putSpool(inv,{...base,...(typeof s==='number'?{remaining:s}:s)},null,days(-70))
 return inv
}
const tool={type:'PLA',material:'PLA matt',color:base.color}
function order(id,amount,extra={}){
 const grams=Array.isArray(amount)?amount:[amount]
 return {id,name:'Druck '+id,profile:'unit',process:'Standard',tools:grams.map(()=>({...tool})),
  stats:{grams,diameter:grams.map(()=>1.75),density:grams.map(()=>1.24),seconds:1800},...extra}
}
const report=(inv,queue=[],options={})=>supplyReport(inv,{now,queue,...options})
function live(inv,item,printerId=printer.id){
 const d={...printer,id:printerId}
 const p=recordTransfer(inv,d,item.name+'.gcode',item,{now:now-60000})
 const j={id:'job-'+item.id,device:d.id,profile:d.profile,file:p.filename,state:'printing',seconds:10,start:now-11000,mm:0}
 inv.jobs.push(j)
 assert.equal(attachReceipt(inv,j,now),p)
 return {j,p}
}
function near(actual,expected){assert.ok(Math.abs(actual-expected)<1e-4,actual+' ≠ '+expected)}

test('stock key requires exact colour, material variant and feed diameter',()=>{
 const inv=fixture(90,{type:'pla',color:'#323331',remaining:50},{diameter:2.85},{type:'PLA+'},{color:'#323332'})
 inv.spools.at(-1).archived=true
 const r=report(inv,[order('a',180)])
 assert.equal(r.groups.length,3)
 assert.equal(r.groups[0].balance,140)
 assert.equal(r.short,40)
 assert.equal(r.groups[0].key,variant(base).key)
 assert.equal(variant({...base,color:'blue'}),null)
 assert.equal(variant({...base,diameter:undefined}),null)
})
test('unmeasured stock and unknown material never become inferred available grams',()=>{
 const inv=fixture(900)
 const a=order('x',10)
 delete a.tools[0].type
 const b=order('y',20)
 delete b.stats.diameter
 const c=order('z',0)
 c.stats.total=50
 const out=report(inv,[a,b,c])
 assert.equal(out.incomplete,3)
 assert.equal(out.unknown,80)
 assert.equal(out.required,0)
 assert.equal(out.shopping.length,0)
 assert.equal(out.groups[0].balance,900)
})
test('active + queue + additional plates are explicit, not duplicate transfers',()=>{
 const inv=fixture(300)
 const a=order('a',100),b=order('b',60),c=order('c',200,{planned:days(25)})
 a.sent={device:'k1'}
 const {j,p}=live(inv,a)
 const preview=order('pv',60)
 const before=structuredClone({inv,a,b,c,preview})
 const r=report(inv,[a,b,c],{previews:[preview]})
 assert.equal(r.sent,1)
 assert.equal(r.later,1)
 assert.equal(r.required,160)
 assert.equal(r.orders.length,2)
 assert.equal(r.jobs.filter(j=>j.source==='receipt').length,0)
 assert.equal(r.jobs.find(j=>j.source==='preview').duplicate,true)
 assert.equal(r.jobs.find(j=>j.key==='queue|c').enabled,false)
 assert.deepEqual({inv,a,b,c,preview},before)
 j.state='finished'
 assert.equal(report(inv,[a,b,c]).required,60)
 inv.jobs=[]
 const pending=report(inv,[a,b,c])
 assert.equal(pending.required,60)
 assert.equal(pending.jobs.find(j=>j.source==='receipt').key,'receipt|'+p.id)
 assert.equal(report(inv,[a,b,c],{included:new Set(['receipt|'+p.id])}).required,160)
})
test('queue copies are intentional and live simulations expire on re-slicing or queueing',()=>{
 const inv=fixture(300),preview=order('pv',60),previews=[preview]
 const choice=report(inv,[],{previews}).jobs[0].choice
 const included=new Set([choice])
 assert.equal(report(inv,[],{previews,included}).required,60)
 assert.equal(report(inv,[order('q',60)],{previews,included}).required,60)
 assert.equal(report(inv,[order('q',60),order('r',60)],{previews,included}).required,120)
 assert.equal(report(inv,[],{previews:[order('pv',70)],included}).required,0)
 assert.equal(report(inv,[order('q',60)],{config:{undated:false}}).required,0)
 assert.equal(report(inv,[order('q',60)],{excluded:new Set(['queue|q'])}).required,0)
})
test('a live receipt is reduced only by bookings against its own measured slots',()=>{
 const inv=fixture(300,{color:'#F0DE10',remaining:900})
 const a=order('a',[100,80])
 a.tools[0].spool=inv.spools[0].id
 a.tools[1]={...tool,color:'#F0DE10',spool:inv.spools[1].id}
 const {j,p}=live(inv,a)
 const e=assignUsage(inv,j,inv.spools[1].id,p.usage[1].mm/4,'auto',now-2000)
 j.mm=e.mm+500
 const r=report(inv)
 near(r.required,160)
 assert.equal(r.orders[0].lines[0].left,100)
 near(r.orders[0].lines[1].left,60)
 near(r.orders[0].lines[1].booked,20)
 assert.equal(r.history.today,e.grams)
 j.state='paused'
 near(report(inv).required,160)
 reverse(inv,e,now)
 assert.equal(report(inv).required,180)
 p.filename='anders.gcode'
 assert.equal(report(inv).required,0)
 assert.equal(report(inv).incomplete,1)
})
test('ambiguous CFS meter readings leave an unresolved order without a second debit',()=>{
 const inv=fixture(400,{type:'PETG'})
 const {j}=live(inv,order('a',[100,80]))
 assignUsage(inv,j,inv.spools[1].id,1000,'auto',now)
 const r=report(inv)
 assert.equal(r.required,0)
 assert.equal(r.incomplete,1)
 assert.match(r.orders[0].warnings.join(' '),/nicht sicher/)
})
test('an active printer with an unknown amount holds its linked rolls back from suggestions',()=>{
 const inv=fixture(40,70)
 assign(inv,printer.id,{slot:1,key:'a'},inv.spools[0].id)
 const devices=[{...printer,status:{active:true,online:true,file:'aktiv.gcode'}}]
 const r=report(inv,[order('x',35)],{devices})
 assert.equal(r.incomplete,1)
 assert.equal(r.groups[0].held,40)
 assert.equal(r.groups[0].lines[0].pieces[0].spool.id,inv.spools[1].id)
 assert.equal(r.groups[0].balance,110)
})
test('uses the smallest matching spool, preserving explicit compatible picks and tracking residuals',()=>{
 const inv=fixture(600,150,56)
 const [big,middle,small]=inv.spools
 const fixed=order('fixed',10)
 fixed.tools[0].spool=big.id
 const r=report(inv,[order('first',50),order('second',70),fixed])
 assert.equal(r.orders[0].lines[0].pieces[0].spool.id,small.id)
 assert.equal(r.orders[1].lines[0].pieces[0].spool.id,middle.id)
 assert.equal(r.orders[2].lines[0].pieces[0].spool.id,big.id)
 assert.equal(r.groups[0].after,676)
 assert.equal(inv.spools[0].remaining,600)
})
test('a single insufficient roll prompts an alternative, split stock prompts a roll change',()=>{
 const inv=fixture(60,40),job=order('a',55)
 job.tools[0].spool=inv.spools[1].id
 const alt=report(inv,[job]).orders[0].lines[0]
 assert.equal(alt.alternative,true)
 assert.equal(alt.pieces.length,1)
 const split=report(inv,[order('b',95)])
 assert.equal(split.groups[0].swaps,1)
 assert.equal(split.shopping.length,0)
 assert.deepEqual(split.orders[0].lines[0].pieces.map(p=>p.grams),[60,35])
})
test('one physical spool cannot fill two slots of a print or overlapping print jobs',()=>{
 const inv=fixture(120)
 assert.equal(report(inv,[order('x',[50,30])]).groups[0].unplaced,30)
 const a=order('a',50,{planned:days(1,10)})
 const b=order('b',30,{planned:days(1,10)+10000})
 const conflict=report(inv,[a,b])
 assert.equal(conflict.groups[0].unplaced,30)
 assert.equal(conflict.missing,0)
 b.planned=a.planned+1800*1000
 assert.equal(report(inv,[a,b]).groups[0].unplaced,0)
 live(inv,order('c',25))
 live(inv,order('d',10),'other')
 assert.equal(report(inv).groups[0].unplaced,10)
})
test('mm, grams, diameter, density and print buffer remain independent units',()=>{
 const inv=fixture({density:1.5,remaining:10})
 const a=order('a',0)
 a.stats.lengths=[5000]
 const r=report(inv,[a],{reserve:20})
 const line=r.orders[0].lines[0]
 near(line.left,massFromLength(5000,1.75,1.24))
 assert.equal(line.densityChanged,true)
 const b=order('b',12.4)
 inv.spools[0].remaining=100
 const s=report(inv,[b],{reserve:20})
 near(s.required,18)
 near(s.nominal,12.4)
 assert.equal(s.groups[0].after,82)
 assert.equal(report(inv,[b],{reserve:20,config:{buffer:0}}).required,15)
})
test('history uses calendar days, excludes corrections, voids, future entries and today',()=>{
 const inv=fixture(500),s=inv.spools[0]
 for(let i=1;i<=7;i++)adjust(inv,s.id,-10,'use',{price:18},days(-i,16))
 adjust(inv,s.id,-5,'weight',{},days(-2,17))
 adjust(inv,s.id,-5,'correction',{},days(-2,18))
 const counted=adjust(inv,s.id,-18,'use',{},days(-1,15))
 reverse(inv,counted,days(-1,16))
 adjust(inv,s.id,-12,'use',{},days(0,9))
 const future={spool:s.id,method:'use',delta:-100,at:days(0,15)}
 inv.entries.push(future)
 const r=report(inv,[],{config:{history:7,horizon:7}}),h=r.history
 assert.equal(h.grams,70)
 near(h.cost,1.26)
 assert.equal(h.rate,10)
 assert.equal(h.today,12)
 assert.equal(r.extra,58)
 assert.equal(h.days,7)
 assert.deepEqual(h.daily.map(d=>d.at),[-7,-6,-5,-4,-3,-2,-1].map(n=>days(n)))
 assert.equal(r.end,days(7))
})
test('demand is the greater cumulative amount, never history plus schedule',()=>{
 const inv=fixture(300)
 for(const i of [1,2,3,4,5,6,7])adjust(inv,inv.spools[0].id,-10,'use',{},days(-i,13))
 const config={history:7,horizon:7}
 const a=order('a',50,{planned:days(4,8)})
 const out=report(inv,[a],{config})
 assert.equal(out.extra,20)
 assert.equal(out.groups[0].demand,70)
 assert.deepEqual(out.groups[0].days.map(r=>r.demand),[10,20,30,40,50,60,70])
 assert.equal(report(inv,[order('b',90)],{config}).extra,0)
 assert.equal(report(inv,[a],{config:{...config,project:false}}).extra,0)
})
test('a short sample or only one usage day cannot invent a daily projection',()=>{
 const inv=fixture(500)
 const s=inv.spools[0]
 adjust(inv,s.id,-50,'use',{},days(-1,17))
 assert.equal(report(inv).groups[0].history.rate,null)
 adjust(inv,s.id,-50,'use',{},days(-2,17))
 s.created=days(-7,9)
 assert.equal(report(inv).history.days,6)
 assert.equal(report(inv).history.rate,null)
 s.created=days(-7)
 near(report(inv).history.rate,100/7)
})
test('historical usage of archived variants is included only in history',()=>{
 const inv=fixture(500)
 const s=inv.spools[0]
 const use=adjust(inv,s.id,-50,'use',{},days(-1,17))
 adjust(inv,s.id,-20,'plan',{grams:20,cost:.1},days(-1,15))
 s.archived=true
 const r=report(inv)
 assert.equal(r.history.grams,70)
 assert.equal(r.history.repriced,50)
 assert.equal(r.history.estimated,20)
 near(r.history.cost,1.2)
 assert.equal(r.groups.length,0)
 assert.equal(r.packs,0)
 assert.equal(use.delta,-50)
})
test('targets, delivery window, price overrides and pack rounding feed safe CSV exports',()=>{
 const inv=fixture(100)
 const goal=stockGoal({...base,minimum:50,pack:200,price:20,days:2,note:'=SUM(A1:A5)'})
 inv.supply={horizon:7,goals:[goal]}
 const a=order('a',255,{planned:days(5,16)})
 const r=report(inv,[a]),g=r.groups[0]
 assert.equal(r.missing,205)
 assert.equal(r.short,155)
 assert.equal(r.packs,2)
 assert.equal(r.cost,8)
 assert.equal(g.cross,days(5))
 assert.equal(g.orderBy,days(3))
 assert.equal(g.after,-155)
 const [head,row]=readCSV(shoppingCSV(r))
 assert.equal(row[head.indexOf('Kosten_EUR')],'8')
 assert.equal(row[head.indexOf('Bestellen_bis')],'2026-04-03')
 assert.equal(row.at(-1),"'=SUM(A1:A5)")
 const [labels,...lines]=readCSV(allocationCSV(r))
 assert.equal(lines.length,2)
 assert.equal(lines[1][labels.indexOf('Nicht_zugeteilt_g')],'155')
 assert.equal(lines[0][labels.indexOf('Ort')],'Regal A')
})
test('a goal may exist without a current spool and an unknown price is not free',()=>{
 const inv=fixture()
 inv.supply={goals:[{...base,minimum:100,pack:500,price:null}]}
 const r=report(inv)
 assert.equal(r.unpriced,1)
 assert.equal(r.shopping[0].cost,null)
 inv.supply.goals[0].price=0
 assert.equal(report(inv).unpriced,0)
 assert.equal(report(inv).shopping[0].cost,0)
})
test('malformed preferences recover, invalid targets are rejected and duplicates collapse',()=>{
 assert.equal(supplyPrefs(null,5).reserve,5)
 assert.equal(supplyPrefs({buffer:-1,horizon:0,history:0}).horizon,14)
 const goal={...base,minimum:500,pack:1000}
 for(const v of [{minimum:-1},{type:''},{color:'#ABC'},{days:4.5},{price:-1},{pack:0}])assert.throws(()=>stockGoal({...goal,...v}))
 const c=supplyPrefs({goals:[goal,{},null,{...goal,minimum:300}]})
 assert.equal(c.goals.length,1)
 assert.equal(c.goals[0].minimum,300)
})

test('old entries without an immutable material snapshot stay unclassified in daily totals',()=>{
 const inv=fixture(500),s=inv.spools[0]
 for(let i=1;i<=5;i++)inv.entries.push({id:'old-'+i,spool:s.id,job:'job',method:'auto',
  mm:1000,diameter:1.75,price:20,cost:.1,grams:5,delta:-5,at:days(-i,10)})
 const r=report(inv)
 assert.equal(r.history.legacy,25)
 assert.equal(r.history.grams,25)
 assert.equal(r.groups[0].history.grams,0)
 assert.equal(r.groups[0].history.rate,null)
 assert.equal(r.extra,0)
 const next=assignUsage(inv,{id:'job'},s.id,100,'auto',days(-1,11))
 assert.equal(next.color,base.color)
 assert.equal(next.type,'PLA')
 assert.equal(inv.entries.filter(e=>e.method==='auto').length,6)
})
test('actual colour edits and local midnight start new metered entries',()=>{
 const inv=fixture(500),s=inv.spools[0],job={id:'j'}
 const a=assignUsage(inv,job,s.id,500,'auto',days(-2,10))
 const merged=assignUsage(inv,job,s.id,500,'auto',days(-2,11))
 assert.equal(a.id,merged.id)
 const b=assignUsage(inv,job,s.id,200,'auto',days(-1,9))
 assert.notEqual(a.id,b.id)
 putSpool(inv,{color:'#F0DE10'},s.id,days(-1,10))
 const c=assignUsage(inv,job,s.id,800,'auto',days(-1,11))
 assert.notEqual(b.id,c.id)
 assert.equal(b.color,base.color)
 assert.equal(c.color,'#F0DE10')
 const r=report(inv)
 near(r.history.grams,a.grams+b.grams+c.grams)
 near(r.groups[0].history.grams,c.grams)
 assert.equal(r.history.legacy,0)
})

test('a fresh slice invalidates simulations even for identical print values',()=>{
 const inv=fixture(500),pv=order('plate',42,{when:now-5000})
 const selection=report(inv,[],{previews:[pv]}).jobs[0].choice
 const included=new Set([selection])
 assert.equal(report(inv,[],{previews:[pv],included}).required,42)
 assert.equal(report(inv,[],{previews:[{...pv,when:now}],included}).required,0)
})
test('a repeated assignment shows the final free balance for that spool on every job',()=>{
 const inv=fixture(100)
 const r=report(inv,[order('a',20),order('b',40),order('c',10)])
 assert.deepEqual(r.orders.map(j=>j.lines[0].pieces[0].left),[30,30,30])
 assert.equal(r.groups[0].stock[0].left,30)
})
test('legacy corrections, repeated entry IDs, missing prices and inferred consumption remain distinct',()=>{
 const inv=fixture()
 const active={id:'legacy',spool:'absent',method:'manual',job:'old',at:days(-1,15),grams:9,delta:-9}
 inv.jobs.push({id:'old',state:'finished',estimatedMM:true})
 inv.entries.push(active,{...active},{...active,id:'other',grams:5},
  {id:'storno',method:'reversal',spool:'absent',reverts:'other',at:days(-1,16),delta:5})
 const h=report(inv).history
 assert.equal(h.grams,9)
 assert.equal(h.estimated,9)
 assert.equal(h.unpriced,9)
 assert.equal(h.repriced,0)
 assert.equal(h.daily.at(-1).unpriced,9)
 assert.equal(h.days,0)
})
test('only unique verified receipts lower the active demand',()=>{
 const inv=fixture(400)
 const {j,p}=live(inv,order('w',100))
 const entry=assignUsage(inv,j,inv.spools[0].id,p.usage[0].mm/5,'auto',now-2000)
 inv.entries.push({...entry})
 near(report(inv).required,80)
 inv.plans.push({...p})
 assert.equal(report(inv).incomplete,1)
 assert.equal(report(inv).required,0)
 inv.plans.pop()
 delete j.profile
 assert.equal(report(inv).incomplete,1)
})
