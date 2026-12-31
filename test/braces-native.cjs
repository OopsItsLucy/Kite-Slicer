// Optional digital integration suite. Run with the local profile pack and
// both native engines available. It never submits jobs to a device.
'use strict'
const assert=require('node:assert/strict')
const os=require('node:os')
const path=require('node:path')
const {randomUUID}=require('node:crypto')
const {init}=require('../core/catalog.cjs')
const {slice}=require('../core/native.cjs')
const {effective}=require('../core/options.mjs')
const {braceProcess,profileBraces,newBrace}=require('../core/braces-profile.mjs')
const {bracesSample}=require('../core/braces-sample.mjs')
const {createBraceContext}=require('../core/braces-geometry.mjs')
const {motionInput,referenceMotion,analyseMotion}=require('../core/braces-motion.mjs')
const {proposeBraces}=require('../core/braces-suggest.mjs')
const {proveBraces}=require('../core/braces-proof.mjs')

const parent=process.env.SLICER_TEST_DIR||os.tmpdir()
const catalog=init({base:path.join(parent,'braces-empty-'+randomUUID())})
const ids=['Creality/Creality K1 0.4 nozzle','Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle']

async function profile(id){
 const meta=catalog.meta(id),settings=profileBraces(meta,effective(meta,meta.proc,{}))
 const {cx,cy}=meta
 const rows=[]
 async function study(name,points,build){
  const origin={name:'Brückenprobe',slot:1,group:'test',role:'part',points}
  const context=await createBraceContext([origin],meta)
  const run=async(design,params=settings,automatic=false)=>{
   const models=[origin,...(design?.trees||[]).map(t=>({name:'Stamm '+t.id,slot:1,group:'test',role:'part',points:t.points}))]
   const raw=await slice(catalog,{id,models,settings:braceProcess(params,automatic)},{geometry:true,background:true,timeout:90000,parent})
   assert.ok(raw.code.length>200)
   return raw.code
  }
  try{
   const reference=referenceMotion(await run(),settings)
   const check=async(variant,families,params=settings)=>{
    const design=context.layout(families,reference,params)
    const result=proveBraces(await run(design,params),reference,design)
    assert.equal(result.checks.length,design.tips.length)
    for(const c of result.checks){
     assert.ok(c.area>0&&c.paths>0)
     assert.ok(Math.abs(c.gap-params.layer*params.gap)<.001)
     assert.equal(c.target-c.top,params.gap+1)
    }
    assert.ok(result.checked>0&&result.paths>result.checked)
    const {grams,longest,longestLoose,area}=result.summary
    rows.push({name,variant,grams,longest,longestLoose,area})
    return result
   }
   await build({context,reference,run,check})
  }finally{context.close()}
 }
 const mk=(i,x,y,shape,z=22)=>newBrace(i,{x:cx+x,y:cy+y,z},settings,shape)
 await study('Brücke',bracesSample({center:[cx,cy]}),async({context,reference,run,check})=>{
  const auto=analyseMotion(motionInput(await run(null,settings,true)),settings,true).summary
  for(const [variant,summary] of [['ohne',reference.summary],['automatisch',auto]]){
   const {grams,longest,longestLoose}=summary
   rows.push({name:'Brücke',variant,grams,longest,longestLoose})
  }
  assert.ok(reference.summary.longest>34&&reference.summary.longestLoose>14)
  const suggestions=proposeBraces(context,reference)
  assert.equal(suggestions.length,2)
  for(const gap of [1,2]){
   const result=await check(gap+' frei',suggestions,{...settings,gap})
   assert.ok(result.summary.area>45&&result.summary.longest<19&&result.summary.longestLoose<1.5)
   assert.ok(result.summary.grams<auto.grams&&result.summary.grams>reference.summary.grams)
  }
  const f=mk(1,-8,-4.2,'bridge')
  f.contacts.push(mk(2,-8,4.2,'bridge').contacts[0]);f.base.y=cy
  for(const p of f.contacts)p.span=7.6
  f.style='rib'
  await check('Zwei Äste',[f])
  const mixed=[mk(1,-17,0,'pad'),mk(2,-8,0,'pin'),mk(3,1,0,'bridge')]
  mixed[1].style='rib';mixed[2].style='hollow'
  mixed[0].base.y-=4;mixed[1].base.y+=6;mixed[2].base.y+=1
  await check('Geneigt mit Hohlkern',mixed)
 })
 const inclined=bracesSample({center:[cx,cy]})
 for(let i=0;i<inclined.length;i+=3)if(inclined[i]>cx+16&&inclined[i+2]>=22)inclined[i+2]+=(inclined[i]-cx-16)*.44
 await study('Schräge',inclined,async({check})=>{
  const result=await check('Höhenlinie',[mk(1,24,0,'bridge',25.52)])
  assert.ok(result.summary.area>.8)
 })
 await study('Niedrig',bracesSample({center:[cx,cy],height:3.6}),async({check})=>{
  await check('Kompakt',[mk(1,-8,0,'pad',3.6)])
 })
 console.log(JSON.stringify({profile:id,first:settings.first,layer:settings.layer,rows}))
}
;(async()=>{for(const id of ids)await profile(id)})().catch(error=>{console.error(error);process.exitCode=1})
