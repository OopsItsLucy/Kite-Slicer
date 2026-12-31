import {S,api,$,$$,h,ic,btn,chip,hint,opt,tag,modal,confirmFoot,submitBtn,ask,toast,date,field,fmt,err} from './base.mjs'
import {fileOf} from './io.mjs'
import {countRows,countValue,reviewCounts,postCounts,countSheet,readCounts} from '../core/stocktake.mjs'

const weight=n=>fmt(n,3)+' g'
const signed=n=>(n>0?'+':'')+weight(n)
const filled=r=>String(r.value).trim()!==''
const button=(key,title,icon,cls='')=>'<button type="button" class="btn '+cls+'" data-count="'+key+'">'+ic(icon,16)+h(title)+'</button>'
const result=r=>{
 if(!filled(r))return null
 try{return countValue(r)}catch(e){return {error:err(e)}}
}
const resultText=r=>{
 const v=result(r)
 if(!v)return '<span class="dim">–</span>'
 if(v.error)return '<small class="error">'+h(v.error)+'</small>'
 return '<b>'+weight(v.net)+'</b><small class="'+(v.over?'warn':'muted')+'">'+signed(v.delta)+(v.over?' · Über Nenngewicht':'')+'</small>'
}
function label(r){
 const bits=[r.type,r.location,r.lot?'Charge '+r.lot:'',r.code].filter(Boolean).join(' · ')
 return '<span class="row">'+chip(r.color)+'<span class="grow count-name"><b class="clip" data-tip="'+h(r.name)+'">'+h(r.name)+'</b><small class="clip" data-tip="'+h(bits)+'">'+h(bits)+'</small></span></span>'
}
function measure(r,i){
 const title=h(r.name),disabled=r.locked?' disabled':''
 return '<div class="count-line" data-row="'+i+'">'+label(r)+
 '<div><b>'+weight(r.remaining)+'</b><small>'+(r.measured?date(r.measured):'Ungewogen')+'</small></div>'+
 '<span class="muted">'+(r.tare?weight(r.tare):'–')+'</span>'+
 '<div class="row gap6"><select aria-label="Gewichtsart für '+title+'"'+disabled+'>'+
 '<option value="gross" '+(r.mode==='gross'?'selected':'')+(!r.tare?' disabled':'')+'>Brutto</option>'+opt('net','Netto',r.mode)+'</select>'+
 '<span class="number grow"><input type="text" inputmode="decimal" autocomplete="off" placeholder="–" aria-label="Gewicht in Gramm für '+title+'" maxlength="14" value="'+h(r.value)+'"'+disabled+'><em>g</em></span></div>'+
 '<div class="count-result">'+(r.locked?tag('Druck läuft','warn'):resultText(r))+'</div></div>'
}
function confirmation(inv,records,parent,commit){
 const rows=reviewCounts(inv,records,S.devices)
 const before=rows.reduce((s,r)=>s+r.remaining,0),after=rows.reduce((s,r)=>s+r.net,0)
 const over=rows.filter(r=>r.over).length
 const body='<div class="count-summary grid3">'+[['Bisher',weight(before)],['Gemessen',weight(after)],['Differenz',signed(after-before)]].map(([label,value])=>'<div><small>'+label+'</small><b>'+value+'</b></div>').join('')+'</div>'+
 (over?'<div class="mt">'+hint('Über dem Nenngewicht · '+over+' Messwerte. Prüfe, ob das Gewicht der Leerspule abgezogen wurde.','triangle-alert','warn')+'</div>':'')+
 '<div class="count-review mt">'+rows.map(r=>'<div class="line">'+label(r)+'<span class="muted">'+(r.mode==='gross'?weight(r.observed)+' − '+weight(r.tare):'Netto')+'</span><b class="'+(r.over?'warn':'')+'">'+weight(r.net)+'</b><span>'+signed(r.delta)+'</span></div>').join('')+'</div>'+
 '<div class="mt">'+field('Notiz zur Inventur','<input name="note" maxlength="120" placeholder="Optional, z. B. Waage 2 oder Lagerfach B">')+'</div>'+
 '<p class="copy small mt">Jede Messung wird als eigene Buchung gespeichert. Korrekturen kannst du in den Spulendetails einzeln stornieren.</p>'
 modal({title:'Inventur prüfen',subtitle:rows.length+' von '+records.length+' Spulen ausgewählt',width:780,icon:'list-checks',body,cls:'count-confirm',
  foot:confirmFoot('Inventur buchen'),submit:f=>{
   if(S.inventory!==inv)throw Error('Das Lager wurde inzwischen ersetzt. Bitte neu öffnen.')
   postCounts(inv,rows,{devices:S.devices,note:f.get('note')})
   parent.close('ok')
   commit()
   toast(rows.length+(rows.length===1?' Messung gespeichert.':' Messungen gespeichert.'))
  }})
}

export function stocktake(spools,commit,decodeLabel){
 const inv=S.inventory,rows=countRows(inv,spools,S.devices)
 if(!rows.length)throw Error('Für die Inventur verfügbare Spulen auswählen.')
 rows.sort((a,b)=>a.location.localeCompare(b.location,'de',{numeric:true})||a.name.localeCompare(b.name,'de',{numeric:true}))
 const places=[...new Set(rows.map(r=>r.location))]
 const hidden=S.inventory.spools.filter(s=>!s.archived).length-rows.length
 const locked=rows.filter(r=>r.locked).length
 const body='<div class="count-tools row"><label class="search grow">'+ic('search',16)+'<input type="search" data-query aria-label="Spulen in der Inventur suchen" placeholder="Name, Charge oder Code scannen" autofocus></label>'+
 '<button type="button" class="ib outline" data-count="photo" aria-label="QR-Foto öffnen" data-tip="QR-Foto öffnen">'+ic('scan-qr-code')+'</button>'+
 '<select aria-label="Lagerort" data-place>'+opt('','Alle Lagerorte')+places.map((p,i)=>opt(i,p||'Ohne Lagerort')).join('')+'</select>'+
 '<select aria-label="Bearbeitungsstand" data-state>'+[['all','Alle'],['todo','Offen'],['filled','Gemessen'],['check','Prüfen']].map(([k,l])=>opt(k,l)).join('')+'</select>'+
 button('refresh','Aktualisieren','refresh-cw','ghost')+'</div>'+
 '<p class="copy small">Bei Brutto wird das Leergewicht abgezogen. Ohne bekannte Tara ist nur Netto möglich. Leere Felder bleiben unverändert.</p>'+
 '<div class="count-table"><div class="count-line count-head"><span>Spule</span><span>Bestand</span><span>Tara</span><span>Messwert</span><span>Neu · Differenz</span></div><div data-count-rows></div></div>'+
 '<div class="line count-foot"><div class="row gap6">'+button('prev','Zurück','chevron-left','small')+'<span class="muted small" data-page></span>'+button('next','Weiter','chevron-right','small icon-r')+'</div><span class="muted small">Eingabe ↵ zur nächsten Spule</span><div class="row gap4">'+button('export','Liste als CSV','download','ghost small')+button('import','CSV einlesen','upload','ghost small')+'</div></div>'
 const subtitle=['Auswahl · '+rows.length+(rows.length===1?' Spule':' Spulen'),hidden?hidden+' ausgeblendet':'',locked?locked+' im Druck gesperrt':''].filter(Boolean).join('  ·  ')
 const d=modal({title:'Inventur',subtitle,width:960,cls:'count-dialog',icon:'clipboard-check',body,
  closable:false,foot:'<div class="grow" data-count-status aria-live="polite"></div>'+button('cancel','Schließen','')+submitBtn('Messungen prüfen','arrow-right'),
  submit:()=>{confirmation(inv,rows,d,commit);return false}
 })
 const find=k=>$('[data-count='+k+']',d)
 const query=$('[data-query]',d),location=$('[data-place]',d),state=$('[data-state]',d)
 const table=$('.count-table',d),list=$('[data-count-rows]',d),submit=$('[type=submit]',d)
 let page=0,visible=[],size=80
 function update(){
  const counted=rows.filter(filled),checks=counted.map(result)
  const errors=checks.filter(v=>v.error).length,diff=checks.reduce((s,v)=>s+(v.delta||0),0)
  $('[data-count-status]',d).innerHTML='<b>'+counted.length+' / '+rows.filter(r=>!r.locked).length+' gemessen</b> <span class="muted"> · </span> '+
   (errors?'<span class="error">'+errors+' Eingaben prüfen</span>':'<span class="muted">'+signed(diff)+'</span>')
  submit.disabled=!counted.length||!!errors
 }
 function render(reset=true){
  if(reset)page=0
  const tokens=query.value.trim().toLowerCase().replace(/^slicer-spool:/,'').split(/\s+/)
  visible=[]
  for(const [i,r] of rows.entries()){
   if(location.value!==''&&r.location!==places[+location.value])continue
   if(state.value==='todo'&&(r.locked||filled(r))||state.value==='filled'&&!filled(r))continue
   if(state.value==='check'){
    const v=result(r)
    if(!v?.error&&!v?.over)continue
   }
   const hay=[r.id,r.name,r.location,r.lot,r.color,r.type,r.code].join(' ').toLowerCase()
   if(tokens.every(t=>hay.includes(t)))visible.push(i)
  }
  const pages=Math.ceil(visible.length/size)
  page=Math.max(0,Math.min(page,pages-1))
  list.innerHTML=visible.slice(page*size,(page+1)*size).map(i=>measure(rows[i],i)).join('')||'<p class="center">Keine passenden Spulen in dieser Auswahl.</p>'
  table.scrollTop=0
  $('[data-page]',d).textContent=pages>1?(page+1)+' / '+pages:visible.length+' Treffer'
  find('prev').hidden=find('next').hidden=pages<=1
  find('prev').disabled=!page
  find('next').disabled=page>=pages-1
  update()
 }
 const focusInput=input=>{if(input){input.focus();input.select()}}
 function focusCode(){
  const code=query.value.trim().replace(/^slicer-spool:/i,'')
  const index=visible.findIndex(i=>code&&(rows[i].id===code||rows[i].code===code))
  if(index<0){focusInput($('input:enabled',list));return}
  const i=visible[index]
  if(rows[i].locked){toast('Die Spule gehört zu einem laufenden Druck.','warn');return}
  if(Math.floor(index/size)!==page){page=Math.floor(index/size);render(false)}
  focusInput($('[data-row="'+i+'"] input',list))
 }
 find('photo').onclick=async()=>{
  try{
   const spool=await decodeLabel()
   if(!spool||!d.open)return
   if(!rows.some(r=>r.id===spool.id))throw Error('Diese Spule ist in der aktuellen Inventur nicht enthalten.')
   query.value=spool.id;location.value='';state.value='all';render();focusCode()
  }catch(e){toast(err(e),'error')}
 }
 function changed(el){
  const line=el.closest('[data-row]')
  if(!line)return
  const r=rows[+line.dataset.row],input=$('input',line)
  if(el.tagName==='SELECT')r.mode=el.value
  r.value=input.value
  $('.count-result',line).innerHTML=resultText(r)
  input.setAttribute('aria-invalid',result(r)?.error?'true':'false')
  update()
 }
 list.oninput=e=>changed(e.target)
 query.oninput=state.onchange=location.onchange=()=>render()
 find('prev').onclick=()=>{page--;render(false)}
 find('next').onclick=()=>{page++;render(false)}
 find('cancel').onclick=async()=>{
  if(!rows.some(filled)||await ask('Messwerte verwerfen?','Die eingegebenen Werte wurden noch nicht gebucht.','Verwerfen',true))d.close()
 }
 d.onkeydown=e=>{
  if(e.key==='Escape'){
   e.preventDefault()
   if(e.target===query&&query.value){query.value='';render();return}
   find('cancel').click()
   return
  }
  if(e.key!=='Enter'||e.target.tagName!=='INPUT')return
  e.preventDefault()
  const inputs=$$('input:enabled',list)
  if(e.target===query){focusCode();return}
  if(result(rows[+e.target.closest('[data-row]').dataset.row])?.error)return
  const next=inputs[inputs.indexOf(e.target)+1]
  if(next)focusInput(next)
  else if(!find('next').disabled){find('next').click();focusInput($('input:enabled',list))}
  else{query.focus();query.select()}
 }
 find('refresh').onclick=async()=>{
  const latest=countRows(inv,spools,S.devices),by=new Map(latest.map(r=>[r.id,r]))
  const changed=rows.filter(r=>{
   const newer=by.get(r.id)
   return !newer||newer.locked!==r.locked||newer.updated!==r.updated||newer.remaining!==r.remaining||newer.tare!==r.tare
  })
  const num=changed.filter(filled).length
  if(num&&!await ask('Messwerte aktualisieren?',num+' Messwerte sind durch Änderungen im Lager veraltet. Die betroffenen Felder werden geleert. Alle anderen Eingaben bleiben erhalten.','Aktualisieren'))return
  for(const r of changed)if(by.has(r.id))Object.assign(r,by.get(r.id))
  else rows.splice(rows.indexOf(r),1)
  render()
  toast(changed.length?'Bestand aktualisiert.':'Der Bestand ist aktuell.')
 }
 find('export').onclick=async()=>{
  try{
   const data=countSheet(visible.map(i=>rows[i]))
   if(await api.saveFile({name:'Inventur',format:'csv',data}))toast('Inventurliste für die sichtbare Auswahl gespeichert.')
  }catch(e){toast(err(e),'error')}
 }
 find('import').onclick=async()=>{
  try{
   const file=await fileOf()
   if(!file)return
   const values=readCounts(file.text,rows),by=new Map(rows.map(r=>[r.id,r]))
   const replaced=values.filter(r=>filled(by.get(r.id))).length
   if(replaced&&!await ask('Messwerte ersetzen?',replaced+' bereits ausgefüllte Zeilen enthalten auch in der CSV einen Wert. Es wird noch nichts gebucht.','Ersetzen'))return
   for(const v of values)Object.assign(by.get(v.id),v)
   query.value=location.value='';state.value='filled';render()
   toast(values.length+(values.length===1?' Messwert':' Messwerte')+' zur Prüfung eingelesen.')
  }catch(e){toast(err(e),'error')}
 }
 render()
}
