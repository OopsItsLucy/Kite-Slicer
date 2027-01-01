'use strict'
// Original and modified solids. The assembly contains no print instructions.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {init}=require('../core/catalog.cjs')
const {compileProject}=require('../core/project.cjs')
const {read3MF}=require('../core/three-mf.mjs')
const {findLedges}=require('../core/ledge-detection.mjs')
const {ledgeExample,makeLedges}=require('../core/ledges.mjs')
const {extent,topology}=require('../core/inspect.mjs')
async function examples(){
 const catalog=init({base:path.join(__dirname,'stock-only')})
 const id='Creality/Creality K1 0.4 nozzle',e=catalog.meta(id)
 assert(!e.personal)
 const tools=[{material:e.fil,color:'#51E5C4',overrides:{}}]
 const plates=[]
 for(const [kind,title] of [['shelf','Ausleger'],['flange','Flansch']]){
  const source=await ledgeExample(kind)
  const info=findLedges(source),chosen=info.items.map(m=>m.id)
  for(const [mode,description] of [['base','Original prüfen'],['full','Schräge 42°'],['ribs','Sechs Rippen']]){
   if(kind==='flange'&&mode==='ribs')continue
   const raw=mode==='base'?source:(await makeLedges(source,{mode,angle:42,gap:7,thickness:1.6},chosen,info)).points
   const b=extent(raw),offset=[e.cx-b.x,e.cy-b.y,-b.minZ]
   const points=raw.map((v,i)=>v+offset[i%3])
   const name=title+' · '+description
   plates.push({id,tools,plateName:name,models:[{points,name,slot:1}]})
  }
 }
 const {data}=compileProject(catalog,{includeProfile:false,plates})
 const copy=read3MF(data)
 assert.equal(copy.setup,null);assert.equal(copy.parts.length,5)
 assert.deepEqual(copy.plateNames,plates.map(p=>p.plateName))
 for(const [i,p] of plates.entries()){
  const original=p.models[0].points
  const part=copy.parts.find(obj=>obj.plate===i)
  assert.equal(part.slot,1)
  assert.equal(part.points.length,original.length)
  assert(part.points.every((v,k)=>Math.abs(v-original[k])<.0001))
  assert.equal(topology(part.points).open,0)
 }
 return data
}
if(require.main===module)examples().then(data=>{
 const out=process.argv[2]||'Kite-Schraegen.3mf'
 fs.writeFileSync(out,data,{flag:'wx'})
 console.log(out,data.length,'bytes, 5 plates')
}).catch(e=>{console.error(e);process.exitCode=1})
module.exports={examples}
