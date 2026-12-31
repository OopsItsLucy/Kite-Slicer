'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {growMatrix,placeMap,purgeEstimate,defaultMatrix}=require('../core/channels.mjs')
const {towerSize,towerPosition,towerFits,rect}=require('../core/bed.mjs')
const cols=['#212326','#f3f5f0','#fe4834']
test('Transition direction is preserved when a slot moves, disappears or is added',()=>{
 const orig=[0,730,719,315,0,410,222,426,0]
 const colors=[cols[1],cols[0],'#33b9ac',cols[2]]
 const m=growMatrix(orig,colors,[2,1,0,3])
 assert.deepEqual(m.slice(0,2),[0,315])
 assert.deepEqual(m.slice(4,6),[730,0])
 assert.equal(m[2],defaultMatrix(colors)[2])
 assert.equal(m[11],defaultMatrix(colors)[11])
 assert.equal(m[12],426)
 assert.equal(m[13],222)
 assert.equal(m[15],0)
 assert.deepEqual(growMatrix(m,cols,[2,1,4]),orig)
 assert.equal(growMatrix(orig,[cols[2]],[3]),null)
 assert.equal(growMatrix(null,cols),null)
 const {redirect,missing}=placeMap([2,4,0,1],4)
 assert.deepEqual([0,1,2,3,4].map(redirect),[0,4,1,1,2])
 assert.deepEqual(missing,[3])
 assert.throws(()=>placeMap([3,3],4))
})
test('Purge calculator scales volume by actual transition count and incoming densities',()=>{
 const events=[{type:'tool',from:0,tool:1},{type:'pause'},{type:'tool',from:1,tool:0},{type:'tool',from:0,tool:1}]
 const v=purgeEstimate([0,1000,400,0],events,[{density:1,price:20},{density:1.4,price:25}],.5)
 assert.equal(v.changes,3)
 assert.equal(v.pairs.get(1),2)
 assert.equal(v.volume,1200)
 assert.ok(Math.abs(v.mass-1.6)<1e-8)
 assert.ok(Math.abs(v.cost-.039)<1e-8)
 const [_,from,to]=defaultMatrix(cols.slice(0,2))
 assert.ok(from>to)
})
test('Automatic towers cover the rotated anchor in a 16-colour job',()=>{
 const e={rectangle:true,W:260,D:260,minX:0,maxX:260,minY:0,maxY:260,cx:130,cy:130,H:300,system:'CFS'}
 const occupied=[rect(94,94,72,72)]
 const size=towerSize(e,16,{wipe_tower_rotation_angle:'90',prime_tower_width:'60'})
 const {x,y}=towerPosition(e,16,size,occupied)
 assert.ok(x>64)
 assert.ok(towerFits(e,16,[x-64,y-3.5,0,x+3.5,y+67,1],occupied,2))
})
