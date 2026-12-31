const test=require('node:test')
const assert=require('node:assert/strict')
const {packProject,unpackProject}=require('../core/archive.mjs')
const {paintJob}=require('../core/paint-jobs.mjs')
const {reduceImage,rgb}=require('../core/image-palette.mjs')
const {buildRelief,reliefPaint}=require('../core/relief.mjs')

const colors=['#203956','#338f9f','#ec9763','#fde4a9']
const settings={layer_height:'0.2',initial_layer_print_height:'0.24',sparse_infill_density:'100%'}
const base={mode:'mono',baseSlot:1,colors,width:12,pitch:1,layer:.2,first:.24,base:3,detail:9,margin:1,frame:12}
const setup={id:'Generic',tools:colors.map(color=>({material:'PLA',color}))}
const image={width:2,height:2,data:Uint8ClampedArray.from(colors.flatMap(c=>[...rgb(c),255]))}

function plate(r,tag){
 const model={
  id:'art',name:'Relief',position:[21,37,r.height/2],scale:[1,1,1],rotation:[0,0,0],
  role:'part',slot:r.slot,points:r.points,paint:reliefPaint(r)
 }
 return {name:tag,events:r.events,note:'Farbfolge · '+tag,models:[model],processProfile:{process:'Test process',settings}}
}
function cycle(plates){return unpackProject(packProject({name:'Atelier',setup,plates,current:0}))}

test('project · image decorations with independent seam and support detail survive the project archive',()=>{
 const page=plate(buildRelief(image,base),'Artwork')
 const model=page.models[0]
 const shape={x:6,y:6,side:'top',shape:'image',width:7,height:7,
  mapping:[1,2,3,4],indexed:reduceImage(image),pitch:.3,rotation:0,exposure:'visible',resolution:.2,value:2}
 const paint={color:{},support:{},seam:{},detail:{color:{},support:{},seam:{}}}
 for(const kind of ['color','support','seam']){
  const options=kind==='color'?shape:{...shape,shape:'ellipse',side:kind==='support'?'bottom':'top',y:kind==='support'?-6:6,value:kind==='support'?1:2}
  const job=paintJob([model],{kind,mode:'stencil',options})
  assert.ok(job.edits>0)
  const p=job.assignments[0].paint
  paint[kind]=p[kind]
  paint.detail[kind]=p.detail[kind]
  assert.ok(Object.keys(paint.detail[kind]).length)
 }
 model.paint=paint
 const restored=cycle([page]).plates[0].models[0]
 assert.deepEqual(restored.paint,paint)
 assert.deepEqual(restored.points,model.points)
 assert.deepEqual(restored.position,model.position)
})

test('project · automatic and manual relief changes, surface slots and process settings stay on their own plates',()=>{
 const stack=colors.map((color,i)=>({from:1+i*3,color,slot:4-i}))
 const palette=colors.map((color,i)=>({color,slot:i+1}))
 const pages=[
  plate(buildRelief(image,{...base,mode:'stack',stack}),'Automatic'),
  plate(buildRelief(image,{...base,mode:'stack',stack,manual:true}),'Pauses'),
  plate(buildRelief(image,{...base,mode:'palette',palette}),'Surface')
 ]
 const doc=cycle(pages)
 assert.deepEqual(doc.setup.tools.map(t=>t.color),colors)
 for(const [i,page] of pages.entries()){
  const copy=doc.plates[i]
  assert.deepEqual(copy.events,page.events)
  assert.deepEqual(copy.models[0].paint,page.models[0].paint)
  assert.equal(copy.models[0].slot,page.models[0].slot)
  assert.deepEqual(copy.processProfile.settings,settings)
  assert.equal(copy.note,page.note)
 }
 assert.deepEqual(doc.plates[0].events.map(e=>e.tool),[3,2,1])
 assert.deepEqual(doc.plates[1].events.map(e=>e.type),['pause','pause','pause'])
 assert.deepEqual([...new Set(Object.values(doc.plates[2].models[0].paint.color))].sort(),[2,3,4])
})
