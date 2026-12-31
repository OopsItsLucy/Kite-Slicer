import {S,h,$,toast,modal,ic,hint,fmt,confirmFoot,submitBtn,btn,toggle} from './base.mjs'
import {packetIndex} from '../core/three-mf.mjs'
import {filterObject,processInput,isSpeed,slotFields} from '../core/interchange.mjs'
import {options} from '../core/options.mjs'
import {copyProcess,process} from './document.mjs'
import {task} from './tasks.mjs'

export const imgURL=bytes=>{
 if(!bytes)return ''
 let data=''
 for(let i=0;i<bytes.length;i+=16384)data+=String.fromCharCode(...bytes.subarray(i,i+16384))
 return 'data:image/png;base64,'+btoa(data)
}
export async function choosePacket(bytes,file){
 const index=packetIndex(bytes)
 if(!index)return null
 const {model,pages}=index
 const name=file.replace(/(?:\.gcode)?\.3mf$/i,'')
 let result=null
 if(model||pages.length>1){
  const body='<div class="packet-cards">'+pages.map((p,i)=>
   '<label><input type="radio" name="plate" value="'+i+'" '+(!i?'checked':'')+'>'+(p.image?'<img alt="" src="'+imgURL(p.image)+'">':'<div>'+ic('layers',30)+'</div>')+'<span><b>'+h(p.label)+'</b><small>'+fmt(p.length/1024/1024,2)+' MB · G-Code</small></span></label>').join('')+'</div><div class="mt">'+hint('Berechnete Bahnen lassen sich ansehen und speichern. Für den Druck mit deinem Profil kannst du das Modell neu slicen.')+'</div>'
  result=await new Promise(resolve=>{
   let action=null
   const d=modal({title:'Druckpaket öffnen',subtitle:name,icon:'package-open',width:620,body,foot:'<div class="grow">'+btn('dismiss','Zurück')+'</div>'+(model?'<button type="button" class="btn" id="packet-model">'+ic('box',16)+'Modell bearbeiten</button>':'')+submitBtn('Bahnen ansehen','layers'),submit:f=>{action=+f.get('plate')},onClose:()=>resolve(action)})
   if(model)$('#packet-model',d).onclick=()=>{action='model';d.close()}
  })
 }else result=0
 if(result===null)throw Error('Abgebrochen')
 if(result==='model')return null
 const page=pages[result]
 return {name:name+(pages.length>1?' · '+page.label:'')+'.gcode',external:await task('program',{bytes,name:page.name})}
}
const locals=m=>m.heights?.length||m.ranges?.length||Object.keys(m.settings||{}).length||Object.keys(m.volumeSettings||{}).length
const clearLocal=m=>{m.settings={};m.volumeSettings={};m.ranges=[];m.heights=[]}
const readLabel=s=>String(s||'').replace(/[\x00-\x1f]/g,' ').slice(0,120)
function optionLines(values,base,fields){
 const rows=Object.entries(values).filter(([k,v])=>v!==base[k])
 if(!rows.length)return ''
 const label=(k,v)=>{
  if(v==null||v==='')return '–'
  const f=fields[k]
  if(f.kind==='bool')return v==='1'?'An':'Aus'
  const s=f.choices?.find(x=>x.value===v)?.label||v
  return s+(f.unit&&f.kind==='number'&&!String(s).endsWith('%')?' '+f.unit:'')
 }
 return '<details class="import-diff"><summary>'+(rows.length===1?'Abweichenden Wert':rows.length+' abweichende Werte')+' anzeigen</summary><div><div><b>Eigenschaft</b><b>Aktuell</b><b>Datei</b></div>'+
 rows.map(([k,v])=>'<div><span>'+h(fields[k].label)+'</span><span>'+h(label(k,base[k]))+'</span><span>'+h(label(k,v))+'</span></div>').join('')+'</div></details>'
}
export async function importProcess(collections,plan){
 const separate=collections.some(c=>c.newPlates)
 const base=separate?null:S.plate
 const current=process(base)
 const count=plan.tools?.length||S.tools.length
 let total=0,speeds=0,skipped=0,local=0
 const differences=[]
 const fields=options(S.meta.engine).byKey
 for(let entry of collections){
  const {data,plates,destination}=entry
  for(let p of plates){
   if(data.setup&&!entry.newPlates){p.models.forEach(clearLocal);continue}
   local+=p.models.filter(locals).length
   if(!data.scheme||collections.length>1&&!entry.newPlates)continue
   const source={...data.scheme.settings,...(data.plateSettings?.[p.index]||{})}
   slotFields(source,destination)
   const {settings,ignored}=processInput(source,S.meta,count,'process',true)
   skipped+=ignored.length
   // Only carry differences into a plate override. Preserve the active preset.
   const values=Object.fromEntries(Object.entries(settings).filter(([k,v])=>current[k]!==v))
   if(Object.keys(values).length)differences.push({name:p.name,values,data})
   p.importedSettings=values
   for(let k in values)if(isSpeed(k))speeds++;else total++
  }
 }
 if(!local&&!total&&!speeds)return true
 const scheme=differences[0]?.data.scheme
 const label=[readLabel(scheme?.printer),readLabel(scheme?.process)].filter(Boolean).join(' · ')
 const existing=!separate&&!S.showcase&&S.models.length>0
 const changed=total+speeds
 const body='<div class="choice-list">'+(local?'<div>'+toggle('objectValues',true,'Lokale Einstellungen')+'<small>'+(local===1?'Ein Teil':local+' Teile')+' mit eigenen Werten, Höhenbereichen oder Schichthöhen.</small></div>':'')+
 (total?'<div>'+toggle('printValues',false,'Druckeinstellungen der Datei')+'<small>'+(total===1?'Ein abweichender Wert':total+' abweichende Werte')+' auf '+(differences.length===1?'einer Platte':differences.length+' Platten')+'. '+(existing?'Die Werte gelten auch für die vorhandenen Objekte der aktiven Platte.':'Das Standardprofil bleibt erhalten.')+'</small></div>':'')+
 (speeds?'<div>'+toggle('speeds',false,'Geschwindigkeiten')+'<small>'+(speeds===1?'Eine abweichende Geschwindigkeit':speeds+' abweichende Geschwindigkeiten')+'. Vorher mit deinem Drucker und Material abgleichen.</small></div>':'')+'</div>'+
 (changed?differences.map(row=>(separate?'<div class="mt"><b>'+h(row.name)+'</b></div>':'')+optionLines(row.values,current,fields)).join(''):'')+
 '<div class="mt">'+hint('Für Start, Ende und Filamentwechsel gilt dein Druckerprofil. Zusätzliche Skripte und Gerätebefehle der Datei bleiben außen vor.'+(skipped===1?' Ein inkompatibler Prozesswert wird übersprungen.':skipped?' '+skipped+' inkompatible Prozesswerte werden übersprungen.':''),'shield-check')+'</div>'
 const choices=await new Promise(resolve=>{
  let values=null
  modal({title:'Einstellungen aus dem 3MF',icon:'sliders-horizontal',subtitle:label||collections[0].data.name,width:618,body,foot:confirmFoot('Weiter','arrow-right'),submit:f=>{
   values={local:f.has('objectValues'),global:f.has('printValues'),speeds:f.has('speeds')}
  },onClose:()=>resolve(values)})
 })
 if(!choices)return false
 let misses=0
 for(let entry of collections)for(let p of entry.plates){
  for(let m of p.models){
   if(!choices.local){clearLocal(m);continue}
   misses+=filterObject(m,S.meta,count,choices.speeds)
  }
  const values=Object.fromEntries(Object.entries(p.importedSettings||{}).filter(([k])=>isSpeed(k)?choices.speeds:choices.global))
  if(Object.keys(values).length){
   p.processProfile=copyProcess(base)
   Object.assign(p.processProfile.settings,values)
   p.processProfile.intent=null;p.processProfile.processUid=null
  }
  delete p.importedSettings
 }
 if(misses)toast(misses+' lokale Werte passen nicht zum aktiven Profil und wurden ausgelassen.','warn')
 return true
}
export function scaleLocal(models,ratio){
 if(!ratio||ratio===1)return
 for(let m of models){
  for(let range of m.ranges||[]){range.from*=ratio;range.to*=ratio}
  for(let i=0;i<(m.heights?.length||0);i+=2)m.heights[i]*=ratio
 }
}
