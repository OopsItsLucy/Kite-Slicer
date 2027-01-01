// Independent, host-owned confirmation window. No project IPC bridge.
import { $, $$, ic, h, loadIcons, fmt, grams, time, opt, field, hint, chip, shortMat } from '../base.mjs'
import { lx, setLanguage, isEnglish } from '../language.mjs'
import { accentFor } from '../../core/workspace-style.mjs'
const api=window.kiteReview
const t=(de,en)=>isEnglish()?en:de
const form=$('#review'),body=$('#body'),approve=$('#approve'),cancel=$('#cancel'),exit=$('#exit'),status=$('#status')
let model,target,printing=false,busy=false,dispatched=false,stopped=false
function checkbox(key,label,extra='',classes='') {
  return '<label class="review-check '+classes+'"><input type="checkbox" name="'+key+'"><span>'+h(label)+(extra?'<small>'+h(extra)+'</small>':'')+'</span></label>'
}
const canMap=(slot,tool)=>slot.type && String(tool.type||'').toUpperCase()===slot.type.toUpperCase() && /^#[\da-f]{6}$/i.test(slot.color)
function materials() {
  const box=$('#review-materials')
  const cfs=$('#source')?.value==='cfs'
  const assigned=new Set()
  box.innerHTML=model.tools.map(tool=>{
    const candidates=target.slots.filter(s=>canMap(s,tool))
    const preferred=candidates.filter(s=>s.color.toUpperCase()===tool.color?.toUpperCase() && !assigned.has(s.key))
    const selected=preferred.find(s=>s.slot===tool.index+1)||preferred[0]||
      candidates.find(s=>s.slot===tool.index+1&&!assigned.has(s.key))
    if(selected)assigned.add(selected.key)
    const select=cfs?ic('arrow-right',16)+'<label><span class="review-sample"></span><select data-route="'+tool.index+
      '" aria-label="CFS · '+(tool.index+1)+'">'+opt('',lx('Platz wählen'),selected?.key)+
      candidates.map(s=>opt(s.key,lx('Platz')+' '+s.slot+' · '+s.type+(s.selected?' · '+lx('In Gebrauch'):''),selected?.key)).join('')+'</select></label>':''
    return '<div class="review-route">'+chip(tool.color,tool.index+1)+'<span class="clip" title="'+h(tool.material)+'">'+h(shortMat(tool.material))+'</span>'+select+'</div>'
  }).join('')
  for(const select of $$('[data-route]'))select.onchange=()=>{clearCheck();validate()}
}
function clearCheck(){
  const item=$('[name=checked]')
  if(item)item.checked=false
}
function refresh(){
  target=model.targets.find(x=>x.id===$('#target').value)
  const k1=target.type==='creality'&&printing
  const mustMap=k1&&model.slots>1
  const cfs=k1&&(target.cfs||mustMap)
  const source=k1?'<select id="source" aria-label="'+lx('Filament')+'">'+
    (cfs?opt('cfs','CFS','cfs'):'')+(!mustMap?opt('external',t('Externe Spule','External spool'),cfs?'cfs':'external'):'')+'</select>':''
  const detail=[target.info,model.feed,...model.warnings].filter(Boolean).map(s=>hint(lx(s),'triangle-alert','warn')).join('')
  const inventory=target.note?'<details class="review-extra"><summary>'+ic('history',16)+t('Mit Druckverlauf verknüpfen','Link to print history')+'</summary><p>'+h(lx(target.note))+'</p>'+
   (target.estimate?checkbox('estimate',t('Nach Erfolg einmalig ','Deduct an estimated ')+grams(model.grams)+t(' als Schätzung abbuchen',' once after success'),t('Nur bei durchgehend beobachtetem Druck. Du kannst die Buchung stornieren.','Only for fully observed jobs. You can undo this entry.')):'')+'</details>':''
  const checked=printing?checkbox('checked',t('Druckplatte ist frei, Düse und Filament sind geprüft.','The plate is clear. I checked the nozzle and filament.'),
    t('Der Drucker kann nach dem Übertragen sofort heizen und sich bewegen.','The printer can heat up and move immediately after transfer.'),'review-verify'):''
  $('#review-options').innerHTML=
    (model.tools.length?'<div class="review-filaments"><div class="review-slot-title"><b>'+lx('Filament')+'</b>'+source+'</div><div id="review-materials"></div><div id="review-route-note" hidden></div></div>':'')+
    (k1?checkbox('calibrate',t('Druckkalibrierung am Gerät durchführen','Run printer calibration before starting')):'')+
    detail+inventory+checked
  if($('#review-materials'))materials()
  if($('#source'))$('#source').onchange=()=>{materials();clearCheck();validate()}
  validate()
}
function validate(){
  if(!target||busy)return
  let issue=target.issue?lx(target.issue):''
  if(!issue&&!$('#job-name').value.trim())issue=t('Dateinamen eingeben.','Enter a file name.')
  const used=new Set()
  let changed=false
  if($('#source')?.value==='cfs'){
    if(!target.cfs)issue||=lx('Kein verbundenes CFS gemeldet.')
    for(const select of $$('[data-route]')){
      const tool=model.tools.find(x=>x.index===+select.dataset.route)
      const slot=target.slots.find(x=>x.key===select.value)
      $('.review-sample',select.parentElement).innerHTML=slot?chip(slot.color,slot.slot):ic('circle-help',17)
      if(!slot||used.has(slot.key)||!canMap(slot,tool))issue||=t('Wähle für jedes Material einen eigenen, passenden CFS-Platz.','Choose a different compatible CFS slot for each material.')
      if(slot?.color?.toUpperCase()!==tool?.color?.toUpperCase())changed=true
      used.add(slot?.key)
    }
  }
  const note=$('#review-route-note')
  if(note){
    note.hidden=!changed||!!issue
    note.innerHTML=note.hidden?'':hint(t('Die gewählte Farbe weicht von der Vorschau ab. Zuordnung prüfen.','The selected colour differs from the preview. Check the mapping.'),'triangle-alert','warn')
  }
  status.innerHTML=issue?'<div class="review-issue">'+h(issue)+'</div>':''
  approve.disabled=!!issue||!!(printing&&!$('[name=checked]')?.checked)
}
function build(){
  if(model.kind==='confirm'){
    $('#question').textContent=lx(model.question)
    body.innerHTML='<div class="review-copy">'+h(lx(model.detail))+'</div>'
    approve.textContent=lx(model.action)
    approve.disabled=false
    return
  }
  printing=model.kind==='print'
  const title=printing?t('Druck starten','Start print'):t('Nur übertragen','Transfer only')
  $('#question').textContent=title
  approve.innerHTML=ic(printing?'printer':'send',17)+h(title)
  const fact=model.grams>0?'<div class="review-duration"><b>'+time(model.seconds)+'</b><small>'+grams(model.grams)+'</small></div>':''
  body.innerHTML='<div class="review-facts">'+ic('layers-3',24)+'<div><b class="clip">'+h(model.machine)+'</b><small>'+h(model.dimension)+' · '+fmt(model.nozzle,2)+' mm '+t('Düse','nozzle')+'</small></div>'+fact+'</div>'+
    field(lx('Zielgerät'),'<select id="target">'+model.targets.map(x=>opt(x.id,x.name+' · '+x.ip+(!x.online?' · Offline':''),model.id)).join('')+'</select>')+
    field(lx('Dateiname'),'<input type="text" id="job-name" maxlength="82" autocomplete="off" value="'+h(model.title)+'" required>')+
    (!printing?'<p class="review-info">'+t('Kite legt die Datei mit einem eindeutigen Namen auf dem Drucker ab. Der Druck startet erst am Gerät.','Kite saves the file under a unique name. Start the print at the printer.')+'</p>':'')+
    '<div id="review-options"></div>'
  $('#target').onchange=refresh
  $('#job-name').oninput=validate
  form.addEventListener('change',validate)
  refresh()
}
function progress(step){
  if(step==='starting')dispatched=true
  const labels={sending:t('Druckdatei wird übertragen …','Transferring file …'),checking:t('Datei und Drucker werden geprüft …','Checking the file and printer …'),starting:t('Startbefehl wird gesendet …','Requesting print start …'),stopping:t('Druckstart verhindert. Übertragung wird abgeschlossen …','Print start cancelled. Finishing transfer …')}
  status.innerHTML='<div class="review-progress">'+ic('loader-circle',18,'spin')+h(labels[stopped?'stopping':step])+'</div>'
  cancel.disabled=exit.disabled=stopped||dispatched||!printing
  if(printing)cancel.textContent=t('Start verhindern','Prevent start')
}
function back(){
  if(dispatched||stopped||busy&&!printing)return
  if(busy){stopped=true;progress('stopping')}
  api.cancel()
}
async function initialize(){
  ;[model]=await Promise.all([api.load(),loadIcons()])
  setLanguage(model.language)
  const root=document.documentElement
  root.dataset.theme=model.theme
  if(model.accent){
    const c=accentFor(model.accent,model.theme)
    root.style.setProperty('--accent',c.accent)
    root.style.setProperty('--hot',c.accent)
    root.style.setProperty('--on',c.on)
  }
  exit.innerHTML=ic('x',19)
  exit.ariaLabel=lx('Schließen')
  exit.onclick=cancel.onclick=back
  cancel.textContent=lx('Abbrechen')
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();back()}
    if(e.key==='Enter'&&e.target.tagName==='INPUT')e.preventDefault()
  })
  api.onProgress(progress)
  build()
  form.onsubmit=e=>{
    e.preventDefault()
    if(busy||approve.disabled||e.submitter!==approve||!e.isTrusted)return
    const routes=Object.fromEntries($$('[data-route]').map(el=>[el.dataset.route,el.value]))
    const input={approve:true,id:target?.id,name:$('#job-name')?.value,checked:!!$('[name=checked]')?.checked,source:$('#source')?.value||'external',
      routes,estimate:!!$('[name=estimate]')?.checked,calibrate:!!$('[name=calibrate]')?.checked}
    busy=true
    for(const node of $$('button,input,select'))node.disabled=true
    if(target)progress('sending')
    api.approve(input)
  }
  form.hidden=false
  cancel.focus({preventScroll:true})
}
initialize().catch(e=>{
  console.error(e)
  document.body.innerHTML='<p class="sheet-fail">Kite Slicer · Druckdialog nicht verfügbar. <button class="btn">Schließen</button></p>'
  $('button').onclick=()=>api.cancel()
})
