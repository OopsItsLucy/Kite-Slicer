'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {fixture,box,bed,part,settings,mixed}=require('./ears-fixtures.cjs')
const {earDefaults,earSettings,earProcess,profileEars,earShape,earStyle}=require('../core/ears-shape.mjs')
const {nearestEar,advanceEar,checkEar,suggestions,contains}=require('../core/ears-outline.mjs')
const {atRim,sectionSegments,mutualCollision,earOnBed}=require('../core/ears-safety.mjs')
const {backend,create,asPoints}=require('../core/solid.mjs')

test('First layer comes from the actual machine, including percentage widths',()=>{
 const p=profileEars({...bed,nozzle:.6},{initial_layer_print_height:'.28',initial_layer_line_width:'125%'})
 assert.deepEqual(p,{first:.28,nozzle:.6,line:.75,native:true})
 assert.equal(earProcess(p).brim_type,'no_brim')
 assert.equal(earProcess(p,'outer').brim_type,'outer_only')
 assert.equal(earProcess(p,'corners').brim_type,'brim_ears')
 assert.equal(earProcess(p).initial_layer_line_width,'0.75')
 assert.equal(earDefaults(profileEars({...bed,engine:'other'},{})).kind,'disc')
 assert.throws(()=>earSettings({first:.5,line:.12}),/Schicht/)
})
test('Stepped sample has three through-holes, a separate tiny foot and eligible outer corners',async()=>{
 const {layout}=await fixture()
 const [body,foot]=layout.islands
 assert.equal(body.holes.length,3);assert.equal(body.corners.length,6)
 assert.equal(foot.small,true);assert.ok(foot.area>54&&foot.area<56)
 assert.equal(contains(body,82,122),false)
 assert.equal(nearestEar(layout,{x:82,y:122}),null)
 const picks=suggestions(layout,earDefaults(settings))
 assert.equal(picks.length,7)
 assert.equal(picks[0].island,foot.id)
 for(const p of picks)assert.ok(checkEar(layout,p,picks.filter(q=>q!==p)))
})
test('Grab at the cursor, exact edge projection and signed contour advance work across corners',async()=>{
 const {layout,point}=await fixture()
 const corner=nearestEar(layout,{x:69.5,y:85},1,2)
 const edge=nearestEar(layout,{x:69.5,y:85},0,2)
 assert.equal(corner.x,69);assert.equal(corner.corner,true)
 assert.equal(edge.x,69.5);assert.equal(edge.y,85);assert.equal(edge.ny,-1)
 assert.equal(nearestEar(layout,{x:25,y:15},1,3),null)
 const at=point(1,69,85)
 const forward=advanceEar(layout,at,1.3),reverse=advanceEar(layout,at,-.1)
 assert.equal(forward.x,70.3);assert.equal(reverse.y,85.1)
 assert.equal(advanceEar(layout,forward,-1.3).x,69)
 assert.ok(Math.abs(at.nx+Math.SQRT1_2)<.00001)
})
test('Bed, circular boundary, device keep-outs and CFS tower exclude both pads and thin tongues',async()=>{
 const {layout,point}=await fixture()
 const p=point(1,69,85),tab=earShape({...p,kind:'tab',span:6})
 assert.throws(()=>checkEar({...layout,bed:{...bed,minX:64}},p),/Bettrand/)
 assert.throws(()=>checkEar({...layout,tower:{minX:60,minY:76,maxX:64,maxY:83}},p),/Spülturm/)
 const keepOut=[[64,79],[65,79],[65,80],[64,80]]
 assert.throws(()=>earOnBed(tab,{...bed,keepOut},1,.2),/Sperrbereich/)
 const area=Array.from({length:48},(_,i)=>[110+48*Math.cos(i*Math.PI/24),110+48*Math.sin(i*Math.PI/24)])
 assert.throws(()=>earOnBed(earShape(p),{...bed,rectangle:false,area},1,.2),/Bettrand/)
})
test('Holes, neighbouring bodies, support and tower paths are never used as contact zones',async()=>{
 const {layout,point}=await fixture()
 assert.throws(()=>checkEar(layout,point(1,69,98,'ear',{r:10})),/Bohrung/)
 assert.throws(()=>checkEar(layout,point(1,140,114,'ear',{r:16})),/weitere Bodenfläche/)
 const p=point(1,69,85)
 for(const role of [10,11,12,13]){
  const obstacles=new Float32Array([60,83,75,83,.5,role,0])
  assert.throws(()=>checkEar({...layout,obstacles},p),/Spülturm|Stütze|Zusatzbahn/)
 }
 assert.throws(()=>checkEar({...layout,walls:new Float32Array([145,132,147,132,.5,1,1])},p),/Außenwand/)
})
test('Conflicting necks, overlapping circles and oversized offsets are refused',async()=>{
 const {point,design}=await fixture()
 const a=point(1,69,85),b=point(2,78,85)
 assert.equal(mutualCollision(earShape(a),earShape(b),.3),true)
 await assert.rejects(design([a,b]),/Zu nah/)
 await assert.rejects(design([a,{...b,id:1}]),/verschiedene/)
 assert.throws(()=>earStyle({...a,out:6},settings),/näher/)
 assert.throws(()=>earStyle({...a,kind:'tab',neck:.8},settings),/Abreißsteg/)
 assert.throws(()=>earStyle({...a,kind:'tab',turn:80},settings),/Winkel/)
})
test('The clipped disc and tilted connector are closed one-layer solids with no volume inside the model',async()=>{
 const {models,marks,design}=await mixed(),m=await backend()
 const result=await design(marks)
 assert.equal(result.items.length,3)
 assert.equal(result.items[0].mesh,undefined)
 for(const item of result.items.filter(x=>x.mesh)){
  const owner=create(m,models[item.group].points)
  const pad=create(m,item.mesh)
  const intersection=pad.intersect(owner)
  try{
   assert.equal(pad.status(),'NoError')
   assert.ok(Math.abs(item.area*settings.first-pad.volume())<.01)
   assert.ok(pad.boundingBox().max[2]-settings.first<.00001)
   assert.ok(Math.abs(intersection.volume())<.0005)
  }finally{intersection.delete();pad.delete();owner.delete()}
 }
})
test('Only actual outer walls qualify, independent of the contour solver',async()=>{
 const {source,point}=await fixture()
 const loops=source.models.map(m=>sectionSegments(m.points,.1))
 const p=point(1,69,85)
 assert.ok(atRim(p,loops,.5));assert.ok(!atRim({...p,nx:-p.nx,ny:-p.ny},loops,.5))
 assert.ok(!atRim({...p,x:p.x+1,y:p.y+1},loops,.5))
})
test('Floating bodies, explicit modifiers and open triangles do not become false outlines',async()=>{
 await assert.rejects(fixture([part(box(70,80,2,14,20,6))]),/Bodenfläche/)
 await assert.rejects(fixture([{...part(box(70,80,0,14,20,6)),role:'negative'}]),/Aussparungen/)
 await assert.rejects(fixture([part(box(70,80,0,14,20,6).slice(9))]),/geschlossen/)
})
test('Disconnected patches on opposite sides of a narrow bar are rejected',async()=>{
 const {design,point}=await fixture([part(box(60,70,0,50,5,4))])
 await assert.rejects(design([point(1,82,70)]),/getrennte/)
})
test('A sloped wall is clipped against the full initial slab rather than overlapping half of the part',async()=>{
 const pts=box(70,80,0,20,20,4)
 for(let i=0;i<pts.length;i+=3)pts[i+1]-=.6*pts[i+2]
 const {point,design}=await fixture([part(pts)])
 const p=point(1,80,79.94,'disc')
 const result=await design([p]),m=await backend()
 const owner=create(m,pts),sheet=create(m,result.items[0].mesh)
 const common=owner.intersect(sheet)
 try{
  assert.ok(Math.abs(common.volume())<.0001)
  assert.ok(sheet.boundingBox().max[1]<79.881)
 }finally{common.delete();sheet.delete();owner.delete()}
})
test('The wide mouth of an underside countersink is protected even when the middle section looks clear',async()=>{
 const m=await backend(),refs=[],keep=s=>{refs.push(s);return s}
 try{
  const blank=keep(create(m,box(70,70,0,20,20,3)))
  const lower=keep(keep(m.Manifold.cylinder(.2,6,2,64)).translate([80,80,0]))
  const hole=keep(keep(m.Manifold.cylinder(4,2,2,64)).translate([80,80,0]))
  const body=keep(keep(blank.subtract(lower)).subtract(hole))
  const {point,layout}=await fixture([part(asPoints(body))])
  assert.throws(()=>checkEar(layout,point(1,80,70,'ear',{r:4.5})),/Bohrung/)
  assert.ok(checkEar(layout,point(1,80,70,'ear',{r:3})))
 }finally{for(const r of refs.reverse())r.delete()}
})
