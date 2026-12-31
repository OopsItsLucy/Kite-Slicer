'use strict'
// Explicit public-profile integration suite. No device or user setup is read.
// Run with the native assets available: node --test test/diagnosis-native.cjs
const test=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const os=require('node:os')
const {randomUUID}=require('node:crypto')
const {init}=require('../core/catalog.cjs')
const {slice}=require('../core/native.cjs')
const {parseMotion}=require('../core/motion.mjs')
const {generateTrial}=require('../core/calibration.mjs')
const {labContext,labDefaults,planLab,labMatrixAt}=require('../core/lab-plan.mjs')
const {labGeometry}=require('../core/lab-geometry.mjs')
const {diagnosisPlan,diagnosisProject}=require('../core/diagnosis-plan.mjs')
const {scanDiagnosis}=require('../core/diagnosis-motion.mjs')
const {compareDiagnosis}=require('../core/diagnosis-compare.mjs')
const {diagnosisCSV,diagnosisSource}=require('../core/diagnosis-report.mjs')
const {readCSV}=require('../core/table.mjs')

const source=init({base:path.join(os.tmpdir(),'slicer-diagnosis-'+randomUUID())})
const ids={
 k1:'Creality/Creality K1 0.4 nozzle',a1:'BBL/Bambu Lab A1 0.4 nozzle',cfs:'Creality/Creality K1_CFS-C 0.4 nozzle',
 mk:'Prusa/Prusa MK4 0.4 nozzle',ace:'Anycubic/Anycubic Kobra 3 0.4 nozzle'
}
const tests={
 first:['adhesion','first','scale'],brim:['warp','edge','scale'],wall:['extrusion','quick','scale'],
 top:['extrusion','top','scale'],travel:['stringing','travel','fit'],overhang:['overhang','lip','slope'],
 bridge:['overhang','bridge','bridge'],support:['overhang','support','bridge',{enable_support:'1',bridge_no_support:'0',support_type:'normal(auto)'}],
 back:['seam','stripe','seam'],aligned:['seam','scattered','seam',{seam_position:'random'}],
 hole:['fit','hole','fit',{}, {x:'5.0',y:'5.0',target:'5.2'}],
 elephant:['elephant','base','scale',{}, {axis:'X',x:'20.2',target:'20'}]
}
function origin(meta,v){
 return v.points.map((x,i)=>i%3===0?x+meta.cx:i%3===1?x+meta.cy:x)
}
function build(id,key,more={}){
 const [kind,answer,trial,settings={},params={}]=tests[key]
 const meta=source.meta(ids[id])
 const tools=[{color:'#AACCFF',material:meta.fil,overrides:{}}]
 const ctx={meta,material:meta.materials.find(t=>t.name===meta.fil),tool:tools[0],slot:1,tools}
 const parts=generateTrial(trial,ctx,key==='hole'?{start:.1,step:.15}:{}).parts
 // Borrow geometry only. Do not copy calibration events, object overrides or
 // test-specific profiles into the unrelated synthetic production project.
 const selected=key==='support'?parts.slice(-1):['hole','back','aligned'].includes(key)?parts.slice(0,1):parts
 const models=selected.map(v=>({role:'part',name:v.name,slot:1,points:origin(meta,v)}))
 const setup={id:meta.id,process:meta.proc,tools,bed:meta.bed,autoTower:true,machine:{},settings:{...settings,...more.settings}}
 const plate={id:'fixture',models,events:[]}
 const state=diagnosisProject({meta,plate,setup})
 const p=diagnosisPlan(state,kind,answer,{...params,...more.params})
 const job=variant=>({...setup,models,settings:variant?p.settings:setup.settings})
 return {state,p,job}
}
async function inspect(input,job){
 const native=await slice(source,job,{geometry:true,background:true,timeout:60000})
 return scanDiagnosis(input,native.parsed||parseMotion(native.code))
}
for(const id of ['k1','a1','mk','ace']){
 for(const key of id==='k1'||id==='a1'?Object.keys(tests):['support','wall']){
  test('Actual layer proof · '+id+' · '+key,async()=>{
   const {p,state,job}=build(id,key)
   const input={kind:p.kind,answer:p.answer,slot:1,axis:p.measure?.axis}
   const original=structuredClone(state.setup)
   const before=await inspect(input,job(false))
   const after=await inspect(input,job(true))
   const proof=compareDiagnosis(p,before,after)
   assert.deepEqual(state.setup,original)
   assert.equal(before.metric,key)
   assert.ok(before.layers>0&&before.grams>0&&before.seconds>0)
   assert.equal(after.slot,1)
   assert.equal(compareDiagnosis(p,before,before).proven,false,'No motion change must remain ineligible')
   // Different route planners can increase the number of projected crossing
   // segments. An enabled option alone cannot establish effectiveness.
   if(key==='travel')assert.equal(proof.proven,before.value>after.value)
   else assert.equal(proof.proven,true,proof.reason)
   if(proof.proven){
    assert.ok(proof.spot>0&&proof.spot<=before.layers)
    const result={input,source:diagnosisSource(state),plan:p,before,after,proof,when:100000}
    const [head,...rows]=readCSV(diagnosisCSV(result))
    assert.ok(rows.every(row=>head.length===row.length))
    assert.equal(rows.length,before.layers+after.layers)
   }
   if(key==='hole'){
    assert.equal(proof.data.count,6)
    assert.ok(Math.abs((proof.data.after-proof.data.before)-.2)<.02)
   }
   if(key==='elephant')assert.ok(Math.abs(proof.data.before-proof.data.after-.2)<.02)
   if(key==='aligned'||key==='back')assert.ok(proof.data.moved>10)
   if(key==='first')assert.ok(Math.abs(before.value*.8-after.value)<.05)
  })
 }
}
test('A bore measurement cannot pass for a post or an unrelated diameter',async()=>{
 const {p,job}=build('k1','hole',{params:{target:10,x:9.8,y:9.8}})
 const a=await inspect(p,job(false)),b=await inspect(p,job(true))
 const proof=compareDiagnosis(p,a,b)
 assert.equal(proof.proven,false)
 assert.match(proof.reason,/Sollmaß/)
})
test('Directional changes use the actual slot order on a CFS-C project',async()=>{
 const meta=source.meta(ids.cfs)
 const tools=['#323331','#EEEEEE','#3344CC','#E84510'].map(color=>({material:meta.fil,color,overrides:{}}))
 const setup={id:meta.id,process:meta.proc,tools,bed:meta.bed,autoTower:true,machine:{},settings:{}}
 const ctx=labContext({meta,setup})
 const plan=planLab(ctx,{...labDefaults(ctx,'purge',4),target:2})
 const g=labGeometry(plan,meta,1)
 const models=g.parts.map(v=>({...v,points:origin(meta,v)}))
 const report=await inspect({kind:'color',answer:'tint',slot:4},{...setup,models,settings:g.settings,matrix:labMatrixAt(ctx,plan,1)})
 assert.equal(report.value,1)
 assert.equal(report.changes.length,1)
 const [transition]=report.changes
 assert.equal(transition.from,4)
 assert.equal(transition.to,2)
 assert.equal(report.series[transition.first-1].value,1)
})
