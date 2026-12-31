const test=require('node:test')
const assert=require('node:assert/strict')
const {overhangs}=require('../core/paint-overhang.mjs')
const {paintJob}=require('../core/paint-jobs.mjs')
const {annotate,maskTree}=require('../core/annotations.mjs')

const options={angle:45,lo:.2,hi:250,minimum:0,value:1}
const close=(a,b,tolerance=1e-5)=>assert.ok(Math.abs(a-b)<tolerance,a+' ≈ '+b)
function underside(x,z,size=2){
 return [x,0,z, x,size,z, x+size,0,z, x,size,z, x+size,size,z, x+size,0,z]
}
function select(points,params={},cache={}){
 return overhangs(points,{...options,...params},cache)
}

test('overhangs · first layer is excluded, horizontal ledges use the upper bound inclusively',()=>{
 const points=new Float32Array([...underside(0,.28),...underside(3,.32),...underside(6,5),0,0,9,2,0,9,0,2,9])
 const r=select(points,{angle:90,lo:.28,hi:.32})
 assert.deepEqual([...r.faces],[2,3])
 assert.deepEqual(r.metrics,{islands:1,found:1,selectedArea:4,projected:4})
 assert.equal(select(points,{lo:.15}).metrics.found,3)
 assert.throws(()=>select(points,{angle:0}))
 assert.throws(()=>select(points,{lo:2,hi:2}))
 assert.throws(()=>select(points,{minimum:-1}))
})

test('overhangs · clip a 45 degree triangle on both sides before measuring and applying',()=>{
 const points=new Float32Array([0,0,0, 0,2,0, 2,0,2])
 const cache={}
 const chosen=select(points,{lo:.5,hi:1.5},cache)
 close(chosen.metrics.selectedArea,Math.SQRT2)
 close(chosen.metrics.projected,1)
 assert.equal(select(points,{angle:46},cache).metrics.found,0)
 assert.equal(select(points,{lo:.5,hi:1.5,minimum:1.42},cache).metrics.islands,0)
 const model={id:'a',slot:1,points,paint:{color:{},support:{},seam:{}}}
 const r=paintJob([model],{mode:'overhang',kind:'support',options:{...options,lo:.5,hi:1.5,resolution:.03}})
 assert.equal(r.edits,1)
 close(r.area,Math.SQRT2,.045)
 assert.ok(r.assignments[0].paint.detail.support[0])
})

test('overhangs · minimum area applies to entire connected components and respects clipped edges',()=>{
 const p=new Float32Array([...underside(0,5),...underside(4,5,1)])
 const r=select(p,{minimum:3})
 assert.equal(r.metrics.found,2)
 assert.equal(r.metrics.islands,1)
 assert.deepEqual([...r.faces],[0,1])
 const valley=new Float32Array([0,0,0, 0,2,0, 2,0,2, 0,2,0, 0,0,0, -2,0,2])
 assert.equal(select(valley,{lo:.2}).metrics.found,2)
 const raised=valley.map((v,i)=>i%3===2?v+1:v)
 assert.equal(select(raised).metrics.found,1)
})

test('overhangs · protecting existing mixed subfaces leaves support blockers in place',()=>{
 const model={id:'s',slot:1,points:new Float32Array(underside(0,3)),paint:{color:{},support:{1:2},seam:{}}}
 annotate(model.paint,'support',0,{splits:3,side:0,parts:[2,0,1,0]})
 const run=(o)=>paintJob([model],{kind:'support',mode:'overhang',options:{...options,...o}})
 const r=run({protect:true})
 assert.equal(r.edits,1)
 close(r.area,1)
 assert.deepEqual(maskTree(r.assignments[0].paint,'support',0).parts,[2,1,1,1])
 assert.equal(r.assignments[0].paint.support[1],2)
 const all=run({protect:false})
 assert.equal(all.edits,2)
 close(all.area,3.5)
 assert.deepEqual(all.assignments[0].paint.support,{0:1,1:1})
 const erase=run({value:0,protect:true})
 assert.deepEqual(erase.assignments[0].paint.support,{})
 assert.deepEqual(maskTree(model.paint,'support',0).parts,[2,0,1,0])
})
