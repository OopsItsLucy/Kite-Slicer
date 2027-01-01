'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {B,M,R,C,L,readCSV,product,grade,series,make,read,enter,cancel,stock,ago,now}=require('./material-book-fixtures.cjs')

test('a legacy workspace gains no inferred recipes, temperatures or seals',()=>{
 const inv=L.normalize(),before=structuredClone(inv)
 assert.equal(B.assertMaterialBook(inv),true)
 assert.deepEqual(B.bookOf(inv),{version:1,templates:[],links:[],events:[]})
 assert.deepEqual(C.careIndex(inv,now).rows,[])
 assert.deepEqual(inv,before)
 const t=B.saveTemplate(inv,{type:'Eigene Mischung',diameter:'2,85',name:'Beispiel'},null,now)
 assert.equal(t.diameter,2.85)
 for(const k of ['price','total','tare','density','threshold'])assert.equal(t[k],null)
 assert.ok(Object.values(t.rules).every(v=>v===null))
 assert.equal(t.color,'')
 assert.equal(t.profile,'')
 assert.deepEqual(stock(inv),before)
 assert.throws(()=>M.reviewSeries(inv,series(t),now),/Dichte/)
})

test('localized numbers, missing values and zeros stay distinct',()=>{
 const t=B.templateData({...product,price:'0,00',tare:'0',bedMin:'0',bedMax:'  ',checkDays:'7',maxRH:' 32,70 ',notes:'  Mehr\nText  '})
 assert.equal(t.color,'#50C6AE')
 assert.equal(t.notes,'Mehr\nText')
 assert.equal(t.price,0)
 assert.equal(t.tare,0)
 assert.equal(t.rules.bedMin,0)
 assert.equal(t.rules.bedMax,null)
 assert.equal(t.rules.maxRH,32.7)
 assert.equal(t.rules.checkDays,7)
 assert.equal(B.decimal(',5','Wert',0,1),.5)
 assert.equal(B.decimal('','Wert',0,1),null)
 for(const bad of [false,{},[],NaN,Infinity,'0x10','1e3','1,000.00','1,2.3','1 min','–','-1']){
  assert.throws(()=>B.decimal(bad,'Wert',0,2000),/Wert/)
 }
 for(const change of [{name:''},{type:''},{diameter:null},{color:'#fff'},{density:'10,1'},{maxRH:100.1},{maxRH:-1},
  {checkDays:0},{checkDays:2.5},{dryMaxC:-1},{dryMinMinutes:0},{dryMaxMinutes:2.5},
  {nozzleMin:220,nozzleMax:210},{bedMin:70,bedMax:65},{dryMinMinutes:61,dryMaxMinutes:60}]){
  assert.throws(()=>B.templateData({...product,...change}))
 }
})

test('a spool-derived template excludes all physical identifiers and private notes',()=>{
 const {rolls}=make()
 const [s]=rolls
 const data=B.fromSpool({...s,notes:'Regal hinter der Tür',opened:'2024-01-01',dried:'2025-01-01',remaining:44.4})
 assert.equal(data.type,s.type)
 assert.equal(data.brand,s.brand)
 assert.equal(data.profile,s.profile)
 for(const k of ['id','code','lot','location','remaining','bought','opened','dried','notes','created','updated'])assert.ok(!(k in data))
})

test('edits are versioned, duplicate products and stale edits are rejected, archive retains the evidence',()=>{
 const {inv,t,ids}=make()
 const before=stock(inv)
 const first=enter(inv,ids,'air',ago(25),{rh:37.5})
 assert.equal(C.careIndex(inv,now).totals.due,3)
 const next=B.saveTemplate(inv,{...t,price:'36,75',rules:{...t.rules,maxRH:40}},t,ago(1))
 assert.equal(next.revision,2)
 assert.equal(C.careIndex(inv,now).totals.due,0)
 assert.equal(first[0].maxRH,35)
 assert.equal(C.eventNotes(first[0]).length,1)
 assert.throws(()=>B.saveTemplate(inv,{...next,price:8},t,now),/inzwischen/)
 assert.throws(()=>B.saveTemplate(inv,{...next,diameter:2.85},next,now),/Durchmesser/)
 assert.throws(()=>B.saveTemplate(inv,{...next,type:'PETG'},next,now),/Materialart/)
 assert.throws(()=>B.saveTemplate(inv,{...next,brand:'  mUsTer',name:'LAGERPROBE '},null,now),/schon vorhanden/)
 const alt=B.saveTemplate(inv,{...next,article:'T2'},null,now)
 assert.notEqual(alt.id,t.id)
 const old=B.archiveTemplate(inv,next,true,now)
 assert.equal(C.gradeRows(C.careIndex(inv,now),{filter:'archive'})[0].t.id,t.id)
 assert.equal(read(inv,ids[0]).grade.id,t.id)
 assert.throws(()=>M.reviewSeries(inv,series(old),now),/Vorlage/)
 assert.throws(()=>B.archiveTemplate(inv,next,true,now),/Vorlage/)
 assert.equal(B.archiveTemplate(inv,old,false,now).revision,4)
 assert.deepEqual(stock(inv),before)
 assert.equal(B.assertMaterialBook(JSON.parse(JSON.stringify(inv))),true)
})

test('a changed manufacturer cannot silently make unrelated stock satisfy a grade',()=>{
 const {inv,t,ids}=make()
 B.saveTemplate(inv,{...t,brand:'Andere Marke'},t,now)
 const index=C.careIndex(inv,now)
 assert.equal(index.totals.unlinked,3)
 assert.equal(index.totals.count,3)
 assert.equal(index.totals.due,3)
 assert.equal(index.grades[0].totals.count,0)
 assert.equal(index.grades[0].stale,3)
 assert.equal(index.byId.get(ids[0]).reasons[0].code,'link')
 const e=enter(inv,ids[0],'air',ago(1),{rh:90})[0]
 assert.equal(e.maxRH,null)
 assert.equal(e.template,null)
})

test('bulk assignment and removal preserve every legacy spool, assignment, job, plan and booking',()=>{
 const inv=L.normalize(),t=grade(inv)
 const old={...product,diameter:1.75,density:1.24,price:19,tare:199.5,threshold:40,name:'Altrolle',notes:'Original',remaining:620}
 const rolls=Array.from({length:200},(_,i)=>L.putSpool(inv,{...old,name:'Altrolle '+i,lot:'L'+i,code:'R-'+i,remaining:i*4},null,ago(20)))
 const ids=rolls.map(v=>v.id)
 L.assign(inv,'cfs',{key:'slot1',type:'PLA',slot:1},ids[12],true,ago(15))
 const job={id:'legacy',device:'cfs',state:'finished',start:ago(10)}
 inv.jobs.push(job)
 inv.plans.push({id:'job-plan',usage:[{spool:ids[12]}]})
 L.assignUsage(inv,job,ids[12],620,'auto',ago(10))
 const before=stock(inv)
 const review=M.reviewLinks(inv,{template:t.id,key:'rolls',spools:ids})
 assert.equal(review.rows.length,200)
 assert.equal(review.different,false)
 assert.equal(review.replace,false)
 assert.equal(review.grams,+rolls.reduce((sum,v)=>sum+v.remaining,0).toFixed(6))
 assert.throws(()=>M.applyLinks(inv,review,{},now),/bestätigen/)
 assert.equal(inv.materialBook.links.length,0)
 M.applyLinks(inv,review,{actual:true},now)
 assert.deepEqual(stock(inv),before)
 assert.equal(C.careIndex(inv,now).grades[0].totals.count,199)
 assert.throws(()=>M.applyLinks(inv,review,{actual:true},now),/schon gespeichert/)
 M.applyLinks(inv,M.reviewLinks(inv,{template:null,key:'remove',spools:ids}),{actual:true},now)
 assert.equal(inv.materialBook.links.length,0)
 assert.equal(inv.materialBook.events.length,400)
 assert.deepEqual(stock(inv),before)
})

test('candidate matching excludes known incompatibilities and flags uncertain matches separately',()=>{
 const {inv,t,rolls,ids}=make()
 const s=rolls[0]
 for(const [edit,issue] of [[{type:'PETG'},'Materialart'],[{brand:'X'},'Hersteller'],[{diameter:2.85},'Durchmesser']]){
  assert.match(M.matchTemplate(t,{...s,...edit}).problem,new RegExp(issue))
 }
 assert.equal(M.matchTemplate(t,{...s,brand:' mUsTeR ',type:' pla '}).problem,'')
 assert.equal(M.matchTemplate(t,{...s,brand:'',density:1.1}).warnings.length,2)
 const other=grade(inv,{article:'T3',brand:'',density:1.3})
 const list=M.candidates(inv,other)
 assert.ok(list.every(v=>v.prior.id===t.id&&!v.current))
 const v=M.reviewLinks(inv,{key:'new',template:other.id,spools:ids})
 assert.equal(v.replace,true)
 assert.equal(v.different,true)
 const prev=structuredClone(inv)
 assert.throws(()=>M.applyLinks(inv,v,{actual:true},now),/Dichte/)
 assert.throws(()=>M.applyLinks(inv,v,{actual:true,different:true},now),/Wechsel/)
 assert.deepEqual(inv,prev)
 M.applyLinks(inv,v,{actual:true,different:true,replace:true},now)
 assert.deepEqual(stock(inv),stock(prev))
 assert.equal(C.careIndex(inv,now).groups.get(other.id).length,3)
 assert.equal(C.careIndex(inv,now).groups.get(t.id).length,0)
})

test('review signatures prevent outdated batches and partial reassignments',()=>{
 const {inv,ids}=make(),another=grade(inv,{article:'T2'})
 const input={template:another.id,key:'again',spools:ids}
 for(const spools of [[],[ids[0],ids[0]],[ids[0],'missing']])assert.throws(()=>M.reviewLinks(inv,{...input,spools}))
 const approve={actual:true,replace:true}
 const review=M.reviewLinks(inv,input)
 L.adjust(inv,ids[1],-2,'use',{grams:2},ago(1))
 const before=structuredClone(inv)
 assert.throws(()=>M.applyLinks(inv,review,approve,now),/inzwischen/)
 assert.deepEqual(inv,before)
 const revised=M.reviewLinks(inv,input)
 B.saveTemplate(inv,{...another,price:25},another,now)
 assert.throws(()=>M.applyLinks(inv,revised,approve,now),/inzwischen/)
 inv.spools[1].archived=true
 assert.throws(()=>M.reviewLinks(inv,input),/archiviert/)
 assert.equal(M.candidates(inv,another).length,2)
})

test('a series requires explicit stock confirmation and generates exactly one opening entry per physical roll',()=>{
 const inv=L.normalize(),t=grade(inv)
 const v=M.reviewSeries(inv,series(t,{packaging:'sealed'}),now)
 assert.equal(v.rows.length,3)
 assert.equal(v.grams,3000)
 assert.equal(v.cost,74.97)
 assert.deepEqual(v.rows.map(x=>x.code),['TEST-12','TEST-13','TEST-14'])
 assert.equal(v.rows[0].name,'Lagune · 12')
 assert.equal(inv.spools.length,0)
 assert.throws(()=>M.createSeries(inv,v,1,now),/bestätigen/)
 const s=M.createSeries(inv,v,true,now)
 assert.equal(new Set(s.map(v=>v.id)).size,3)
 assert.equal(inv.entries.length,3)
 assert.ok(inv.entries.every(e=>e.method==='initial'&&e.balance===1000))
 assert.equal(inv.materialBook.links.length,3)
 assert.equal(inv.materialBook.events.length,6)
 assert.equal(C.careIndex(inv,now).totals.sealed,3)
 assert.throws(()=>M.createSeries(inv,v,true,now),/schon gespeichert/)
 assert.equal(inv.entries.length,3)
 const next=series(t,{packaging:'open',count:1,code:'R-78',name:'Teilspule',opened:B.localDay(ago(4)),price:'19,50',remaining:'765,1',location:'Regal B'})
 const [partial]=M.createSeries(inv,M.reviewSeries(inv,next,now),true,now)
 assert.equal(partial.price,19.5)
 assert.equal(partial.remaining,765.1)
 assert.equal(partial.opened,B.localDay(ago(4)))
 assert.equal(partial.location,'Regal B')
 assert.equal(partial.profile,t.profile)
 assert.equal(partial.code,'R-78')
 assert.equal(read(inv,partial.id).state,'open')
 assert.equal(t.price,24.99)
})

test('invalid count, date, code conflict or stale template never leave a partial series',()=>{
 const inv=L.normalize(),t=grade(inv)
 for(const edit of [{count:0},{count:1.2},{count:101},{first:999999},{name:''},{name:'X'.repeat(89)},
  {packaging:'sealed',remaining:930},{packaging:'open'},{packaging:'other'},{bought:'2026-02-31'},{bought:'2026-04-01'},
  {packaging:'open',opened:'2024-01-01'},{packaging:'open',opened:'2026-04-01'},{code:'Y'.repeat(100)},
  {color:'violet'},{remaining:''},{price:''},{density:''},{total:0}])assert.throws(()=>M.reviewSeries(inv,series(t,edit),now))
 const a=M.reviewSeries(inv,series(t),now)
 const b=M.reviewSeries(inv,series(t,{code:'TEST-14',count:1}),now)
 M.createSeries(inv,b,true,now)
 const before=structuredClone(inv)
 assert.throws(()=>M.createSeries(inv,a,true,now),/vergeben/)
 assert.deepEqual(inv,before)
 const c=M.reviewSeries(inv,series(t,{code:'FRESH'}),now)
 B.saveTemplate(inv,{...t,price:22},t,now)
 assert.throws(()=>M.createSeries(inv,c,true,now),/inzwischen/)
 assert.deepEqual(stock(inv),stock(before))
})

test('backup validation rejects malformed relationships, bad grouped observations, unsafe dates and invalid limits',()=>{
 const {inv,ids}=make({}, {packaging:'sealed'})
 enter(inv,ids,'open',ago(25))
 enter(inv,ids,'air',ago(24),{rh:32,ambient:20})
 enter(inv,ids,'dry',ago(23),{minutes:106,temperature:43})
 enter(inv,ids,'move',ago(22),{destination:'Trockenbox'})
 const check=enter(inv,ids,'check',ago(21),{outcome:'ok'})
 cancel(inv,check[1])
 const good=JSON.parse(JSON.stringify(inv))
 assert.equal(B.assertMaterialBook(good),true)
 for(const corrupt of [
  b=>b.version++,b=>b.links=null,b=>b.templates.push(b.templates[0]),b=>b.templates[0].rules.maxRH='35',
  b=>b.templates[0].rules.dryMinMinutes=340,b=>b.templates[0].brand={},
  b=>b.links.push(b.links[0]),b=>b.links[0].spool='lost',b=>b.links[0].revision=999,b=>b.links[0].template='other',
  b=>b.events[0].kind=['link'],b=>b.events[0].spool='lost',b=>b.events[0].revision=-1,b=>b.events[0].at=1,
  b=>b.events[0].day='2026-12-01',b=>b.events[0].day='2025-02-29',b=>b.events[0].source=null,
  b=>b.events.splice(1,1),b=>b.events.push({...b.events[1],id:'another'}),b=>b.events.push(b.events[0]),
  (b,event)=>event('air').rh=31,(b,event)=>event('air').ambient='20',(b,event)=>event('air').location='Falscher Ort',
  (b,event)=>event('dry').baseline='Test',(b,event)=>event('dry').change.before='foo',(b,event)=>event('dry').minutes=-4,
  (b,event)=>event('dry').dryMinMinutes=800,(b,event)=>event('move').change.before='Anderer Ort',
  (b,event)=>event('move').change.field='remaining',(b,event)=>event('open').change.after='2020-03-03',
  (b,event)=>event('check').outcome='yes',b=>b.events.find(e=>e.cancel).cancel.note=''
 ]){
  const copy=structuredClone(good),book=copy.materialBook
  corrupt(book,k=>book.events.find(e=>e.kind===k))
  assert.throws(()=>B.assertMaterialBook(copy),undefined,corrupt.toString())
 }
 assert.equal(B.assertMaterialBook(inv),true)
})

test('profile comparison reads only explicitly linked project slots and treats missing numbers separately',()=>{
 const {inv,ids}=make({nozzleMin:190,nozzleMax:208,bedMin:35,bedMax:57})
 const r=read(inv,ids[0])
 const card={slot:3,spool:ids[0],material:'PLA',nozzle:.4,firstTemp:208,temp:210,firstPlate:35,plate:null}
 const tools=[{card:{...card,slot:1,spool:ids[1]}},{card,issue:'Eigener Warnhinweis',spoolIssue:''}]
 const before=structuredClone(tools)
 const [result]=R.profileCheck(r,tools)
 assert.equal(result.slot,3)
 assert.equal(result.nozzle,.4)
 assert.deepEqual(result.lines.map(v=>[v.known,v.outside]),[[true,false],[true,true],[true,false],[false,false]])
 assert.deepEqual(result.alerts,['Eigener Warnhinweis'])
 assert.deepEqual(R.profileCheck({...r,grade:null},tools),[])
 assert.deepEqual(R.profileCheck(read(inv,ids[2]),tools),[])
 assert.deepEqual(tools,before)
})

test('CSV exposes values, fixed categories and per-file ordinals only',()=>{
 const secret='geheim-772'
 const {inv,ids}=make({brand:secret,name:secret,article:secret,profile:secret,type:'='+secret,source:secret,notes:secret},
  {name:secret,code:secret,location:secret,lot:secret})
 const samples=enter(inv,ids,'air',ago(5),{rh:46.5,ambient:-1,source:secret,note:secret})
 cancel(inv,samples[1],secret)
 const e=enter(inv,ids[2],'dry',ago(4),{temperature:42.5,minutes:120,source:secret,note:secret})[0]
 // A restored record may carry additional data. Never print unrelated fields.
 inv.materialBook.events.find(v=>v.id===e.id).rh=secret
 const index=C.careIndex(inv,now)
 const files=[R.gradeCSV(index.grades),R.careCSV(index.rows),R.careLogCSV(index.events)]
 for(const csv of files){
  assert.ok(csv.startsWith('\uFEFF'))
  for(const key of [secret,...ids,...inv.materialBook.events.map(e=>e.group),inv.materialBook.templates[0].id])assert.ok(!csv.includes(key))
  const rows=readCSV(csv)
  assert.ok(rows.every(r=>r.length===rows[0].length))
 }
 assert.match(files[0],/Andere/)
 assert.match(files[1],/Luftgrenze überschritten/)
 assert.match(files[2],/46,5/)
 assert.match(files[2],/42,5/)
 assert.match(files[2],/Zyklus min/)
 const rows=readCSV(files[2]).slice(1).filter(row=>row[5]==='Luft gemessen')
 assert.equal(new Set(rows.map(r=>r[0])).size,1)
 assert.equal(new Set(rows.map(r=>r[1])).size,3)
 assert.equal(rows.filter(r=>r.at(-1)).length,1)
})
