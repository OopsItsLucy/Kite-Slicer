const test=require('node:test')
const assert=require('node:assert/strict')
const {annotate,children,leafCount,leaves,locateMask,maskTree,readMask,vertexTriplet,writeMask,flipPaint}=require('../core/annotations.mjs')
const {paintRegions,regionAt,visitRegion,replaceRegions,speckPlan}=require('../core/paint-regions.mjs')
const {KEEP,SPLIT,bandLayout,bandSampler,brushSampler,mirroredStrokes,paintTree,paintFace}=require('../core/paint-masks.mjs')
const square=new Float32Array([0,0,0,2,0,0,0,2,0, 0,2,0,2,0,0,2,2,0])
const blank=()=>({color:{},support:{},seam:{}})
const branch=(...parts)=>({splits:parts.length-1,side:0,parts})
const middle=v=>v[0].map((x,i)=>(x+v[1][i]+v[2][i])/3)
const measured=(p,paint)=>paintRegions(p,paint,'color',1,{measure:true})
const near=(x,y,tol=1e-8)=>assert.ok(Math.abs(x-y)<tol,x+' ≈ '+y)

test('native subdivision · picking and DFS replacement agree on mixed 3MF splits',()=>{
 const v=[[2,1,-1],[3,4,0],[1,1,1]]
 const tree=branch({splits:1,side:2,parts:[3,17]},0,{splits:2,side:1,parts:[2,4,22]},branch(1,2,3))
 assert.deepEqual(readMask(writeMask(tree),32).root,tree)
 let idx=0
 leaves(v,tree,(triangle,mark)=>assert.deepEqual(locateMask(v,tree,middle(triangle)),{index:idx++,value:mark}))
 assert.equal(idx,leafCount(tree))
 const paint=blank()
 annotate(paint,'color',0,tree)
 flipPaint(paint)
 leaves(v,tree,(triangle,mark)=>assert.equal(locateMask([v[0],v[2],v[1]],maskTree(paint,'color',0),middle(triangle)).value,mark))
})

test('paint islands · intervals meet across unequal subdivisions, even with reversed winding',()=>{
 for(const splits of [1,2,3])for(let side=0;side<(splits===3?1:3);side++){
  for(const reversed of [true,false]){
   const p=square.slice()
   if(reversed)p.set([2,0,0,0,2,0,2,2,0],9)
   const paint=blank()
   const tree={splits,side,parts:[branch(1,0,1,1),...Array(splits).fill(1)]}
   annotate(paint,'color',0,tree)
   annotate(paint,'color',1,branch(0,branch(1,1),1))
   const g=measured(p,paint),root=regionAt(g,0,[.1,.1,0])
   assert.equal(g.count,1)
   near(g.area[root],4)
   let n=0
   visitRegion(g,root,()=>n++)
   assert.equal(n,g.total)
   assert.equal(g.contacts.length,0)
   assert.deepEqual(replaceRegions(g,new Map([[root,3]])),[0,1])
   assert.deepEqual(paint.color,{0:3,1:3})
   assert.deepEqual(paint.detail.color,{})
  }
 }
})

test('paint islands · corner contacts are independent, inherited colour counts, other channels survive',()=>{
 const paint=blank()
 annotate(paint,'support',0,branch(2,1))
 annotate(paint,'color',0,branch(2,2,0,0))
 const g=measured(square,paint)
 assert.equal(g.count,3)
 const a=regionAt(g,0,[.2,.2,0]),b=regionAt(g,0,[1.6,.1,0])
 assert.notEqual(a,b)
 near(g.area[a],.5)
 near(g.area[b],.5)
 near(g.area[regionAt(g,1,[1.5,1.5,0])],3)
 const plan=speckPlan(g,.6)
 assert.equal(plan.changes.size,2)
 near(plan.area,1)
 const clone=structuredClone(paint)
 replaceRegions(g,new Map([[a,3]]),clone)
 assert.deepEqual(maskTree(clone,'color',0),branch(3,2,0,0))
 assert.deepEqual(maskTree(paint,'color',0),branch(2,2,0,0))
 replaceRegions(g,plan.changes)
 assert.equal(maskTree(paint,'color',0),0)
 assert.deepEqual(maskTree(paint,'support',0),branch(2,1))
})

test('paint islands · the shared edge, not the vertex, selects the adjacent colour',()=>{
 const paint=blank()
 annotate(paint,'color',0,branch(0,2,3,0))
 annotate(paint,'color',1,branch(2,3,0,0))
 let g=measured(square,paint)
 // Along the diagonal the colours touch only at the midpoint.
 assert.notEqual(regionAt(g,0,[1.5,.1,0]),regionAt(g,1,[.3,1.8,0]))
 annotate(paint,'color',1,branch(3,2,0,0))
 g=measured(square,paint)
 const a=regionAt(g,0,[1.5,.1,0])
 assert.equal(a,regionAt(g,1,[1.8,.4,0]))
 near(g.area[a],1)
})

test('cleanup · neighbouring colours vote by common length and tiny isolated shells are protected',()=>{
 const p=new Float32Array([
  0,0,0, 2,0,0, 0,.5,0,   2,0,0, 0,0,0, 0,-3,0,
  0,0,0, 0,.5,0, -6,0,0,  7,0,0, 7,.5,0, 7.5,0,0
 ])
 const paint=blank()
 paint.color={0:2,1:3,2:4,3:2}
 const g=measured(p,paint),plan=speckPlan(g,.5)
 assert.equal(plan.changes.size,1)
 assert.equal(plan.changes.get(g.roots[0]),3)
 assert.equal(speckPlan(g,.5,{source:4}).changes.size,0)
 assert.equal(speckPlan(g,4).changes.size,0)
})

test('brush · a continuous capsule handles crossings and tracks a sharp silhouette',()=>{
 const tri=vertexTriplet(square,0)
 assert.equal(brushSampler([.2,.2,-1],[.2,.2,1],.01,2).classify(tri),SPLIT)
 assert.equal(brushSampler([.2,.2,1],[.2,.2,2],.99,2).classify(tri),KEEP)
 assert.equal(brushSampler([.4,.4,0],[.4,.4,0],.02,2).classify(tri),SPLIT)
 assert.equal(brushSampler([1,-.05,-1],[1,-.05,1],.1,2).classify(tri),SPLIT)
 assert.equal(brushSampler([1,0,0],[1,0,0],3,2).classify(tri),2)
 const s=brushSampler([.1,.1,0],[1.6,.1,0],.06,2)
 const tree=paintTree(tri,0,s,.025)
 for(let x=.1;x<=1.6;x+=.02)assert.equal(locateMask(tri,tree,[x,.1,0]).value,2)
 assert.equal(locateMask(tri,tree,[.8,.3,0]).value,0)
 const strokes=mirroredStrokes([2,5,0],[3,5,0],[1,0,1],[8,3,1],[0,2])
 assert.equal(strokes.length,4)
 assert.deepEqual(strokes.at(-1),{start:[14,5,2],end:[13,5,2],normal:[-1,0,-1]})
})

test('band painting · repeated unequal stripes, fixed widths, reversal, gaps and erase',()=>{
 const settings={lo:0,hi:12,repeat:2,pattern:[{width:1,value:2},{width:2,value:3}]}
 const bands=bandLayout(settings)
 assert.deepEqual(bands,[{lo:0,hi:2,value:2},{lo:2,hi:6,value:3},{lo:6,hi:8,value:2},{lo:8,hi:12,value:3}])
 const s=bandSampler(bands)
 assert.deepEqual([-1,0,2,6,8,12,13].map(z=>s.sample([0,0,z])),[KEEP,2,3,2,3,3,KEEP])
 const reverse=bandSampler(bandLayout({...settings,reverse:true,fit:false}))
 assert.deepEqual([.5,6.1,8.5,9.5,11.9].map(z=>reverse.sample([0,0,z])),[KEEP,3,2,3,2])
 assert.throws(()=>bandLayout({...settings,repeat:70}))
 const paint=blank()
 annotate(paint,'seam',0,branch(1,2,1,1))
 const clear=bandSampler([{lo:0,hi:1,value:0},{lo:1,hi:2,value:KEEP}],0)
 assert.equal(clear.sample([1,0,0]),KEEP)
 assert.equal(clear.classify([[1,0,0],[1,1,0],[1,1,1]]),KEEP)
 paintFace(paint,'seam',square,0,null,clear)
 assert.deepEqual(maskTree(paint,'seam',0),branch(0,2,0,0))
 assert.equal(paintFace(paint,'seam',square,0,null,clear),false)
})

test('band painting · equal-height edges stay level and serialized areas agree with geometry',()=>{
 const settings={lo:0,hi:10,repeat:5,pattern:[{width:1,value:1},{width:1,value:2}]}
 const s=bandSampler(bandLayout(settings))
 for(let i=0;i<3;i++){
  const v=[[0,0,0],[10,0,0],[0,0,10]]
  v.push(...v.splice(0,i))
  const tree=paintTree(v,0,s,.05)
  const raw=writeMask(tree)
  near(readMask(raw).stats.get(2),.45,.005)
  for(let k=0;k<10;k++){
   const h=k+.5
   for(let j=0;j<20;j++)assert.equal(locateMask(v,tree,[(10-h)*j/20,0,h]).value,k%2+1)
  }
  const paint=blank()
  annotate(paint,'color',0,tree)
  const g=measured(new Float32Array(v.flat()),paint)
  assert.equal(g.count,10)
  let area=0
  for(let k=0;k<g.total;k++)if(g.roots[k]===k)area+=g.area[k]
  near(area,50)
 }
})
