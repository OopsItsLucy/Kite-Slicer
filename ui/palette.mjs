import {S,h,$,$$,clone,toast,ask,modal,confirmFoot,opt,ic,chip,color,shortMat,fmt,use} from './base.mjs'
import {shownSlots,edit,matchesCurrent} from './document.mjs'
import {binding,signature} from '../core/ledger.mjs'
import {growMatrix} from '../core/channels.mjs'
import {matchPalette,difference,mismatch,mappingSummary,remapPlate} from '../core/palette.mjs'
import {slotFields} from '../core/interchange.mjs'

const typeOf=tool=>S.meta.materials.find(t=>t.name===tool?.material)?.type||''
const device=()=>{
 const devices=S.devices.filter(d=>matchesCurrent(d)&&d.status?.online&&d.status?.slots?.some(s=>s.loaded&&!s.external))
 return devices.find(d=>d.id===S.config.device)||devices[0]
}
const titleFor=t=>S.inventory.spools.find(s=>t.spool&&s.id===t.spool&&!s.archived)?.name||shortMat(t.material)
function targetFor(slot,tool){
 return {slot,tool:clone(tool),color:tool.color,type:typeOf(tool),label:titleFor(tool)}
}
function matchingTool(type,old,name){
 const available=S.meta.materials.filter(y=>y.type.toUpperCase()===String(type||'').trim().toUpperCase())
 const best=available.find(y=>shortMat(y.name)===shortMat(name))||available.find(y=>y.name===old?.material)||available.find(y=>y.name===S.meta.fil)||available[0]
 if(!best)return null
 return best.name===old?.material?clone(old):{material:best.name,overrides:{}}
}
function deviceTargets(d){
 if(!d)return []
 const targets=[]
 for(let s of d.status.slots){
  if(!s.loaded||s.external||!Number.isInteger(s.slot)||s.slot<1||s.slot>S.meta.cap)continue
  const t=matchingTool(s.type,S.tools[s.slot-1],s.name)
  if(!t)continue
  const link=binding(S.inventory,d.id,s.key)
  const sp=link?.signature===signature(s)?link.spool:null
  t.color=color(s.color,'#AAAAAA')
  t.spool=sp?.id||null
  if(sp)Object.assign(t.overrides,{density:sp.density,price:sp.price})
  targets.push({...targetFor(s.slot,t),key:s.key,signature:signature(s)})
 }
 return targets
}
function fromFile(rows){
 const list=[]
 const seen=new Set()
 if(rows.length>S.meta.cap)return []
 for(let x of rows){
  let slot=x.slot
  if(slot>S.meta.cap||seen.has(slot))slot=Array.from({length:S.meta.cap},(_,j)=>j+1).find(n=>!seen.has(n))
  seen.add(slot)
  const old=S.tools[slot-1]
  const tool=matchingTool(x.type,old)||clone(old)||{material:S.meta.fil,overrides:{}}
  tool.color=color(x.color,old?.color||'#94B1C3')
  if(tool.color!==old?.color)tool.spool=null
  list.push(targetFor(slot,tool))
 }
 return list
}
const swatch=(row,slot)=>row.color?chip(color(row.color),slot,'big'):'<span class="swatch big blank">'+h(slot)+'</span>'
function propose(title,rows,{editing=false,existing=false}={}){
 const d=device()
 const sources=[
  {id:'current',title:'Projekt',description:'Die Filamente und Spulen des Projekts bleiben unverändert.',items:S.tools.map((t,i)=>targetFor(i+1,t))},
  {id:'live',title:S.meta.system||'Geladen',description:(d?.name||'Gerät')+' · Geladene Farben und passende Profile ins Projekt übernehmen.',items:deviceTargets(d)},
  {id:'file',title:'Dateifarben',description:'Die Farben der Vorlage mit passenden lokalen Materialprofilen übernehmen.',items:!editing?fromFile(rows):[]}
 ].filter(x=>x.items.length)
 const live=sources.find(x=>x.id==='live')
 const original=sources.find(x=>x.id==='file')
 let source=editing?live||sources[0]:!existing&&live&&live.items.length>=rows.length?live:!existing&&original?original:sources[0]
 let choice,answer
 const body='<div class="palette-source">'+sources.map(x=>'<button type="button" class="btn" data-source="'+x.id+'">'+ic(({current:'layers',live:'radio',file:'file-box'})[x.id],16)+h(x.title)+'</button>').join('')+'</div><p id="mapping-origin"></p>'+
 '<div class="map-line map-head"><b>'+(editing?'Bisher':'Im Modell')+'</b><span></span><b>Zielfilament</b><span>Abgleich</span></div><div id="map-body"></div><div class="row gap12 mt"><button type="button" class="btn small" id="pair">'+ic('sparkles',14)+'Beste Zuordnung</button><button type="button" class="btn small" id="sequential">Platznummern</button><div class="grow"></div><label class="row small"><input type="checkbox" name="combine">Ähnliche Farben bündeln</label></div><div id="map-summary"></div>'
 return new Promise(resolve=>{
  const dlg=modal({title,subtitle:editing?'Die Zuordnung gilt für alle Platten und Farbwechsel.':'Die Flächenbemalung bleibt erhalten. Du kannst jede Farbe einzeln umlegen.',icon:'palette',body,cls:'palette-dialog',width:730,foot:confirmFoot(editing?'Neu zuordnen':'Zuordnung übernehmen'),submit:async()=>{
   let totals=mappingSummary(rows,source.items,choice)
   if(source===live){
    const now=deviceTargets(device())
    if(device()?.id!==d.id||source.items.some(t=>!now.some(x=>x.slot===t.slot&&x.signature===t.signature)))throw Error('Die Belegung hat sich geändert. Bitte neu öffnen und abgleichen.')
   }
   if((totals.unlike||totals.merged)&&!await ask('Zuordnung prüfen',[(totals.unlike?'Bei '+totals.unlike+' Zuordnungen weicht der Materialtyp von der Vorlage ab. Prüfe Temperatur und Haftung der Materialien.':''),(totals.merged?'Mehrere Ausgangsfarben drucken mit demselben Filament. Das kann Farbgrenzen entfernen.':'')].filter(Boolean).join('\n'),'So zuordnen'))return false
   const tools=clone(S.tools)
   if(source.id!=='current')for(let t of source.items){
    while(tools.length<t.slot)tools.push({material:S.meta.fil,color:'#B0B5BC',overrides:{}})
    tools[t.slot-1]=t.tool
   }
   answer={tools,choice:choice.slice(),source:source.id}
  },onClose:ret=>resolve(ret==='ok'?answer:null)})
  const active=$('[name=combine]',dlg)
  const draw=()=>{
   for(let b of $$('[data-source]',dlg))b.classList.toggle('selected',b.dataset.source===source.id)
   $('#mapping-origin',dlg).textContent=source.description
   $('#map-body',dlg).innerHTML=rows.map((row,i)=>{
    const dest=source.items.find(b=>b.slot===choice[i])
    let d=difference(row.color,dest.color),bad=mismatch(row,dest),warn=bad||d!=null&&d>.1
    let label=bad?'Material':d==null?'Offen':d<.001?'Gleich':d<.045?'Sehr nah':d<.1?'Ähnlich':'Abweichend'
    return '<div class="map-line"><div class="row">'+swatch(row,row.slot)+'<div class="grow truncate"><b>'+h(row.type||row.label||'Farbe '+(i+1))+'</b><small>'+h(row.type&&row.label?row.label:row.color||'Ohne Farbangabe')+'</small></div></div>'+ic('arrow-right',16,'dim')+
     '<div class="row">'+swatch(dest,dest.slot)+'<select aria-label="Ziel für Farbe '+(i+1)+'" data-pair="'+i+'">'+source.items.map(t=>opt(t.slot,t.slot+' · '+t.label,dest.slot)).join('')+'</select></div><span class="small '+(warn?'warn':d==null?'muted':'accent')+'" data-tip="'+h(bad?'Vorgabe '+row.type+' · Ziel '+dest.type:d==null?'Kein Farbwert verfügbar':'ΔE OK '+fmt(d,3)+' · Vergleich der digitalen Farbwerte')+'">'+ic(warn?'triangle-alert':d==null?'circle-help':'check',14)+h(label)+'</span></div>'
   }).join('')
   for(let el of $$('select[data-pair]',dlg))el.onchange=()=>{
    choice[+el.dataset.pair]=+el.value
    draw();$('#map-body select[data-pair="'+el.dataset.pair+'"]',dlg)?.focus({preventScroll:true})
   }
   const totals=mappingSummary(rows,source.items,choice)
   const lines=[rows.length+' Farben auf '+totals.used+' '+(totals.used===1?'Platz':'Plätzen')]
   if(totals.merged)lines.push(totals.merged+' zusammengefasst')
   if(totals.unlike)lines.push(totals.unlike+' mit anderem Material')
   if(totals.different)lines.push(totals.different+' deutliche Farbunterschiede')
   let note=source.id!=='current'&&existing?'Änderungen an den Filamentprofilen betreffen auch vorhandene Objekte auf anderen Platten. ':''
   note+='Verglichen werden die hinterlegten Farbwerte. Glanz, Textur und Licht können den Eindruck am Druck verändern.'
   $('#map-summary',dlg).innerHTML='<div class="row">'+ic('info',16)+'<b>'+h(lines.join(' · '))+'</b></div><p class="small">'+h(note)+'</p>'
  }
  const sequential=()=>{choice=rows.map((r,i)=>(source.id==='file'?source.items[i]:source.items.find(t=>t.slot===r.slot)||source.items[i]||source.items[0]).slot);draw()}
  const auto=()=>{choice=matchPalette(rows,source.items,{combine:active.checked});draw()}
  const suggest=()=>source.id==='file'&&!active.checked?sequential():auto()
  for(let b of $$('[data-source]',dlg))b.onclick=()=>{source=sources.find(s=>s.id===b.dataset.source);suggest()}
  active.onchange=suggest
  $('#pair',dlg).onclick=auto
  $('#sequential',dlg).onclick=sequential
  suggest()
 })
}
import {reshapeMaterials} from '../core/plate-materials.mjs'
export function applyTargets(plan){
 if(!plan?.tools)return
 const matrix=growMatrix(S.supply.matrix,plan.tools.map(t=>t.color),null,S.meta.flush)
 reshapeMaterials(S.plates,S.plate,S.setup,plan.tools,matrix,null,S.meta.flush)
}
export async function planPalette(collections){
 const rows=[],keyed=new Map()
 for(let item of collections){
  const models=item.plates.flatMap(p=>p.models)
  const data=item.data
  const visible=shownSlots(models)
  const collect=fields=>slotFields({...fields},n=>{visible.add(n);return n})
  if(item.newPlates){
   collect(data.scheme?.settings)
   for(const p of item.plates){
    for(const ev of p.events||[])if(ev.type==='tool')visible.add(ev.tool)
    collect(data.plateSettings?.[p.index])
    for(const m of p.models){
     collect(m.settings);collect(m.volumeSettings)
     for(const r of m.ranges||[])collect(r.settings)
    }
   }
  }
  const slots=[...visible].sort((a,b)=>a-b)
  const indices=new Map()
  item.destination=n=>indices.has(n)?choice[indices.get(n)]:n>=1&&n<=S.tools.length?n:S.slot
  for(let slot of slots){
   const c=data.colors?.[slot-1]?.toUpperCase()||null
   const type=data.scheme?.materials?.[slot-1]||''
   if(!c&&slots.length===1&&slot===S.slot)continue
   const id=slot+'#'+c+'#'+type
   if(!keyed.has(id)){
    keyed.set(id,rows.length)
    rows.push({slot,type,color:c,label:collections.length>1?data.name:''})
   }
   indices.set(slot,keyed.get(id))
  }
 }
 let choice=rows.map(r=>Math.min(r.slot,S.tools.length))
 if(!rows.length)return {}
 if(rows.length===1&&rows[0].slot===1&&S.meta.cap===1)return {}
 const existing=!S.showcase&&S.plates.some(p=>p.models.length)
 const plan=await propose('Farben zuordnen',rows,{existing})
 if(!plan)return null
 choice=plan.choice
 return plan
}
export function translateCollection(item){
 const fn=item.destination
 for(let p of item.plates){
  remapPlate(p,fn)
  slotFields(p.importedSettings,fn)
 }
}
async function reassign(){
 const rows=S.tools.map((t,i)=>targetFor(i+1,t))
 const plan=await propose('Filamente neu zuordnen',rows,{editing:true,existing:true})
 if(!plan)return
 edit('Farben neu zuordnen',()=>{
  const fn=n=>plan.choice[n-1]||n
  applyTargets(plan)
  slotFields(S.setup.settings,fn)
  for(let p of S.plates)remapPlate(p,fn)
  S.slot=fn(S.slot)
 },'all')
 toast('Filamente für alle Platten zugeordnet.')
}
export function registerPalette(){use({reassign})}
