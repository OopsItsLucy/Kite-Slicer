import {boreCoupon,locateBores,modifyBores} from '../core/bores.mjs'
import {boreSurfaces,boreOutline} from '../core/bore-surfaces.mjs'
let source,detected
let running=false,queued
async function calculate({id,points,sample,settings,selection,study}){
 if(points||sample){
  source=sample?await boreCoupon({shape:sample}):points
  const draft=locateBores(source)
  if(draft.items.length>180)throw Error('Über 180 geeignete Öffnungen. Bitte ein einzelnes Bauteil auswählen.')
  detected=draft
  if(!study){
  const items=detected.items.map(c=>{
   const {profile,...info}=c
   return {...info,outline:boreOutline(c)}
  })
  const info={...detected,items}
  postMessage({id,info,original:sample?source:null},items.map(c=>c.outline.buffer))
  selection=items.slice(0,12).map(c=>c.id)
  }
 }
 if(!detected||!selection?.length){
  postMessage({id,result:{done:0,results:[],removed:0}})
  return
 }
 const result=await modifyBores(source,detected,selection,settings,progress=>postMessage({id,progress}))
 const send=result.points?[result.points.buffer]:[]
 if(!study)for(let row of result.results){
  row.highlight=boreSurfaces(result.points,detected,row)
  if(row.highlight)send.push(row.highlight.buffer)
  if(row.plan?.profile)delete row.plan.profile
 }
 postMessage({id,result},send)
}
self.onmessage=async({data})=>{
 queued=data
 if(running)return
 running=true
 while(queued){
  const next=queued
  queued=null
  try{await calculate(next)}
  catch(e){postMessage({id:next.id,error:e.message||'Die Form ließ sich nicht berechnen.'})}
 }
 running=false
}
