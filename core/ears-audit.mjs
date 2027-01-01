// Cheap preflight on the current plate. The study also checks full projected
// geometry, actual toolpaths, material and attachment before committing a copy.
import {applyEars} from './ears-native.mjs'
import {earCollision,earOnBed,mutualCollision,sectionSegments} from './ears-safety.mjs'

const cache=new WeakMap()
function outline(positions,height){
 const known=cache.get(positions)
 if(known&&known.height===height)return known.edges
 const edges=sectionSegments(positions,height)
 cache.set(positions,{height,edges})
 return edges
}
export function earPlateIssue(sets,active,bed,tools,world,tower=null){
 try{
  const pads=[]
  const ctx={e:bed,n:tools,a:active}
  const gap=(parseFloat(active.initial_layer_line_width)||bed.nozzle)*.6
  for(const [index,group] of sets.entries()){
   if(!group.some(m=>m.ears))continue
   const parts=group.map(m=>({points:world(m),ears:m.ears,role:m.role}))
   const marks=applyEars({},parts,index+1,{...group[0].settings},ctx)
   for(const s of marks){
    if(tower)earOnBed(s,bed,tools,gap,tower)
    if(pads.some(p=>p.group!==index&&mutualCollision(p.s,s,gap)))throw Error('Zwei Haftohren verschiedener Teile kollidieren.')
    pads.push({group:index,s})
   }
  }
  for(const [index,group] of sets.entries()){
   const foreign=pads.filter(p=>p.group!==index)
   if(!foreign.length)continue
   for(const m of group){
    if(m.role&&m.role!=='part')continue
    for(const [x,y,X,Y] of outline(world(m),+active.initial_layer_print_height/2)){
     if(foreign.some(p=>earCollision(p.s,x,y,X,Y,gap)))throw Error('Ein Haftohr berührt ein anderes Teil. Abstände neu prüfen.')
    }
   }
  }
  return ''
 }catch(error){return error.message||'Die Haftohren auf dieser Platte müssen neu geprüft werden.'}
}
