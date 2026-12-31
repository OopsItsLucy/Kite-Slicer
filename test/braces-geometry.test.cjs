const test=require('node:test')
const assert=require('node:assert/strict')
const {topology,extent,facets}=require('../core/inspect.mjs')
const {createBraceContext}=require('../core/braces-geometry.mjs')
const {braceSettings,braceHead,braceProcess,normalizeBraces}=require('../core/braces-profile.mjs')
const {sectionsAt,insideSection}=require('../core/braces-shapes.mjs')
const {bed,sample,point,fixture,box}=require('./braces-fixtures.cjs')
const near=(v,w,e=1e-4)=>assert.ok(Math.abs(v-w)<e,v+' ≈ '+w)

test('Abreißstützen · Profilgrenzen, freie Schichten und feste eigene Prozesse',()=>{
 const settings=braceSettings({layer:.16,first:.24,gap:2})
 assert.equal(braceProcess(settings).enable_support,'0')
 assert.equal(braceProcess(settings).initial_layer_print_height,'0.24')
 assert.equal(braceProcess(settings).layer_height,'0.16')
 assert.equal(braceProcess(settings).print_sequence,'by layer')
 assert.equal(braceProcess(settings,true).support_top_z_distance,'0.32')
 assert.equal(braceProcess(settings,true).enable_support,'1')
 for(const invalid of [{gap:0},{gap:1.5},{gap:4},{nozzle:2},{layer:.59},{line:0},{first:NaN},{neck:.5},{stem:.7},{foot:2}])
  assert.throws(()=>braceSettings(invalid))
 assert.throws(()=>braceHead({shape:'bridge',span:1},settings))
 assert.throws(()=>braceHead({shape:'bridge',span:10,turn:Infinity},settings))
 assert.throws(()=>normalizeBraces(Array.from({length:25},(_,i)=>point(i+1))))
 assert.throws(()=>normalizeBraces([point(1),point(1)]))
 assert.throws(()=>normalizeBraces([{...point(1),base:{x:1,y:NaN}}]))
})

test('Abreißstützen · geschlossene Prüflehre, Unterseite im Weltkoordinatensystem und Sperre nach Schließen',async()=>{
 const model=sample()
 const top=topology(model.points)
 assert.equal(top.open+top.reverse+top.nonmanifold,0)
 const c=await createBraceContext([model],bed)
 const hit=c.underside(102,110)
 assert.equal(hit.model,model.id)
 assert.deepEqual(hit.normal,[0,0,-1])
 near(hit.position[2],22)
 assert.equal(c.underside(81,110).position[2],0)
 assert.equal(c.underside(180,110),null)
 c.close();c.close()
 assert.throws(()=>c.underside(102,110),/geschlossen/)
 await assert.rejects(createBraceContext([{points:model.points.slice(9)}],bed),/offene|Kanten/)
 await assert.rejects(createBraceContext([],bed),/Druckteil/)
})

test('Abreißstützen · alle Stammvarianten mit Spitze, Teller, Steg und schräger Fußposition',async t=>{
 const {ctx,layout}=await fixture()
 t.after(()=>ctx.close())
 for(const style of ['round','rib','hollow'])for(const shape of ['pin','pad','bridge']){
  const f=point(1,102,110,shape);f.style=style;f.base.x+=2
  const tree=layout([f]).trees[0]
  const tip=tree.tips[0]
  const {minZ,maxZ}=extent(tree.points)
  const {open,reverse,nonmanifold}=topology(tree.points)
  assert.equal(open+reverse+nonmanifold,0)
  assert.ok(tree.volume>0&&tree.tilt>0&&tree.tilt<36)
  near(tree.volume,facets(tree.points).volume,.002)
  near(minZ,0);near(maxZ,21.8);near(tree.clearance,.2)
  near(tip.surface,22);near(tip.gap,.2)
  assert.equal(tip.target,110);assert.equal(tip.top,108)
  assert.equal(tip.head.shape,shape)
  const cut=sectionsAt(tree,21.7)[0]
  assert.ok(insideSection(cut,tip.x,tip.y))
  assert.ok(!insideSection(cut,tip.x+10,tip.y))
  assert.equal(sectionsAt(tree,22).length,0)
  if(shape==='bridge'){
   near(Math.abs(tip.head.turn),90)
   assert.ok(insideSection(cut,tip.x,tip.y+2))
  }
 }
})

test('Abreißstützen · eine Grundfläche und zwei vereinigte Äste auch mit Hohlkern',async t=>{
 const {ctx,layout}=await fixture()
 t.after(()=>ctx.close())
 for(const style of ['round','rib','hollow']){
  const f=point(1,102,105.8,'bridge');f.style=style
  f.contacts.push(point(2,102,114.2,'bridge').contacts[0]);f.base.y=110
  const tree=layout([f]).trees[0]
  assert.equal(tree.tips.length,2)
  assert.ok(tree.join>tree.root&&tree.join<16)
  assert.equal(sectionsAt(tree,1).length,1)
  assert.equal(sectionsAt(tree,21.7).length,2)
  assert.equal(topology(tree.points).open,0)
  const earlier=tree.join
  f.fork=80
  assert.ok(layout([f]).trees[0].join>earlier)
 }
})

test('Abreißstützen · kein Kontakt in einem Hohlraum oder unter bereits am Bett aufliegenden Flächen',async t=>{
 const floor={name:'Geschlossene Unterseite',points:box(90,104,0,20,12,2)}
 const {ctx,layout}=await fixture({models:[sample(),floor]})
 t.after(()=>ctx.close())
 assert.throws(()=>layout([point(1)]),/keinen freien Weg/)
 assert.throws(()=>layout([point(1,81)]),/keinen freien Weg/)
 assert.throws(()=>layout([point(1,190)]),/neben dem Modell/)
})

test('Abreißstützen · vollständige Volumenkollision neben dem Mittelstrahl und Kontakt mit Sperrfläche',async t=>{
 const inside={name:'Innenkern',points:box(102.28,110.12,8,.35,.3,.5)}
 const test=await fixture({models:[sample(),inside]})
 t.after(()=>test.ctx.close())
 near(test.ctx.underside(102,110).position[2],22)
 assert.throws(()=>test.layout([point(1)]),/Innenkern/)
 const blocked=await fixture({bed:{...bed,multiExclusion:[[103,110],[103.2,110],[103.2,110.3],[103,110.3]]},tools:2})
 t.after(()=>blocked.ctx.close())
 assert.throws(()=>blocked.layout([point(1)]),/Gesperrter Bereich/)
 const limited=await fixture({bed:{...bed,minX:100}})
 t.after(()=>limited.ctx.close())
 assert.throws(()=>limited.layout([point(1)]),/Bauraums/)
})

test('Abreißstützen · versetzte Füße, sich kreuzende Stämme und überlappende Auflagen werden blockiert',async t=>{
 const {ctx,layout}=await fixture()
 t.after(()=>ctx.close())
 const a=point(1,97),b=point(2,107)
 a.base.x=107;b.base.x=97
 assert.throws(()=>layout([a,b]),/mehr Abstand/)
 a.base.x=90
 const c=point(3,97.5)
 c.base.x=106
 assert.throws(()=>layout([a,c]),/Auflagen/)
 a.base.x=121
 assert.throws(()=>layout([a]),/Versatz/)
 const d=point(1,86)
 assert.throws(()=>layout([d]),/berührt/)
 assert.throws(()=>layout([point(1)],braceSettings({layer:.16,first:.24})),/neu starten/)
})

test('Abreißstützen · erstes Layer und unterschiedliche Luftspalte verschieben den realen oberen Abschluss',async t=>{
 const {ctx,layout,settings}=await fixture({settings:{first:.24,layer:.16}})
 t.after(()=>ctx.close())
 for(const gap of [1,2,3]){
  const result=layout([point(1)],{...settings,gap})
  const tip=result.tips[0]
  assert.equal(tip.target,137)
  assert.equal(tip.top,136-gap)
  near(tip.gap,.16*gap)
  near(tip.topZ,22-.16*gap)
  near(result.trees[0].bounds.maxZ,tip.topZ)
 }
})
