const test=require('node:test')
const assert=require('node:assert/strict')
const {annotate,locateMask,maskTree,vertexTriplet}=require('../core/annotations.mjs')
const {paintJob}=require('../core/paint-jobs.mjs')
const {stencilFrame,projectPoints,stencilLoops}=require('../core/paint-stencil.mjs')

function panel(z=0,w=10,h=10){
 return new Float32Array([0,0,z,w,0,z,0,h,z,0,h,z,w,0,z,w,h,z])
}
const model=(id,points=panel(),slot=1)=>({id,points,slot,paint:{color:{},support:{},seam:{}}})
const decal={side:'top',exposure:'visible',shape:'rect',x:5,y:5,width:8,height:8,rotation:0,resolution:.08,value:2}
function stencil(models,params={},kind='color'){
 return paintJob(models,{mode:'stencil',kind,options:{...decal,...params}})
}
function at(result,m,x,y,kind='color',face=x+y<=10?0:1){
 const data=result.assignments.find(a=>a.id===m.id)?.paint||m.paint
 const tri=vertexTriplet(m.points,face),tree=maskTree(data,kind,face)
 return locateMask(tri,tree,[x,y,tri[0][2]]).value
}
function near(a,b,t=.35){assert.ok(Math.abs(a-b)<t,a+' ≈ '+b)}

test('stencils · the six views are right-handed and rotate the actual metric artwork',()=>{
 for(const side of ['front','back','left','right','top','bottom']){
  const frame=stencilFrame(side)
  const p=projectPoints(new Float32Array([...frame.u,...frame.v,...frame.n]),frame)
  assert.deepEqual([...p],[1,0,0,0,1,0,0,0,1])
 }
 const [loop]=stencilLoops({...decal,width:4,height:2,rotation:90})
 near(loop[0][0],6,1e-8);near(loop[0][1],3,1e-8)
})

test('stencils · frontmost faces hide only the exact area underneath',()=>{
 const main=model('back'),cover=model('front',panel(.01,5,10),3)
 const result=stencil([main,cover])
 assert.equal(at(result,main,3,3),0)
 assert.equal(at(result,main,7,3),2)
 assert.equal(at(result,main,9.5,4),0)
 assert.equal(at(result,cover,2,2),2)
 assert.deepEqual(result.groups.map(g=>g.value),[1,2,3])
 near(result.area,64,1)
 assert.equal(at(stencil([main,cover],{exposure:'front'}),main,3,3),2)
 assert.deepEqual(main.paint,{color:{},support:{},seam:{}})
})

test('stencils · a sloping occluder can cross another surface inside a triangle',()=>{
 const back=model('back'),crossed=model('tilt')
 for(let i=0;i<crossed.points.length;i+=3)crossed.points[i+2]=crossed.points[i]-.5*10
 const result=stencil([back,crossed])
 assert.equal(at(result,back,2,2),2)
 assert.equal(at(result,back,8,2),0)
 assert.equal(result.edits,4)
 near(result.area,32*(1+Math.SQRT2),1)
})

test('stencils · text counters and concave contours survive in both support and seam masks',()=>{
 const main=model('part')
 const outer=[[0,0],[4,0],[4,3],[3,3],[3,4],[0,4]],counter=[[1,1],[1,2],[2,2],[2,1]]
 const opts={shape:'path',loops:[outer,counter]}
 for(const kind of ['support','seam']){
  const result=stencil([main],opts,kind)
  assert.equal(at(result,main,2,2,kind),2)
  assert.equal(at(result,main,4,4,kind),0)
  assert.equal(at(result,main,8,8,kind),0)
  near(result.area,56,1)
  assert.equal(result.assignments[0].paint.color,undefined)
 }
})

test('stencils · back-facing triangles need an explicit through projection',()=>{
 const p=model('back',new Float32Array([0,0,0,0,10,0,10,0,0]))
 assert.equal(stencil([p]).edits,0)
 const r=stencil([p],{exposure:'through',shape:'ellipse',width:10,height:10})
 near(r.area,Math.PI*25*.5,.3)
})

test('preview jobs · swap paint inside sub-faces without altering inherited colour or other channels',()=>{
 const m=model('a')
 annotate(m.paint,'color',0,{splits:3,side:0,parts:[0,1,2,3]})
 annotate(m.paint,'support',1,2)
 const job={mode:'replace',kind:'color',options:{source:1,target:2,onlyPainted:true,swap:true}}
 const r=paintJob([m],job)
 assert.deepEqual(maskTree(r.assignments[0].paint,'color',0).parts,[0,2,1,3])
 assert.equal(maskTree(r.assignments[0].paint,'color',1),0)
 near(r.area,25)
 assert.equal(r.groups[0].points.length,27)
 assert.equal(m.paint.support[1],2)
 const all=paintJob([m],{...job,options:{...job.options,onlyPainted:false}})
 assert.equal(maskTree(all.assignments[0].paint,'color',1),2)
 assert.deepEqual(maskTree(m.paint,'color',0).parts,[0,1,2,3])
})

test('preview jobs · cleanup can be previewed repeatedly without mutating the source graph',()=>{
 const m=model('a')
 annotate(m.paint,'color',0,{splits:3,side:0,parts:[2,0,0,0]})
 const cache=[]
 const clean=limit=>paintJob([m],{mode:'cleanup',kind:'color',options:{limit}},cache)
 assert.equal(clean(2).edits,0)
 const r=clean(14)
 assert.equal(r.islands,1)
 assert.equal(r.found,2)
 near(r.area,12.5)
 assert.equal(r.groups.length,1)
 assert.equal(r.groups[0].points.length,18)
 assert.equal(clean(2).edits,0)
})

test('preview jobs · alternating support bands and inherited gaps resolve exactly',()=>{
 const m=model('a')
 m.paint.support[1]=2
 const job={mode:'bands',kind:'support',options:{axis:0,lo:0,hi:10,repeat:2,pattern:[{value:1,width:1},{value:-1,width:1}]}}
 const r=paintJob([m],job)
 assert.equal(at(r,m,1,1,'support'),1)
 assert.equal(at(r,m,3,1,'support'),0)
 assert.equal(at(r,m,6,6,'support'),1)
 assert.equal(at(r,m,9,6,'support'),2)
 near(r.area,50)
 assert.throws(()=>paintJob([m],{...job,options:{...job.options,pattern:[{value:4,width:1}]}}))
})
