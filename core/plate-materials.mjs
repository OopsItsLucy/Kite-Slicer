import {growMatrix,placeMap} from './channels.mjs'

// A slot number refers to the same physical position on all plates. Its
// filament, colour, stock roll, overrides and purge matrix can be local.
export function plateMaterials(plate,setup){
 return plate?.materialProfile||setup
}
export function copyMaterials(source){
 return {tools:structuredClone(source.tools),matrix:structuredClone(source.matrix??null)}
}
export function setupFor(plate,setup){
 return plate?.materialProfile?{...setup,tools:plate.materialProfile.tools,matrix:plate.materialProfile.matrix}:setup
}
export function separateMaterials(plate,setup){
 return plate.materialProfile??=copyMaterials(setup)
}
export function setPlateTool(plates,plate,setup,index,value,scope){
 if(!plates.includes(plate)||!Number.isInteger(index)||index<0||index>=setup.tools.length||
   !value?.material||!['plate','all','project'].includes(scope))throw Error('Filamentplatz prüfen.')
 const targets=scope==='plate'?[separateMaterials(plate,setup)]:scope==='all'?
  [setup,...plates.map(p=>p.materialProfile).filter(Boolean)]:[setup]
 for(const target of targets)target.tools[index]=structuredClone(value)
}

// Adding a colour or reordering channels changes the position numbers shared
// by paintings, events and object settings. Apply the same permutation to
// every plate's own values. Newly created slots get independent copies.
export function reshapeMaterials(plates,plate,setup,tools,matrix,positions,flush){
 const active=plateMaterials(plate,setup)
 const map=positions||tools.map((_,i)=>i<setup.tools.length?i+1:0)
 if(map.length!==tools.length)throw Error('Filamentplätze prüfen.')
 placeMap(map,setup.tools.length)
 const sets=[setup,...plates.map(p=>p.materialProfile).filter(Boolean)]
 const updates=sets.map(s=>{
  if(s===active)return {tools:structuredClone(tools),matrix:structuredClone(matrix??null)}
  if(s.tools.length!==setup.tools.length)throw Error('Filamentplätze prüfen.')
  const changed=map.some((p,i)=>p!==i+1)||map.length!==s.tools.length
  if(!changed)return null
  const next=map.map((id,i)=>id?s.tools[id-1]:structuredClone(tools[i]))
  return {tools:next,matrix:growMatrix(s.matrix,next.map(t=>t.color),map,flush)}
 })
 sets.forEach((s,i)=>{if(updates[i])Object.assign(s,updates[i])})
}
export function sameMaterials(a,b){
 return JSON.stringify([a.tools,a.matrix??null])===JSON.stringify([b.tools,b.matrix??null])
}
