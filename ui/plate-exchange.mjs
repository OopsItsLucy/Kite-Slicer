import {api,S,h,$,$$,toast,modal,ic,hint,toggle,field,opt,confirmFoot} from './base.mjs'
import {job,activeProcess,copyProcess} from './document.mjs'
import {imgURL} from './interchange.mjs'
import {illustrated} from './thumbnails.mjs'
import {working,progress} from './tasks.mjs'
import {MAX_PARTS,MAX_PLATES,MAX_TRIANGLES} from '../core/plate-exchange.mjs'

const quantity=(n,one,many)=>n+' '+(n===1?one:many)
const countModels=p=>p.models.filter(m=>m.role==='part').length
function actions(events){
 const pauses=events.filter(e=>e.type==='pause').length
 const tools=events.filter(e=>e.type==='tool').length
 const temps=events.filter(e=>e.type==='temp').map(e=>e.temp)
 const parts=[]
 if(pauses)parts.push(quantity(pauses,'Pause','Pausen'))
 if(tools)parts.push(quantity(tools,'Filamentwechsel','Filamentwechsel'))
 if(temps.length){
  const min=temps.reduce((a,b)=>Math.min(a,b)),max=temps.reduce((a,b)=>Math.max(a,b))
  parts.push(quantity(temps.length,'Temperaturstufe','Temperaturstufen')+' · '+min+(min===max?'':'–'+max)+' °C')
 }
 return parts.join(' · ')
}
function cards(rows,selected){
 const body=rows.map((p,i)=>{
  const name=h(p.name),detail=[quantity(countModels(p),'Bauteil','Bauteile'),p.summary,actions(p.events)].filter(Boolean).join(' · ')
  return '<label><input type="checkbox" name="sheets" value="'+i+'" checked aria-label="'+name+'"><div data-preview="'+i+'">'+
   (p.image?'<img alt="" src="'+imgURL(p.image)+'">':ic('layers',28))+'</div><span><b>'+name+'</b><small>'+h(detail)+'</small>'+(i===selected&&rows.length>1?'<small class="accent">Aktive Platte</small>':'')+'</span></label>'
 }).join('')
 const buttons=rows.length>1?'<button type="button" class="btn ghost" id="mf-all">Alle</button>'+
  (selected>=0?'<button type="button" class="btn" id="mf-current">Nur aktive</button>':''):''
 return '<div class="row"><b class="grow" id="mf-summary" aria-live="polite"></b>'+buttons+'</div><div class="packet-cards mt">'+body+'</div>'
}
// Both directions use the same keyboard-accessible plate selection. Rows
// carry source indices so removing a middle plate cannot misroute an action.
function choose({title,subtitle,icon,rows,current,extra,submit,update,render}){
 return new Promise(resolve=>{
  let result=null,observer
  const active=rows.findIndex(p=>p.index===current)
  const d=modal({title,subtitle,icon,width:676,body:cards(rows,active)+extra,foot:confirmFoot(submit,icon),
   submit:form=>{
    const selected=form.getAll('sheets').map(s=>rows[+s])
    if(!selected.length)throw Error('Bitte eine Druckplatte auswählen.')
    const parts=selected.reduce((sum,p)=>sum+p.models.length,0)
    const triangles=selected.reduce((sum,p)=>sum+p.models.reduce((total,m)=>total+m.points.length/9,0),0)
    if(parts>MAX_PARTS||triangles>MAX_TRIANGLES)throw Error('Die Auswahl enthält zu viele Teile oder Dreiecke. Bitte weniger Platten wählen.')
    if(selected.length>MAX_PLATES)throw Error('Bitte höchstens '+MAX_PLATES+' Platten wählen.')
    result={selected,current:Math.max(0,selected.findIndex(p=>p.index===current)),form}
   },onClose:()=>{observer?.disconnect();resolve(result)}})
  const boxes=$$('input[name=sheets]',d)
  const sync=()=>{
   const selected=boxes.filter(b=>b.checked).map(b=>rows[+b.value])
   const terms=selected.length+' von '+quantity(rows.length,'Platte','Platten')+' · '+quantity(selected.reduce((n,p)=>n+countModels(p),0),'Bauteil','Bauteile')
   $('#mf-summary',d).textContent=terms
   $('button[type=submit]',d).disabled=!selected.length
   if($('#mf-all',d))$('#mf-all',d).disabled=selected.length===rows.length
   update?.(d,selected)
  }
  if($('#mf-all',d))$('#mf-all',d).onclick=()=>{boxes.forEach(b=>b.checked=true);sync()}
  if($('#mf-current',d))$('#mf-current',d).onclick=()=>{boxes.forEach(b=>b.checked=+b.value===active);sync()}
  d.addEventListener('change',sync)
  sync()
  if(render){
   const paint=node=>{
     if(!d.open)return
     observer?.unobserve(node)
     const row=rows[+node.dataset.preview]
     // Defer costly pictures until saving when the mesh is large.
     if(row.models.reduce((n,m)=>n+m.points.length,0)>140000*9)return
     render(row).then(image=>{
      if(!image||!d.open)return
      const img=new Image()
      img.alt='';img.src=imgURL(image)
      node.replaceChildren(img)
     }).catch(()=>{})
   }
   if('IntersectionObserver' in window)observer=new IntersectionObserver(entries=>{
    for(let entry of entries)if(entry.isIntersecting)paint(entry.target)
   })
   for(const [i,node] of $$('[data-preview]',d).entries()){
    if(i<4)paint(node)
    else observer?.observe(node)
   }
  }
 })
}
export async function exportPlates(sharing=false){
 const rows=S.plates.map((p,index)=>({
  index,name:p.name,plate:p,models:p.models.filter(m=>m.printable),events:p.events||[],
  summary:[activeProcess(p).settings?.layer_height?String(activeProcess(p).settings.layer_height).replace('.',',')+' mm':'',p.processProfile?'Eigenes Profil':''].filter(Boolean).join(' · ')
 })).filter(row=>countModels(row))
 if(!rows.length)throw Error('Keine druckbaren Objekte.')
 const pictures=new Map(),enabled=S.config.thumbnails!==false
 const picture=row=>{
  if(!pictures.has(row))pictures.set(row,illustrated(job(row.plate),true).then(result=>result.pictures))
  return pictures.get(row)
 }
 let selected=rows,current=0,includeProfile=!sharing,images=enabled
 if(sharing||S.plates.length>1){
  const skip=S.plates.length-rows.length
  const extra='<div class="choice-list mt"><div>'+toggle('profile',includeProfile,'Druckprofil und Schichtaktionen')+
   '<small id="mf-profile"></small></div>'+(enabled?'<div>'+toggle('images',true,'Vorschaubild für jede Platte')+'</div>':'')+'</div>'+
   '<div class="mt">'+hint('Platten- und Objektnamen bleiben sichtbar. Spulenzuordnungen, Preise, Notizen und Geräteverbindungen bleiben auf deinem Rechner.','shield-check')+'</div>'
  const choice=await choose({
   title:sharing?'3MF zum Teilen':'3MF-Projekt speichern',subtitle:skip?'Nur druckbare Objekte · '+quantity(skip,'leere Platte wird','leere Platten werden')+' ausgelassen':S.name,
   icon:'save',rows,current:S.current,extra,submit:'Speichern',render:enabled?row=>picture(row).then(p=>p?.small):null,
   update:d=>{$('#mf-profile',d).textContent=$('input[name=profile]',d).checked?
    'Mit Drucker- und Materialnamen, Prozesswerten, Pausen und Wechseln. Die Datei enthält keine fertigen Druckbahnen.'+
     (rows.some(r=>r.plate?.materialProfile)?' Filamente je Platte in Kite öffnen. Andere Slicer übernehmen eventuell nur ein Materialprofil.':''):
    'Für die Weitergabe von Geometrie, Farben, Markierungen, Gruppen und Modifikatorformen. Druckeinstellungen und Schichtaktionen entfallen.'}
  })
  if(!choice)return
  selected=choice.selected;current=choice.current
  includeProfile=choice.form.has('profile');images=choice.form.has('images')
 }
 let missing=0
 const result=await working('3MF erstellen',async check=>{
  const plates=[]
  for(const [i,row] of selected.entries()){
   check()
   progress('3MF · '+(i+1)+' / '+selected.length+' · '+row.name)
   const {plate}=row
   const preview=images?await picture(row):undefined
   if(images&&!preview)missing++
   plates.push({...job(plate),independent:!!plate.processProfile,ownMaterials:!!plate.materialProfile,intent:activeProcess(plate).intent,plateName:plate.name,pictures:preview})
  }
  check()
  progress('3MF-Projekt speichern')
  return api.export3MF({name:S.name,job:{plates,current,base:copyProcess(null),includeProfile}})
 })
 if(result){
  toast('3MF gespeichert · '+quantity(selected.length,'Platte','Platten')+' · '+result.name)
  if(missing)toast('Einzelne Vorschaubilder konnten nicht erstellt werden.','warn')
 }
}
export async function importPlates(data,plates,canRestore){
 const rows=plates.map(p=>{
  const sheet=data.sheets[p.index]
  return {...p,image:sheet?.image,events:sheet?.events||[],summary:sheet?.processProfile?'Eigenes Profil':''}
 })
 const hasEvents=rows.some(p=>p.events.length)
 const missing=data.setup&&!canRestore
 const mode=canRestore?'project':'add'
 const extra='<div class="mt">'+field('Öffnen als','<select name="mode">'+
  (canRestore?opt('project','Projekt mit gespeichertem Profil',mode):'')+
  opt('add','Neue Platten im aktuellen Projekt',mode)+'</select>')+'</div>'+
  '<div class="choice-list mt"><div id="mf-position">'+toggle('exact',!!data.setup||data.knownBed,'Positionen auf dem Druckbett beibehalten')+
  '<small>Ohne diese Option wird jede Platte für sich zentriert.</small></div>'+
  (hasEvents?'<div id="mf-actions">'+toggle('actions',canRestore,'Schichtaktionen übernehmen')+'<small></small></div>':'')+'</div>'+
  '<div class="mt" id="mf-help"></div>'
 let previous=mode
 const result=await choose({
  title:'3MF-Platten öffnen',subtitle:data.name,icon:'layers',rows,current:data.current,extra,submit:'Weiter',
  update:(d,selected)=>{
   const next=$('select[name=mode]',d).value,original=next==='project'
   $('#mf-position',d).hidden=original
   if(hasEvents){
    const events=selected.flatMap(p=>p.events)
    const allowed=events.filter(e=>original||e.type!=='temp')
    const checkbox=$('input[name=actions]',d)
    checkbox.disabled=!allowed.length
    if(next!==previous)checkbox.checked=original
    $('#mf-actions small',d).textContent=(actions(allowed)||'Keine passenden Schichtaktionen.')+
     (allowed.length!==events.length?' Temperaturstufen erfordern das gespeicherte Profil.':'')
   }
   previous=next
   const desc=original?'Druckerprofil und Plattenpositionen aus der Datei. Das aktuelle Projekt wird ersetzt.':
    (missing?'Das gespeicherte Druckerprofil ist hier nicht verfügbar. ':'')+'Die Platten werden mit deinem aktuellen Druckerprofil ergänzt.'
   $('#mf-help',d).innerHTML=hint(desc+' Eingebettete Skripte und Gerätebefehle werden verworfen.','shield-check')
  }
 })
 if(!result)return null
 const {selected,current,form}=result
 const replace=form.get('mode')==='project'
 const chosen=selected.map(row=>{
  const sheet=data.sheets[row.index]
  const events=form.has('actions')?row.events.filter(e=>replace||e.type!=='temp').map(e=>({...e})):[]
  return {name:row.name,index:row.index,models:row.models,events,tower:replace?sheet.tower:null,processProfile:replace?sheet.processProfile:null,...(replace&&sheet.materialProfile?{materialProfile:sheet.materialProfile}:{})}
 })
 return {plates:chosen,current,replace,exact:replace||form.has('exact')}
}
