const assert=require('node:assert/strict')
const test=require('node:test')
const {precisionSection,sectionHatches}=require('../core/precision-section.mjs')
const {precisionPlacement}=require('../core/precision-align.mjs')
const {block,revolved}=require('./precision-fixtures.cjs')
const close=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,a+' ≈ '+b)

test('precision sections · kept side, axes, perimeter and vertices exactly on the cutting plane',()=>{
 const points=block()
 for(const reverse of [false,true])for(const axis of [0,1,2]){
  const level=axis===2?6:0
  const s=precisionSection(points,{axis,level,reverse})
  assert.equal(s.closed,true)
  assert.equal(s.contours,1)
  close(s.area,[216,336,504][axis])
  close(s.length,[60,80,92][axis])
  for(let i=axis;i<s.lines.length;i+=3)close(s.lines[i],level)
  assert.ok(sectionHatches(s,.5).length>0)
 }
 close(precisionSection(points,{level:0}).area,0)
 close(precisionSection(points,{level:0,reverse:true}).area,504)
 close(precisionSection(points,{level:12}).area,504)
 close(precisionSection(points,{level:12,reverse:true}).area,0)
})

test('precision sections · true faceted bore area excludes voids and hatching stays on material',()=>{
 const points=revolved({segments:96})
 const s=precisionSection(points,{level:0})
 assert.equal(s.contours,2)
 const expected=48*Math.sin(Math.PI/48)*(14*14-3*3)
 close(s.area,expected,.0001)
 const hatch=sectionHatches(s,.45)
 assert.ok(hatch.length>400)
 for(let i=0;i<hatch.length;i+=6)for(const t of [0,.25,.5,.75,1]){
  const x=hatch[i]+t*(hatch[i+3]-hatch[i])
  const y=hatch[i+1]+t*(hatch[i+4]-hatch[i+1])
  assert.ok(Math.hypot(x,y)>=3*Math.cos(Math.PI/96)-1e-5)
 }
 for(const axis of [0,1]){
  const r=precisionSection(points,{axis,level:0})
  assert.equal(r.contours,2)
  close(r.area,524)
 }
})

test('precision sections · preview rotation and translation are reflected in model coordinates',()=>{
 const pose=precisionPlacement({id:'m',kind:'face',normal:[1,0,0],point:[14,0,6],center:[14,0,6]},null,{mode:'bed',bedCenter:[100,100]})
 const s=precisionSection(block(),{level:26,pose})
 close(s.area,216)
 for(let i=2;i<s.lines.length;i+=3)close(s.lines[i],26)
 const empty=precisionSection(block(),{level:26})
 assert.equal(empty.lines.length,0)
 const r=precisionSection(block(),{level:26,pose,visit:fn=>{for(let i=11;i>=0;i--)fn(i)}})
 close(r.area,s.area)
})

test('precision sections · interrupted, oversized and degenerate cuts do not fabricate an area',()=>{
 const open=precisionSection(block().subarray(9),{level:6})
 assert.equal(open.closed,false)
 assert.equal(open.area,null)
 assert.equal(sectionHatches(open).length,0)
 const many=precisionSection(block(),{level:6,limit:4})
 assert.equal(many.busy,true)
 assert.equal(many.area,null)
 assert.throws(()=>precisionSection(block(),{axis:4}))
})
