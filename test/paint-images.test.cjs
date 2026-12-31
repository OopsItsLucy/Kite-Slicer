const test=require('node:test')
const assert=require('node:assert/strict')
const {reduceImage,matchPalette,rgb}=require('../core/image-palette.mjs')
const {KEEP,SPLIT}=require('../core/paint-masks.mjs')
const {materialGrid,rasterStencil}=require('../core/paint-raster.mjs')
const {paintJob}=require('../core/paint-jobs.mjs')
const {codeGrid,codeOptions}=require('../core/paint-qr.mjs')
const {qrArtwork}=require('../core/artwork.mjs')
const {locateMask,vertexTriplet,maskTree}=require('../core/annotations.mjs')
const red='#ee3333',green='#33ee77',blue='#3355ee',gold='#eecc55'
function image(width,marks){
 return {width,height:marks.length/width,data:Uint8ClampedArray.from(marks.flatMap(m=>m?[...rgb(m),255]:[0,0,0,0]))}
}
const four={x:2,y:2,width:4,height:4,rotation:0,pitch:.3,indexed:reduceImage(image(2,[red,green,null,blue])),mapping:[2,3,4]}
test('logos · reduction retains alpha, source colours and stable slot assignments',()=>{
 const input=image(3,[red,green,blue,null,red,red,green,red,green])
 const result=reduceImage(input)
 assert.equal(result.opaque,8)
 assert.equal(result.border,0)
 assert.deepEqual(result.palette.map(p=>p.color),[red,green,blue])
 assert.deepEqual([...result.indices],[0,1,2,255,0,0,1,0,1])
 assert.deepEqual(matchPalette(result.palette,[blue,red,green,gold]),[2,3,1])
 assert.deepEqual(matchPalette(result.palette,[red]),[1,1,1])
 assert.throws(()=>reduceImage(image(1,[null])))
 assert.throws(()=>reduceImage(input,{limit:48}))
})

test('logos · nearby source colours use distinct spools when possible',()=>{
 const palette=[{share:.55,color:'#ff0000'},{share:.45,color:'#ff3311'}]
 assert.deepEqual(new Set(matchPalette(palette,['#ee0000','#cccccc'])),new Set([1,2]))
 const duplicate=image(2,['#ff1212','#ff1214','#ff1413','#ff1111'])
 assert.equal(reduceImage(duplicate).palette.length,1)
})

test('logos · downsampling by covered area never invents an interpolated filament',()=>{
 const indexed=reduceImage(image(4,[red,red,null,null,red,green,null,green]))
 const grid=materialGrid({indexed,width:2,height:1,pitch:1,mapping:[3,2]})
 assert.deepEqual([grid.cols,grid.rows,...grid.cells],[2,1,3,KEEP])
})

test('logos · rotated pixels preserve top-left orientation, empty areas and mixed-cell boundaries',()=>{
 const m=rasterStencil(four)
 assert.equal(m.sample([1,3]),2)
 assert.equal(m.sample([3,3]),3)
 assert.equal(m.sample([1,1]),KEEP)
 assert.equal(m.sample([3,1]),4)
 assert.equal(m.sample([-1,1]),KEEP)
 assert.equal(m.classify([[.1,.1],[1,.1],[1,1]]),KEEP)
 assert.equal(m.classify([[.1,2],[2,3],[.1,3]]),2)
 assert.equal(m.classify([[.1,.1],[1,.1],[3,3]]),SPLIT)
 const rotated=rasterStencil({...four,rotation:90})
 assert.equal(rotated.sample([1,1]),2)
 assert.equal(rotated.sample([1,3]),3)
 assert.equal(rotated.sample([3,1]),KEEP)
})

test('logos · a native preview preserves earlier subfaces beneath transparency and editable pixel mappings',()=>{
 const main={id:'a',slot:1,points:new Float32Array([0,0,0,4,0,0,0,4,0,0,4,0,4,0,0,4,4,0]),paint:{color:{0:5,1:5},support:{},seam:{}}}
 const opts={side:'top',shape:'image',exposure:'visible',resolution:.1,value:1,...four}
 const job={mode:'stencil',kind:'color',options:opts}
 const result=paintJob([main],job)
 assert.equal(result.edits,2)
 assert.equal(result.area,12)
 assert.deepEqual(result.groups.map(g=>g.value),[2,3,4,5])
 const at=(x,y)=>{
  const k=x+y<=4?0:1
  const tree=maskTree(result.assignments[0].paint,'color',k)
  return locateMask(vertexTriplet(main.points,k),tree,[x,y,0]).value
 }
 assert.equal(at(1,1),5)
 assert.equal(at(3,3),3)
 assert.equal(at(1,3),2)
 assert.equal(at(3,1),4)
 assert.equal(paintJob([main],{...job,options:{...opts,mapping:[2,KEEP,0]}}).area,8)
 assert.throws(()=>paintJob([main],{...job,options:{...opts,mapping:[2,KEEP,90]}}))
 assert.deepEqual(main.paint.color,{0:5,1:5})
})

test('painted QR · UTF-8 modules match the solid generator and preserve four quiet modules',()=>{
 for(const level of ['L','M','Q','H']){
  const text='Spule · Kühlblau ③'
  const grid=codeGrid(text,level)
  const solid=qrArtwork(text,level)
  assert.equal(grid.width,grid.height)
  assert.equal(grid.width,solid.count+8)
  const check=new Uint8Array(grid.indices.length)
  for(const loop of solid.loops){
   const x=4+Math.floor(loop.reduce((s,p)=>s+p[0],0)/loop.length)
   const y=4+Math.floor(-loop.reduce((s,p)=>s+p[1],0)/loop.length)
   assert.ok(x>=4&&y>=4&&x<grid.width-4&&y<grid.width-4)
   check[y*grid.width+x]=1
  }
  assert.deepEqual(grid.indices,check)
  assert.ok(!JSON.stringify(codeOptions(grid,33,1,0)).includes(text))
 }
 assert.throws(()=>codeGrid(''))
 assert.throws(()=>codeGrid('ü'.repeat(291)))
 assert.throws(()=>codeGrid('abc','G'))
 assert.throws(()=>codeOptions(codeGrid('123'),24,1,1))
})

test('painted QR · native triangle masks carry every rotated module and its background',()=>{
 const grid=codeGrid('K1 03')
 const main={id:'a',slot:1,points:new Float32Array([0,0,0,46,0,0,0,42,0,0,42,0,46,0,0,46,42,0]),paint:{color:{0:3,1:3},support:{},seam:{}}}
 const opts={...codeOptions(grid,33,2,0),x:23,y:21,rotation:21,width:33,height:33,side:'top',exposure:'visible',resolution:.12,value:2}
 const result=paintJob([main],{kind:'color',mode:'stencil',options:opts})
 const paint=result.assignments[0].paint
 const trees=[maskTree(paint,'color',0),maskTree(paint,'color',1)]
 const rad=opts.rotation*Math.PI/180
 for(let j=0;j<grid.height;j++)for(let i=0;i<grid.width;i++){
  const u=(i+.5-grid.width/2)*opts.pitch,v=(grid.height/2-j-.5)*opts.pitch
  const x=opts.x+u*Math.cos(rad)-v*Math.sin(rad),y=opts.y+u*Math.sin(rad)+v*Math.cos(rad)
  const f=x/46+y/42>1?1:0
  const val=locateMask(vertexTriplet(main.points,f),trees[f],[x,y,0]).value
  assert.equal(val,grid.indices[j*grid.width+i]?2:0)
 }
 assert.equal(locateMask(vertexTriplet(main.points,0),trees[0],[1,1,0]).value,3)
})
