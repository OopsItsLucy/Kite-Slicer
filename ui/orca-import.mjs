import {$,$$,S,api,h,err,hint,ic,chip,uid,modal,call,saveSoon,opt,confirmFoot} from './base.mjs'
import {isEnglish,localSetting,lx,numberLocale} from './language.mjs'
import {meta,defaultSetup} from './document.mjs'
import {readOrcaFiles} from '../core/orca-files.mjs'
import {orcaTemplates,matchOrca,defaultOrcaTarget,orcaMaterials,reviewOrca,orcaSelection,orcaCopies} from '../core/orca-presets.mjs'
import {options} from '../core/options.mjs'
import {displayValue,skipLabels} from '../core/preset-transfer.mjs'

const t=(de,en)=>isEnglish()?en:de
const title=()=>t('OrcaSlicer-Profile importieren','Import OrcaSlicer profiles')
const labels=()=>({machine:lx('Drucker'),filament:'Filament',process:t('Druckprofil','Print profile')})
const icons={machine:'printer',filament:'spool',process:'layers'}
const reason=()=>({
 printer:t('Dieses Druckermodell passt nicht zur Vorlage. Wähle das passende Gerät.','The printer model does not match the template. Select a matching printer.'),
 nozzle:t('Düsendurchmesser oder Anzahl der Düsen passen nicht.','Nozzle size or number of nozzles does not match.'),
 material:t('Materialart oder Filamentdurchmesser passen zu keiner Vorlage.','No template matches the material type or diameter.'),
 parent:t('Die Profilvererbung ist zirkulär oder nicht eindeutig.','The parent chain is ambiguous or circular.'),
 empty:t('Keine unterstützten Werte für diese Vorlage gefunden.','No supported settings for this printer template.')
})
const value=(e,row,v)=>{
 if(v===null||v===undefined||v==='')return '–'
 if(row.key==='color'&&/^#[a-f0-9]{6}$/i.test(v))return chip(v,'')+' '+h(v)
 const o=row.section&&options(e.engine).byKey[row.key]
 if(o){
  const out=lx(displayValue(localSetting(o),v))
  return h(isEnglish()&&o.kind!=='enum'?out.replace(/(\d),(\d)/g,'$1.$2'):out)
 }
 const digits=row.key==='price'?2:0
 const shown=typeof v==='number'?v.toLocaleString(numberLocale(),{minimumFractionDigits:digits,maximumFractionDigits:5}):String(v)
 return h(shown+(row.unit?' '+row.unit:''))
}
const summary=r=>r.choices.length+' '+t('geändert','changed')+' · '+r.identical+' '+t('gleich','unchanged')+' · '+
 (r.ignored.length+r.item.protectedCount+r.item.skipped)+' '+t('ausgelassen','skipped')
const skipped=r=>{
 const hidden=r.item.protectedCount+r.item.skipped
 if(!hidden&&!r.ignored.length)return ''
 const list=r.ignored.map(i=>'<div><code>'+h(i.source)+'</code> · '+h(i.reason==='unsupported'?t('Kein passendes Feld','No matching setting'):lx(skipLabels[i.reason]||i.reason))+'</div>').join('')
 const info=hidden?'<p>'+hidden+' '+t('private, ausführbare oder ungültige Einträge verworfen.','private, executable or invalid entries discarded.')+'</p>':''
 return '<details class="orca-skips"><summary>'+t('Ausgelassene Werte','Skipped settings')+'</summary>'+info+list+'</details>'
}
function suggested(items,e,catalog){
 return items.map(item=>{
  const match=matchOrca(item,catalog)
  const review=reviewOrca(item,e)
  const different=!!(match&&match!==e.id)||(!match&&item.targets?.length>0&&!item.targets.some(s=>[e.machine,e.id].includes(s)))
  return {item,review,different,enabled:!different&&!review.block&&!review.fallback&&!!review.choices.length,
   keys:new Set(review.choices.map(o=>o.key)),name:item.name}
 })
}
function showReview(row,e){
 const r=row.review,item=r.item
 let html='<div class="orca-title"><div><small>'+h(labels()[item.kind])+'</small><h3>'+h(item.name)+'</h3></div></div>'
 const bases=item.kind==='process'?e.processes:item.kind==='filament'?orcaMaterials(item,e).materials:[]
 if(item.parent)html+='<p class="orca-inherit">'+t('Abgeleitet von','Inherits from')+' '+h(item.parent)+'</p>'
 if(row.different)html+=hint(t('Die Quelle nennt einen anderen Drucker. Prüfe alle Werte vor der Auswahl.','The source targets a different printer. Check every setting before selecting it.'),'triangle-alert','warn')
 if(r.block&&r.block!=='empty')return html+hint(reason()[r.block],'triangle-alert','warn')+skipped(r)
 html+='<div class="orca-fields"><label>'+t('Speichern als','Save as')+'<input maxlength="84" data-orca-name value="'+h(row.name)+'"></label>'
 if(bases.length)html+='<label>'+t('Basis in Kite','Kite template')+'<select data-orca-base>'+bases.map(x=>opt(x.name,x.name,r.base)).join('')+'</select></label>'
 html+='</div>'
 if(r.block)return html+hint(reason()[r.block])+skipped(r)
 if(r.fallback)html+=hint(t('Keine eindeutige Basis gefunden. Prüfe die Vorlage und wähle das Profil bei Bedarf links aus.','No unambiguous base found. Check the template, then select the profile on the left.'))
 html+='<div class="orca-summary">'+h(summary(r))+'</div>'
 if(r.choices.length){
  html+='<div class="orca-changes"><label><input type="checkbox" data-orca-all><span>'+t('Einstellung','Setting')+'</span><span>Kite</span><span>'+t('Import','Imported')+'</span></label>'
  html+=r.choices.map((o,i)=>{
   const label=o.section?localSetting(o).label:lx(o.label||o.key)
   return '<label title="'+h(o.source)+'"><input type="checkbox" data-orca-key="'+i+'"'+(row.keys.has(o.key)?' checked':'')+'><span>'+h(label)+(o.risk?' <em>'+t('Prüfen','Review')+'</em>':'')+'</span><span>'+value(e,o,o.before)+'</span><b>'+value(e,o,o.after)+'</b></label>'
  }).join('')+'</div>'
 }else html+=hint(t('Alle unterstützten Werte stimmen überein. Du kannst die Vorlage unter einem eigenen Namen speichern.','All supported settings already match. You can save the template under a new name.'))
 return html+skipped(r)
}
export async function importOrca(input){
 const chosen=Array.isArray(input)?{files:input}:await api.chooseFiles('orca')
 if(chosen?.recent)S.boot.recent=chosen.recent
 const files=chosen?.files
 if(!files?.length)return
 const {items,omitted}=readOrcaFiles(files)
 const catalog=orcaTemplates(S.boot.catalog).sort((a,b)=>a.machine.localeCompare(b.machine))
 const first=defaultOrcaTarget(items,catalog,S.setup.id)
 let e=null,rows=[],index=0,stamp=0,active=false
 const d=modal({title:title(),subtitle:t('Nur lokale Kopien. Projekt und Druckerverbindungen bleiben unverändert.','Local copies only. Your project and printer connections stay unchanged.'),
  icon:'folder-open',width:980,cls:'orca-transfer',
  body:'<div class="orca-target"><label>'+t('Zieldrucker und Düse','Target printer and nozzle')+'<select data-orca-target>'+opt('',t('Vorlage wählen','Choose a template'),first)+catalog.map(c=>opt(c.id,c.machine,first)).join('')+'</select></label><div>'+ic('shield-check',17)+'<span>'+t('Ohne Skripte und Zugangsdaten','Excludes scripts and credentials')+'</span></div></div>'+
   (omitted?'<p>'+omitted+' '+t('Dateien nicht erkannt.','files not recognised.')+'</p>':'')+
   '<div class="orca-panes"><div data-orca-list></div><div data-orca-detail></div></div><div class="orca-status" role="status"></div>',
  foot:'<span class="grow" data-orca-count></span>'+confirmFoot(t('Kopien speichern','Save copies'),'save'),
  submit:async()=>{
   if(!e||!active||!d.open)return false
   const selected=rows.filter(x=>x.enabled)
   const copies=orcaCopies(selected,e,S.profiles,defaultSetup(e),uid)
   const lists=Object.keys(copies).filter(l=>copies[l].length)
   const profiles=S.profiles
   for(const l of lists)(profiles[l]??=[]).push(...copies[l])
   $('form',d).inert=true
   try{await saveSoon(true)}
   catch(error){
    for(const l of lists)profiles[l]=profiles[l].filter(f=>!copies[l].includes(f))
    $('form',d).inert=false
    throw error
   }
   call('sidebar')
   d.close('ok')
   const text=t('Wähle die Druckervorlage unter „Drucker“. Deine Filamente und Druckprofile findest du bei dieser Vorlage in „Vorbereiten“.','Select this printer under Printers. Its filament and print profiles are available in Prepare.')
   modal({title:t('Profile gespeichert','Profiles saved'),icon:'check',subtitle:e.machine,
    body:hint(text)+'<div class="orca-result">'+Object.keys(labels()).map(k=>copies[{machine:'machines',filament:'materials',process:'processes'}[k]].map(copy=>'<div>'+ic(icons[k],16)+'<span>'+h(labels()[k])+'</span><b>'+h(copy.name)+'</b></div>').join('')).join('')+'</div>',
    foot:'<button type="submit" class="btn primary">'+lx('Schließen')+'</button>',submit:()=>true})
   return true
  }})
 const target=$('[data-orca-target]',d),bank=$('[data-orca-list]',d),detail=$('[data-orca-detail]',d)
 const status=$('.orca-status',d),save=$('[type=submit]',d)
 function update(){
  const selected=rows.filter(r=>r.enabled)
  let error=''
  const invalid=selected.find(r=>r.issue)
  if(invalid)error=invalid.item.name+' · '+invalid.issue
  active=!!(e&&selected.length&&!error)
  save.disabled=!active
  $('[data-orca-count]',d).textContent=selected.length+' / '+rows.length+' '+t('ausgewählt','selected')
  status.textContent=error||(rows[index]?.issue||'')
  const box=$('[data-orca-all]',d)
  if(box){
   const {keys,review}=rows[index]
   box.checked=keys.size===review.choices.length
   box.indeterminate=!!keys.size&&!box.checked
  }
 }
 function validate(row){
  row.issue=''
  if(row.review.block)return
  try{orcaSelection(row.review,e,row.keys,defaultSetup(e))}
  catch(error){row.issue=err(error)}
 }
 function list(){
  bank.innerHTML=rows.map(({item,review,enabled},i)=>'<div class="orca-entry'+(index===i?' current':'')+'">'+
   '<input type="checkbox" data-orca-use="'+i+'" aria-label="'+h(item.name)+'"'+(enabled?' checked':'')+(review.block?' disabled':'')+'>'+
   '<button type="button" data-orca-row="'+i+'" aria-pressed="'+(index===i)+'"><small>'+ic(icons[item.kind],14)+h(labels()[item.kind])+(review.block?' · '+t('Nicht verfügbar','Unavailable'):'')+'</small><b>'+h(item.name)+'</b></button></div>').join('')
 }
 function draw(rebuild=true){
  if(rebuild)list()
  else for(const b of $$('[data-orca-row]',bank)){
   const current=+b.dataset.orcaRow===index
   b.parentNode.classList.toggle('current',current)
   b.setAttribute('aria-pressed',String(current))
  }
  detail.innerHTML=showReview(rows[index],e)
  detail.scrollTop=0
  update()
 }
 async function load(){
  const rev=++stamp
  active=false;e=null;save.disabled=true;rows=[];bank.replaceChildren();update()
  const id=target.value
  detail.textContent=id?t('Vorlage wird geladen …','Loading template…'):t('Zuerst einen Zieldrucker wählen.','Choose a target printer first.')
  if(!id)return
  try{
   const machine=await meta(id)
   if(!d.open||rev!==stamp)return
   e=machine
   rows=suggested(items,e,catalog)
   for(const row of rows){validate(row);if(row.issue)row.enabled=false}
   index=Math.max(0,rows.findIndex(r=>r.enabled))
   draw()
  }catch(error){if(rev===stamp){e=null;rows=[];update();detail.textContent=err(error)}}
 }
 target.onchange=load
 bank.onclick=ev=>{
  const b=ev.target.closest('[data-orca-row]')
  if(!b)return
  index=+b.dataset.orcaRow
  draw(false)
 }
 bank.onchange=ev=>{
  const input=ev.target
  if(!input.matches('[data-orca-use]'))return
  const i=+input.dataset.orcaUse
  rows[i].enabled=input.checked
  if(index!==i){index=i;draw(false)}
  else update()
 }
 detail.oninput=ev=>{if(ev.target.matches('[data-orca-name]'))rows[index].name=ev.target.value}
 detail.onkeydown=ev=>{if(ev.key==='Enter'&&ev.target.matches('[data-orca-name]'))ev.preventDefault()}
 detail.onchange=ev=>{
  const input=ev.target,row=rows[index]
  if(input.matches('[data-orca-base]')){
   row.review=reviewOrca(row.item,e,input.value)
   row.keys=new Set(row.review.choices.map(o=>o.key))
   validate(row)
   if(row.review.block||row.issue)row.enabled=false
   draw()
  }else if(input.matches('[data-orca-all],[data-orca-key]')){
   if(input.matches('[data-orca-all]'))for(const box of $$('[data-orca-key]',detail))box.checked=input.checked
   row.keys=new Set($$('[data-orca-key]:checked',detail).map(b=>row.review.choices[+b.dataset.orcaKey].key))
   validate(row);update()
  }
 }
 await load()
}
