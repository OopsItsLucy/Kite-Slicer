import * as T from 'three'
import {lx} from './language.mjs'
import {S,call,ask,clone,uid,toast} from './base.mjs'
import {select,groupOf,combined,shift,makeMatrix,checkPlate} from './document.mjs'
export function designGroup(m=S.picked){
 if(!m?.recipe)return null
 const group=groupOf(m)
 if(m.recipe.name!=='label')return {base:m,items:[m],group}
 const base=group.find(x=>x.recipe?.name==='label'&&x.recipe.part===0)
 if(!base||group.length!==(base.recipe.pair?2:1)||group.some(x=>x.role!=='part'))return null
 const ink=group.find(x=>x!==base)
 if(ink&&!(ink.recipe?.name==='label'&&ink.recipe.part===1&&ink.recipe.message===base.recipe.message))return null
 const items=ink?[base,ink]:[base]
 return {base,ink,items,group}
}
export function designCaption(m){
 if(!m?.recipe)return ''
 if(m.recipe.name==='cad')return lx('CAD bearbeiten')
 if(m.recipe.name==='label')return designGroup(m)?'Schild bearbeiten':''
 return m.recipe.name==='text'?'3D-Text bearbeiten':'Form bearbeiten'
}
export function editDesign(){
 const edit=designGroup()
 if(!edit)throw Error('Das ursprüngliche Objekt steht nicht mehr vollständig zur Verfügung.')
 if(edit.items.some(x=>x.locked||x.hidden))throw Error('Vor dem Bearbeiten einblenden und entsperren.')
 return call(edit.base.recipe.name==='label'?'reviseLabel':edit.base.recipe.name==='cad'?'reviseCad':'reviseShape',edit)
}
export async function consent(edit){
 if(!edit)return true
 if(!edit.items.every(m=>S.models.includes(m)&&!m.locked&&!m.hidden))throw Error('Auswahl wurde geändert. Werkzeug erneut aufrufen.')
 const painted=edit.items.some(m=>Object.values(m.paint||{}).some(p=>p&&Object.keys(p).length))
 const changes=painted||edit.items.some(m=>m.heights?.length||m.ranges?.length)
 if(!changes)return true
 return ask('Netz neu erstellen?','Das neue Netz ersetzt die Bemalung, Höhenkurven und Höhenbereiche an den bearbeiteten Teilen. Du kannst diese Änderung rückgängig machen.','Neu erstellen')
}
// Generators work in their original coordinate frame. Rotate and scale
// offsets from the new base centre in that frame to preserve aligned inlays.
export function replaceDesign(edit,created){
 const {base,items,group}=edit
 const origin=created[0].position.slice(),matrix=makeMatrix(base)
 const old=combined(items)
 const pair=created.length>1
 const groupId=pair?base.group||uid():group.length!==items.length?base.group:null
 for(const [index,m] of created.entries()){
  const prev=items[index]
  if(prev){
   Object.assign(m,{id:prev.id,role:prev.role,settings:clone(prev.settings),volumeSettings:clone(prev.volumeSettings),printable:prev.printable})
   if(base.recipe.name!=='label')m.slot=prev.slot
   if(m.recipe?.name!=='text'&&base.recipe.name!=='label')m.name=prev.name
  }
  m.group=groupId
  m.position=new T.Vector3(...m.position.map((x,i)=>x-origin[i])).applyMatrix4(matrix).toArray()
  m.rotation=[...base.rotation]
  m.scale=[...base.scale]
 }
 const i=S.models.findIndex(x=>items.includes(x))
 if(i<0)throw Error('Ausgangsform fehlt.')
 const next=combined(created)
 if(group.length===items.length)shift(created,0,0,Math.max(0,old.minZ)-next.minZ)
 S.plate.models=S.models.filter(x=>!items.includes(x))
 S.models.splice(i,0,...created)
 select([...created].reverse(),false)
 S.showcase=false;S.tool='select'
 const warning=checkPlate().find(issue=>issue.level==='block')
 if(warning)toast(warning.text,'warn')
}
