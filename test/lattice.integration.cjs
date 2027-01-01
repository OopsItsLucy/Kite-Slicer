'use strict'
// Two independent slicers, two orientations, a sealed channel and a negative control.
const {test}=require('node:test'), assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {init}=require('../core/catalog.cjs'),{slice}=require('../core/native.cjs')
const {effective}=require('../core/options.mjs')
const {latticeSample}=require('../core/lattice-sample.mjs')
const {latticeSource,latticeField}=require('../core/lattice-surfaces.mjs')
const {latticeRequest,profileLattice,latticeProcess}=require('../core/lattice-profile.mjs')
const {latticeLayout}=require('../core/lattice-layout.mjs')
const {latticeBuild}=require('../core/lattice-build.mjs')
const {latticeMotion,latticeCompare,latticeProof,latticeLayer}=require('../core/lattice-motion.mjs')
const catalog=init()
for(const id of ['Creality/Creality K1 0.4 nozzle','Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle']){
 for(const standing of [false,true])test('Lattice slice · '+id+' · standing '+standing,async t=>{
  const e=catalog.meta(id),settings=profileLattice(e,effective(e,e.proc,{}))
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kite-lattice-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const run=async points=>{
   const result=await slice(catalog,{id,models:[{name:'Probe',slot:1,points}],settings:latticeProcess(settings)},{geometry:true,background:true,parent:dir,timeout:85000})
   return latticeMotion(result.code,settings)
  }
  const points=await latticeSample(e.cx,e.cy,standing)
  const source=await latticeSource(points,settings),field=await latticeField(source)
  const layout=await latticeLayout(field,latticeRequest(settings,standing),true)
  const {points:changed}=await latticeBuild(source,field,layout)
  const before=await run(points),after=await run(changed)
  const {proof,grams,seconds}=latticeCompare(before,after,field,layout)
  assert.equal(latticeProof(before,field,layout).ok,false)
  assert.equal(proof.ok,true)
  assert.equal(proof.valid,layout.count)
  assert.ok(proof.checked>100)
  assert.ok(Number.isFinite(grams)&&Number.isFinite(seconds))
  const c=proof.cells[0]
  const cross=latticeLayer(after,field,layout,Math.floor((c.first+c.last)/2))
  assert.ok(cross.holes.length&&cross.strokes.length)
 })
}
