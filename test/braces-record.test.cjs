const test=require('node:test')
const assert=require('node:assert/strict')
const {freshBraces,editBraces,braceSelection,remainingBraces}=require('../core/braces-edit.mjs')
const {saveBraces,matchBraces,restoreBraces}=require('../core/braces-record.mjs')
const {packProject,unpackProject}=require('../core/archive.mjs')
const {fixture,point,sample}=require('./braces-fixtures.cjs')

const model=(id,points)=>({id,name:'Körper '+id,slot:1,role:'part',printable:true,group:'test',position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],points})
async function prepared(t){
 const {ctx,settings,layout}=await fixture()
 t.after(()=>ctx.close())
 const edit=editBraces(freshBraces(settings),'suggest',[point(1,102,105.6,'bridge'),point(2,102,114.4,'bridge')])
 const design=layout(edit.families)
 const models=[model(1,sample().points),...design.trees.map(t=>model(t.id+1,t.points))]
 const record=await saveBraces(edit,models)
 assert.ok(record)
 return {edit,design,models,record,settings}
}

test('Stützentwurf · unabhängige Änderungen, Verzweigen, Teilen, Verbinden und Entfernen',()=>{
 const empty=freshBraces({})
 const first=editBraces(empty,'new',{x:102,y:105.8,z:22})
 const joined=editBraces(first,'branch',{x:102,y:114.2,z:22})
 assert.equal(empty.families.length,0)
 assert.equal(first.families[0].contacts.length,1)
 assert.equal(joined.families[0].contacts.length,2)
 assert.equal(joined.families[0].base.y,110)
 const shifted=editBraces(joined,'move',{x:103,y:114.2,z:22})
 assert.equal(shifted.families[0].base.x,102.5)
 const separated=editBraces({...shifted,selected:1},'split')
 assert.equal(separated.families.length,2)
 assert.deepEqual(separated.families.map(f=>f.id),[2,1])
 const reunion=editBraces(separated,'join')
 assert.equal(reunion.families.length,1)
 assert.equal(braceSelection(reunion).point.id,1)
 const last=editBraces(reunion,'remove')
 assert.equal(last.selected,2)
 assert.equal(last.families[0].id,2)
 const moved=editBraces(editBraces(last,'foot',{x:102,y:108}),'move',{x:104,y:115.2,z:22})
 assert.deepEqual(moved.families[0].base,{x:103,y:109})
 assert.deepEqual(editBraces(moved,'center').families[0].base,{x:104,y:115.2})
 assert.equal(brushless(editBraces(last,'remove')),true)
 assert.equal(brushless(editBraces(last,'clear')),true)
 function brushless(s){return !s.families.length&&s.selected===null}
})

test('Stützentwurf · nach einer einzelnen Übernahme bleiben freie Vorschläge erhalten',()=>{
 const proposed=[point(1,102,110),point(2,141,110)]
 const first=editBraces(freshBraces({}),'suggest',[proposed[1]])
 assert.deepEqual(remainingBraces(first,proposed),[proposed[0]])
 const more=editBraces(first,'suggest',remainingBraces(first,proposed))
 assert.equal(remainingBraces(more,proposed).length,0)
 assert.deepEqual(more.families.map(f=>f.id),[1,2])
})

test('Stützentwurf · Archiv erhält die Parameter und erzwingt neue Prüfung ohne alte Geräte- oder Objektkennung',async t=>{
 const {models,record,settings}=await prepared(t)
 const plate={name:'Kopie',models,braces:record,events:[],tower:null}
 const data=packProject({name:'Prüfung',setup:{id:'test'},current:0,plates:[plate]})
 const restored=unpackProject(data).plates[0]
 assert.deepEqual(restored.braces,record)
 const result=await matchBraces(restored.braces,restored.models,settings)
 assert.equal(result.parts.length,1)
 assert.equal(result.supports.length,2)
 assert.equal(result.edit.families.length,2)
 assert.equal(result.edit.next,3)
 assert.equal(result.edit.proof,undefined)
 assert.equal(result.rescale,false)
 assert.equal(result.heights,false)
})

test('Stützentwurf · neue IDs, andere Reihenfolge und gleichmäßiger XY-Versatz sind erlaubt',async t=>{
 const {models,record,settings}=await prepared(t)
 const shifted=structuredClone(models).reverse()
 for(const [i,m] of shifted.entries()){
  m.id='kopie-'+i;m.group='fresh';m.name='Neu '+i
  m.position=[12.575,-4.58,0]
 }
 const next=await matchBraces(record,shifted,settings)
 assert.equal(next.parts[0],shifted[2])
 assert.equal(next.supports[0],shifted[1])
 assert.equal(next.edit.families[0].base.x,114.575)
 assert.equal(next.edit.families[0].contacts[0].y,105.6-4.58)
 assert.equal(record.families[0].base.x,102)
 const print=await matchBraces(record,shifted,{line:.64,nozzle:.6,layer:.28,first:.3})
 assert.equal(print.rescale,true)
 assert.equal(print.heights,true)
 assert.equal(print.edit.settings.line,.64)
 assert.equal(print.edit.settings.layer,.28)
 assert.ok(print.edit.settings.stem>settings.stem)
})

test('Stützentwurf · nach Austausch, Netzänderung oder fehlendem Körper werden alte Daten verworfen',async t=>{
 const {models,record,settings}=await prepared(t)
 const mutations=[
  a=>a.pop(),a=>a.shift(),a=>a.push(structuredClone(a[0])),
  a=>a[0].points[32]+=.01,a=>a[2].points[150]+=.01,
  a=>a[0].scale[0]*=-1,a=>a[1].rotation[2]+=90,
  a=>a[2].group='andere',a=>a[0].position[0]+=.001,
  a=>a.forEach(m=>m.position[2]+=1),a=>a[0].hidden=true,
  a=>a[0].printable=false,a=>a[1].role='modifier'
 ]
 for(const change of mutations){
  const copy=structuredClone(models)
  change(copy)
  assert.equal(await matchBraces(record,copy,settings),null,String(change))
 }
})

test('Stützentwurf · unbekannte Felder und manipulierte Archivdaten ohne Freigabe ignorieren',async t=>{
 const {record}=await prepared(t)
 const extras=structuredClone(record)
 extras.proof={valid:true};extras.families[0].contacts[0].metadata='ignored'
 extras.bodies[0].secret='omitted'
 assert.deepEqual(restoreBraces(extras),record)
 assert.equal(restoreBraces(undefined),null)
 for(const change of [
  r=>r.v++,r=>r.families[0].style='alien',r=>r.families[0].contacts[0].turn='0',
  r=>r.families[0].contacts[0].x=NaN,r=>r.families[0].contacts[0].shape='invalid',
  r=>r.families[1].id=1,r=>r.bodies[1].mesh='bad',r=>r.bodies[0].position=[0,0],
  r=>r.settings.first='0.2',r=>r.settings.gap=12,r=>r.parts=0,
  r=>r.families[0].contacts.length=100,r=>r.families.length=300
 ]){
  const bad=structuredClone(record)
  change(bad)
  assert.equal(restoreBraces(bad),null,String(change))
 }
})
