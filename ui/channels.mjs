import {S,h,ic,chip,readable,color,$,$$,opt,fmt,grams,btn,field,modal,hint,ask,clone,confirmFoot,shortMat,toast,call,err} from './base.mjs'
import {shownSlots,edit,linkedDevice} from './document.mjs'
import {reshapeMaterials} from '../core/plate-materials.mjs'
import {growMatrix,placeMap} from '../core/channels.mjs'
import {remapPlate} from '../core/palette.mjs'
import {slotFields} from '../core/interchange.mjs'

export const palette=['#3DDF57','#C55129','#121518','#FFE333','#F3F4EF','#6A7483','#B5C4D8','#CDA774','#824830','#B8353B','#E9618C','#946AE8','#324BAA','#2499DB','#29C8B3','#277254']
const toolType=t=>S.meta.materials.find(m=>m.name===t.material)?.type||shortMat(t.material)
const options=()=>S.meta.materials
const diameter=t=>S.setup.machine?.feed||t?.diameter||1.75
const stock=()=>S.inventory.spools.filter(x=>!x.archived&&Math.abs(x.diameter-diameter(options().find(m=>m.name===S.tools[0].material)))<.05)
export function makeTool(tools,start=tools.at(-1),specific){
 const t=clone(start)
 t.color=specific||palette.find(c=>!tools.some(t=>t.color.toUpperCase()===c))||'#B7C7DA'
 t.spool=null
 return t
}
export function growChannels(index,tool){
 const tools=S.tools.slice()
 tools[index]=tool
 const matrix=growMatrix(S.supply.matrix,tools.map(t=>t.color),null,S.meta.flush)
 reshapeMaterials(S.plates,S.plate,S.setup,tools,matrix,null,S.meta.flush)
 S.slot=index+1
}
function allUses(){
 const ids=new Map()
 const add=(n,key)=>{
  if(n>0){const items=ids.get(n)||new Set();items.add(key);ids.set(n,items)}
  return n
 }
 const fields=(v,key)=>slotFields({...v},x=>add(x,key))
 fields(S.setup.settings,'Prozess')
 for(const p of S.plates){
  fields(p.processProfile?.settings,p.name)
  for(const event of p.events)if(event.type==='tool')add(event.tool,p.name)
  for(const m of p.models){
   if(m.role==='part')for(const v of shownSlots([{...m,printable:true}]))add(v,p.name)
   fields(m.settings,p.name);fields(m.volumeSettings,p.name)
   for(const r of m.ranges||[])fields(r.settings,p.name)
  }
 }
 return ids
}
export function channelRows(){
 return S.tools.map((tool,i)=>({original:i+1,tool:clone(tool)}))
}
export async function saveChannels(rows,index,reset=false){
 if(rows.length>S.meta.cap)throw Error('Zu viele Plätze für diese Vorlage.')
 const positions=rows.map(x=>x.original),{missing,redirect}=placeMap(positions,S.tools.length)
 const used=allUses(),affected=missing.filter(n=>used.has(n))
 if(affected.length&&!await ask('Belegte Plätze entfernen?','Teile und Markierungen der Plätze '+affected.join(', ')+' wechseln auf Platz 1. Deren Schichtwechsel entfallen. Alle übrigen Plätze rücken nach.','Zuordnung ändern'))return false
 const changed=rows.some((r,i)=>r.original!==i+1||JSON.stringify(S.tools[i])!==JSON.stringify(r.tool))
 if(!changed&&!missing.length&&!reset){S.slot=index+1;call('materialsSection');return true}
 const matrix=reset?null:growMatrix(S.supply.matrix,rows.map(r=>r.tool.color),positions,S.meta.flush)
 edit('Filamentplätze einrichten',()=>{
  reshapeMaterials(S.plates,S.plate,S.setup,rows.map(r=>r.tool),matrix,positions,S.meta.flush)
  S.slot=index+1
  for(const p of S.plates){
   p.events=p.events.filter(x=>x.type!=='tool'||!missing.includes(x.tool))
   remapPlate(p,redirect)
  }
  slotFields(S.setup.settings,redirect)
 },'settings')
 return true
}
export function channels(){
 const e=S.meta,cap=e.cap,dev=linkedDevice()
 if(cap<2)return call('material',1)
 const grouped=cap>5||cap===4
 const rows=channelRows(),history=[],used=allUses()
 let index=Math.min(rows.length-1,Math.max(S.slot-1,0))
 const total=()=>rows.length
 const presets=[...new Set([1,4,8,12,16,cap].filter(x=>x<=cap))].sort((a,b)=>a-b)
 const button=(key,label,icon='',cls='',disabled=false)=>'<button type="button" class="btn small '+cls+'" data-slot-action="'+key+'"'+(disabled?' disabled':'')+'>'+ic(icon,15)+h(label)+'</button>'
 const body='<div class="channel-grid"><div class="channel-left"><div class="line"><h3>Plätze im Projekt</h3><div id="channel-count" class="row gap4"></div></div><div id="channel-banks"></div><div id="channel-status"></div></div><aside class="channel-edit"></aside></div>'
 const d=modal({title:'Filamentplätze',icon:'palette',subtitle:e.machine+' · '+(e.system||'Mehrfarbig')+' · bis zu '+e.cap+' Plätze mit passender Hardware',
  width:888,cls:'channel-dialog',body,foot:button('undo','Rückgängig','undo-2','ghost')+'<span class="grow"></span>'+btn('dismiss','Zurück')+'<button type="submit" class="btn primary">'+ic('check',16)+'Übernehmen</button>',
  submit:()=>saveChannels(rows,index)})
 const banks=$('#channel-banks',d),count=$('#channel-count',d),panel=$('.channel-edit',d),status=$('#channel-status',d)
 function before(){
  if(history.length>48)history.shift()
  history.push({rows:clone(rows),index})
 }
 function fill(size){
  before()
  if(size<total())rows.splice(size)
  while(size>total())rows.push({original:0,tool:makeTool(rows.map(x=>x.tool))})
  index=Math.min(index,size-1)
  paint()
 }
 function paintGrid(){
  $('[data-slot-action=undo]',d).disabled=!history.length
  count.innerHTML=presets.map(n=>button('size-'+n,n,'',total()===n?'active':'ghost')).join('')
  let parts=''
  const cols=grouped?4:cap
  for(let block=0;block<Math.ceil(cap/cols);block++){
   const first=block*cols,last=Math.min(cap,first+cols)
   if(cap>5)parts+='<div class="line unit-num"><small>'+h(e.system)+' '+(block+1)+'</small><small>'+Math.max(0,Math.min(cols,total()-first))+' von '+(last-first)+'</small></div>'
   parts+='<div class="channel-bank" style="--cells:'+cols+'">'
   for(let j=first;j<last;j++){
    const r=rows[j],t=r?.tool,active=used.get(r?.original)
    const actual=dev?.status?.online&&dev.status.slots?.find(s=>!s.external&&s.slot===j+1&&s.loaded)
    const sw=color(t?.color)
    const label=active?'Verwendet · '+[...active].join(', '):'Nicht belegt'
    parts+='<button type="button" class="channel-swatch '+(j===index?'current':'')+(!t?' unused':'')+'" data-slot-index="'+j+'" aria-pressed="'+(j===index)+'" aria-label="Platz '+(j+1)+'" data-tip="'+h('Platz '+(j+1)+(t?' · '+shortMat(t.material)+'\n'+label:' hinzufügen'))+'">'+
     (t?'<span class="channel-tone" style="background:'+sw+';color:'+readable(sw)+'"><strong>'+(j+1)+'</strong>'+(active?ic('box',14):'')+'</span><span class="channel-caption"><b>'+h(toolType(t))+'</b>'+(t.spool?ic('spool',13):'')+(actual?chip(actual.color,'','tiny'):'')+'</span>':
      '<span class="channel-add">'+ic('plus',15)+(j+1)+'</span>')+'</button>'
   }
   parts+='</div>'
  }
  banks.innerHTML=parts
  const warnings=[]
  const ids=new Set(rows.map(r=>r.original))
  const removed=[...used.keys()].filter(k=>!ids.has(k))
  if(removed.length)warnings.push('Belegte Plätze werden entfernt · '+removed.join(', ')+'.')
  if(dev?.status?.online&&dev.status?.slots?.length){
   const diff=rows.flatMap((r,i)=>{
    const slot=dev.status.slots.find(x=>x.slot===i+1&&!x.external)
    return used.has(r.original)&&(!slot?.loaded||slot.color?.toUpperCase()!==r.tool.color.toUpperCase()||slot.type?.toUpperCase()!==toolType(r.tool).toUpperCase())?[i+1]:[]
   })
   if(diff.length)warnings.push('Am Gerät abgleichen · '+diff.join(', ')+'.')
  }
  const spools=rows.map(r=>r.tool.spool).filter(Boolean)
  if(spools.length!==new Set(spools).size)warnings.push('Dieselbe Spule ist mehrfach ausgewählt.')
  status.innerHTML=warnings.length?hint(warnings.join(' '),'triangle-alert','warn'):hint('Das Würfelsymbol markiert verwendete Plätze. Beim Verschieben folgen die Zuordnungen und gespeicherten Spülwerte. Die Belegung am Gerät bleibt unverändert.')
 }

 function paint(){
  paintGrid()
  const t=rows[index].tool
  const p=options().find(m=>m.name===t.material)
  const list=stock()
  const sp=list.find(x=>x.id===t.spool)
  const machine=p?toolType(t):''
  panel.innerHTML='<div class="line"><h3>Platz '+(index+1)+'</h3><div class="row gap4">'+button('left','', 'arrow-left','ghost',index===0)+button('right','','arrow-right','ghost',index===total()-1)+'</div></div>'+
   '<div class="channel-hero" style="--slot:'+color(t.color)+';--ink:'+readable(t.color)+'">'+ic('spool',47)+'<div class="grow"><b class="clip">'+h(sp?.name||shortMat(t.material))+'</b><span>'+h(sp?grams(sp.remaining)+' verfügbar':machine+' · '+fmt(diameter(p),2)+' mm')+'</span></div><input type="color" name="color" value="'+color(t.color)+'" aria-label="Farbe anpassen"></div>'+
   '<div class="channel-colors">'+palette.map(c=>'<button type="button" class="swatch" style="--sw:'+c+'" aria-label="Farbe '+c+'" data-color="'+c+'"></button>').join('')+'</div>'+
   field('Materialprofil','<select name="material">'+options().map(m=>opt(m.name,shortMat(m.name)+' · '+fmt(m.temp,0)+' °C',t.material)).join('')+'</select>')+
   field('Spule für Planung und Kosten','<select name="spool">'+opt('','Keine Verknüpfung',t.spool)+list.map(a=>opt(a.id,a.name+' · '+grams(a.remaining),t.spool)).join('')+'</select>')+
   '<div class="line channel-actions">'+button('copy','Kopieren','copy','ghost',total()>=cap)+button('remove','Entfernen','minus','ghost red',total()===1)+'</div>'+
   '<p class="small">Temperatur, Lüfter und Fluss kannst du nach dem Übernehmen am einzelnen Filamentplatz anpassen.</p>'
  for(const [key,tip] of [['left','Platz nach links verschieben'],['right','Platz nach rechts verschieben']]){
   const b=$('[data-slot-action='+key+']',panel);b.setAttribute('aria-label',tip);b.dataset.tip=tip
  }
  $('[name=material]',panel).onchange=ev=>{
   before();t.material=ev.target.value;t.profile=null;t.overrides={};t.spool=null
   paint()
  }
  const input=$('[name=color]',panel)
  input.oninput=()=>{
   const value=input.value
   $('.channel-hero',panel).style.setProperty('--slot',value)
   $('.channel-hero',panel).style.setProperty('--ink',readable(value))
  }
  input.onchange=()=>setColor(input.value)
  $('[name=spool]',panel).onchange=ev=>{
   const s=list.find(a=>a.id===ev.target.value)
   if(!s){before();t.spool=null;paint();return}
   const candidates=options().filter(m=>m.type.toUpperCase()===s.type.toUpperCase()&&Math.abs(diameter(m)-s.diameter)<.05)
   const m=candidates.find(v=>v.name===s.profile)||candidates.find(v=>v.name===t.material)||candidates[0]
   if(!m){toast('Kein passendes Profil für '+s.type+'.','warn');ev.target.value=t.spool||'';return}
   before()
   if(m.name!==t.material){t.overrides={};t.profile=null}
   Object.assign(t,{material:m.name,spool:s.id,color:s.color,overrides:{...t.overrides,density:s.density,price:s.price}})
   paint()
  }
 }
 function setColor(value){
  const t=rows[index].tool
  if(color(t.color).toUpperCase()===value.toUpperCase())return
  before();t.color=value.toUpperCase();t.spool=null;paint()
 }
 d.onclick=event=>{
  const b=event.target.closest('button')
  if(!b||b.disabled)return
  if(b.dataset.slotIndex!=null){
   const desired=+b.dataset.slotIndex
   if(desired>=total())fill(desired+1)
   index=desired;paint();return
  }
  if(b.dataset.color){setColor(b.dataset.color);return}
  const action=b.dataset.slotAction
  if(!action)return
  if(action.startsWith('size-'))return fill(+action.slice(5))
  if(action==='undo'&&history.length){
   const snapshot=history.pop()
   rows.splice(0,rows.length,...snapshot.rows);index=snapshot.index
  }
  if(action==='left'||action==='right'){
   before()
   const dest=index+(action==='left'?-1:1)
   ;[rows[index],rows[dest]]=[rows[dest],rows[index]]
   index=dest
  }
  if(action==='copy'){
   before()
   rows.push({original:0,tool:{...clone(rows[index].tool),spool:null}})
   index=total()-1
  }
  if(action==='remove'){
   before();rows.splice(index,1);index=Math.min(index,total()-1)
  }
  paint()
 }
 paint()
 return d
}
