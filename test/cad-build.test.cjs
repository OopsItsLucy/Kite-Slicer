'use strict'
const test=require('node:test')
const A=require('node:assert/strict')
const {newCad,newStep,features,cadFile,readCadFile,cadDocument,bases,copies}=require('../core/cad-design.mjs')
const {planarCopy,localPoint}=require('../core/cad-paths.mjs')
const {buildCad}=require('../core/cad-build.mjs')
const {backend,create}=require('../core/solid.mjs')
const {topology,facets}=require('../core/inspect.mjs')
const {recipe}=require('../core/recipe.mjs')
const near=(a,b,tol=.0002)=>A.ok(Math.abs(a-b)<tol,String(a)+' ≠ '+b)
function solid(item){
 const {points:p}=item
 A.ok(p instanceof Float32Array)
 const {open,nonmanifold,reverse}=topology(p)
 const {volume,broken}=facets(p)
 A.deepEqual({open,nonmanifold,reverse,broken},{open:0,nonmanifold:0,reverse:0,broken:0},item.name)
 A.ok(volume>0)
 near(volume,item.volume,volume/1e4)
}
async function inspect(d,options){
 const {items}=await buildCad(d,options)
 items.forEach(solid)
 return items
}
test('all CAD starting designs make watertight solids, including mating parts',async()=>{
 for(const kind of Object.keys(bases)){
  if(kind==='blank')continue
  const doc=newCad(kind)
  const items=await inspect(doc,{plane:'top'})
  A.equal(items.length,bases[kind].parts?.length||1)
  if(kind==='pair')near(items[0].b.w,33)
  if(kind==='rack')near(items[0].b.w,20*1.5*Math.PI)
 }
})
test('case lid seats without interference after resizing and refitting the screw bosses',async()=>{
 const m=await backend()
 for(const dims of [{},{width:121,depth:72,height:32,wall:2.4,radius:8,gap:.3},{width:64,depth:34,radius:0,posts:false}]){
  const doc=newCad('case',dims)
  const [base,lid]=await inspect(doc)
  const v=doc.values
  near(base.b.w,v.width);near(lid.b.d,v.depth);near(lid.b.h,v.cap+v.lip)
  const a=create(m,base.points),b=create(m,lid.points),flip=b.rotate([180,0,0]),aligned=flip.translate([0,0,v.height+v.cap])
  const hit=a.intersect(aligned),offset=aligned.translate([v.gap+.2,0,0]),clash=a.intersect(offset)
  try{near(hit.volume(),0);A.ok(clash.volume()>0)}finally{for(const obj of [a,b,flip,aligned,hit,offset,clash])obj.delete()}
 }
})
test('through holes, counterbores, nuts and countersinks land at the upper face',async()=>{
 for(const style of ['plain','cylinder','nut','cone']){
  const doc=newCad('plate',{width:60,depth:40,radius:0,height:8})
  doc.steps.push(newStep('hole',0,{style,diameter:4,head:8,seat:2,pattern:'grid',nx:3,ny:2,dx:18,dy:24}))
  const [item]=await inspect(doc,{plane:'top'})
  const cut=Math.PI*4*8,extra={plain:0,cylinder:Math.PI*12*2,nut:(Math.sqrt(3)*32-Math.PI*4)*2,cone:Math.PI*2*(28/3-4)}
  near(item.volume,60*40*8-6*(cut+extra[style]),6)
  A.equal(item.loops.length,7)
 }
})
test('features can be edited on all six faces and kept parametric in the project',async()=>{
 for(const plane of ['front','right','back','left','top','bottom']){
  const doc=newCad('plate',{width:22,depth:30,height:20,radius:0})
  const side=!['top','bottom'].includes(plane)
  doc.steps.push(newStep('circle',0,{op:'cut',plane,y:side?10:0,diameter:6,height:4}))
  const [item]=await inspect(doc,{plane})
  near(item.volume,22*30*20-Math.PI*9*4,1)
  doc.steps[0].values.height=8
  const r=recipe({name:'cad',v:1,doc,part:0})
  const [edited]=await inspect(r.doc)
  A.ok(edited.volume<item.volume)
  doc.steps[0].hidden=true
  near((await inspect(doc))[0].volume,22*30*20)
  A.deepEqual(readCadFile(cadFile(doc)),doc)
 }
})
test('free sketches, rotations, pads, lofts and embossed characters form solids',async()=>{
 for(const kind of Object.keys(features)){
  if(kind==='text')continue
  const doc=newCad('plate',{width:72,depth:60})
  doc.steps.push(newStep(kind,0,kind==='ball'?{offset:-5}:{}))
  await inspect(doc)
 }
 for(const edge of ['fillet','chamfer']){
  await inspect(newCad('plate',{edge}))
  await inspect(newCad('sleeve',{edge,shaft:'hex'}))
 }
 for(const shaft of ['flat','key','round','hex']){
  await inspect(newCad('gear',{shaft,hubHeight:6,windows:6,windowSize:3}))
 }
 const {readFont}=require('../core/artwork.mjs')
 const font=await readFont(require('node:fs').readFileSync(require.resolve('../assets/fonts/inter_semibold.ttf')))
 const d=newCad('plate')
 d.steps.push(newStep('text',0,{text:'Kite 1',height:.7}))
 const [item]=await inspect(d,{loadFont:async()=>font})
 near(item.b.h,5.7)
})
test('copies reflect about the chosen axis and inverse sketch transforms preserve coordinates',()=>{
 for(const pattern of ['grid','ring','mirrorX','mirrorY']){
  const s=newStep('rect',0,{pattern,angle:38,x:5,y:-4})
  for(const copy of copies(s.values)){
   const p=localPoint(planarCopy([[11,4]],copy)[0],copy)
   near(p[0],11);near(p[1],4)
  }
 }
})
test('invalid geometry, excessive workloads and unsafe file input cannot reach the builder',async()=>{
 const d=newCad('blank')
 d.steps=[newStep('sketch',0,{},[[0,0],[4,4],[4,0],[0,4]])]
 await A.rejects(buildCad(d),/schneidet/)
 await A.rejects(buildCad(newCad('gear',{bore:60})),/Bohrung/)
 await A.rejects(buildCad(newCad('plate',{edge:'fillet',bevel:4})),/Kantenmaß/)
 d.steps=[newStep('hole')]
 await A.rejects(buildCad(d),/zuerst/i)
 d.steps[0].values.pattern='grid';d.steps[0].values.nx=d.steps[0].values.ny=32
 A.throws(()=>cadDocument(d),/128/)
 A.throws(()=>readCadFile('{"format":"Kite CAD","unit":"mm","design":{"version":1,"kind":"__proto__","steps":[]}}'))
 const bad=newCad('plate')
 bad.values.width=Infinity
 A.equal(recipe({name:'cad',v:1,part:0,doc:bad}),null)
 const clean=newCad('plate')
 clean.values.path='/file';clean.script='execute'
 A.deepEqual(cadDocument(clean),newCad('plate'))
 A.throws(()=>readCadFile('null'))
})
