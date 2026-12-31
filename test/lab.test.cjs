'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {labContext,labDefaults,planLab,replayLab,labMatrix,labMatrixAt}=require('../core/lab-plan.mjs')
const {labGeometry}=require('../core/lab-geometry.mjs')
const {labProbe,verifySeries,checkRepeat}=require('../core/lab-proof.mjs')
const {labControl,verifyControl}=require('../core/lab-control.mjs')
const {createLabRecord,isLabRecord,labReview,labDecision,inspectLab,labCSV,labResultHint,matchesLabSpool,matchesLabMaterial,currentLabResult,labUsage}=require('../core/lab-log.mjs')
const {labSheetSVG}=require('../core/lab-sheet.mjs')
const {STRIDE,attr}=require('../core/motion.mjs')
const {readCSV}=require('../core/table.mjs')
const {validate}=require('../core/options.mjs')

const bed={W:220,D:220,H:230}
const colors=['#383838','#DDC7B4','#934412','#A377BD']
function fixture(engine='cp',n=2){
 const m={name:'Farbprofil PLA',type:'PLA',density:1.24,diameter:1.75,flow:.95,volumetric:20,temp:220,initial:225,
  low:190,high:230,fanMin:60,fanMax:100,bedTemps:{plate:[50,55]}}
 const meta={...bed,v:'Test',machine:'Studio',id:'Test/Studio 0.4',engine,system:'CFS',nozzle:.4,nozzles:[.4],cap:4,
  minLayer:.08,maxLayer:.3,machineData:{start:'NEVER SAVE'},materials:[m],processes:[{name:'Normal',layer_height:'.2',
   initial_layer_print_height:'.2',print_flow_ratio:'1',bridge_flow:'.9',flush_multiplier:'1'}]}
 const spools=colors.slice(0,n).map((color,i)=>({id:'s'+i,name:'Spule '+i,lot:'L'+i,type:'PLA',color,diameter:1.75,remaining:850}))
 const tools=spools.map(s=>({color:s.color,material:m.name,overrides:{},spool:s.id}))
 const setup={id:meta.id,process:'Normal',bed:'plate',machine:{},tools,settings:{},matrix:n===2?[0,500,700,0]:null}
 return {meta,setup,printer:meta.machine,spools}
}
function recipe(kind='flow',f=fixture(),overrides={}){
 const ctx=labContext(f)
 return planLab(ctx,{...labDefaults(ctx,kind,1),...overrides})
}
function firstPoints(a){
 const xs=[],ys=[],zs=[]
 for(let i=0;i<a.length;i+=3){xs.push(a[i]);ys.push(a[i+1]);zs.push(a[i+2])}
 return {x:(Math.min(...xs)+Math.max(...xs))/2,y:(Math.min(...ys)+Math.max(...ys))/2,low:Math.min(...zs),z:Math.max(...zs)}
}
function closed(points){
 const edges=new Map()
 for(let k=0;k<points.length;k+=9){
  const tri=[0,3,6].map(i=>points.slice(k+i,k+i+3).join(','))
  assert.equal(new Set(tri).size,3)
  for(const [a,b] of [[0,1],[1,2],[2,0]]){
   const key=[tri[a],tri[b]].sort().join(' ')
   const dir=tri[a]<tri[b]?1:-1
   const e=edges.get(key)||[0,0]
   edges.set(key,[e[0]+1,e[1]+dir])
  }
 }
 for(const e of edges.values())assert.deepEqual(e,[2,0])
}
function plainStats(){
 return {firstPrint:true,badArcs:0,roleLengths:Array(21).fill(0),events:[],used:[0],layerCount:7,
  seconds:122,total:1.48,diameter:[1.75,1.75],materialMM:[Array(21).fill(0),Array(21).fill(0)]}
}
function packet(p,transform=v=>v){
 const models=labGeometry(p,bed).parts
 const chunks=models.map((m,i)=>{
  const box=firstPoints(m.points),segments=12
  const lines=new Float32Array(segments*STRIDE)
  for(let j=0;j<segments;j++){
   const k=j*STRIDE,y=box.y+(j-6)*.43
   const v=transform(p.rows[i].setting,i,j)
   const z=p.kind==='flow'?box.z:5.2
   lines.set([box.x-10,y,z,box.x+10,y,z,p.kind==='flow'?6:8,0,50,50*.068*v,.42,.2,90,220],k)
  }
  return lines
 })
 return {models,chunks,stats:plainStats()}
}
function purgePacket(p,index,signal='tower'){
 const models=labGeometry(p,bed,index).parts,s=plainStats()
 s.used=[p.slot-1,p.target-1];s.events=[{type:'tool',from:p.slot-1,tool:p.target-1,layer:6}]
 s.materialMM[p.slot-1][1]=100;s.materialMM[p.target-1][6]=60
 s.materialMM[p.target-1][13]=signal==='tower'?70+index*20:70
 s.flush=signal==='flush'?35+index*4:0
 s.total=2+index*.5
 return {models,stats:s}
}
function pages(p,signal){
 return p.kind==='purge'?p.rows.map((v,i)=>labProbe(p,purgePacket(p,i,signal),i)):[labProbe(p,packet(p))]
}
function review(p,selected,extra={}){
 return labReview(p,{observations:p.rows.map(r=>({state:r.n===selected?'ok':'',measure:null})),selected,...extra},1234000)
}
function filled(p,selected=1){
 const r=createLabRecord(p,pages(p),'study',123)
 r.review=review(p,selected)
 return r
}

test('Plan uses relative material flow, preserves the surface factor and creates no side effects',()=>{
 const f=fixture()
 f.setup.settings={print_flow_ratio:'1.04',top_solid_infill_flow_ratio:'1.03',ironing_type:'top',enable_support:'1'}
 f.setup.tools[0].overrides={flow:.91,volumetric:12,firstTemp:224,firstPlate:54}
 const before=structuredClone(f)
 const p=recipe('flow',f)
 assert.equal(p.base,.91)
 assert.deepEqual(p.rows.map(x=>x.value),[.8736,.8918,.91,.9282,.9464])
 assert.deepEqual(p.rows.map(x=>x.setting),[.9984,1.0192,1.04,1.0608,1.0816])
 assert.equal(p.settings.print_flow_ratio,'1')
 assert.equal(p.settings.top_solid_infill_flow_ratio,'1.03')
 assert.equal(p.settings.ironing_type,'no ironing')
 assert.equal(p.settings.enable_support,'0')
 assert.equal(p.from.firstTemp,224)
 assert.equal(p.from.firstPlate,54)
 assert.equal(p.from.volumetric,12)
 assert.equal(p.from.lot,'L0')
 assert.doesNotMatch(JSON.stringify(p),/NEVER SAVE|remaining|machineData/)
 assert.deepEqual(f,before)
})

test('All native settings and object modifiers use the standard validation path on both engines',()=>{
 for(const engine of ['cp','orca'])for(const kind of ['flow','bridge','purge']){
  const f=fixture(engine)
  const p=recipe(kind,f)
  assert.deepEqual(validate(p.settings,f.meta,2),p.settings)
  const r=labGeometry(p,bed)
  for(const m of r.parts)assert.deepEqual(validate(m.settings,f.meta,2,'object'),m.settings||{})
  assert.equal(r.events.length,0)
 }
})

test('Closed numbered specimens fit the bed, do not overlap and preserve the raised witness',()=>{
 for(const kind of ['flow','bridge','purge']){
  const p=recipe(kind,fixture(),{count:kind==='flow'?7:5,span:36})
  const g=labGeometry(p,bed)
  const boxes=g.parts.map(m=>firstPoints(m.points))
  assert.equal(g.parts.length,kind==='purge'?2:p.count)
  for(const m of g.parts){
   assert.ok(m.points.every(Number.isFinite))
   closed(m.points)
  }
  if(kind==='purge'){
   assert.deepEqual(g.parts.map(m=>m.slot),[1,2])
   assert.equal(g.parts[0].group,g.parts[1].group)
   assert.ok(Math.abs(boxes[1].low-boxes[0].z)<.0001)
   assert.ok(Math.abs(boxes[1].z-boxes[1].low-.8)<.0001)
   assert.deepEqual(labGeometry(p,bed,2).parts,g.parts)
  }else{
   assert.equal(boxes.length,new Set(boxes.map(b=>b.x+'x'+b.y)).size)
   assert.ok(boxes.every(b=>Math.abs(b.low)<.0001))
   assert.equal(new Set(g.parts.map(m=>m.points.length)).size,p.count)
   assert.throws(()=>labGeometry(p,{W:25,D:25}),/passt/)
  }
 }
})
test('Directional matrix changes affect exactly one copied cell with separate process factor',()=>{
 const f=fixture('orca',4)
 f.meta.multi=true
 f.meta.flush=Array.from({length:16},(_,i)=>i%5===0?0:200+i)
 f.setup.settings.flush_multiplier='.3'
 const ctx=labContext(f),before=structuredClone(f)
 const p=recipe('purge',f,{slot:4,target:2,step:20})
 assert.equal(p.base,213)
 assert.deepEqual(p.rows.map(r=>r.value),[170.4,213,255.6])
 assert.deepEqual(p.rows.map(r=>r.setting),[51.12,63.9,76.68])
 assert.deepEqual(labMatrixAt(ctx,p,2),f.meta.flush.map((v,i)=>i===13?255.6:v))
 assert.deepEqual(f,before)
 assert.equal(matchesLabSpool(p,'s3'),true)
 assert.equal(matchesLabSpool(p,'s1'),true)
 assert.equal(matchesLabSpool(p,'s2'),false)
 f.setup.matrix=[0,123,321,0]
 assert.throws(()=>labMatrix(f.meta,f.setup),/Anzahl/)
})
test('Range, slot, material compatibility and machine guard are checked before slicing',()=>{
 const bad=(kind,fn,re,opts)=>{
  const f=fixture();fn(f)
  assert.throws(()=>recipe(kind,f,opts),re)
 }
 bad('flow',f=>{f.setup.tools[0].overrides.flow=1.3},/Flussfaktor/)
 bad('flow',f=>{f.setup.tools[0].overrides.flow=.7},/Flussfaktor/)
 bad('flow',f=>{f.meta.block='Spezialextrusion'},/Profil deaktiviert/)
 bad('flow',f=>{f.spools[0].archived=true},/archiviert/)
 bad('flow',f=>{f.spools=[]},/Spule/)
 bad('flow',f=>{f.spools[0].color=colors[2]},/Farbe/)
 bad('flow',f=>{f.setup.settings={post_process:'unused'}},/nicht erlaubte Option/)
 bad('flow',f=>{f.area={...f.meta,operation:{maxTemp:221}}},/Düse/)
 bad('flow',f=>{f.area={...f.meta,operation:{maxBed:51}}},/Druckbett/)
 bad('purge',f=>{f.setup.matrix[1]=0},/0 mm³/)
 bad('purge',f=>{f.setup.matrix[1]=1750},/Prüfbereich/)
 bad('purge',f=>{f.meta.nozzles=[.4,.4]},/gemeinsame Düse/)
 bad('purge',f=>{f.setup.tools[1].overrides.firstTemp=220},/übereinstimmen/)
 bad('purge',f=>{f.setup.tools[1].color=f.spools[1].color=colors[0]},/unterschiedliche/)
 bad('purge',f=>{f.meta.v='Anycubic';f.meta.operation={maxTemp:260};f.meta.materials[0].type='TPU'},/ACE/)
 bad('flow',f=>{f.meta.v='Anycubic';f.meta.operation={maxTemp:260};f.setup.tools[1].overrides.temp=231},/Platz 2.*Materialbereich/)
 bad('bridge',()=>{},/Spannweite/,{span:1})
 bad('purge',()=>{},/anderen Zielplatz/,{target:1})
 assert.throws(()=>recipe('flow',fixture(),{count:8}),/Anzahl/)
 assert.throws(()=>recipe('flow',fixture(),{step:NaN}),/Schrittweite/)
 assert.throws(()=>recipe('flow',fixture(),{slot:0}),/platz/)
 const f=fixture();delete f.setup.tools[0].spool
 assert.equal(recipe('flow',f).from.spool,null)
})

test('Spatial proof compares the same final layer on every object and rejects unchanged moves',()=>{
 const p=recipe('flow')
 const data=packet(p)
 const result=labProbe(p,data)
 const report=verifySeries(p,[result])
 assert.equal(report.key,'flow')
 assert.equal(report.grams,1.48)
 assert.equal(report.seconds,122)
 for(const [i,r] of result.readings.entries()){
  assert.equal(r.n,i+1)
  assert.equal(r.length,240)
  assert.ok(Math.abs(r.value-p.rows[i].setting*.068)<1e-6)
 }
 // A few very different strokes must not skew a length-weighted median.
 const withOutlier=labProbe(p,packet(p,(v,i,j)=>j<2?v*1.6:v))
 assert.deepEqual(withOutlier.readings,result.readings)
 assert.throws(()=>verifySeries(p,[labProbe(p,packet(p,()=>1))]),/Faktorstufen/)
 assert.throws(()=>verifySeries(p,[labProbe(p,packet(p,v=>2-v))]),/Faktorstufen/)
 assert.throws(()=>verifySeries(p,[labProbe(p,packet(p,v=>1+(v-1)*.84))]),/Faktorstufen/)
 data.chunks[0]=new Float32Array()
 assert.throws(()=>labProbe(p,data),/Probe 1/)
})
test('Motion roles, material slots, missing surfaces, stray events and arcs block unreliable readings',()=>{
 const p=recipe('flow')
 function bad(mutate,re){const d=packet(p);mutate(d);assert.throws(()=>labProbe(p,d),re)}
 bad(d=>{d.stats.used=[0,1]},/Filamentplätze/)
 bad(d=>{d.stats.events=[{type:'tool',from:0,tool:1}]},/Filamentwechsel/)
 bad(d=>{d.stats.roleLengths[10]=6},/Stützmaterial/)
 bad(d=>{d.stats.roleLengths[14]=6},/Glätten/)
 bad(d=>{d.stats.badArcs=1},/Druckbahnen/)
 bad(d=>{d.stats.diameter[0]=2.85},/Durchmesser/)
 for(const [attrId,v] of [[attr.Z,1],[attr.role,1],[attr.tool,1],[attr.X,1e6],[attr.speed,0]]){
  bad(d=>{for(let k=0;k<d.chunks[0].length;k+=STRIDE)d.chunks[0][k+attrId]=v},/Deckbahnen/)
 }
 const q=recipe('bridge',fixture(),{span:36})
 assert.throws(()=>labProbe(q,packet(q)),/Brückenbahnen/)
})

test('Purge verification requires one explicit transition and independent movement evidence',()=>{
 const p=recipe('purge')
 for(const key of ['flush','tower']){
  const data=pages(p,key)
  const report=verifySeries(p,data)
  assert.equal(report.key,key)
  assert.equal(report.seconds,366)
  assert.equal(report.grams,7.5)
  assert.doesNotThrow(()=>checkRepeat(p,data,data[1]))
  assert.throws(()=>verifySeries(p,data.slice(0,2)),/vollständige/)
  const noisy=structuredClone(data[2])
  noisy.transition[key]*=1.5
  assert.throws(()=>checkRepeat(p,data,noisy),/weicht/)
 }
 // Header mass rises even though there is no corresponding motion delta.
 assert.throws(()=>verifySeries(p,pages(p,'none')),/Spülstufen/)
 const bad=pages(p)
 bad[2].transition.substrate*=1.3
 assert.throws(()=>verifySeries(p,bad),/vergleichbar/)
 const d=purgePacket(p,1)
 d.stats.events=[{type:'tool',from:1,tool:0,layer:6}]
 assert.throws(()=>labProbe(p,d,1),/eindeutiger Wechsel/)
 d.stats.events.push({type:'tool',from:0,tool:1,layer:6})
 assert.throws(()=>labProbe(p,d,1),/eindeutiger Wechsel/)
 d.stats.events.shift();d.stats.materialMM[0][1]=0
 assert.throws(()=>labProbe(p,d,1),/beiden Farben/)
})
test('Explicit human findings distinguish pending, poor and successful specimens',()=>{
 const p=recipe('flow')
 const empty=p.rows.map(()=>({state:'',measure:null}))
 assert.throws(()=>labReview(p,{observations:empty}),/Mindestens/)
 const draft=labReview(p,{observations:empty,note:'Selbst prüfen'})
 assert.equal(draft.selected,null)
 assert.equal(draft.observations[0].measure,null)
 const bad=structuredClone(empty);bad[0].state='low'
 assert.throws(()=>labReview(p,{observations:bad,selected:1}),/positiven/)
 bad[0].state='ok';bad[0].measure=0
 assert.throws(()=>labReview(p,{observations:bad,selected:1}),/Bewertung/)
 bad[0].measure='5'
 assert.equal(labReview(p,{observations:bad,selected:1}).observations[0].measure,5)
 const b=recipe('bridge')
 const obs=[{state:'ok',measure:0},{state:'sag',measure:'0,24'},{state:'',measure:''}]
 const r=labReview(b,{observations:obs,selected:1})
 assert.deepEqual(r.observations.map(x=>x.measure),[0,.24,null])
 assert.match(labResultHint(b,r),/Rand/)
 obs[0].measure=-1
 assert.throws(()=>labReview(b,{observations:obs,selected:2}),/Durchhang/)
})
test('Current settings and confirmed results are required before applying a change',()=>{
 const f=fixture(),p=recipe('flow',f)
 const ctx=labContext(f),r=filled(p)
 const clone=structuredClone(f)
 assert.ok(isLabRecord(r))
 assert.ok(!isLabRecord({}))
 assert.equal(inspectLab(ctx,r).report.key,'flow')
 assert.equal(labDecision(ctx,r).change.scope,'slot')
 assert.equal(labDecision(ctx,r).change.before,.95)
 assert.equal(labDecision(ctx,r).change.after,.912)
 assert.deepEqual(f,clone)
 r.review=null
 assert.throws(()=>labDecision(ctx,r),/gedruckten/)
 r.review=review(p,3)
 assert.throws(()=>labDecision(ctx,r),/Referenzwert/)
 r.review=review(p,2)
 r.review.observations[1].state='other'
 assert.throws(()=>labDecision(ctx,r),/positiven/)
})
test('Replay blocks changed hardware, material, profile, source plate and untrusted saved modifiers',()=>{
 const f=fixture(),p=recipe('flow',f)
 const stale=(fn,re)=>{
  const next=structuredClone(f);fn(next)
  assert.throws(()=>replayLab(labContext(next),p),re)
 }
 stale(x=>{x.meta.nozzle=.6;x.meta.nozzles=[.6]},/Düse/)
 stale(x=>{x.plateId='p2'},/Prozess/)
 stale(x=>{x.setup.tools[0].overrides.flow=.99},/Materialwerte/)
 stale(x=>{x.setup.tools[0].overrides.temp=215},/Materialwerte/)
 stale(x=>{x.setup.tools[0].spool=null},/Belegung/)
 stale(x=>{x.spools[0].lot='L7'},/Charge/)
 stale(x=>{x.setup.settings.top_surface_speed='115'},/Prozess/)
 stale(x=>{x.setup.machine.keepOut=[{x:2,y:2,w:4,d:4}]},/Hardware|Arbeitsbereich|Sperrfläche|Druckbett/)
 f.spools[0].name='Umbenannt';f.spools[0].remaining-=40
 assert.doesNotThrow(()=>replayLab(labContext(f),p))
 const record=filled(p)
 record.plan.rows[0].value=1.285
 assert.throws(()=>labDecision(labContext(f),record),/Ausgangswert/)
 record.plan.rows[0].value=.912
 record.plan.settings.post_process='unused'
 assert.throws(()=>labDecision(labContext(f),record),/Prozess/)
})
test('A decision only describes its intended scope and keeps the reverse purge value intact',()=>{
 const f=fixture(),p=recipe('purge',f)
 const r=filled(p,3)
 f.setup.matrix[2]=690
 const q=labDecision(labContext(f),r)
 assert.equal(q.change.scope,'matrix')
 assert.deepEqual(q.matrix,[0,575,690,0])
 assert.deepEqual(f.setup.matrix,[0,500,690,0])
 f.setup.matrix[1]=480
 assert.throws(()=>labDecision(labContext(f),r),/Ausgangswert/)
 for(const plateId of [null,'source']){
  const base={...fixture(),plateId}
  const b=recipe('bridge',base)
  assert.equal(labDecision(labContext(base),filled(b)).change.scope,plateId?'plate':'process')
 }
})
test('CSV gives one row per stage, guarded text, blank observations and no duplicated plate totals',()=>{
 const p=recipe('flow'),q=recipe('purge')
 const main=filled(p),other=createLabRecord(q,pages(q),'two',222)
 main.review.note='=1+2\nBefund'
 main.changes=[{...labDecision(labContext(fixture()),main).change,time:1234567,profileName:'Kopie'}]
 const text=labCSV([main,other])
 assert.ok(text.includes("'=1+2"))
 const [head,...rows]=readCSV(text)
 const col=key=>rows.map(r=>r[head.indexOf(key)])
 assert.equal(rows.length,8)
 assert.ok(rows.every(r=>r.length===head.length))
 assert.deepEqual(col('Schätzung je Platte s'),['122','','','','','122','122','122'])
 assert.deepEqual(col('Schätzung je Platte g'),['1,48','','','','','2','2,5','3'])
 assert.equal(col('Nachher')[0],'0,912')
 assert.equal(col('Neues Materialprofil')[0],'Kopie')
 assert.equal(col('Befund').at(-1),'')
 assert.equal(col('Durchhang mm')[0],'')
 assert.equal(col('B Spulen-ID').at(-1),'s1')
})

test('The independent reference keeps only the selected filament and never changes the input job',()=>{
 const f=fixture('orca',4)
 f.setup.settings.print_flow_ratio='1.02'
 const p=recipe('flow',f,{slot:3})
 const g=labGeometry(p,bed)
 const job={...f.setup,models:g.parts,settings:g.settings,tower:{x:1,y:2}}
 const before=structuredClone(job)
 const isolate=labControl(p,job)
 assert.equal(isolate.plan.slot,1)
 assert.equal(isolate.job.tools.length,1)
 assert.equal(isolate.job.tools[0].spool,'s2')
 assert.equal(isolate.job.settings.print_flow_ratio,'1.02')
 assert.equal(isolate.job.matrix,undefined)
 assert.equal(isolate.job.tower,undefined)
 assert.ok(isolate.job.models.every(m=>m.slot===1&&!Object.hasOwn(m.settings,'print_flow_ratio')))
 const selected=labControl(p,job,4)
 assert.equal(selected.job.tools.length,4)
 assert.equal(selected.job.tools[2].overrides.flow,p.rows[4].value)
 assert.equal(selected.job.tools[0].overrides.flow,undefined)
 assert.equal(selected.job.settings.print_flow_ratio,'1.02')
 assert.ok(selected.job.models.every(m=>m.slot===3&&!Object.hasOwn(m.settings,'print_flow_ratio')))
 assert.deepEqual(job,before)
})
test('Ignoring a selected channel or changing only a header cannot pass adoption control',()=>{
 for(const kind of ['flow','bridge']){
  const p=recipe(kind)
  const data=pages(p)
  const reference=labProbe(p,packet(p,()=>p.rows[(p.count-1)/2].setting))
  assert.doesNotThrow(()=>verifyControl(p,data,reference))
  const target=labProbe(p,packet(p,()=>p.rows[0].setting))
  assert.throws(()=>verifyControl(p,data,target),/Einzelmaterial/)
  assert.equal(verifyControl(p,data,target,0).deviation,0)
  assert.throws(()=>verifyControl(p,data,reference,0),/Kontrollschnitt/)
  target.layers++
  assert.throws(()=>verifyControl(p,data,target,0),/Schichten/)
 }
 const p=recipe('purge'),f=fixture()
 const data=pages(p)
 const job={...f.setup,matrix:labMatrixAt(labContext(f),p,2)}
 assert.throws(()=>labControl(p,job,0),/Kontrollmatrix/)
 assert.doesNotThrow(()=>labControl(p,job,2))
 assert.equal(verifyControl(p,data,data[2],2).actual,data[2].transition.tower)
 assert.throws(()=>verifyControl(p,data,data[1],0),/Falsche Spülstufe/)
})
test('Process control for a bridge uses the selected process value and drops the specimen override',()=>{
 const f=fixture(),p=recipe('bridge',f)
 const g=labGeometry(p,bed)
 const job={...f.setup,models:g.parts,settings:g.settings}
 const controlled=labControl(p,job,2).job
 assert.equal(controlled.settings.bridge_flow,String(p.rows[2].value))
 assert.ok(controlled.models.every(m=>!Object.hasOwn(m.settings,'bridge_flow')))
 assert.ok(job.models.every(m=>Object.hasOwn(m.settings,'bridge_flow')))
})

test('The printed worksheet escapes user data and includes exactly one physical card per sample',()=>{
 for(const kind of ['flow','bridge','purge']){
  const p=recipe(kind,fixture(),{count:kind==='flow'?7:3})
  const r=filled(p)
  assert.doesNotMatch(labSheetSVG(r),/…/)
  r.review.note='Prüfung </text><script>alert()</script> & "✓" \u0000'
  r.plan.from.color='red" onload="bad'
  r.plan.from.spoolName='<svg onload=bad>'
  const doc=labSheetSVG(r)
  assert.match(doc,/width="210mm" height="297mm"/)
  assert.ok(doc.includes('&lt;script&gt;'))
  assert.ok(!doc.includes('\u0000'))
  assert.doesNotMatch(doc,/<script|<foreignObject|onload="bad|<svg onload|javascript:/)
  assert.equal((doc.match(/>Probe \d<\/text>/g)||[]).length,p.count)
 }
})
test('Adoption history survives undo without reporting an outdated active result',()=>{
 for(const kind of ['flow','bridge','purge']){
  const f=fixture(),p=recipe(kind,f),r=filled(p)
  assert.equal(currentLabResult(labContext(f),r),false)
  const {change,matrix}=labDecision(labContext(f),r)
  r.changes.push({...change,time:445})
  assert.equal(currentLabResult(labContext(f),r),false)
  if(kind==='flow')f.setup.tools[0].overrides.flow=change.after
  else if(kind==='bridge')f.setup.settings.bridge_flow=String(change.after)
  else f.setup.matrix=matrix
  assert.equal(currentLabResult(labContext(f),r),true)
  f.spools[0].lot='different batch'
  assert.equal(currentLabResult(labContext(f),r),false)
 }
})
test('Per-slot material estimates do not split an unassigned total or invent an unknown price',()=>{
 const f=fixture()
 f.spools[0].price=20
 f.spools[0].remaining=2
 const p=recipe('purge',f)
 const raw=pages(p)
 const unknown=labUsage(p,raw,f.spools)
 assert.deepEqual(unknown.rows.map(x=>x.grams),[null,null])
 assert.equal(unknown.cost,null)
 const divided=p.rows.map((v,i)=>{
  const data=purgePacket(p,i)
  data.stats.grams=[1,1+i*.5]
  return labProbe(p,data,i)
 })
 const use=labUsage(p,divided,f.spools)
 assert.deepEqual(use.rows.map(x=>x.grams),[3,4.5])
 assert.deepEqual(use.rows.map(x=>x.stock),[2,850])
 assert.deepEqual(use.rows.map(x=>x.cost),[.06,null])
 assert.deepEqual(use.rows.map(x=>x.short),[true,false])
 assert.equal(use.cost,null)
 f.spools[1].price=10
 const next=recipe('purge',f)
 assert.equal(labUsage(next,divided,f.spools).cost,.105)
 f.spools[0].price=30;f.spools[0].remaining=30
 assert.doesNotThrow(()=>replayLab(labContext(f),next))
 assert.equal(labUsage(next,divided,f.spools).cost,.105)
 assert.equal(labUsage(next,divided,f.spools).rows[0].short,false)
 f.spools[0].lot='Other'
 assert.equal(labUsage(next,divided,f.spools).rows[0].stock,null)
 const incomplete=purgePacket(p,0)
 incomplete.stats.estimate=true
 incomplete.stats.grams=[1,1]
 assert.equal(labProbe(p,incomplete).grams,null)
})
test('Changed paths, absent proof fields and malformed summaries cannot pass a repeat',()=>{
 const p=recipe('flow'),data=pages(p)
 const invalid=structuredClone(data[0])
 delete invalid.readings[0].lines
 assert.throws(()=>verifySeries(p,[invalid]),/unvollständig/)
 const longer=structuredClone(data[0])
 longer.readings[0].length*=1.5
 assert.throws(()=>checkRepeat(p,data,longer),/weicht/)
 const extra=structuredClone(data[0]);extra.layers+=1
 assert.throws(()=>checkRepeat(p,data,extra),/weicht/)
})

test('The effective drive variant and the physical nozzle are part of the study identity',()=>{
 const f=fixture('orca',2)
 const m=f.meta.materials[0]
 m.byNozzle=[null,{...m,flow:.97,volumetric:12,firstTemp:211,temp:216}]
 f.meta.nozzles=[.4,.6]
 const p=recipe('flow',f,{slot:2})
 assert.equal(p.from.flow,.97)
 assert.equal(p.from.volumetric,12)
 assert.equal(p.from.temp,216)
 assert.equal(p.from.variant,true)
 assert.equal(p.device.nozzle,.6)
 const plate=labGeometry(p,bed)
 const single=labControl(p,{...f.setup,models:plate.parts,settings:plate.settings})
 assert.equal(single.plan.slot,2)
 assert.equal(single.job.tools.length,2)
 assert.equal(single.job.models[0].slot,2)
 assert.doesNotThrow(()=>replayLab(labContext(f),p))
 f.meta.nozzles[1]=.4
 assert.throws(()=>replayLab(labContext(f),p),/Düse/)
 const q=recipe('flow',f,{slot:2})
 assert.equal(q.from.variant,true)
 m.byNozzle[1].temp=217
 assert.throws(()=>replayLab(labContext(f),q),/Materialwerte/)
})

test('The dossier matches both purge slots and rejects crossed nozzles, supply lots and drive variants',()=>{
 const f=fixture(),p=recipe('purge',f)
 assert.ok(matchesLabMaterial(p,p.from,true))
 assert.ok(matchesLabMaterial(p,p.to,true))
 assert.ok(matchesLabMaterial(p,{...p.to,lot:'Changed'}))
 for(const change of [{spool:'next'},{nozzle:.6},{variant:true},{lot:'Changed'},{diameter:2.85}]){
  assert.equal(matchesLabMaterial(p,{...p.to,...change},true),false)
 }
 const r=filled(p)
 const {change,matrix}=labDecision(labContext(f),r)
 r.changes.push(change)
 f.setup.matrix=matrix
 assert.ok(currentLabResult(labContext(f),r))
 f.setup.tools.reverse()
 assert.equal(currentLabResult(labContext(f),r),false)
})

test('An active value near a limit may be refined even when the original step is out of range',()=>{
 const near=fixture()
 near.setup.tools[0].overrides.flow=1.21
 const q=recipe('flow',near),a=filled(q,5)
 const {change:next}=labDecision(labContext(near),a)
 a.changes.push(next)
 near.setup.tools[0].overrides.flow=next.after
 const live=labContext(near)
 assert.throws(()=>planLab(live,q),/Flussfaktor/)
 assert.ok(currentLabResult(live,a))
 assert.doesNotThrow(()=>planLab(live,{...q,step:1}))
})
