import {axisDistance,braceSettings,newBrace,normalizeBraces,braceLimit} from './braces-profile.mjs'

const trim=v=>Math.round(v*100000)/100000
const xy=p=>({x:trim(p.x),y:trim(p.y)})
const center=rows=>xy({x:rows.reduce((n,r)=>n+r.x,0)/rows.length,y:rows.reduce((n,r)=>n+r.y,0)/rows.length})
const same=(a,b)=>a.x===b.x&&a.y===b.y

export function braceSelection({families,selected}){
 const contacts=families.flatMap(f=>f.contacts)
 const point=contacts.find(p=>p.id===selected)||contacts.at(-1)
 const family=point&&families.find(f=>f.contacts.includes(point))
 const buddy=family&&families.filter(f=>f!==family&&f.contacts.length+family.contacts.length<=6)
  .sort((a,b)=>axisDistance(a.base,family.base)-axisDistance(b.base,family.base))[0]
 return {contacts,point,family,buddy}
}
export function freshBraces(settings){
 return {settings:braceSettings(settings),families:[],selected:null,next:1}
}
export function remainingBraces(state,suggestions=[]){
 const {families,settings}=state
 const {contacts}=braceSelection(state)
 const active=contacts.length
 return suggestions.filter(s=>families.every(f=>axisDistance(f.base,s.base)>settings.foot+.75*settings.line)&&
  contacts.every(p=>s.contacts.every(c=>axisDistance(p,c)>settings.foot*.72))).slice(0,braceLimit-active)
}
export function editBraces(current,action,value){
 const state=structuredClone(current)
 const {families,settings}=state
 const {point:p,family:f,buddy}=braceSelection(state)
 const fresh=q=>{
  const added=newBrace(state.next++,q,settings,q.shape)
  state.selected=added.id
  return added
 }
 const remove=family=>families.splice(families.indexOf(family),1)
 const drop=()=>{
  f.contacts.splice(f.contacts.indexOf(p),1)
  if(!f.contacts.length)remove(f)
  else{
   f.id=f.contacts[0].id
   f.base=center(f.contacts)
  }
 }
 if(action==='settings')state.settings=braceSettings({...settings,...value})
 else if(action==='clear'){families.length=0;state.selected=null}
 else if(action==='suggest'){
  for(const entry of value){
   const incoming=structuredClone(entry)
   for(const c of incoming.contacts)c.id=state.next++
   incoming.id=incoming.contacts[0].id
   families.push(incoming)
   state.selected=incoming.id
  }
 }else if(action==='new')families.push(fresh(value))
 else if(!p)throw Error('Zuerst einen Kontakt wählen.')
 else if(action==='branch'){
  if(f.contacts.length>=6)throw Error('Pro Stamm sind höchstens sechs Kontakte möglich.')
  f.contacts.push(fresh(value).contacts[0])
  f.base=center(f.contacts)
 }else if(action==='move'){
  if(f.contacts.length===1){
   f.base=xy({x:f.base.x+value.x-p.x,y:f.base.y+value.y-p.y})
  }else if(same(f.base,center(f.contacts))){
   Object.assign(p,value)
   f.base=center(f.contacts)
  }
  Object.assign(p,xy(value),{z:trim(value.z)})
 }else if(action==='foot')f.base=xy(value)
 else if(action==='center')f.base=center(f.contacts)
 else if(action==='join'){
  const other=value?families.find(a=>a.id===value&&a!==f):buddy
  if(!other)throw Error('Zwei getrennte Stämme zum Verbinden wählen.')
  f.contacts.push(...other.contacts)
  f.base=center(f.contacts)
  remove(other)
 }else if(action==='split'){
  if(f.contacts.length<2)throw Error('Dieser Punkt hat bereits einen eigenen Stamm.')
  drop()
  families.push({id:p.id,style:f.style,fork:65,base:xy(p),contacts:[p]})
 }else if(action==='remove'){
  drop()
  state.selected=f.contacts[0]?.id??families.at(-1)?.contacts.at(-1)?.id??null
 }else if(['shape','span','turn'].includes(action))p[action]=value
 else if(['style','fork'].includes(action))f[action]=value
 else throw Error('Unbekannte Änderung.')
 normalizeBraces(families)
 return state
}
