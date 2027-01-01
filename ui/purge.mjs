import {materialAt} from '../core/variant.mjs'
import {S,h,ic,chip,color,$,$$,fmt,grams,money,btn,field,modal,hint,ask,clone,confirmFoot,shortMat,toast,call,err,numberInput} from './base.mjs'
import {process,activeProcess,edit} from './document.mjs'
import {defaultMatrix,purgeEstimate} from '../core/channels.mjs'

// Estimate against the actual transition sequence of this plate, when available.
// A matrix estimate is not an engine measurement: use the fresh slice for billing.
export function matrixDialog(){
 if(S.tools.length<2)throw Error('Füge zunächst ein zweites Filament hinzu.')
 const colors=S.tools.map(t=>color(t.color)),n=colors.length
 const initial=S.supply.matrix||defaultMatrix(colors)
 const defaults=defaultMatrix(colors)
 const factor=parseFloat(process().flush_multiplier)||1
 const tools=S.tools.map((t,i)=>{
  const material=materialAt(S.meta,t.material,i+1)
  const sp=S.inventory.spools.find(sp=>sp.id===t.spool)
  return {density:t.overrides?.density??sp?.density??material?.density,price:t.overrides?.price??sp?.price??material?.price}
 })
 const events=S.previews.get(S.plate.id)?.stats?.events||[]
 const reference=purgeEstimate(initial,events,tools,factor)
 const act=(key,title,icon,cls='ghost')=>'<button type="button" class="btn small '+cls+'" id="purge-'+key+'">'+ic(icon,14)+h(title)+'</button>'
 const table='<table class="purge-table" style="min-width:'+(n*46+42)+'px"><thead><tr><th>'+ic('arrow-down-right',15)+'</th>'+
 colors.map((c,i)=>'<th data-index="'+i+'">'+chip(c,i+1)+'</th>').join('')+'</tr></thead><tbody>'+
 colors.map((c,i)=>'<tr data-row="'+i+'"><th>'+chip(c,i+1)+'</th>'+colors.map((target,j)=>{
  const k=i*n+j,uses=reference.pairs.get(k)||0
  return '<td>'+(i===j?'–':'<input type="number" step="any" min="0" max="1800" value="'+h(initial[k])+'" name="v'+k+'" data-index="'+k+'" aria-label="Von '+(i+1)+' nach '+(j+1)+' in Kubikmillimetern"'+(uses?' class="used" data-tip="'+uses+' Wechsel auf dieser Platte"':'')+' required>')+'</td>'
 }).join('')+'</tr>').join('')+'</tbody></table>'
 const body='<div class="purge-grid"><div class="purge-table-box" id="matrix-fields">'+table+'</div>'+
 '<div class="purge-panel"><small>Farbwechsel</small><div class="purge-pair"></div><div class="purge-amount"></div>'+
 '<div class="purge-copy">'+act('row','Auf Zeile','move-horizontal')+act('column','Auf Spalte','move-vertical')+'</div>'+
 '<hr>'+field('Spülfaktor des Prozesses',numberInput('mult',factor,.1,3,'any','×','required'))+
 '<div class="purge-info"></div></div></div>'+
 '<div class="purge-note">'+hint('Die Farbe allein bestimmt den Spülbedarf nicht. Teste Materialwechsel an einer kleinen Probe. Die Matrix gilt für das Projekt, der Faktor für den aktiven Prozess.')+'</div>'
 const dlg=modal({title:'Spülvolumen',subtitle:'Eingabe in mm³ · Zeile ist die bisherige Farbe, Spalte die nächste.',icon:'grid-3x3',cls:'purge-dialog',width:Math.min(1160,Math.max(755,n*52+355)),body,
 foot:act('restore','Zurücksetzen','rotate-ccw')+act('est','Schätzen','sparkles','soft')+'<span class="grow"></span>'+confirmFoot(),submit:f=>{
   const matrix=initial.map((_,k)=>k%(n+1)===0?0:+f.get('v'+k))
   const mult=+f.get('mult')
   if(matrix.some((v,i)=>mult*v<1&&i%(n+1)!==0))
    return accept(matrix,mult)
   apply(matrix,mult)
  }})
 async function accept(matrix,mult){
  if(!await ask('Wechsel ohne Spülvolumen?','Bei mindestens einem Übergang ist weniger als 1 mm³ vorgesehen. Farbreste oder unverträgliche Kunststoffe können die nächste Bahn beeinträchtigen.','Werte übernehmen'))return false
  apply(matrix,mult)
 }
 function apply(matrix,mult){
  if(mult===factor&&matrix.every((x,i)=>x===initial[i]))return
  edit('Spülmatrix',()=>{
   S.supply.matrix=matrix
   if(mult!==factor)activeProcess().settings.flush_multiplier=String(mult)
  },'settings')
 }
 const fieldset=$('#matrix-fields',dlg)
 const pair=$('.purge-pair',dlg),amount=$('.purge-amount',dlg),info=$('.purge-info',dlg)
 const mult=$('[name=mult]',dlg),inputs=$$('input[data-index]',fieldset)
 const refs=initial.map((_,i)=>$('[name=v'+i+']',fieldset))
 let current=reference.pairs.size?[...reference.pairs.entries()].sort((a,b)=>b[1]-a[1])[0][0]:1
 const from=()=>Math.floor(current/n),to=()=>current%n
 const collect=()=>refs.map(el=>el?+el.value||0:0)
 function trace(){
  for(const [i,row] of $$('tbody tr',fieldset).entries()){
   row.classList.toggle('related',i===from())
   for(const [j,cell] of $$('td',row).entries())cell.classList.toggle('related',j===to())
  }
  for(const head of $$('th[data-index]',fieldset))head.classList.toggle('related',+head.dataset.index===to())
  for(const i of inputs)i.classList.toggle('selected',+i.dataset.index===current)
  const label=i=>'<span class="clip">'+chip(colors[i],i+1)+' '+h(shortMat(S.tools[i].material))+'</span>'
  pair.innerHTML=label(from())+ic('arrow-right',16)+label(to())
 }
 function refresh(){
  const m=collect(),value=+mult.value
  const exact=m[current]*value
  for(const item of inputs)item.style.setProperty('--tone',Math.max(3,Math.min(44,+item.value*value/18))+'%')
  const count=reference.pairs.get(current)||0
  amount.innerHTML='<strong>'+fmt(exact,1)+' mm³</strong><small>effektiv · '+grams(exact*(tools[to()].density||1.24)/1000)+(count?' · '+count+'×':'')+'</small>'
  if(!reference.changes){
   info.innerHTML='<p class="small">Nach dem Slicen zeigt diese Ansicht die Wechsel der aktiven Platte und schätzt das Spülvolumen.</p>'
   return
  }
  const estimate=purgeEstimate(m,events,tools,value),delta=estimate.mass-reference.mass
  info.innerHTML='<small>'+estimate.changes+' Wechsel · Matrixschätzung</small><b>'+grams(estimate.mass)+' · '+money(estimate.cost)+'</b>'+
   (Math.abs(delta)>=.005?'<span class="small">'+(delta>0?'+':'')+grams(delta)+' zur bisherigen Matrix</span>':'')+
   '<p class="small">Ohne Mindestmengen und Spülturm. Für den Gesamtverbrauch neu slicen.</p>'
 }
 function populate(data){
  for(const i of inputs)i.value=data[+i.dataset.index]
  refresh()
 }
 fieldset.onfocusin=e=>{
  if(e.target.dataset.index==null||e.target.tagName!=='INPUT')return
  current=+e.target.dataset.index
  trace();refresh()
  e.target.select()
 }
 fieldset.oninput=mult.oninput=refresh
 $('[id=purge-row]',dlg).onclick=()=>{if(!refs[current].reportValidity())return;const m=collect();for(let j=0;j<n;j++)if(j!==from())m[from()*n+j]=m[current];populate(m)}
 $('#purge-column',dlg).onclick=()=>{if(!refs[current].reportValidity())return;const m=collect();for(let i=0;i<n;i++)if(i!==to())m[i*n+to()]=m[current];populate(m)}
 $('#purge-est',dlg).onclick=()=>populate(defaults)
 $('#purge-restore',dlg).onclick=()=>{mult.value=factor;populate(initial)}
 trace();refresh()
 return dlg
}
