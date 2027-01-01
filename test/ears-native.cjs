// Optional digital integration. Requires the local printer profile package
// and both slicer executables. No connection to a printer is made.
'use strict'
const assert=require('node:assert/strict')
const os=require('node:os')
const path=require('node:path')
const {randomUUID}=require('node:crypto')
const {init}=require('../core/catalog.cjs')
const {slice}=require('../core/native.cjs')
const {compileProject}=require('../core/project.cjs')
const {effective}=require('../core/options.mjs')
const {read3MF}=require('../core/three-mf.mjs')
const {unzipSync,strFromU8}=require('../lib/fflate.js')
const {profileEars,earDefaults,earProcess}=require('../core/ears-shape.mjs')
const {earsSample}=require('../core/ears-sample.mjs')
const {layoutEars,designEars}=require('../core/ears-geometry.mjs')
const {suggestions,nearestEar}=require('../core/ears-outline.mjs')
const {attachEars,separateEars,recallEars}=require('../core/ears-build.mjs')
const {firstMotion,baselineLayout}=require('../core/ears-motion.mjs')
const {proveEars,automaticContacts}=require('../core/ears-proof.mjs')
const parent=process.env.SLICER_TEST_DIR||os.tmpdir()
const catalog=init({base:path.join(parent,'ears-empty-'+randomUUID())})
const ids=process.argv.length>2?process.argv.slice(2):
 ['Creality/Creality K1 0.4 nozzle','Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle']

async function study(id){
 const machine=catalog.meta(id),{cx,cy}=machine
 const preferences=profileEars(machine,effective(machine,machine.proc,{}))
 const style=earDefaults(preferences),settings=earProcess(preferences)
 const rows=[]
 const parts=(await earsSample(cx,cy)).map(m=>({...m,slot:1,role:'part'}))
 const source={models:parts,bed:machine,tools:1}
 const run=async(models,values=settings)=>{
  const raw=await slice(catalog,{id,models,settings:values},{geometry:true,background:true,timeout:90000,parent})
  assert.ok(raw.code.length>200)
  return firstMotion(raw.code,preferences)
 }
 function row(name,motion,proof){
  const {grams,seconds,footprint,length,adhesion,layers}=motion.summary
  rows.push({name,grams,seconds,footprint,length,adhesion,layers,area:proof?.area,contact:proof?.contact})
 }
 const reference=await run(parts)
 row('Ohne Rand',reference)
 const layout=baselineLayout(await layoutEars(source,preferences),reference)
 const outer=await run(parts,earProcess(preferences,'outer'))
 const corners=await run(parts,earProcess(preferences,'corners'))
 for(const [name,value] of [['Außenrand',outer],['Auto-Ohren',corners]]){
  assert.ok(value.summary.adhesion>100)
  assert.ok(value.summary.footprint>reference.summary.footprint)
  row(name,value)
 }
 const check=async(name,points)=>{
  const design=await designEars(layout,points,source)
  const models=attachEars(parts,design,preferences)
  const motion=await run(models)
  const proof=proveEars(reference,motion,layout,design)
  assert.equal(proof.checks.length,points.length)
  assert.deepEqual(proof.checks.map(c=>[c.id,c.kind,c.expected]),
    design.items.map(({point,area})=>[point.id,point.kind,area]))
  assert.ok(proof.checks.every(c=>c.contact>.55&&c.area>8&&c.paths>0&&c.detached<.25&&c.second<.25))
  assert.ok(motion.summary.footprint>reference.summary.footprint)
  assert.ok(motion.summary.grams>=reference.summary.grams)
  if(points.some(p=>p.kind==='ear'))assert.ok(motion.summary.adhesion>65)
  else assert.equal(motion.summary.adhesion,0)
  row(name,motion,proof)
  return {design,models,motion,proof}
 }
 for(const kind of ['ear','disc','tab']){
  const points=suggestions(layout,{...style,kind},[],4)
  assert.equal(points.length,4)
  const {motion}=await check(kind,points)
  assert.ok(motion.summary.grams<outer.summary.grams)
 }
 const mark=(id,x,y,extra)=>({id,...style,...nearestEar(layout,{x:cx+x,y:cy+y},0,.04),...extra})
 await check('Kante',[mark(1,-41,0)])
 await check('Außenversatz',[mark(1,30,-5,{out:3.75})])
 await check('Schräger Steg',[mark(1,-41,0,{kind:'tab',span:4,turn:-24,neck:1.75})])
 const points=suggestions(layout,style,[],4).map((p,i)=>({...p,kind:['disc','ear','tab','ear'][i]}))
 const combo=await check('Gemeinsame Baugruppe',points)
 const outerReach=automaticContacts(outer,layout,combo.design)
 const autoReach=automaticContacts(corners,layout,combo.design)
 assert.equal(outerReach.hits,4)
 assert.ok(autoReach.hits<outerReach.hits)
 const basic={id,models:parts,settings:{}}
 const edited={id,models:combo.models,settings,independent:true}
 const full=compileProject(catalog,{plates:[basic,edited],current:1})
 const files=unzipSync(full.data),text=strFromU8(files['Metadata/brim_ear_points.txt'])
 assert.match(text,/^brim_points_format_version=0\nobject_id=3\|[-\d. ]+\n$/)
 assert.equal(text.trim().split('|')[1].split(' ').length,8)
 const bare=compileProject(catalog,{plates:[edited],includeProfile:false})
 assert.ok(!unzipSync(bare.data)['Metadata/brim_ear_points.txt'])
 assert.ok(!read3MF(bare.data).parts.some(p=>p.ears))
 const reopened=read3MF(full.data)
 assert.equal(reopened.current,1)
 assert.deepEqual(reopened.warnings,[])
 const models=reopened.parts.filter(m=>m.plate===1)
 assert.equal(models.filter(m=>m.ears).length,3)
 // A print-path comparison by itself would miss a misplaced or lost part.
 assert.equal(models.length,combo.models.length)
 for(const original of combo.models){
  const copy=models.find(m=>m.name===original.name)
  assert.ok(copy,'Missing part after export: '+original.name)
  assert.equal(copy.slot,original.slot)
  assert.equal(copy.points.length,original.points.length)
  let deviation=0
  for(let i=0;i<original.points.length;i++)deviation=Math.max(deviation,Math.abs(original.points[i]-copy.points[i]))
  assert.ok(deviation<.00003,original.name+' vertex drift '+deviation)
 }
 const split=separateEars(models)
 assert.equal(split.source.length,2)
 assert.equal(split.stale,0)
 const restored=recallEars(layout,split.entries)
 assert.equal(restored.points.length,points.length);assert.equal(restored.stale,0)
 const rerun=await run(models,reopened.sheets[1].processProfile.settings)
 const checked=proveEars(reference,rerun,layout,combo.design)
 for(const row of checked.checks){
  const first=combo.proof.checks.find(c=>c.id===row.id)
  assert.equal(row.kind,first.kind)
  assert.equal(row.expected,first.expected)
  assert.ok(Math.abs(row.area-first.area)<3,JSON.stringify({id,first,row}))
 }
 assert.ok(Math.abs(checked.area-combo.proof.area)<3,JSON.stringify({id,before:combo.proof,after:checked}))
 assert.ok(checked.checks.every(c=>c.contact>.55&&c.area>8&&c.paths>0&&c.detached<.25&&c.second<.25))
 assert.ok(Math.abs(rerun.summary.grams-combo.motion.summary.grams)<.03)
 row('3MF-Rundreise',rerun,checked)
 console.log(JSON.stringify({profile:id,settings:preferences,outerReach,autoReach,rows}))
}
;(async()=>{for(const id of ids)await study(id)})().catch(error=>{console.error(error);process.exitCode=1})
