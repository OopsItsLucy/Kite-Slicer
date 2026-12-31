const test=require('node:test')
const assert=require('node:assert/strict')
const {precisionPlacement,placePoint,rotateVector,placedBounds,groundPlacement}=require('../core/precision-align.mjs')
const {dot,cross,distance,unit}=require('../core/precision-math.mjs')
const {block,revolved}=require('./precision-fixtures.cjs')
const {precisionFeatures,cylinderFeature}=require('../core/precision-features.mjs')
const close=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<t,a+' ≈ '+b)
const near=(a,b,t)=>close(distance(a,b),0,t)
const A={id:'a',kind:'face',normal:[0,-1,0],center:[4,0,10],point:[7,0,9]}
const B={id:'b',kind:'face',normal:[1,0,0],center:[40,30,7],point:[40,31,9]}
function rigid(p){
 const [x,y,z]=p.rows
 close(dot(cross(x,y),z),1)
 for(const a of p.rows)close(dot(a,a),1)
}

test('alignment · face normals oppose at a precise gap and independent tangential offsets',()=>{
 const pose=precisionPlacement(A,B,{gap:2.4,turn:25,offsetU:1,offsetV:-2})
 rigid(pose)
 near(rotateVector(pose.rows,A.normal),[-1,0,0])
 near(placePoint(pose,A.center),[42.4,31,5])
 const hit=precisionPlacement(A,B,{anchor:'hit',gap:.125})
 near(placePoint(hit,A.point),[40.125,31,9])
 const hold=precisionPlacement(A,B,{anchor:'preserve',orientation:'same'})
 near(placePoint(hold,A.center),[40,0,10])
 near(rotateVector(hold.rows,A.normal),B.normal)
})

test('alignment · bed placement handles an exact 180° flip and supports a separate optional altitude correction',()=>{
 const plate=block()
 const top={id:'a',kind:'face',normal:[0,0,1],point:[1,2,12],center:[0,0,12]}
 const pose=precisionPlacement(top,null,{mode:'bed',bedCenter:[100,110]})
 rigid(pose)
 close(pose.angle,180)
 near(placePoint(pose,top.center),[100,110,0])
 const bounds=placedBounds(pose,[plate])
 close(bounds.minZ,0);close(bounds.maxZ,12)
 const shifted=precisionPlacement(A,B,{mode:'point',delta:[1,-2,3]})
 near(placePoint(shifted,A.point),[41,29,12])
 const next=groundPlacement(shifted,placedBounds(shifted,[plate]).minZ)
 close(placedBounds(next,[plate]).minZ,0)
 near(next.actual,placePoint(next,A.point))
})

test('alignment · centres and axes of two real cylindrical bores meet with a numerical separation',()=>{
 function ring(id,origin,axis,end){
  const points=revolved({origin,axis})
  const part={id,points,index:precisionFeatures(points)}
  const k=part.index.cylinders.findIndex(c=>c.inner)
  return cylinderFeature(part,k,end)
 }
 const a=ring('a',[30,30,12],[0,0,1],1)
 const b=ring('b',[120,90,20],[Math.sqrt(3)/2,.5,0],0)
 const pose=precisionPlacement(a,b,{mode:'axis',orientation:'opposed',gap:.6,turn:35})
 rigid(pose)
 near(rotateVector(pose.rows,a.direction),b.direction.map(v=>-v))
 near(placePoint(pose,a.point),b.point.map((v,i)=>v+.6*b.direction[i]))
})

test('alignment · rotations are stable for opposite, coincident and arbitrary directions',()=>{
 for(let i=0;i<80;i++){
  const n=unit([Math.sin(i*.4),Math.cos(i*.9),Math.sin(i*.18)])
  const pose=precisionPlacement({...A,normal:n},null,{mode:'world',orientation:'same',worldAxis:[0,0,1],turn:i*5})
  rigid(pose);near(rotateVector(pose.rows,n),[0,0,1])
 }
 const turn=precisionPlacement(A,null,{mode:'rotate',turn:90,gap:2})
 near(placePoint(turn,A.point),[7,-2,9])
 assert.throws(()=>precisionPlacement(A,A))
 assert.throws(()=>precisionPlacement(A,null,{mode:'axis'}))
 assert.throws(()=>precisionPlacement(A,B,{mode:'plane',turn:Infinity}))
})
