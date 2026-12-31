'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {backend,create,asPoints}=require('../core/solid.mjs')
const {extent,topology}=require('../core/inspect.mjs')
const {boreOptions,planRoof,planRecess,boreCoupon,locateBores,modifyBores,suggestedAngle}=require('../core/bores.mjs')
const {boreOutline,boreSurfaces}=require('../core/bore-surfaces.mjs')
const close=(a,b,tol=1e-4)=>assert.ok(Math.abs(a-b)<tol,String(a)+' ≠ '+b)
const fresh=async options=>{
 const src=await boreCoupon(options),detected=locateBores(src)
 return {src,detected,ids:detected.items.map(c=>c.id)}
}
function closed(p){
 assert.ok(p instanceof Float32Array)
 assert.ok(p.every(Number.isFinite))
 const {open,nonmanifold,reverse}=topology(p)
 assert.equal(open+nonmanifold+reverse,0)
}

test('round holes and inverted counterbores survive in-plane rotation',async()=>{
 for(const angle of [0,1.3,25.22,60,89.999,90,120,165,-175]){
  const {src,detected:d}=await fresh({angle})
  assert.equal(d.items.length,3)
  const roofs=d.items.filter(h=>h.kind==='roof').sort((a,b)=>a.radius-b.radius)
  close(roofs[0].radius,4)
  close(roofs[1].radius,7)
  const recess=d.items.find(c=>c.kind==='step')
  close(recess.radius,6)
  close(recess.inner,2.4)
  assert.equal(d.holes,4)
  for(const c of d.items){
   const lines=boreOutline(c)
   assert.equal(lines.length,6*c.segments)
   assert.ok(lines.every(Number.isFinite))
  }
  closed(src)
 }
})
test('roof lines retain the bore clearance even when the requested flat is too wide',async()=>{
 const {detected}=await fresh({shape:'roof'})
 const c=detected.items[0]
 for(let angle=30;angle<=70;angle+=2)for(const bridge of [0,.001,.7,1.8,20]){
  const plan=planRoof(c,{angle,bridge})
  const {peak,bridge:b,tip,scale,y,half,rise,overlap}=plan
  close(peak-c.radius,rise)
  close(tip-half*scale,y)
  close(tip-b*.5*scale,peak)
  assert.ok(b<=bridge&&b<=plan.maxBridge)
  assert.ok(peak>=c.radius&&overlap>=0&&overlap<=1)
  for(let i=0;i<101;i++){
   const x=c.radius*i/100
   const ordinate=Math.sqrt(Math.max(0,c.radius**2-x*x))
   assert.ok(Math.min(peak,tip-x*scale)>=ordinate-1e-6)
  }
 }
 assert.ok(suggestedAngle(.28,.42)>suggestedAngle(.12,.42))
})
test('bridging layers start at the first positive slice above the shoulder',async()=>{
 const c=(await fresh({shape:'step'})).detected.items[0]
 for(const layer of [.08,.12,.16,.2,.24,.28,.32]){
  for(const first of [.14,.18,.2,.24,.3]){
   const p=planRecess(c,{layer,first})
   const z=c.end[2]
   assert.ok(p.firstTop-layer*.5>z-1e-6)
   assert.ok(p.firstTop-1.5*layer<=z+.00001)
   close(p.firstTop,first+(p.firstLayer-1)*layer)
   close(p.h2-p.h1,layer)
   assert.ok(p.r>c.inner)
  }
 }
 assert.throws(()=>planRecess(c,{step:false}),/Schicht/)
 assert.throws(()=>planRecess({...c,depth:.2}),/Material/)
 assert.throws(()=>planRecess({...c,innerMax:5}),/Breite/)
})
test('closed, subtractive copy with visible roof and step faces, original remains intact',async()=>{
 for(const angle of [0,31,90,-108]){
  const {src,detected,ids}=await fresh({angle})
  const old=src.slice(),progress=[]
  const result=await modifyBores(src,detected,ids,{angle:47,bridge:.7,turn:40},e=>progress.push(e.done))
  assert.deepEqual(src,old)
  assert.deepEqual(progress,[0,1,2])
  assert.equal(result.done,3)
  assert.ok(result.removed>0)
  close(result.removed,result.results.reduce((sum,row)=>sum+row.removed,0),.02)
  closed(result.points)
  for(const key of ['minX','minY','minZ','maxX','maxY','maxZ'])close(extent(result.points)[key],extent(src)[key],.002)
  for(const row of result.results){
   assert.ok(row.ok)
   assert.ok(row.removed>0)
   assert.ok(boreSurfaces(result.points,detected,row)?.length>9)
   if(row.plan.kind==='step')assert.ok(row.plan.contact>.45&&row.plan.contact<.75)
  }
  // Numerical tolerance only. No added solid may obstruct the old free bore.
  const m=await backend(),before=create(m,src),after=create(m,result.points)
  const added=after.subtract(before)
  try{assert.ok(Math.abs(added.volume())<.005)}finally{added.delete();before.delete();after.delete()}
 }
})
test('thin roofs and sealed internal obstructions are rejected even with a clear rim',async()=>{
 const thin=await fresh({shape:'roof',roof:1})
 const out=await modifyBores(thin.src,thin.detected,thin.ids,{wall:1})
 assert.equal(out.done,0)
 assert.equal(out.points,undefined)
 assert.match(out.results[0].error,/Restwand/)
 const m=await backend()
 const {src}=await fresh({shape:'roof'})
 const base=create(m,src),box=m.Manifold.cube([1.5,2,.75]),hole=box.translate([-.75,-.7,20.6])
 const altered=base.subtract(hole)
 try{
  const p=asPoints(altered),d=locateBores(p)
  assert.equal(d.items.length,1)
  const blocked=await modifyBores(p,d,[1],{angle:48,wall:1.4})
  assert.equal(blocked.done,0)
  assert.ok(blocked.results[0].deficit>.1)
  assert.match(blocked.results[0].error,/Hohlraum/)
  const clear=await modifyBores(p,d,[1],{angle:36,wall:.8})
  assert.equal(clear.done,1)
 }finally{altered.delete();hole.delete();box.delete();base.delete()}
})
test('coplanar original edges and small counterbore are left unchanged if deselected',async()=>{
 const {src,detected}=await fresh({})
 const id=detected.items.find(h=>h.kind==='roof'&&h.radius>5).id
 const result=await modifyBores(src,detected,[id])
 assert.equal(result.done,1)
 const d=locateBores(result.points)
 assert.ok(d.items.some(c=>c.kind==='step'))
 assert.ok(d.items.some(c=>c.kind==='roof'&&c.radius<5))
 assert.ok(!d.items.some(c=>c.kind==='roof'&&c.radius>5))
})
test('rejects stale choices and incomplete or non-finite data before any operation',async()=>{
 for(const choice of [{bridge:NaN},{line:0},{angle:90},{wall:-1},{layer:Infinity},{turn:181}])assert.throws(()=>boreOptions(choice))
 assert.throws(()=>locateBores(new Float32Array([0,1,2])))
 const {src,detected}=await fresh({shape:'roof'})
 for(const choice of [[],[1,1],[9],Array(61).fill(1)])await assert.rejects(modifyBores(src,detected,choice))
 src[4]=NaN
 assert.throws(()=>locateBores(src),/Koordinaten/)
})
