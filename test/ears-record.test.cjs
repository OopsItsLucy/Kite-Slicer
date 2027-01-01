'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {fixture,mixed,group,settings,bed,active}=require('./ears-fixtures.cjs')
const {saveEars,placedEars,restoreEars,earFields}=require('../core/ears-record.mjs')
const {earPlateIssue}=require('../core/ears-audit.mjs')
const {separateEars,recallEars}=require('../core/ears-build.mjs')
const {applyEars,writeEars}=require('../core/ears-native.mjs')
const {packProject,unpackProject}=require('../core/archive.mjs')
const {layoutEars}=require('../core/ears-geometry.mjs')
const {snapshot}=require('../core/library-archive.cjs')
const {sourcePalette,mapTools,prepareTransfer}=require('../core/library-insert.mjs')
const {worldMesh}=require('../core/library-model.mjs')
const {profile,document,source}=require('./library-fixtures.cjs')

const ctx={e:bed,n:2,a:active}
const issue=(models,process=active,tower=null)=>earPlateIssue(group(models),process,bed,2,m=>m.points,tower)
const transform=(positions,map)=>{
 const out=positions.slice()
 for(let k=0;k<out.length;k+=3)out.set(map(positions[k],positions[k+1],positions[k+2]),k)
 return out
}
function asDocument(models){
 const doc=document()
 const sheet=doc.plates[0]
 sheet.models=models.map(m=>({...m,position:[0,0,0],rotation:[0,0,0],scale:[1,1,1]}))
 sheet.events=[];sheet.tower=null
 sheet.processProfile.settings={...active}
 return doc
}

test('Native format uses assembly ordinals, not XML indices, and keeps object overrides local',async()=>{
 const {source,point}=await fixture()
 const model=source.models[0],p=point(1,69,85)
 model.ears=saveEars(model.points,[p],settings)
 const doc={},files={},overrides={wall_loops:'3'}
 applyEars(doc,[model],3,overrides,ctx)
 writeEars(doc,files)
 const text=new TextDecoder().decode(files['Metadata/brim_ear_points.txt'])
 assert.equal(text,'brim_points_format_version=0\nobject_id=3|-35.5 -25 -1.203 7\n')
 assert.deepEqual(overrides,{wall_loops:'3',brim_type:'painted'})
 assert.equal(active.brim_type,'no_brim')
})
test('Multi-volume imports keep their world offsets, pure geometry carries no hidden brim type',async()=>{
 const {models}=await mixed(),sets=group(models)
 const doc={},files={},local={},fallback={}
 applyEars(doc,sets[0],7,local,ctx)
 applyEars(doc,sets[1],8,fallback,ctx)
 writeEars(doc,files)
 assert.equal(new TextDecoder().decode(files['Metadata/brim_ear_points.txt']),
  'brim_points_format_version=0\nobject_id=7|69 85 -0.003 7\n')
 assert.equal(local.brim_type,'painted')
 assert.deepEqual(fallback,{})
 const empty={}
 writeEars({},empty);assert.deepEqual(empty,{})
})
test('Archive metadata is numeric, bounded and never imports device actions or a cached approval',async()=>{
 const {models}=await mixed(),rec=models[0].ears
 const saved=restoreEars({...rec,approved:true,gcode:'ignored',points:[{...rec.points[0],code:'ignored'}]})
 assert.deepEqual(saved,rec)
 for(const change of [{v:2},{count:1},{frame:[]},{size:[0,0,0,0]},{profile:{...settings,nozzle:'0.4'}},
  {points:[{...rec.points[0],x:NaN}]},{points:[{...rec.points[0],nx:9}]},{points:[{...rec.points[0],r:400}]},
  {points:Array(33).fill(rec.points[0])},{points:[rec.points[0],rec.points[0]]}]){
  assert.equal(restoreEars({...rec,...change}),null)
  assert.deepEqual(earFields({ears:{...rec,...change}}),{})
 }
})
test('Project archive and local library preserve records through slot remapping, group ID changes and XY translations',async()=>{
 const {models}=await mixed(),data=packProject(asDocument(models))
 const unpacked=unpackProject(data)
 assert.equal(unpacked.plates[0].models.filter(x=>x.ears).length,3)
 const {doc,summary}=snapshot(data,source)
 const plate=doc.plates[0],meta=profile()
 assert.equal(plate.models.filter(x=>x.ears).length,3)
 const setup={tools:structuredClone(doc.setup.tools).reverse(),matrix:[0,100,111,0]}
 const palette=sourcePalette(plate,{...summary,slots:summary.plates[0].slots},meta,setup.tools)
 const mapping=mapTools(palette,palette.initial,meta,setup)
 const result=prepareTransfer({doc,plate,models:structuredClone(plate.models),mapping,meta,ratio:1,keepSettings:true,keepProcess:true,keepEvents:false})
 assert.deepEqual(result.models.map(m=>m.slot),[2,1,2,1])
 for(const m of result.models){m.position[0]-=13;m.position[1]+=5}
 const parts=result.models.map(m=>({...m,points:worldMesh(m)}))
 assert.equal(issue(parts),'')
 assert.equal(result.processProfile.settings.brim_type,'no_brim')
 assert.equal(result.processProfile.settings.initial_layer_print_height,'0.2')
 const split=separateEars(parts)
 assert.equal(split.source.length,2)
 assert.equal(split.removed,2)
 assert.equal(split.stale,0)
 const layout=await layoutEars({models:split.source,bed,tools:2},settings)
 const restored=recallEars(layout,split.entries)
 assert.equal(restored.stale,0)
 assert.equal(restored.points.length,3)
 assert.equal(restored.points[0].x,56);assert.equal(restored.points[0].y,90)
})
test('Rigid XY rotation and mirroring preserve world contacts and invert the tab angle',async()=>{
 const {models}=await mixed()
 const angle=34*Math.PI/180,u=Math.cos(angle),v=Math.sin(angle)
 const map=(x,y,z)=>[110-u*(x-110)-v*(y-110),110-v*(x-110)+u*(y-110),z]
 const parts=models.map(m=>({...m,points:transform(m.points,map)}))
 assert.equal(issue(parts),'')
 const split=separateEars(parts)
 assert.equal(split.stale,0)
 const p=split.entries.find(q=>q.id===2)
 const [X,Y]=map(69,135,0)
 assert.ok(Math.hypot(p.x-X,p.y-Y)<.0002)
 assert.equal(p.turn,-10)
 const layout=await layoutEars({models:split.source,bed,tools:2},settings)
 assert.equal(recallEars(layout,split.entries).stale,0)
})
test('Non-rigid or replaced meshes cannot inherit obsolete placements or be dropped as tabs',async()=>{
 const {models}=await mixed()
 const scale=(x,y,z)=>[x*1.03,y,z*1.2]
 const edited=models.map(m=>({...m,points:transform(m.points,scale)}))
 assert.match(issue(edited),/Modell/)
 const split=separateEars(edited)
 assert.equal(split.source.length,4);assert.equal(split.entries.length,0);assert.equal(split.stale,3)
 assert.throws(()=>placedEars(models[1].points,models[0].ears),/Modell/)
 const replacement=structuredClone(models[0])
 replacement.points[0]+=.09
 assert.throws(()=>placedEars(replacement.points,replacement.ears),/Modell/)
})
test('A missing or nonprintable base blocks a dangling sheet, hidden printable models remain part of the proof',async()=>{
 const {models}=await mixed()
 assert.match(issue(models.slice(1)),/Außenkante/)
 assert.match(issue(models.map((m,i)=>({...m,printable:i!==1}))),/Außenkante/)
 assert.equal(issue(models.map(m=>({...m,hidden:true}))),'')
 assert.equal(issue(models.map((m,i)=>({...m,printable:i<2}))), '')
 const orphan=separateEars(models.slice(1))
 assert.ok(orphan.stale>0)
 assert.ok(orphan.source.some(m=>m.name.includes('Abreißlasche')))
})
test('Changed first layer, automatic brims, profile mismatch and tower conflicts are blocked',async()=>{
 const {models}=await mixed()
 for(const overrides of [{brim_type:'auto_brim'},{brim_object_gap:'.1'},{raft_layers:'2'},
  {initial_layer_print_height:'.3'},{initial_layer_line_width:'.6'},{elefant_foot_compensation:'.14'},
  {initial_layer_print_height:undefined},{fuzzy_skin:'all'}])
  assert.match(issue(models,{...active,...overrides}),/Profil/)
 assert.equal(issue(models,{...active,fuzzy_skin:'disabled_fuzzy'}),'')
 assert.match(issue(models,active,{minX:56,minY:78,maxX:71,maxY:112}),/Spülturm/)
 assert.throws(()=>applyEars({},group(models)[0],1,{}, {...ctx,e:{...bed,engine:'other'}}),/Geometrie/)
})
test('Moving an assembly after placement rechecks foreign parts and detached connectors',async()=>{
 const {models}=await mixed()
 const shift=(x,y,z)=>[x-74,y-43,z]
 const conflict=models.map((m,i)=>i===1||i===3?{...m,points:transform(m.points,shift)}:m)
 assert.match(issue(conflict),/anderes Teil|kollidieren/)
 const loose=models.map((m,i)=>i===2?{...m,points:transform(m.points,(x,y,z)=>[x+2,y+2,z])}:m)
 assert.match(issue(loose),/Außenkante/)
})
