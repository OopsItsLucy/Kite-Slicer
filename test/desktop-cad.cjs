'use strict'
// Use the packaged renderer and worker protocol, including the actual WASM
// binary. Run only on an empty, isolated desktop test profile.
const assert=require('node:assert/strict')
async function cadSmoke(app,page,shot=async()=>{}){
 const click=selector=>page.evaluate(sel=>{
  const button=document.querySelector(sel)
  if(!button||button.disabled)throw Error('Missing button '+sel)
  button.click()
 },selector)
 const ready=async()=>{
  await page.waitForSelector('.cad-dialog [data-cad=apply]:enabled',{timeout:35000})
  const bad=await page.locator('.cad-dialog [data-missing]').count()
  assert.equal(bad,0)
 }
 await page.evaluate(async()=>{
  const {S,call}=await import('./ui/base.mjs')
  if(S.plates.length!==1||S.models.length)throw Error('Expected empty test plate')
  await call('navigate','prepare')
  call('cad','pair')
 })
 await ready()
 await page.evaluate(()=>{
  const value=document.querySelector('.cad-dialog [data-dim=mate]')
  value.value='50'
  value.dispatchEvent(new Event('input',{bubbles:true}))
 })
 await ready()
 await shot(app,'cad-gear-pair')
 await click('.cad-dialog [data-cad=apply]')
 await page.waitForSelector('.cad-dialog',{state:'detached'})
 const report=await page.evaluate(async()=>{
  const {S,call}=await import('./ui/base.mjs')
  const {snapshot,undo,resetHistory}=await import('./ui/document.mjs')
  const {topology}=await import('./core/inspect.mjs')
  const {packProject,unpackProject}=await import('./core/archive.mjs')
  const copy=unpackProject(packProject(snapshot()))
  const pairs=copy.plates[0].models.map(m=>{
   const {open,nonmanifold,reverse}=topology(m.points)
   return [m.recipe.name,m.recipe.part,m.recipe.doc.values.mate,open+nonmanifold+reverse]
  })
  undo();resetHistory()
  if(S.models.length)throw Error('Undo CAD')
  S.dirty=false
  await call('navigate','home')
  return pairs
 })
 assert.deepEqual(report,[['cad',0,50,0],['cad',1,50,0]])
 console.log('Editable CAD gear pair verified in packaged renderer')
}
module.exports={cadSmoke}
