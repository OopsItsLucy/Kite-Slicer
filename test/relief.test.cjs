const test=require('node:test')
const assert=require('node:assert/strict')
const {buildRelief,reliefPaint,reliefSchedule,layerTop,regularStack,balancedStarts}=require('../core/relief.mjs')
const {reliefExample,reliefSize,resampleRelief,reliefTones}=require('../core/relief-image.mjs')
const {cutRelief}=require('../core/relief-cut.mjs')
const {facets,topology}=require('../core/inspect.mjs')
const {rgb}=require('../core/image-palette.mjs')
const near=(x,y,t=1e-5)=>assert.ok(Math.abs(x-y)<t,x+' ≈ '+y)
const colors=['#223344','#5588cc','#ee8877','#eeeeee']
const base={mode:'mono',baseSlot:1,colors,width:12,pitch:1,layer:.2,first:.24,base:3,detail:9,margin:0,frame:12}
function image(width,pixels){
 const data=Uint8ClampedArray.from(pixels.flatMap(v=>v==null?[0,0,0,0]:typeof v==='string'?[...rgb(v),255]:[v,v,v,255]))
 return {data,width,height:pixels.length/width}
}
const gray=image(2,[0,80,170,255])
function closed(r){
 const mesh=topology(r.points),metrics=facets(r.points)
 assert.equal(mesh.open,0);assert.equal(mesh.reverse,0);assert.equal(mesh.nonmanifold,0)
 assert.equal(metrics.broken,0)
 assert.ok(metrics.volume>0)
 near(metrics.volume,r.volume,Math.max(1e-5,r.volume*1e-6))
 near(metrics.b.minZ,0);near(metrics.b.maxZ,r.height)
 near(metrics.b.w,r.width,.001);near(metrics.b.d,r.depth,.001)
}

test('photo relief · millimetres and layer changes account for a distinct first layer',()=>{
 const opts={...base,mode:'stack',stack:regularStack([4,1,2,3],3,9)}
 const r=buildRelief(gray,opts)
 closed(r)
 assert.equal(r.maximum,12);assert.equal(r.minimum,3)
 assert.equal(r.height,2.44);assert.equal(r.thin,.64)
 assert.equal(r.slot,4)
 assert.deepEqual(r.events,opts.stack.slice(1).map(s=>({type:'tool',tool:s.slot,z:layerTop(s.from,base)})))
 assert.equal(r.faceSlots,null)
 assert.deepEqual(reliefPaint(r),{color:{},support:{},seam:{}})
 const plan=reliefSchedule(opts,5)
 assert.ok(plan.events.every(e=>e.z<=1.04))
 assert.equal(plan.segments.at(-1).to,5)
})

test('photo relief · compact manual pause plans and repeated automatic colours',()=>{
 const sequence=[{from:1,slot:1,color:colors[0]},{from:4,slot:1,color:colors[1]},{from:9,slot:2,color:colors[2]}]
 const auto=reliefSchedule({...base,mode:'stack',stack:sequence})
 assert.deepEqual(auto.events,[{type:'tool',tool:2,z:1.84}])
 const manual=reliefSchedule({...base,mode:'stack',colors:[colors[0]],stack:sequence,manual:true})
 assert.deepEqual(manual.events,[{type:'pause',tool:1,z:.84},{type:'pause',tool:1,z:1.84}])
 assert.deepEqual(manual.segments.map(s=>s.color),colors.slice(0,3))
 assert.throws(()=>reliefSchedule({...base,mode:'stack',stack:[sequence[1],sequence[0]]}))
 assert.throws(()=>reliefSchedule({...base,mode:'stack',stack:[sequence[0],{from:13,slot:2}]}))
})

test('photo relief · balancing splits occupied heights into globally closest area shares',()=>{
 const values=[0,0,120,0,7,9,38,12,70,0,0,33,13]
 const score=steps=>{
  const areas=steps.map((from,i)=>values.slice(from,steps[i+1]).reduce((a,b)=>a+b,0))
  return areas.every(v=>v>0)?areas.reduce((s,a)=>s+a*a,0):Infinity
 }
 const starts=balancedStarts(Uint32Array.from(values),4)
 let best=Infinity
 for(let i=2;i<values.length;i++)for(let j=i+1;j<values.length;j++)for(let k=j+1;k<values.length;k++)best=Math.min(best,score([1,i,j,k]))
 assert.equal(starts[0],1)
 assert.equal(score(starts),best)
 assert.deepEqual(balancedStarts([0,5,0,0,5,0,0,0,5],3),[1,3,6])
 assert.throws(()=>balancedStarts([0,10,0,0,8],3))
 assert.throws(()=>balancedStarts([0,10,-3,1],2))
 const many=balancedStarts(new Uint32Array(481).fill(1),16)
 assert.deepEqual(many,Array.from({length:16},(_,i)=>1+30*i))
})


test('photo relief · clockwise rotations, mirrored crops and transparent pixels',()=>{
 const picture=image(3,[0,50,100,150,200,250])
 const sample=o=>{
  const r=resampleRelief(picture,{...base,width:3,...o})
  return [...r.data].filter((_,i)=>!(i%4))
 }
 assert.deepEqual(sample({}),[0,50,100,150,200,250])
 assert.deepEqual(sample({mirror:true}),[100,50,0,250,200,150])
 assert.deepEqual(sample({turn:180}),[250,200,150,100,50,0])
 const size=reliefSize(picture,{...base,turn:90,width:4,pitch:2})
 assert.equal(size.cols,2);assert.equal(size.rows,3)
 const rotated=resampleRelief(picture,{...base,turn:90,width:4,pitch:2},size)
 assert.deepEqual([...rotated.data].filter((_,i)=>!(i%4)),[150,0,200,50,250,100])
 const r=buildRelief(image(2,[null,0,255,255]),base)
 assert.equal(r.levels[0],base.base)
 assert.equal(r.levels.at(-1),base.base)
 assert.throws(()=>buildRelief(image(2,[null,null,null,null]),base))
})

test('photo relief · area filtering does not introduce a black fringe next to transparency',()=>{
 const picture=image(4,[255,null,255,null,255,null,255,null])
 const r=resampleRelief(picture,{...base,width:4,pitch:2})
 assert.equal(r.data[0],255)
 assert.equal(r.data[3],128)
})

test('photo relief · flat solids, beveled borders and image edges form a manifold',()=>{
 const white=image(2,[255,255,255,255])
 const r=buildRelief(white,base)
 closed(r)
 near(r.volume,12*12*.64,.0001)
 for(const frame of [1,3,7,12]){
  const opts={...base,margin:1.25,frame,pitch:.7}
  const solid=buildRelief(gray,opts)
  closed(solid)
  assert.ok(solid.points.length>r.points.length)
 }
 const artistic=buildRelief(reliefExample(113,81),{...base,width:56,margin:1.8,pitch:.44,frame:12,soften:2})
 closed(artistic)
})

test('photo relief · explicit colour segments yield native annotations independent of height',()=>{
 const opts={...base,mode:'palette',perColor:true,palette:colors.map((color,i)=>({color,slot:i+1,height:i/3}))}
 const art=image(2,colors)
 const r=buildRelief(art,opts),paint=reliefPaint(r)
 closed(r)
 assert.deepEqual(r.events,[])
 assert.deepEqual(r.used,[1,2,3,4])
 assert.equal(Object.keys(paint.color).length,3*6*6*4)
 assert.equal(paint.color[0],3)
 assert.equal(paint.color[4*6],4)
 assert.equal(paint.color[4*12*6],undefined)
 assert.equal(paint.color[4*12*6+4*6],2)
 assert.equal(r.levels[0],3);assert.equal(r.levels.at(-1),12)
 for(let f=0;f<r.faceSlots.length;f++)assert.equal(paint.color[f]||r.slot,r.faceSlots[f])
})

test('photo relief · light attenuates with thickness and compensation is monotonic',()=>{
 const src=image(4,[0,85,170,255,0,85,170,255])
 const opts={...base,colors:['#ffffff'],half:1,compensate:true}
 const r=buildRelief(src,opts)
 near(r.light[0],2**(-2.44));near(r.light[(r.cols-1)*3],2**(-.64))
 for(let i=1;i<r.cols;i++){
  assert.ok(r.levels[i]<=r.levels[i-1])
  assert.ok(r.light[3*i]>=r.light[3*(i-1)])
 }
 const inverted=reliefTones(src,{...opts,darkHigh:false})
 assert.ok(inverted.tone[0]<inverted.tone[3])
})

test('photo relief · cutaway has the requested height and never changes the stored model',()=>{
 const r=buildRelief(gray,{...base,margin:1,mode:'palette',palette:[{color:'#000000',slot:1},{color:'#ffffff',slot:2}]})
 const original=r.points.slice()
 const partial=cutRelief(r,1.04)
 near(facets(partial.points).b.maxZ,1.04)
 assert.ok(facets(partial.points).volume<r.volume)
 assert.equal(partial.points.length/9,partial.faceSlots.length)
 near(facets(cutRelief(r,.24).points).volume,12*12*.24,.001)
 assert.deepEqual(r.points,original)
 assert.equal(cutRelief(r,r.height).points,r.points)
})

test('photo relief · dimensions and memory limits remain bounded',()=>{
 const r=reliefSize(gray,{...base,width:600,pitch:.05})
 assert.equal(r.cols,420);assert.equal(r.rows,420)
 for(const options of [{width:0},{frame:30,margin:4},{layer:NaN},{base:1.5},{margin:6},{pitch:0},{half:0},{turn:20},{zoom:.8}])assert.throws(()=>buildRelief(gray,{...base,...options}))
})
