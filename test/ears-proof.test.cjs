'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {fixture,settings,box,part}=require('./ears-fixtures.cjs')
const {STRIDE}=require('../core/motion.mjs')
const {firstMotion,baselineLayout}=require('../core/ears-motion.mjs')
const {grid,ink,flood,pathArea}=require('../core/ears-raster.mjs')
const {pointDistance}=require('../core/ears-safety.mjs')
const {proveEars,automaticContacts}=require('../core/ears-proof.mjs')

// Synthetic 20 mm square. A semicircular feature joins the lower straight
// edge. Individual strokes can be removed or changed to test rejection.
function motion({pad=false,disc=false,alter,pair=false}={}){
 const rows=[],layers=[]
 for(let k=0;k<2;k++){
  const z=(k+1)*.2,start=rows.length
  const lines=[]
  for(let i=0;i<40;i++)lines.push({x:70.25,y:80.25+.5*i,X:89.75,Y:80.25+.5*i,role:i===0||i===39?1:7})
  if(pad)for(let i=0;i<=7;i++){
   const h=.24+.46*i,x=Math.sqrt(3.74**2-h**2)
   const q={x:80-x,y:80-h,X:80+x,Y:80-h,role:disc?7:12,pad:i}
   const value=alter?alter(q,k):k===0?q:null
   if(value)lines.push(value)
  }
  if(pair){
   for(const q of lines.slice(0,40))lines.push({...q,x:q.x+35,X:q.X+35})
   if(pad&&!k)for(let i=0;i<=6;i++){
    const h=.24+.46*i,x=Math.sqrt(3.24**2-h**2)
    lines.push({x:115-x,y:80-h,X:115+x,Y:80-h,role:12})
   }
  }
  for(const s of lines)rows.push([s.x,s.y,z,s.X,s.Y,z,s.role,0,30,s.flow??1,s.width??.5,s.height??.2,1,1])
  layers.push({start,end:rows.length,z,height:.2})
 }
 const chunkSize=17,chunks=[]
 if(rows[0].length!==STRIDE)throw Error('Stale synthetic stride')
 for(let i=0;i<rows.length;i+=chunkSize)chunks.push(new Float32Array(rows.slice(i,i+chunkSize).flat()))
 return {layers,chunks,segments:rows.length,chunkSize,stats:{total:pad?1.1:1,seconds:pad?210:200,firstPrint:1,used:[0]}}
}
async function study(kind='ear'){
 const t=await fixture([part(box(70,80,0,20,20,4))])
 const p=t.point(1,80,80,kind,{r:4})
 const design=await t.design([p])
 const ref=firstMotion(motion(),settings),layout=baselineLayout(t.layout,ref)
 const run=alter=>proveEars(ref,firstMotion(motion({pad:true,disc:kind==='disc',alter}),settings),layout,design)
 return {ref,layout,design,run}
}

test('Row rasterization agrees with analytical capsule distances for vertical, horizontal and oblique paths',()=>{
 const paths=[
  {x:-4.6,y:1.75,X:6.2,Y:1.75,width:.81},
  {x:3.71,y:5,X:3.71,Y:-3.33,width:.5},
  {x:-1.6,y:4.7,X:4.9,Y:-2.3,width:.56},
  {x:1.6,y:1.85,X:-5.5,Y:-1.68,width:.91}
 ]
 const g=grid({minX:-5,minY:-5,maxX:5,maxY:5},.047,200000)
 ink(g,paths,1)
 let different=0
 for(let j=0,k=0;j<g.height;j++)for(let i=0;i<g.width;i++,k++){
  const x=g.x+i*g.step,y=g.y+j*g.step
  const has=paths.some(p=>pointDistance(x,y,p.x,p.y,p.X,p.Y)<=p.width/2)
  if(Boolean(g.cells[k])!==has)different++
 }
 assert.equal(different,0)
 const a=pathArea(paths,.4),b=pathArea([...paths,...paths],.4)
 assert.equal(a.area,b.area)
})
test('Flood fill does not jump diagonals or wrap into a neighbouring row',()=>{
 const width=3,cells=Uint8Array.from([0,0,1,1,0,1,0,1,0])
 assert.equal(flood({cells,width},2,1,4),2)
 assert.equal(cells[3],1);assert.equal(cells[7],1)
})
test('Projected contribution and connection length use real bead widths, across chunk boundaries',async()=>{
 for(const kind of ['ear','disc']){
  const {run,ref,layout}=await study(kind)
  assert.equal(layout.walls.length,14)
  assert.equal(layout.obstacles.length,0)
  const capsuleArea=40*(19.5*.5+Math.PI*.25**2)
  assert.ok(Math.abs(ref.summary.footprint-capsuleArea)<.4)
  const result=run()
  assert.ok(result.area>21&&result.area<25)
  assert.ok(result.contact>7&&result.contact<8)
  assert.equal(result.checks[0].detached,0)
  assert.equal(result.checks[0].second,0)
  assert.equal(result.summary.layers,2)
  assert.ok(result.deltaLength>40)
 }
})
test('Measurements stay attached to their own disc or ear in either order',async()=>{
 const sample=await fixture([part(box(70,80,0,20,20,4)),part(box(105,80,0,20,20,4))])
 const design=await sample.design([sample.point(1,80,80,'disc',{r:4}),sample.point(2,115,80,'ear',{r:3.5})])
 const ref=firstMotion(motion({pair:true}),settings)
 const next=firstMotion(motion({pad:true,disc:true,pair:true}),settings)
 const snapshots=[]
 for(let i=0;i<36;i++){
  const items=i%2?[...design.items].reverse():design.items
  const result=proveEars(ref,next,sample.layout,{items})
  assert.deepEqual(result.checks.map(r=>r.id),items.map(t=>t.point.id))
  snapshots.push(result.checks)
 }
 const [disc,ear]=snapshots[0]
 assert.ok(disc.area>ear.area+3)
 assert.ok(disc.contact>ear.contact+.4)
 assert.notEqual(disc.paths,ear.paths)
 assert.notEqual(disc.expected,ear.expected)
 for(const rows of snapshots)for(const row of rows){
  assert.deepEqual(row,row.kind==='disc'?disc:ear)
  assert.equal(row.expected,design.items.find(item=>item.point.id===row.id).area)
 }
})
test('Unprinted and disconnected native points do not qualify',async()=>{
 const {run}=await study()
 assert.throws(()=>run(p=>({...p,flow:0})),/kein Haftohr/)
 assert.throws(()=>run((p,k)=>!k&&p.pad>0?p:null),/Lücke/)
 assert.throws(()=>run((p,k)=>!k&&p.pad!==3?p:null),/getrennt/)
 assert.throws(()=>run((p,k)=>!k&&p.pad===0?p:null),/Zusammenhängende|zusammenhängende/)
})
test('Automatic comparison distinguishes contact at the chosen point from an adhesion path nearby',async()=>{
 const {layout,design,ref}=await study()
 const m=firstMotion(motion({pad:true}),settings)
 const connected=automaticContacts(m,layout,design)
 assert.equal(connected.hits,1)
 assert.equal(connected.reach,1)
 assert.ok(connected.points[0].contact>1.8)
 assert.equal(automaticContacts(ref,layout,design).hits,0)
 const nearby=firstMotion(motion({pad:true,alter:(p,k)=>!k?{...p,x:p.x+6,X:p.X+6}:null}),settings)
 assert.equal(automaticContacts(nearby,layout,design).hits,0)
 const gap=firstMotion(motion({pad:true,alter:(p,k)=>!k?{...p,y:p.y-.02,Y:p.Y-.02}:null}),settings)
 assert.equal(automaticContacts(gap,layout,design).hits,0)
})
test('An extra geometric layer or a missing neck prevents approval',async()=>{
 const {run}=await study('disc')
 assert.throws(()=>run(p=>p),/zweite Schicht/)
 assert.throws(()=>run((p,k)=>!k&&p.pad>0?p:null),/getrennt|zusammenhängende/)
})
test('A subpixel air gap is rejected even when adjacent raster cells appear connected',async()=>{
 const {run}=await study('disc')
 assert.throws(()=>run((p,k)=>!k?{...p,y:p.y-.017,Y:p.Y-.017}:null),/getrennt|kurzer Strecke|zusammenhängende/)
})
test('Wrong 3MF object ordinals, support paths and a tower intersecting the ear are detected',async()=>{
 const {run}=await study()
 assert.throws(()=>run((p,k)=>!k?{...p,x:p.x+24,X:p.X+24}:null),/außerhalb/)
 for(const role of [10,11,13])assert.throws(()=>run((p,k)=>!k?{...p,role:p.pad===4?role:12}:null),/Stütze|Spülturm/)
})
test('A mismatching first layer, uncertain bead heights or a missing estimate cannot be approved',()=>{
 const unknown=motion()
 unknown.stats.total=NaN
 assert.throws(()=>firstMotion(unknown,settings),/Material/)
 assert.throws(()=>firstMotion(motion(),{...settings,first:.24}),/Höhe/)
 const wrong=motion({pad:true,alter:(p,k)=>!k?{...p,height:.13}:null})
 assert.throws(()=>firstMotion(wrong,settings),/Höhe/)
})
