'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {backend,asPoints}=require('../core/solid.mjs')
const {topology,extent,facets,scan}=require('../core/inspect.mjs')
const {cutFrame,toLocal,fromLocal,suggestCuts,belowFraction}=require('../core/parting.mjs')
const {cutJoint,manufacturing,inside,normalizeJoint,distribute}=require('../core/joint.mjs')
const near=(x,y,t=.0001)=>assert.ok(Math.abs(x-y)<t,x+' ≈ '+y)
const volume=p=>facets(p).volume
function closed(parts){
 for(const p of parts){
  const t=topology(p)
  assert.deepEqual([t.open,t.reverse,t.nonmanifold],[0,0,0])
  assert.ok(volume(p)>0)
 }
}
async function solid(fn){
 const engine=await backend()
 const all=[]
 const keep=x=>{all.push(x);return x}
 try{return asPoints(fn(engine.Manifold,keep))}
 finally{for(const t of all)t.delete()}
}
const cube=()=>solid((M,k)=>k(k(M.cube([80,50,24],true)).translate([90,94,12])))
test('Plane frames transform an arbitrary reference back into the original coordinate frame',async()=>{
 const p=await cube()
 for(let axis=0;axis<3;axis++)for(const a of [-65,0,45]){
  const frame=cutFrame(p,{axis,a,b:31,at:.35})
  const m=toLocal(frame)
  const local=new Float32Array(p.length)
  for(let i=0;i<p.length;i+=3)for(let k=0;k<3;k++)local[i+k]=m[k]*p[i]+m[k+4]*p[i+1]+m[k+8]*p[i+2]+m[k+12]
  const q=fromLocal(local,frame)
  for(let i=0;i<p.length;i++)near(p[i],q[i])
  near(-extent(local).minZ,frame.distance)
 }
 near(belowFraction(0,0,10,5),.75)
 near(belowFraction(0,10,10,5),.25)
 near(belowFraction(2,2,2,2),0)
})
test('Cut-face plan conserves volume and reorients both sides to the build surface',async()=>{
 const source=await cube()
 for(const plane of [{axis:0},{axis:1,a:17,b:-11},{axis:2,at:.32}]){
  const result=await cutJoint({source,plane})
  const placed=manufacturing(result.pieces,result.frame,result.joint)
  const original=manufacturing(result.pieces,result.frame,result.joint,'keep')
  closed(placed);closed(original)
  near(volume(placed[0])+volume(placed[1]),volume(source),.1)
  for(const p of placed){
   near(extent(p).minZ,0)
   near(scan(p).contact,result.area,.01)
  }
  assert.equal(result.errors.length,0)
 }
})
test('A ring with a through-hole accepts five loose hexagonal dowels without hidden breakthrough',async()=>{
 const source=await solid((M,k)=>k(k(M.cylinder(30,40,40,96,true)).subtract(k(M.cylinder(40,25,25,96,true)))))
 const connect={mode:'pin',count:5,profile:'hex'}
 const plan=await cutJoint({source,connect})
 assert.deepEqual(plan.errors,[])
 assert.equal(plan.pieces.length,7)
 assert.equal(inside(plan.allowed,[0,0]),false)
 for(const point of plan.centers)assert.ok(Math.hypot(...point)>28&&Math.hypot(...point)<37)
 closed(plan.pieces)
 near(extent(plan.pieces.at(-1)).h,10)
 const failed=await cutJoint({source,connect,positions:[[0,0],...plan.centers.slice(1)]})
 assert.ok(failed.bad.includes(0))
 assert.equal(failed.pieces.length,2)
})
test('A pocket hidden behind a solid face excludes a centre past its full wall clearance',async()=>{
 const source=await solid((M,k)=>{
  const body=k(M.cube([64,40,36],true))
  const pocket=k(k(M.cube([18,30,7],true)).translate([0,0,7]))
  return k(body.subtract(pocket))
 })
 const connect={mode:'magnet',diameter:6,count:2,depth:4,wall:1}
 const plan=await cutJoint({source,connect})
 assert.ok(inside(plan.outline,[0,0]))
 assert.ok(!inside(plan.allowed,[0,0]))
 assert.ok(plan.centers.every(([u])=>Math.abs(u)>12))
 assert.equal(plan.errors.length,0)
 const clash=await cutJoint({source,connect,positions:[[-20,0],[-21,1]]})
 assert.deepEqual(clash.bad.sort(),[0,1])
 const short=await cutJoint({source,connect:{...connect,depth:1}})
 assert.ok(inside(short.allowed,[0,0]))
})
test('Pins, integral pegs, mating holes and magnet pockets respect different material balances',async()=>{
 const source=await cube()
 for(const mode of ['peg','socket','pin','magnet']){
  const plan=await cutJoint({source,connect:{mode,profile:'square',count:3,diameter:4,depth:5,play:.3,space:.2}})
  const [a,b]=plan.pieces.map(volume)
  assert.deepEqual(plan.errors,[])
  closed(plan.pieces)
  if(mode==='peg')assert.ok(a>volume(source)/2)
  else near(a,b,.01)
  if(mode!=='magnet')near(volume(source)/2-b,4.3**2*5.2*3,.02)
  assert.equal(plan.pieces.length,mode==='pin'?5:2)
 }
 assert.throws(()=>normalizeJoint({mode:'pin',profile:'none'}))
 assert.throws(()=>normalizeJoint({mode:'peg',tip:3}))
 assert.throws(()=>normalizeJoint({mode:'socket',count:0}))
})
test('Support-aware plane ranking identifies a useful split in a bridge',async()=>{
 const source=await solid((M,k)=>{
  const top=k(k(M.cube([84,16,6],true)).translate([0,0,33]))
  const legs=[-37,37].map(x=>k(k(M.cube([10,16,32],true)).translate([x,0,16])))
  return k(M.union([top,...legs]))
 })
 const plan=suggestCuts(source,{angle:48,bed:{W:220,D:220,H:250}})
 assert.equal(plan.examined,210)
 assert.ok(plan.before>1000)
 const best=plan.choices[0]
 assert.ok(best.risk<.01)
 const join=await cutJoint({source,plane:best})
 near(best.risk,join.stats.reduce((s,x)=>s+x.critical,0),.02)
 near(best.area,join.area,.05)
 assert.ok(join.stats.every(s=>s.contact>25))
})
