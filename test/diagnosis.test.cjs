'use strict'
// Synthetic profiles and offline path fragments only. No desktop, native
// executable, user directory, network or physical printer is needed here.
const test=require('node:test')
const assert=require('node:assert/strict')
const {diagnosisCases,diagnosisRoutes,diagnosisMatches,diagnosisChoice,hasDiagnosis}=require('../core/diagnosis-cases.mjs')
const {diagnosisProject,diagnosisMeasurement,diagnosisGuard,diagnosisPlan,diagnosisDirections}=require('../core/diagnosis-plan.mjs')
const {diagnosisMetric,diagnosisMetrics,scanDiagnosis}=require('../core/diagnosis-motion.mjs')
const {crossingCount,layerContours}=require('../core/diagnosis-contours.mjs')
const {compareDiagnosis}=require('../core/diagnosis-compare.mjs')
const {diagnosisCSV,diagnosisSource,historicalMatch}=require('../core/diagnosis-report.mjs')
const {diagnosisArt}=require('../ui/diagnosis-art.mjs')
const {trials}=require('../core/calibration.mjs')
const {issues}=require('../core/journal.mjs')
const {effective}=require('../core/options.mjs')
const {parseMotion}=require('../core/motion.mjs')
const {readCSV}=require('../core/table.mjs')

function fixture(engine='cp',n=1,settings={}){
 const m={name:'Profil PLA',type:'PLA',density:1.24,diameter:1.75,flow:.97,volumetric:20,temp:220,initial:225,
  low:190,high:230,bedTemps:{plate:[50,55]}}
 const meta={W:210,D:210,H:230,v:'Test',machine:'Studio',id:'Test/Studio',engine,system:'CFS',nozzle:.4,nozzles:[.4],cap:4,
  minLayer:.08,maxLayer:.3,machineData:{start:'PRIVATE COMMAND'},materials:[m],processes:[{name:'Normal',
   layer_height:'.2',brim_width:'5',initial_layer_speed:'50',enable_support:'1',seam_position:'random'}]}
 const spools=['#383838','#DDC7B4','#934412','#A377BD'].slice(0,n).map((color,i)=>({id:'s'+i,name:'Spule '+i,type:'PLA',diameter:1.75,color}))
 const tools=spools.map(s=>({color:s.color,material:m.name,overrides:{},spool:s.id}))
 const setup={id:meta.id,process:'Normal',bed:'plate',machine:{},tools,settings,matrix:n===2?[0,500,700,0]:null}
 const plate={id:'P',models:[{role:'part',printable:true}],events:[]}
 return {meta,setup,plate,spools}
}
const project=(...args)=>diagnosisProject(fixture(...args))
const bore={target:'5,2',x:'5.0',y:'5'}
const lip={target:'20',x:'20,20',axis:'Y'}

test('The nine illustrations, 27 observations, metrics, journal crosslinks and test pieces agree',()=>{
 const found=new Set(),art=new Set()
 assert.equal(Object.keys(diagnosisCases).length,9)
 for(const [kind,c] of Object.entries(diagnosisCases)){
  assert.ok(issues[c.issue])
  assert.ok(diagnosisMatches(c.issue).includes(kind))
  const svg=diagnosisArt(kind)
  assert.match(svg,/^<svg .*<\/svg>$/)
  assert.doesNotMatch(svg,/href|script|foreignObject|NaN|undefined/)
  art.add(svg)
  assert.equal(c.choices.length,3)
  for(const [k] of c.choices){
   assert.ok(!found.has(k))
   found.add(k)
   const [title,detail,trial,,related]=diagnosisRoutes[k]
   assert.ok(title&&detail&&trials.some(x=>x.id===trial))
   assert.ok(!related||hasDiagnosis(related))
   assert.equal(diagnosisMetrics[diagnosisMetric(kind,k)].length,3)
  }
 }
 assert.equal(art.size,9)
 assert.equal(found.size,27)
 assert.equal(found.size,Object.keys(diagnosisRoutes).length)
 assert.deepEqual(diagnosisMatches('support'),['overhang'])
 assert.deepEqual(diagnosisMatches('feed'),['extrusion'])
 assert.deepEqual(diagnosisMatches('dimension'),['fit','elephant'])
 assert.equal(diagnosisArt('__proto__'),'')
 assert.equal(diagnosisChoice('constructor','name'),undefined)
 assert.throws(()=>diagnosisMetric('extrusion','edge'))
})

for(const engine of ['cp','orca'])test('Each comparison changes one supported process key and keeps its source intact · '+engine,()=>{
 const ctx=project(engine),initial=structuredClone(ctx)
 const metrics=[]
 for(const [kind,c] of Object.entries(diagnosisCases))for(const [answer] of c.choices){
  const key=diagnosisRoutes[answer][3]
  if(!key||key==='purge'){
   assert.throws(()=>diagnosisPlan(ctx,kind,answer),/Messung/)
   continue
  }
  const p=diagnosisPlan(ctx,kind,answer,key==='hole'?bore:key==='elephant'?lip:{})
  metrics.push(p.metric)
  const next=effective(ctx.meta,p.process,p.settings)
  assert.deepEqual(Object.keys(next).filter(k=>next[k]!==ctx.current[k]),[p.key])
  assert.equal(next[p.key],p.after)
  assert.equal(p.metric,key)
  assert.equal(p.plateId,ctx.plate.id)
  assert.equal(p.slot,1)
  assert.equal(p.nozzle,.4)
 }
 assert.equal(metrics.length,12)
 assert.deepEqual(ctx,initial)
})

test('Independent plate process, selected slot, hardware variant and prior compensation are honored',()=>{
 const f=fixture('orca',2,{initial_layer_speed:'95'})
 f.plate.processProfile={process:'Normal',settings:{initial_layer_speed:'40',outer_wall_speed:'115'}}
 f.meta.nozzles=[.4,.6];f.slot=2
 const ctx=diagnosisProject(f)
 const p=diagnosisPlan(ctx,'adhesion','first')
 assert.equal(p.before,'40')
 assert.equal(p.after,'32')
 assert.equal(p.nozzle,.6)
 assert.equal(p.slot,2)
 assert.deepEqual(p.settings,{initial_layer_speed:'32',outer_wall_speed:'115'})
 assert.equal(f.setup.settings.initial_layer_speed,'95')
 assert.equal(f.plate.processProfile.settings.initial_layer_speed,'40')
 assert.throws(()=>diagnosisProject({...f,slot:3}),/Platz/)
 const m=project('cp',1,{xy_hole_compensation:'0.03',elefant_foot_compensation:'0.15'})
 assert.equal(diagnosisPlan(m,'fit','hole',bore).after,'0.13')
 assert.equal(diagnosisPlan(m,'elephant','base',lip).after,'0.25')
})

test('No variations on unsupported sources, special plates or unverified material links',()=>{
 const c=project()
 for(const ctx of [{external:true},{...c,blocked:'Gesperrt'},{...c,parts:[]},{...c,plate:{calibration:true}},
   {...c,current:{spiral_mode:'1'}},{...c,current:{print_sequence:'by object'}},{...c,device:{process:'Missing'}}]){
  assert.ok(diagnosisGuard(ctx))
  assert.throws(()=>diagnosisPlan(ctx,'adhesion','first'))
 }
 const f=fixture('orca',2)
 f.meta.v='Anycubic';f.meta.operation={maxTemp:240,maxBed:90}
 f.setup.tools[1].overrides.firstTemp=245
 assert.match(diagnosisGuard(diagnosisProject(f)),/Platz 2.*240 °C/)
 f.setup.tools[1].overrides={}
 f.meta.materials[0].type='TPU'
 assert.match(diagnosisGuard(diagnosisProject(f)),/TPU/)
 f.meta.materials[0].type='PLA'
 f.spools[0].archived=true
 assert.match(diagnosisGuard(diagnosisProject(f)),/archiviert/)
 f.spools[0].archived=false;f.spools[0].diameter=2.85
 assert.match(diagnosisGuard(diagnosisProject(f)),/Durchmesser/)
})

test('Respects per-volume, range, facet and process-level overrides',()=>{
 for(const item of [{settings:{outer_wall_speed:30}},{volumeSettings:{outer_wall_speed:30}},{ranges:[{settings:{outer_wall_speed:30}}]}]){
  const c=project()
  Object.assign(c.parts[0],item)
  assert.throws(()=>diagnosisPlan(c,'extrusion','quick'),/überlagern/)
  c.plate.models=[{...item,printable:false},{role:'part'}]
  assert.equal(diagnosisPlan(c,'extrusion','quick').after,'160')
 }
 for(const paint of [{seam:{4:1}},{detail:{seam:{4:1}}}]){
  const c=project()
  c.parts[0].paint=paint
  assert.throws(()=>diagnosisPlan(c,'seam','stripe'),/überlagern/)
 }
 const plan=(settings,kind,answer,params)=>diagnosisPlan(project('cp',1,settings),kind,answer,params)
 assert.throws(()=>plan({outer_wall_speed:'5'},'extrusion','quick'),/gering/)
 assert.throws(()=>plan({bridge_speed:'50%'},'overhang','bridge'),/relativ/)
 assert.throws(()=>plan({reduce_crossing_wall:'1'},'stringing','travel'),/bereits/)
 assert.throws(()=>plan({enable_support:'0'},'overhang','support'),/Stützen/)
 assert.throws(()=>plan({brim_type:'inner_only'},'warp','edge'),/Randformen/)
 assert.throws(()=>plan({brim_type:'outer_only',brim_width:'10'},'warp','edge'),/maximale Breite/)
 assert.throws(()=>plan({raft_layers:'2'},'adhesion','first'),/Raft/)
 assert.equal(plan({brim_type:'outer_only'},'warp','edge').after,'6')
 assert.equal(plan({enable_overhang_speed:'0'},'overhang','lip').key,'enable_overhang_speed')
 assert.equal(plan({},'overhang','lip',{level:'overhang_3_4_speed'}).after,'24')
 assert.throws(()=>plan({},'overhang','lip',{level:'layer_height'}),/Stufe/i)
})

test('Millimetres in German and decimal notation give a radial change, never blanket part scaling',()=>{
 const ctx=project()
 const a=diagnosisMeasurement(ctx,'hole',bore)
 assert.equal(a.offset,.1)
 assert.equal(a.measured,5)
 assert.equal(a.setting,'xy_hole_compensation')
 const f=diagnosisMeasurement(ctx,'elephant',lip)
 assert.equal(f.offset,.1)
 assert.equal(f.deviation,.2)
 assert.equal(f.axis,'Y')
 for(const x of [undefined,null,'','5,2 mm','–','-2','0','1e2',NaN,Infinity,'0xff',-1,2001]){
  assert.throws(()=>diagnosisMeasurement(ctx,'hole',{...bore,x}),/Millimeter/)
 }
 assert.throws(()=>diagnosisMeasurement(ctx,'hole',{target:1.9,x:1.8,y:1.8}),/größere/)
 assert.throws(()=>diagnosisMeasurement(ctx,'hole',{...bore,y:5.25}),/kleine/)
 assert.throws(()=>diagnosisMeasurement(ctx,'hole',{...bore,x:5.19,y:5.19}),/0,04/)
 assert.throws(()=>diagnosisMeasurement(ctx,'hole',{...bore,y:4.7}),/Messrichtungen/)
 assert.throws(()=>diagnosisMeasurement(ctx,'hole',{...bore,target:6}),/zu große/)
 assert.throws(()=>diagnosisMeasurement(ctx,'elephant',{...lip,axis:'Z'}),/Messrichtung/)
 ctx.device.nozzle=.2
 assert.throws(()=>diagnosisMeasurement(ctx,'elephant',{...lip,x:20.3}),/zu große/)
 ctx.current.elefant_foot_compensation=.15
 assert.throws(()=>diagnosisMeasurement(ctx,'elephant',lip),/zusammen/)
})

test('Measurement trials require one smooth, unchanged model and a single material',()=>{
 const c=project()
 c.parts.push({role:'part'})
 assert.throws(()=>diagnosisPlan(c,'fit','hole',bore),/einzelnen/)
 assert.throws(()=>diagnosisPlan(project('cp',2),'fit','hole',bore),/einfarbigen/)
 for(const settings of [{make_overhang_printable:'1'},{fuzzy_skin:'all'},{raft_layers:'2'},{elefant_foot_compensation_layers:'2'}]){
  assert.throws(()=>diagnosisPlan(project('cp',1,settings),'elephant','base',lip))
 }
 const model=project()
 model.parts[0].settings={fuzzy_skin:'all'}
 assert.throws(()=>diagnosisPlan(model,'fit','hole',bore),/überlagern/)
})

test('Count each projected travel segment once, excluding collinear and shared endpoints, with bounded work',()=>{
 const walls=[[1,-8,1,7],[2,-9,2,7],[0,2,5,2]]
 const cross=(moves,remaining=1000)=>crossingCount(walls,moves,{remaining})
 assert.equal(cross([[0,0,3,0]]),1)
 assert.equal(cross([[0,0,3,0],[4,4,4,-2]]),2)
 assert.equal(cross([[0,0,1,0],[2,0,3,0],[2.5,2,4,2],[0,7,3,7]]),0)
 assert.equal(cross([[0,-8,3,7]]),1)
 assert.equal(cross([[1,0,1,1]]),0)
 assert.equal(cross([[0,0,3,0]],0),null)
 assert.equal(cross([[NaN,0,3,0]]),null)
 assert.equal(cross([[0,0,3,20000]]),null)
})

const shape=(r,c=15)=>Array.from({length:49},(_,i)=>[c+r*Math.cos(i*Math.PI/24),c+r*Math.sin(i*Math.PI/24)])
function contours(paths){
 const lines=['M83',';LAYER_CHANGE','G1 Z0.2 F1200',';WIDTH:0.4',';TYPE:Outer wall']
 for(const points of paths){
  for(const [i,[x,y]] of points.entries())lines.push('G1 X'+x.toFixed(5)+' Y'+y.toFixed(5)+(i?' E0.02':''))
 }
 return parseMotion(lines.join('\n'))
}
test('Closed outside walls contain bores. Free posts, islands, open arcs and ovals do not count as bores',()=>{
 const box=[[0,0],[30,0],[30,30],[0,30],[0,0]]
 const scan=(...paths)=>layerContours(contours(paths),0,1,true)
 assert.equal(scan(shape(4)).holes.length,0)
 assert.equal(scan(box,shape(3,38)).holes.length,0)
 assert.equal(scan(box,shape(6).slice(0,32)).holes.length,0)
 assert.equal(scan(box,shape(3).map(([x,y])=>[x,1.3*y])).holes.length,0)
 const c=scan(box,shape(6),shape(3))
 assert.equal(c.holes.length,1)
 assert.ok(Math.abs(c.holes[0].diameter-12)<.02)
 assert.equal(c.dx,30)
 assert.equal(c.dy,30)
 assert.equal(layerContours(contours([box]),0,2,true),null)
})

// Minimal parser fixtures. These strings are never sent to any device.
function sample(speed=60,extra=''){
 const lines=[';filament_diameter = 1.75,1.75',';filament_density = 1.24,1.24',';TIME: 7200',';filament used [g] = 4.12,2.77',
  extra,'M83',';LAYER_CHANGE','G1 Z0.2 F600','T0',';TYPE:Outer wall','G1 X10 E1 F1200',';TYPE:Inner wall','G1 Y20 E1 F2400',
  ';TYPE:Bottom','G1 X15 E1 F7200',';LAYER_CHANGE','G1 Z0.4',';TYPE:Outer wall','G1 X25 E1 F'+speed*60,
  ';TYPE:Internal bridge','G1 X30 E0.5 F6000',';TYPE:Bridge','G1 X40 E1 F1200','T1',';TYPE:Outer wall','G1 Y15 E0.5 F6000',
  ';TYPE:Support interface','G1 Y10 E0.5 F3000','T0',';LAYER_CHANGE','G1 Z0.6',';TYPE:Outer wall','G1 X10 E3 F'+speed*60,
  'T1',';TYPE:Inner wall','G1 Y18 E0.8 F1800']
 return parseMotion(lines.join('\n'))
}
const read=(kind,answer,packet=sample(),slot=1)=>scanDiagnosis({kind,answer,slot},packet)
test('Real path lengths weight speeds, distinguish bridge types and separate selected from shared paths',()=>{
 const first=read('adhesion','first')
 assert.ok(Math.abs(first.value-100/3)<1e-4)
 assert.equal(first.length,30)
 assert.equal(first.count,2)
 assert.equal(first.series[1].value,null)
 assert.equal(first.seconds,7200)
 assert.equal(first.grams,6.89)
 const path=sample()
 const wall=read('extrusion','quick',path)
 assert.equal(wall.value,60)
 assert.equal(wall.length,40)
 assert.ok(Math.abs(wall.flow-6*Math.PI*(1.75/2)**2)<1e-4)
 assert.equal(read('extrusion','quick',path,2).value,100)
 assert.equal(read('overhang','bridge',path).value,20)
 assert.equal(read('overhang','bridge',path,2).value,null)
 const contact=read('overhang','support',path)
 assert.equal(contact.global,true)
 assert.equal(contact.value,5)
 assert.equal(read('overhang','support',path,2).value,5)
})

test('Directional switches use parsed events and project matrix entries. Unknown origins remain unknown',()=>{
 const path=sample()
 path.stats.changes=418
 path.stats.events.push({type:'tool',from:0,tool:0,layer:1},{type:'tool',from:-1,tool:1,layer:2},{type:'tool',from:0,tool:1,layer:4})
 const scan=read('color','tint',path)
 assert.equal(scan.value,3)
 assert.deepEqual(scan.series.map(x=>x.value),[0,2,1])
 assert.deepEqual(scan.changes,[{from:1,to:2,count:2,first:2},{from:2,to:1,count:1,first:2}])
 const ctx=project('cp',2,{flush_multiplier:'.7'})
 const directions=diagnosisDirections(ctx,scan.changes)
 assert.deepEqual(directions.map(({volume,target})=>[volume,target]),[[500,350],[700,490]])
 for(const bad of [{external:true},{...ctx,meta:{nozzles:[.4,.4]}},{...ctx,setup:{...ctx.setup,matrix:[]}}]){
  assert.ok(diagnosisDirections(bad,scan.changes).every(x=>x.volume===null&&x.target===null))
 }
 assert.equal(diagnosisDirections(ctx,[{from:1,to:3,count:1,first:2}])[0].target,null)
})

test('Missing layers, invalid arcs, printer bounds errors and missing mass metadata cannot imply a complete result',()=>{
 const p=sample()
 for(const q of [null,{}, {...p,segments:0},{...p,chunks:[p.chunks[0].slice(0,-1)]},
   {...p,stats:{...p.stats,badArcs:1}},{...p,stats:{...p.stats,violation:{layer:1}}},
   {...p,layers:[{...p.layers[0],start:1},...p.layers.slice(1)]},{...p,layers:p.layers.slice(0,2)}]){
  assert.throws(()=>read('extrusion','quick',q))
 }
 assert.throws(()=>read('extrusion','quick',p,3),/keine erkannten Druckbahnen/)
 assert.throws(()=>read('extrusion','quick',p,0),/Filamentplatz/)
 const noInfo=parseMotion('M83\n;LAYER_CHANGE\nG1 Z0.2\n;TYPE:Outer wall\nG1 X12 E0.8\nG1 Y10 E0.8 F2400')
 const unknown=read('adhesion','first',noInfo)
 assert.equal(unknown.grams,null)
 assert.equal(unknown.value,null)
 assert.equal(unknown.flow,null)
 p.stats.estimate=true
 assert.equal(read('adhesion','first',p).grams,null)
})

test('The plate action requires matching geometry, actual path changes and a lower peak wall flow',()=>{
 const p=diagnosisPlan(project('cp',2),'extrusion','quick')
 const a=read('extrusion','quick'),b=read('extrusion','quick',sample(48))
 assert.equal(compareDiagnosis(p,a,b).proven,true)
 for(const q of [{...a,grams:1,seconds:10},{...a,value:1,flow:1},{...b,flow:a.flow},{...b,controlDiameter:null},
  {...b,length:b.length+5},{...b,slot:2},{...b,used:[1]},{...b,metric:'bridge'},{...b,incomplete:true},
  {...b,bounds:null},{...b,global:true},{...b,bounds:[0,0,0,5,5,5]},
  {...b,series:b.series.map(s=>({...s,z:s.z+.2}))},{...b,series:b.series.slice(1)}]){
  assert.equal(compareDiagnosis(p,a,q).proven,false)
 }
 const c={...b,series:b.series.map(r=>({...r,value:r.n===2?80:r.value}))}
 assert.equal(compareDiagnosis(p,a,c).spot,3,'Point to an actual reduction, even if an increase was larger elsewhere')
})

test('Seam changes require at least three corresponding wall starts, not just another setting name',()=>{
 const p=diagnosisPlan(project(),'seam','stripe')
 const point=(x,y)=>({x,y,cx:5,cy:5,dx:10,dy:10,width:.4,L:40})
 const signal=(moved,shift=0)=>({metric:p.metric,slot:1,global:false,used:[1],layers:10,value:0,bounds:[0,0,.2,10,10,2],
  series:Array.from({length:10},(_,i)=>({n:i+1,z:(i+1)*.2,value:0,contour:{...point(i<moved?10:0,0),cx:5+shift}}))})
 const a=signal(0)
 assert.equal(compareDiagnosis(p,a,signal(2)).proven,false)
 assert.equal(compareDiagnosis(p,a,signal(3,1)).proven,false)
 const proof=compareDiagnosis(p,a,signal(3))
 assert.equal(proof.proven,true)
 assert.equal(proof.data.moved,3)
 assert.equal(proof.data.longest,10)
})

test('A bore and a first-layer lip must have matching position, size, width, reference and direction',()=>{
 const ctx=project()
 const shape={x:0,y:0,cx:10,cy:10,dx:19.6,dy:19.6,width:.4,L:78.4}
 const opening={cx:9,cy:10,diameter:5.6,width:.4}
 const signal=(metric,center,lower=shape)=>({metric,slot:1,global:false,used:[1],layers:3,value:1,middle:2,axis:'Y',bounds:[0,0,.2,20,20,.6],
   series:[lower,center,shape].map((contour,i)=>({n:i+1,z:(i+1)*.2,value:1,contour}))})
 const hole=diagnosisPlan(ctx,'fit','hole',bore)
 const ma=signal('hole',{...shape,holes:[opening]})
 const mb=extra=>signal('hole',{...shape,holes:[{...opening,diameter:5.8,...extra}]})
 assert.equal(compareDiagnosis(hole,ma,mb()).proven,true)
 for(const extra of [{cx:8},{diameter:5.7},{width:.3}])assert.equal(compareDiagnosis(hole,ma,mb(extra)).proven,false)
 assert.equal(compareDiagnosis({...hole,measure:null},ma,mb()).proven,false)
 const foot=diagnosisPlan(ctx,'elephant','base',lip)
 const first=19.6-2*Number(foot.before)
 const ea=signal('elephant',shape,{...shape,dy:first})
 const eb=signal('elephant',shape,{...shape,dy:first-.2})
 assert.equal(compareDiagnosis(foot,ea,eb).proven,true)
 assert.equal(compareDiagnosis(foot,ea,{...eb,axis:'X'}).proven,false)
 assert.equal(compareDiagnosis(foot,ea,signal('elephant',{...shape,dy:21},{...shape,dy:first-.2})).proven,false)
 assert.equal(compareDiagnosis(foot,signal('elephant',shape,{...shape,dy:10}),signal('elephant',shape,{...shape,dy:9.8})).proven,false)
})

test('A diary recommendation distinguishes missing, ambiguous and conflicting receipt facts',()=>{
 const ctx=project()
 const entry={job:{profile:ctx.device.id}}
 const material={slot:1,color:ctx.card.color,material:ctx.card.material}
 const receipt={hardware:ctx.device.hardware,process:ctx.device.process,usage:[material]}
 assert.equal(historicalMatch(entry,receipt,ctx).sameProfile,true)
 assert.deepEqual(historicalMatch(entry,{...receipt,hardware:undefined},ctx).unknown,['Hardware'])
 assert.deepEqual(historicalMatch(entry,{...receipt,hardware:'custom'},ctx).different,['Hardware'])
 for(const usage of [[],null,[{...material,conflict:true}],[material,material],[{...material,color:null}]]){
  const check=historicalMatch(entry,{...receipt,usage},ctx)
  assert.equal(check.sameProfile,false)
  assert.equal(check.unknown.length,1)
  assert.equal(check.different.length,0)
 }
 assert.deepEqual(historicalMatch(entry,{...receipt,process:'Andere Einstellung'},ctx).different,['Prozess'])
 assert.equal(historicalMatch(entry,receipt,{external:true}),null)
 assert.ok(historicalMatch(entry,null,ctx).unknown.length>=3)
})

test('CSV separates time from mass, repeats units on every row and excludes paths, notes and machine code',()=>{
 const ctx=project('cp',2),plan=diagnosisPlan(ctx,'extrusion','quick')
 const before=read('extrusion','quick'),after=read('extrusion','quick',sample(40))
 const input={kind:plan.kind,answer:plan.answer}
 const data={input,source:{...diagnosisSource(ctx),process:'=literal',filename:'PRIVATE FILE'},plan,before,after,
  when:1740000000000,proof:compareDiagnosis(plan,before,after),note:'PRIVATE NOTE',code:'PRIVATE CODE'}
 const csv=diagnosisCSV(data)
 assert.doesNotMatch(csv,/PRIVATE|NaN|undefined/)
 const [head,...rows]=readCSV(csv)
 const column=name=>rows.map(r=>r[head.indexOf(name)])
 assert.equal(rows.length,6)
 assert.ok(rows.every(r=>r.length===head.length))
 assert.deepEqual(column('Signaleinheit'),Array(6).fill('mm/s'))
 assert.deepEqual(column('Schätzung Platte s').filter(Boolean),['7200','7200'])
 assert.deepEqual(column('Schätzung Platte g').filter(Boolean),['6,89','6,89'])
 assert.equal(column('Prozess')[0],"'=literal")
 assert.equal(column('Bestätigung im G-Code')[0],'Ja')
 assert.deepEqual(column('Schicht'),['1','2','3','1','2','3'])
 const purge=read('color','tint')
 purge.changes=diagnosisDirections(ctx,purge.changes)
 const [fields,...lines]=readCSV(diagnosisCSV({input:{kind:'color',answer:'tint'},source:diagnosisSource(ctx),before:purge,when:100000}))
 assert.equal(lines.length,5)
 assert.ok(lines.every(row=>row.length===fields.length))
 assert.deepEqual(lines.slice(-2).map(row=>row.slice(-6,-1)),[['1','2','2','2','500'],['2','1','1','2','700']])
 assert.deepEqual(diagnosisSource({external:true,name:'PRIVATE FILE'}),{type:'Druckdatei'})
})
