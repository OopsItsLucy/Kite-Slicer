const assert=require('node:assert/strict')
const test=require('node:test')
const {radialFit,fitMessage}=require('../core/precision-fit.mjs')
const {findCylinders}=require('../core/precision-cylinders.mjs')
const {precisionPlacement}=require('../core/precision-align.mjs')
const {revolved}=require('./precision-fixtures.cjs')
const close=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,a+' ≈ '+b)
function part(inner,{segments=12,r=inner?6:5.96,phase=0,origin=[0,0,0],...options}={}){
 const profile=inner?[[14,-8],[14,8],[r,8],[r,-8]]:[[r,-6],[r,6],[0,6],[0,-6]]
 return findCylinders(revolved({profile,origin,segments,phase,...options})).find(c=>c.inner===inner)
}

test('precision fit · coarse polygons can interfere despite a positive nominal radial clearance',()=>{
 const hole=part(true),shaft=part(false,{phase:Math.PI/12})
 const before=radialFit(shaft,hole)
 close(before.nominal,.04)
 close(before.centered,6*Math.cos(Math.PI/12)-5.96)
 close(before.overlap,12)
 assert.match(fitMessage(before),/über den Bohrungsrand/)
 const pose=precisionPlacement({kind:'axis',id:1,point:shaft.center,direction:shaft.axis},
  {kind:'axis',id:2,point:hole.center,direction:hole.axis},{mode:'axis',turn:-15})
 const after=radialFit(shaft,hole,pose)
 close(after.centered,.04*Math.cos(Math.PI/12))
 close(after.shifted,after.centered)
 assert.equal(fitMessage(after),'')
})

test('precision fit · lateral offsets affect the actual projection only and axial overlap is explicit',()=>{
 const hole=part(true)
 const shifted=part(false,{origin:[.2,0,0]})
 const fit=radialFit(hole,shifted)
 close(fit.centered,.04*Math.cos(Math.PI/12))
 close(fit.offset,.2)
 close(fit.shifted,-.16*Math.cos(Math.PI/12))
 assert.match(fitMessage(fit),/Achsversatz/)
 const apart=radialFit(hole,part(false,{origin:[0,0,23]}))
 close(apart.overlap,0)
 assert.equal(radialFit(hole,hole),null)
 assert.equal(radialFit(hole,part(false,{axis:[1,0,0]})),null)
 assert.equal(radialFit(hole,{...shifted,closed:false}),null)
})

test('precision fit · rotating calipers agree with a full projected support search on different facet counts',()=>{
 for(let i=0;i<30;i++){
  const hole=part(true,{segments:12+i,phase:i*.187})
  const shaft=part(false,{segments:18+i%11,phase:i*.394,origin:[.17,-.21,0]})
  const fit=radialFit(hole,shaft)
  assert.ok(fit)
  const {hole:poly,shaft:inner}=fit.local
  let brute=Infinity
  for(let k=0;k<poly.length;k++){
   const p=poly[k],q=poly[(k+1)%poly.length]
   const x=q[0]-p[0],y=q[1]-p[1]
   for(const v of inner)brute=Math.min(brute,((v[1]-p[1])*x-(v[0]-p[0])*y)/Math.hypot(x,y))
  }
  close(fit.centered,brute,1e-9)
 }
})
