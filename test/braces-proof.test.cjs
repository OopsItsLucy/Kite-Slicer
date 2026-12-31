const test=require('node:test')
const assert=require('node:assert/strict')
const {proveBraces}=require('../core/braces-proof.mjs')
const {proposeBraces}=require('../core/braces-suggest.mjs')
const {motionInput,readLayer,lineSegment,segmentDistance,headAxis}=require('../core/braces-motion.mjs')
const {point,motion,fixture}=require('./braces-fixtures.cjs')

test('Bahnprüfung · Querstege über Brücke und Kragarm folgen den realen Bahnen',async t=>{
 const {ctx,settings,reference,layout}=await fixture()
 t.after(()=>ctx.close())
 const suggested=proposeBraces(ctx,reference)
 assert.equal(suggested.length,2)
 const result=layout(suggested)
 const [a,b]=result.tips
 assert.equal(a.head.shape,'bridge')
 assert.equal(Math.abs(a.head.turn),90)
 assert.ok(a.head.half>8&&b.x>140.8&&b.x<141.5)
 assert.equal(a.level,7);assert.equal(b.level,4)
 const candidate=motion(settings,result)
 const pristine=structuredClone(candidate.chunks)
 const proof=proveBraces(candidate,reference,result)
 assert.deepEqual(candidate.chunks,pristine)
 assert.equal(proof.checks.length,2)
 assert.equal(proof.checked,218)
 assert.ok(proof.paths>1000&&proof.strokes>10)
 assert.ok(proof.summary.area>54&&proof.summary.area<64)
 assert.ok(proof.summary.longest<18&&proof.summary.longestLoose<1)
 assert.equal(proof.summary.extra,.7)
 for(const c of proof.checks){
  assert.equal(c.gap,.2)
  assert.ok(c.area>23&&c.area<=c.total)
  assert.ok(c.trace.model.length>10&&c.trace.cap.length>10)
  let measured=0
  for(let i=2;i<c.trace.gain.length;i+=3)measured+=c.trace.gain[i]*c.trace.step
  assert.ok(Math.abs(measured-c.area)<.001)
 }
})

test('Bahnprüfung · geänderter Abstand, echte Schichtnummern und unabhängige erste Schicht',async t=>{
 const {ctx,settings,reference,layout}=await fixture({settings:{first:.24,layer:.16}})
 t.after(()=>ctx.close())
 const design=layout([point(1)],{...settings,gap:2})
 const proof=proveBraces(motion(settings,design),reference,design)
 assert.equal(proof.checks[0].top,134)
 assert.equal(proof.checks[0].target,137)
 assert.equal(proof.checks[0].gap,.32)
 assert.equal(proof.checked,135)
 assert.ok(proof.summary.area>3)
})

test('Bahnprüfung · ausgefallener Stamm, Hals oder Kopf blockiert die Übernahme',async t=>{
 const {ctx,reference,settings,layout}=await fixture()
 t.after(()=>ctx.close())
 const design=layout([point(1)])
 for(const k of [0,31,104,108]){
  const altered=motion(settings,design,(i,lines)=>i===k?lines.filter(s=>s.tip===null):lines)
  assert.throws(()=>proveBraces(altered,reference,design),new RegExp('Schicht '+(k+1)+' .*keine tragende Druckbahn'))
 }
 const tower=motion(settings,design,(i,lines)=>i===108?lines.map(s=>s.tip?{...s,role:13}:s):lines)
 assert.throws(()=>proveBraces(tower,reference,design),/keine tragende Druckbahn/)
 const thin=motion(settings,design,(i,lines)=>i===108?lines.filter(s=>!s.tip||s.y<110.2):lines)
 assert.throws(()=>proveBraces(thin,reference,design),/lückenhaft/)
})

test('Bahnprüfung · fehlende Enden eines Stegs und überbrückter Luftspalt werden erkannt',async t=>{
 const {ctx,reference,settings,layout}=await fixture()
 t.after(()=>ctx.close())
 const f=point(1,102,110,'bridge')
 f.contacts[0].span=16
 const design=layout([f])
 const short=motion(settings,design,(i,lines)=>i===108?lines.filter(s=>!s.tip||s.y<116.9):lines)
 assert.throws(()=>proveBraces(short,reference,design),/lückenhaft/)
 const plugged=motion(settings,design,(i,lines,add)=>{if(i===109)add(101,110,103,110)})
 assert.throws(()=>proveBraces(plugged,reference,design),/Luftspalt enthält eine Druckbahn/)
 const fused=motion(settings,design,(i,lines,add)=>{if(i===71)add(96,110,102,110)})
 assert.throws(()=>proveBraces(fused,reference,design),/zu dicht zusammen|trennen/)
})

test('Bahnprüfung · ohne zusätzliche reale Modellauflage keine positive Aussage',async t=>{
 const {ctx,reference,settings,layout}=await fixture()
 t.after(()=>ctx.close())
 const design=layout([point(1)])
 const missing=motion(settings,design,(i,lines)=>i===110?lines.filter(s=>s.x>120):lines)
 assert.throws(()=>proveBraces(missing,reference,design),/kaum zusätzliche/)
 const noMass=motion(settings,design)
 noMass.stats.total=0
 assert.throws(()=>proveBraces(noMass,reference,design),/Materialmenge/)
})

test('Bahnprüfung · keine Freigabe bei veränderter Höhe, fehlenden Schichten oder leerer Bewegung',async t=>{
 const {ctx,reference,settings,layout}=await fixture()
 t.after(()=>ctx.close())
 const design=layout([point(1)])
 const altered=motion(settings,design)
 altered.layers[2].z+=.05
 assert.throws(()=>proveBraces(altered,reference,design),/Schichthöhe/)
 const shorter=motion(settings,design)
 shorter.layers.pop()
 assert.throws(()=>proveBraces(shorter,reference,design),/Schichtfolgen/)
 assert.throws(()=>motionInput({layers:[]}),/Extrusionsbahnen/)
 assert.deepEqual(readLayer(reference,-1),[])
 assert.throws(()=>layout([point(1,102,101)]),/neben dem Modell/)
})

test('Bahnprüfung · Kreuzungen, entartete Linien und gedrehte Auflageachsen',()=>{
 const a=lineSegment(0,0,10,0)
 const b=lineSegment(5,2,5,-2)
 assert.equal(segmentDistance(a,b),0)
 assert.equal(segmentDistance(a,lineSegment(0,3,7,3)),3)
 assert.equal(segmentDistance(lineSegment(5,1,5,1),a),1)
 assert.equal(segmentDistance(lineSegment(0,0,0,0),lineSegment(3,4,3,4)),5)
 const cap=headAxis({x:4,y:3,head:{r:1,half:4,turn:90}})
 assert.ok(Math.abs(cap.x-4)<1e-8&&Math.abs(cap.y)<1e-8)
 assert.equal(cap.length,6)
})

test('Bahnprüfung · echte Z-Koordinaten und Bahndicke schützen den geplanten Luftspalt',async t=>{
 const {ctx,reference,settings,layout}=await fixture()
 t.after(()=>ctx.close())
 const design=layout([point(1)])
 function adjust(index,property,value){
  const m=motion(settings,design)
  const {start,end}=m.layers[index]
  for(let k=start;k<end;k++)m.chunks[Math.floor(k/m.chunkSize)][k%m.chunkSize*14+property]=value
  return m
 }
 assert.throws(()=>proveBraces(adjust(110,11,.38),reference,design),/Bahndicke/)
 assert.throws(()=>proveBraces(adjust(108,5,21.6),reference,design),/Druckhöhe/)
 assert.throws(()=>proveBraces(adjust(108,9,0),reference,design),/tragende Druckbahn/)
})
