'use strict'
// A mapping is bound to the reviewed tool indexes and to live physical slots.
// AMS and ACE both use zero-based slots, unlike Creality's one-based CFS IDs.
const {feederName}=require('./print-capability.mjs')
const hex=/^#[0-9a-f]{6}$/i
const sameType=(a,b)=>typeof a==='string'&&typeof b==='string'&&/^[\w+(). /-]{1,24}$/.test(a)&&a.toUpperCase()===b.toUpperCase()
function lanSlots(type,item,tools,state,choice,now=Date.now()){
 const system=feederName(type).toLowerCase()
 if(choice.source==='external'){
  if(item.slots!==1||tools.length!==1||tools[0].index!==0)throw Error('Diese Platte benötigt den Filamentwechsler.')
  const external=state.slots?.find(s=>s.external&&s.loaded)
  if(external?.type&&!sameType(tools[0].type,external.type))throw Error('Der Filamenttyp der externen Spule passt nicht zur Platte.')
  return []
 }
 if(!['ams','ace'].includes(system)||choice.source!==system||state[system]!==true||
    !Number.isFinite(state.boxSeen)||state.boxSeen<=0||state.boxSeen>now||now-state.boxSeen>35000)
  throw Error('Belegung des Filamentwechslers fehlt oder ist veraltet. Bitte erneut prüfen.')
 const used=new Set()
 return tools.map(t=>{
  const key=choice.routes?.[t.index]
  const found=state.slots.filter(s=>!s.external&&s.key===key)
  const slot=found[0]
  if(found.length!==1||!slot.loaded||!Number.isInteger(slot.box)||slot.box<0||slot.box>3||
     !Number.isInteger(slot.index)||slot.index<0||slot.index>3||slot.key!==system+'.'+slot.box+'.'+slot.index||
     slot.slot!==slot.box*4+slot.index+1||!Number.isInteger(t.index)||t.index<0||t.index>=16||used.has(slot.slot))
   throw Error('Jedem Material einen eigenen, belegten Platz zuweisen.')
  if(!sameType(t.type,slot.type)||!hex.test(slot.color)||!hex.test(t.color))
   throw Error('Material und Farbe der zugewiesenen Plätze prüfen.')
  used.add(slot.slot)
  return {tool:t.index,channel:slot.slot-1,type:t.type,from:t.color.toUpperCase(),to:slot.color.toUpperCase()}
 })
}
module.exports={lanSlots}
