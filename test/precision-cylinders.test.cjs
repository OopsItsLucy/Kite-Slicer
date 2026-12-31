const test=require('node:test')
const assert=require('node:assert/strict')
const {precisionIndex,nextEdge}=require('../core/precision-index.mjs')
const {findCylinders,fitCircularRim}=require('../core/precision-cylinders.mjs')
const {norm,sub,along,dot,triplet,canonical}=require('../core/precision-math.mjs')
const {revolved,block}=require('./precision-fixtures.cjs')
const close=(a,b,tol=2e-5)=>assert.ok(Math.abs(a-b)<tol,a+' ≈ '+b)
const near=(a,b,tol)=>close(norm(sub(a,b)),0,tol)
const origin=[110,110,18],axis=[Math.cos(Math.PI/6),Math.sin(Math.PI/6),0]
const bore=points=>findCylinders(points).filter(x=>x.inner)

test('precision · complete horizontal bore at 30° in XY stops at its printable 45° countersink',()=>{
 const points=revolved({origin,axis})
 const index=precisionIndex(points)
 assert.equal(index.open+index.reverse+index.nonmanifold,0)
 const found=findCylinders(points,{index})
 assert.equal(found.length,2)
 const outer=found.find(c=>!c.inner),hole=found.find(c=>c.inner)
 assert.ok(hole.complete&&hole.closed&&hole.perpendicularEnds)
 assert.deepEqual(hole.missingArcs,[])
 close(outer.radius,14)
 close(outer.length,24)
 close(hole.radius,3)
 close(hole.minRadius,3*Math.cos(Math.PI/48))
 close(hole.length,22)
 assert.equal(hole.faces.length,96)
 assert.equal(hole.segments,48)
 near(hole.axis,axis)
 near(hole.start,along(origin,axis,-12))
 near(hole.end,along(origin,axis,10))
 near(hole.center,along(origin,axis,-1))
 assert.ok(hole.rms<hole.maxError&&hole.maxError<.00001)
 for(const [i,ring] of hole.rings.entries()){
  near(ring.center,i?hole.end:hole.start)
  assert.ok(ring.planar&&ring.perpendicular)
  close(dot(ring.normal,hole.axis),i?1:-1)
  assert.equal(ring.points.length,48)
  for(const [j,e] of ring.edges.entries()){
   assert.ok(hole.faces.includes(Math.floor(e/3)))
   assert.ok(!hole.faces.includes(ring.neighbors[j]))
   assert.equal(ring.neighbors[j],Math.floor(index.twin[e]/3))
   assert.deepEqual(triplet(points,e),ring.points[j])
   assert.deepEqual(triplet(points,nextEdge(e)),ring.points[(j+1)%ring.points.length])
   close(norm(sub(ring.center,ring.points[j])),3)
  }
  close(fitCircularRim(ring.points,ring.normal).radius,3)
 }
})

test('precision · mirrored and re-ordered meshes retain inside orientation and deterministic axis direction',()=>{
 const p=revolved({origin,axis,mirror:true,segments:64})
 const reversed=new Float32Array(p.length)
 for(let i=0;i<p.length;i+=9)reversed.set(p.subarray(i,i+9),p.length-i-9)
 for(const points of [p,reversed]){
  const [r]=bore(points)
  near(r.axis,[axis[0],-axis[1],0])
  near(r.start,along(origin,r.axis,-10))
  near(r.end,along(origin,r.axis,12))
  close(r.length,22)
  assert.equal(r.segments,64)
 }
 for(const v of [[-1,-1,0],[0,1,-1],[1,-1,-1],[2,5,-11]]){
  const [r]=bore(revolved({origin,axis:v}))
  near(r.axis,canonical(v))
 }
})

test('precision · extra wall divisions and oblique plane cuts preserve their real ring polygons',()=>{
 const p=revolved({origin,axis,segments:96,profile:[[13,-9],[13,9],[4,9],[4,4],[4,-2],[4,-9]],skew:.35})
 const [r]=bore(p)
 assert.equal(r.faces.length,96*6)
 close(r.radius,4)
 close(r.length,18)
 assert.ok(r.complete&&r.closed&&!r.perpendicularEnds)
 for(const ring of r.rings){
  assert.ok(ring.planar&&!ring.perpendicular)
  close(ring.axialError,4*.35)
  assert.ok(ring.planeError<.00002)
  assert.equal(fitCircularRim(ring.points,ring.normal),null)
 }
})

test('precision · open tube, partial bore, taper, slot, ellipse and prismatic facets stay distinct',()=>{
 const tube=revolved({profile:[[5,12],[5,-12]],closed:false})
 const [r]=bore(tube)
 assert.equal(r.closed,false)
 assert.ok(r.rings.every(loop=>loop.neighbors.every(f=>f===-1)))
 assert.equal(bore(revolved({span:Math.PI*1.94})).length,0)
 assert.equal(bore(revolved({skip:(j,i)=>j===3&&i===5})).length,0)
 assert.equal(bore(revolved({profile:[[14,-12],[14,12],[3,12],[3,5],[3,-5],[3,-12]],skip:(j,i)=>j===3&&i===9})).length,0)
 assert.equal(bore(revolved({profile:[[14,-12],[14,12],[4,12],[3,-12]]})).length,0)
 assert.equal(findCylinders(revolved({eccentricity:1.04})).length,0)
 assert.equal(findCylinders(revolved({segments:8})).length,0)
 assert.equal(findCylinders(revolved({segments:8}),{minSegments:8}).length,2)
 assert.equal(findCylinders(block()).length,0)
 assert.throws(()=>findCylinders(tube,{minSegments:4}))
})

test('precision · nested counterbore steps remain separate rather than bridging shoulders',()=>{
 const [a,b]=bore(revolved({profile:[[10,-12],[10,12],[5,12],[5,8],[3,8],[3,-12]]}))
 close(a.radius,5);close(a.length,4)
 close(b.radius,3);close(b.length,20)
 assert.equal(a.rings[0].neighbors.some(f=>b.faces.includes(f)),false)
 assert.ok(a.faces.every(f=>!b.faces.includes(f)))
})
