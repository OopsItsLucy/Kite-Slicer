const test=require('node:test')
const assert=require('node:assert/strict')
const {precisionFeatures,snapFeature,cylinderFeature}=require('../core/precision-features.mjs')
const {measurePair,wallThickness}=require('../core/precision-measure.mjs')
const {featureName,describeMeasurement,recordMeasurement,precisionCsv,appendPrecisionNote}=require('../core/precision-report.mjs')
const {rotation,modelTransform,precisionPlacement,placePoint,rotateVector}=require('../core/precision-align.mjs')
const {add,distance}=require('../core/precision-math.mjs')
const {readCSV}=require('../core/table.mjs')
const {block,revolved}=require('./precision-fixtures.cjs')

function body(points){return {id:'sample',points,index:precisionFeatures(points)}}
const plate=body(block())
const topFace=plate.index.normals.findIndex((v,i)=>i%3===2&&v===1)
const hit={face:Math.floor(topFace/3),point:[3,4,12]}

test('precision report · exact face centre, fitted diameter, edge error and local samples',()=>{
 const center=snapFeature(plate,hit,'center')
 assert.equal(featureName(center),'Flächenschwerpunkt')
 assert.ok(distance(center.point,[0,0,12])<1e-8)
 assert.equal(describeMeasurement('measure',[center]).main.value,center.area)
 const ring=body(revolved())
 const c=cylinderFeature(ring,ring.index.cylinders.findIndex(c=>c.inner))
 const single=describeMeasurement('measure',[c])
 assert.ok(Math.abs(single.main.value-6)<1e-5)
 assert.ok(single.details.some(r=>r.name.includes('Polygon')&&r.value<6))
 const point=snapFeature(plate,hit,'point')
 const wall=wallThickness(plate,point,{radius:3})
 const report=describeMeasurement('wall',[point],wall,{radius:3})
 const record=recordMeasurement(report,[point],['Bauteil'])
 assert.equal(record.samples.length,9)
 assert.equal(record.values[0].value,12)
 const rows=readCSV(precisionCsv([record]))
 assert.equal(rows.length,1+record.values.length+8)
 assert.ok(rows.every(row=>row.length===rows[0].length))
})

test('precision report · CSV keeps raw units, signed coordinates and literal model names. Notes respect archive limits',()=>{
 const a={kind:'vertex',point:[1.7891234,3,7]},b={kind:'vertex',point:[-2.003,2.4,6]}
 const pair=measurePair(a,b)
 const report=describeMeasurement('measure',[a,b],pair)
 const row=recordMeasurement(report,[a,b],['=Seitenteil','Bolzen; 2'])
 const [fields,data]=readCSV(precisionCsv([row]))
 assert.equal(data[fields.indexOf('Wert')],pair.distance.toFixed(7).replace('.',','))
 assert.equal(data[fields.indexOf('A X [mm]')],'1,7891234')
 assert.equal(data[fields.indexOf('B X [mm]')],'-2,003')
 assert.equal(data[fields.indexOf('Teil A')],"'=Seitenteil")
 assert.equal(data[fields.indexOf('Teil B')],'Bolzen; 2')
 assert.match(appendPrecisionNote('Vorher',[row]),/^Vorher\nMessprotokoll/)
 assert.throws(()=>appendPrecisionNote('A'.repeat(2399),[row]))
})

test('precision placement · XYZ Euler roundtrip near singular rotations with signed scale',()=>{
 function world({position,rotation:angles},point){
  let p=point.map((v,k)=>v*[-2,1.3,-1.1][k])
  for(const i of [2,1,0])p=rotateVector(rotation([0,1,2].map(k=>Number(k===i)),angles[i]),p)
  return add(p,position)
 }
 for(const y of [0,80,89.999,89.99999,90,90.00001,120,180,-90,-89.999]){
  const m={position:[8,32,1],rotation:[-37,y,123]}
  const a={kind:'face',point:[13,11,8],normal:[0,0,1]}
  const pose=precisionPlacement(a,null,{mode:'rotate',turn:44})
  const t=modelTransform(pose,m),point=[5,23,2]
  assert.ok(distance(world(t,point),placePoint(pose,world(m,point)))<1e-6)
  const pure=precisionPlacement(a,null,{mode:'rotate',gap:2})
  assert.deepEqual(modelTransform(pure,m).rotation,m.rotation)
  const tilt=precisionPlacement({...a,normal:[0,1,0]},null,{mode:'rotate',turn:90})
  const n={position:[4,0,6],rotation:[0,y-90,55]}
  assert.ok(distance(world(modelTransform(tilt,n),point),placePoint(tilt,world(n,point)))<1e-6)
 }
})
