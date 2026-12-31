'use strict'
// Native profile checks. All geometry is generated in memory, no commands
// are sent to a device. Requires both embedded engines and the stock pack.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {init}=require('../core/catalog.cjs')
const {config}=require('../core/config.cjs')
const {slice,evaluate}=require('../core/native.cjs')
const {testCube,checkCube}=require('../core/machine.mjs')
const {cube}=require('../tools/matrix.cjs')
const {attr,STRIDE}=require('../core/motion.mjs')
const {verifyHeads}=require('../core/heads.mjs')
const {towerSize}=require('../core/bed.mjs')
const {feedConfirmation,feedIssue,feedFeatures}=require('../core/feeds.mjs')
const {profileNote,materialIssue}=require('../core/material-guard.mjs')
const parent=process.env.TEST_HOME||os.tmpdir()
fs.mkdirSync(parent,{recursive:true})
const catalog=init({base:path.join(__dirname,'stock-only')})
const devices=catalog.catalog.filter(row=>catalog.get(row.id).e.feeder).map(row=>catalog.meta(row.id))
const small=devices.filter(e=>e.nozzle===.4)
const byName=(model,d=.4)=>devices.find(e=>e.model===model&&e.nozzle===d)
const run=job=>slice(catalog,job,{parent,geometry:true,timeout:85000,background:true})
const limits={timeout:120000}
const close=(a,b,tol)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,a+' vs '+b)
test('The built-in catalog exposes only qualified feeder variants with one stock filament',()=>{
 assert.equal(devices.length,46)
 assert.equal(small.length,12)
 for(const [kind,count] of [['ifs',4],['nano',6],['canvas',12],['qidi',24]]){
  assert.equal(devices.filter(e=>e.feeder.kind===kind).length,count)
 }
 for(const e of devices){
  const {m}=catalog.get(e.id)
  assert.equal(e.nozzles.length,1)
  assert.equal(e.colors.length,1)
  assert.equal(e.system,feedFeatures(e,m).system)
  assert.equal(e.cap,e.feeder.slots)
  assert.equal(e.operation.maxTemp,e.maxTemp)
  assert.equal(e.operation.maxBed,e.maxBed)
  assert.equal(profileNote(e),e.feeder.note)
  assert.equal(feedConfirmation(e,1),'')
  assert.ok(feedConfirmation(e,e.cap).includes(e.model))
  assert.equal(e.cap===16,e.v==='Qidi'&&!e.model.endsWith('Smart 5'))
  assert.ok(!e.block)
  assert.equal(config(catalog,{id:e.id}).n,1)
 }
 for(const model of ['Flashforge Adventurer 5M','Flashforge Adventurer 5M Pro','Elegoo Centauri','Elegoo Neptune 4','Creality Ender-3 Neo','Creality Ender-3 V3 SE','Qidi X-Smart 3']){
  const entry=catalog.catalog.find(x=>x.model===model&&x.nozzle===.4)
  assert.ok(entry,model)
  assert.ok(!catalog.get(entry.id).e.feeder)
  assert.equal(entry.cap,1)
 }
})
test('Every stock material agrees in the UI and compiler for single and four-slot use',()=>{
 let records=0,unsafe=0,external=0
 for(const e of devices){
  const id=e.id
  for(const m of e.materials){
   records++
   const issue=feedIssue(e,m,e.bed)
   const tool={material:m.name}
   const one=()=>config(catalog,{id,tools:[tool]})
   assert.equal(!!issue,!!materialIssue(e,m,e.bed))
   if(issue){
    unsafe++
    assert.throws(one,/Filamentplatz/)
   }else{
    assert.equal(+one().a.nozzle_temperature,m.temp)
   }
   const multi=feedIssue(e,m,e.bed,{},4)
   const many=()=>config(catalog,{id,tools:[{},{},{},tool]})
   assert.equal(!!multi,!!materialIssue(e,m,e.bed,{},4))
   if(multi){
    if(!issue)external++
    assert.throws(many,/Filamentplatz 4/)
   }else{
    const {a}=many()
    assert.equal(+a.nozzle_temperature[3],m.temp)
   }
   // Other supported surfaces should be selectable on their own merits.
   for(const bed of m.beds)if(bed!==e.bed){
    const reason=feedIssue(e,m,bed)
    const select=()=>config(catalog,{id,tools:[tool],bed})
    if(reason)assert.throws(select,/Filamentplatz/)
    else assert.equal(select().bed,bed)
   }
  }
 }
 assert.ok(records>=1800)
 assert.ok(unsafe>0&&external>0)
 const ff=byName('Flashforge AD5X'),pps=ff.materials.find(m=>m.name.includes('PPS-CF'))
 if(pps?.initial>300)assert.match(feedIssue(ff,pps,ff.bed),/300/)
 for(const d of [.4,.6,.8]){
  const smart=byName('Qidi X-Smart 5',d),pa=smart.materials.find(m=>m.name.includes('UltraPA-CF25'))
  if(pa?.high>300&&pa.temp<=300&&pa.initial<=300){
   assert.match(feedIssue(smart,pa,smart.bed),/Materialobergrenze.*320.*300/)
   assert.throws(()=>config(catalog,{id:smart.id,tools:[{material:pa.name}]}),/Materialobergrenze/)
  }
 }
 const neo=byName('Creality Ender-3 V3 Neo'),abs=neo.materials.find(m=>m.name.startsWith('CR-ABS'))
 if(abs?.bedTemps[neo.bed][1]>100){
  assert.match(feedIssue(neo,abs,neo.bed),/100/)
  const ctx=config(catalog,{id:neo.id,tools:[{material:abs.name,overrides:{firstPlate:100}}]})
  assert.equal(+ctx.a.cool_plate_temp_initial_layer,100)
 }
})
const colors=['#142D73','#F5CA30','#4EA59A','#DA4E81','#A475BE','#408AB2','#D9E5CC','#E48737','#222222','#F7F9FA','#55973A','#B63253','#7F4229','#D0C9B0','#8F90D0','#5B7259']
function blocks(e,n,slots,changes={}){
 const q=e.processes.find(x=>x.name===e.proc)
 const h=Math.max(.65,(+q.initial_layer_print_height||.2)+3*(+q.layer_height||.2))
 const tools=Array.from({length:n},(_,i)=>({material:e.fil,color:colors[i],overrides:{flow:1+i/(n-1)*.05}}))
 const models=slots.map((slot,i)=>{
  const x=e.maxX-23-(i%4)*19,y=e.minY+30+Math.floor(i/4)*19
  return {...cube(e,{slot,w:12,h,x,y}),name:'Block '+slot,checkX:x,checkY:y}
 })
 return {id:e.id,models,tools,settings:{skirt_loops:0,print_sequence:'by layer',...changes}}
}
function checkPaths(out,job){
 const {ctx,code,parsed:{chunks,stats:s,layers}}=out
 const {e,n,a}=ctx
 verifyHeads(code,ctx)
 const expected=job.models.map(m=>m.slot-1)
 const commands=[...code.matchAll(/^T(\d+)\b/gm)].map(x=>+x[1])
 const placed=[...new Set(commands)].sort((a,b)=>a-b)
 assert.deepEqual(placed,expected)
 assert.deepEqual([...s.used].sort((a,b)=>a-b),expected)
 assert.equal(s.changes,commands.filter((v,i)=>i>0&&commands[i-1]!==v).length)
 assert.equal(s.violation,null)
 assert.ok(s.total>0&&s.printed>0&&s.maxTemp>0&&s.maxBed>0)
 assert.ok(s.maxTemp<=e.maxTemp&&s.maxBed<=e.maxBed)
 assert.ok(layers.length>=2)
 const hits=job.models.map(()=>[])
 for(const p of chunks)for(let k=0;k<p.length;k+=STRIDE){
  if(p[k+attr.role]!==1||p[k+attr.Z]<=(+a.initial_layer_print_height||.1)+.01)continue
  if(Math.hypot(p[k]-p[k+attr.X],p[k+1]-p[k+attr.Y])<3)continue
  const tool=p[k+attr.tool]
  const [ox,oy]=e.offsets[0]
  const x=(p[k]+p[k+attr.X])/2+ox,y=(p[k+1]+p[k+attr.Y])/2+oy
  const idx=job.models.findIndex(m=>Math.abs(m.checkX-x)<=6.2&&Math.abs(m.checkY-y)<=6.2)
  if(idx<0)continue
  assert.equal(job.models[idx].slot,tool+1)
  hits[idx].push(p[k+attr.flow]/p[k+attr.speed])
 }
 const median=hits.map(arr=>{
  assert.ok(arr.length>=3)
  return arr.sort((a,b)=>a-b)[arr.length>>1]
 })
 const base=job.tools[expected[0]].overrides.flow
 for(let i=0;i<median.length;i++)close(median[i]/median[0],job.tools[expected[i]].overrides.flow/base,.008)
 if(expected.length===1){
  assert.equal(s.changes,0)
  return
 }
 assert.ok(s.changes>=expected.length-1)
 const tower=s.towerBounds
 if(String(job.settings.enable_prime_tower)==='0'){
  assert.ok(!tower)
  return
 }
 assert.ok(tower)
 const size=towerSize(e,n,a,{slots:job.models.map(m=>m.slot),matrix:ctx.matrix,colors:ctx.colors})
 const x=+a.wipe_tower_x[0]+size.dx,y=+a.wipe_tower_y[0]+size.dy
 const inside=tower[0]>=x-.05&&tower[1]>=y-.05&&tower[3]<=x+size.w+.05&&tower[4]<=y+size.d+.05
 assert.ok(inside,JSON.stringify({tower,x,y,size}))
}
for(const e of devices){
 test(e.machine+' · route four objects to four channels',limits,async()=>{
  const job=blocks(e,4,[1,2,3,4])
  const out=await run(job)
  checkPaths(out,job)
  const {code,ctx}=out
  assert.throws(()=>evaluate('T4\n'+code,ctx,job),/Filamentplatz|Filamentwechsel/)
  assert.throws(()=>evaluate('M104 S'+(e.maxTemp+1)+'\n'+code,ctx,job),/Düse/)
  assert.throws(()=>evaluate('M190 S'+(e.maxBed+1)+'\n'+code,ctx,job),/Heizbett/)
  if(e.feeder.kind==='canvas')assert.throws(()=>evaluate(code.replace(/^M6211 .+\r?$/m,''),ctx,job),/Filamentwechsel/)
  if(e.feeder.kind==='qidi')assert.throws(()=>evaluate(code.replace(/^UNLOAD_T\d+.*$/m,''),ctx,job),/Filamentwechsel/)
  if(e.feeder.kind==='qidi'){
   const mismatch=code.replace(/^((?:BOX_)?PRINT_START .*\bEXTRUDER=)(\d+)/m,(_,lead,id)=>lead+((+id+1)%4))
   assert.ok(mismatch!==code,'The selected QIDI channel must occur in the startup macro.')
   assert.throws(()=>evaluate(mismatch,ctx,job),/Filamentplatz/)
  }
  if(e.feeder.paired)assert.throws(()=>evaluate(code.replace(/^M8200 L .+\r?$/m,''),ctx,job),/Filamentwechsel/)
 })
}
for(const e of small){
 test(e.model+' · assign model, support and interface to three distinct slots',limits,async()=>{
  const job=blocks(e,4,[2],{enable_support:1,support_type:'normal(auto)',support_filament:3,support_interface_filament:4})
  const base=cube(e,{slot:2,w:8,d:14,h:4}),cap=cube(e,{slot:2,w:36,d:14,h:1,x:e.cx+13,z:4})
  job.models=[{...base,points:base.points.concat(cap.points)}]
  const {parsed:{stats}}=await run(job)
  assert.deepEqual([...stats.used].sort(),[1,2,3])
  assert.ok(stats.changes>=3)
  assert.equal(stats.violation,null)
  for(const [role,expected] of [[1,1],[10,2],[11,3]]){
   for(let tool=0;tool<4;tool++)assert.equal(stats.materialMM[tool]?.[role]>0,tool===expected,'role '+role+' at slot '+(tool+1))
  }
 })
 test(e.model+' · unchanged external single-filament setup',limits,async()=>{
  const cube=testCube(e)
  const job={id:e.id,models:[cube.model]}
  const out=await run(job)
  const stats=out.parsed.stats
  assert.equal(out.ctx.n,1)
  assert.equal(stats.changes,0)
  assert.deepEqual(stats.used,[0])
  assert.doesNotMatch(out.code,/^(?:T[1-9]\d*|M600|TOOL_CHANGE_START|UNLOAD_T\d+)\b/m)
  assert.ok(checkCube(e,cube,stats).error<.01)
  assert.throws(()=>evaluate(out.code+'\nT1\n',out.ctx,job),/Filamentplatz|Filamentwechsel/)
 })
 for(const slots of [[2,4],[4]]){
  test(e.model+' · preserve slots '+slots.join(', ')+' without reindexing',limits,async()=>{
   const job=blocks(e,4,slots)
   checkPaths(await run(job),job)
  })
 }
}
for(const e of devices.filter(e=>e.cap===16)){
 test(e.machine+' · all sixteen distinct channels',limits,async()=>{
  const job=blocks(e,16,Array.from({length:16},(_,i)=>i+1))
  const out=await run(job)
  checkPaths(out,job)
  assert.ok(out.parsed.stats.changes>=30)
  assert.match(out.code,/^T15\b/m)
  assert.throws(()=>evaluate(out.code+'\nT16\n',out.ctx,job),/Filamentplatz|Filamentwechsel/)
 })
}

for(const name of ['Flashforge AD5X','Elegoo Centauri 2','Creality Ender-3 V3 Neo','Creality Ender-3 V3 Mega','Qidi Q2','Qidi X-Smart 5']){
 const e=byName(name)
 test(e.model+' · fully painted object may omit its base filament',limits,async()=>{
  const desired=blocks(e,4,[2,4])
  const job=structuredClone(desired)
  const second=job.models[1]
  second.slot=1
  second.paint={color:Object.fromEntries(Array.from({length:second.points.length/9},(_,i)=>[i,4]))}
  checkPaths(await run(job),desired)
 })
 test(e.model+' · typed layer action changes exactly from slot 2 to slot 4',limits,async()=>{
  const job=blocks(e,4,[2])
  job.models=[cube(e,{slot:2,h:2.4,w:12})]
  job.events=[{type:'tool',tool:4,z:1.2}]
  const out=await run(job)
  assert.deepEqual(out.parsed.stats.used,[1,3])
  assert.equal(out.parsed.stats.changes,1)
  assert.match(out.code,/^T1\b[\s\S]+^T3\b/m)
 })
 for(const [label,settings] of [['no tower',{enable_prime_tower:0}],['rotated tower with brim',{wipe_tower_rotation_angle:37,prime_tower_brim_width:6}]]){
  test(e.model+' · '+label,limits,async()=>{
   const job=blocks(e,4,[2,4],settings)
   checkPaths(await run(job),job)
  })
 }
}
test('Smart5 · 0.2 mm nozzle and four parts in a central row allow an automatic tower',limits,async()=>{
 const e=byName('Qidi X-Smart 5',.2)
 const job=blocks(e,4,[1,2,3,4])
 job.models=job.models.map((part,i)=>{
  const x=e.cx+(i-1.5)*22
  return {...cube(e,{slot:part.slot,w:12,h:.7,x,y:e.cy}),checkX:x,checkY:e.cy}
 })
 checkPaths(await run(job),job)
})
for(const [model,d,n,settings] of [
 ['Qidi Q2',.2,16,{layer_height:.08}],
 ['Qidi Q2C',.4,16,{prime_volume:120}],
 ['Qidi X-Plus 4',.4,16,{layer_height:.12,prime_tower_brim_width:9}],
 ['Qidi X-Max 4',.4,16,{layer_height:.12,prime_tower_brim_width:12}],
 ['Qidi X-Plus 5',.8,16,{layer_height:.24}]
]){
 test(model+' · sixteen channels with custom prime volume, height or brim',limits,async()=>{
  const e=byName(model,d)
  const job=blocks(e,n,Array.from({length:n},(_,idx)=>idx+1),settings)
  checkPaths(await run(job),job)
 })
}
