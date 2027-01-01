import {lx,numberLocale} from './language.mjs'
import {S,h,ic,chip,field,opt,shortMat,uid,modal,confirmFoot,hint,grams,money,$,toast,err} from './base.mjs'
import {materialDensities} from '../core/ledger.mjs'
import {label,product,templateName,fromSpool,physical,templateFields,ruleFields,saveTemplate} from '../core/material-book.mjs'
import {matchTemplate,candidates,reviewLinks,applyLinks,reviewSeries,createSeries} from '../core/material-book-stock.mjs'
import {plural,stack,identity,facts,rollMark,materialTitle} from './material-book-view.mjs'

export const consent=(key,caption)=>'<label class="mb-consent"><input type="checkbox" required name="'+key+'"><span>'+h(caption)+'</span></label>'
export const input=(key,title,value='',max=90,attrs='')=>field(title,'<input type="text" name="'+h(key)+'" maxlength="'+max+'" value="'+h(value)+'" '+attrs+'>')
export const number=(key,caption,value,unit='',required=false,integer=false)=>field(caption,'<span class="number">'+
 '<input type="text" name="'+h(key)+'" inputmode="'+(integer?'numeric':'decimal')+'" autocomplete="off" maxlength="16" placeholder="–" value="'+h(value??'')+'" '+
 (required?'required':'')+'><em>'+h(unit)+'</em></span>')
export const select=(key,caption,list,current,more='')=>field(caption,'<select name="'+key+'" '+more+'>'+list.map(([k,v])=>opt(k,v,current)).join('')+'</select>')
export const group=(title,body,open=false)=>'<details class="mb-group"'+(open?' open':'')+'><summary>'+h(title)+'</summary>'+body+'</details>'
export const inline=(body,n=2)=>'<div class="mb-grid mb-c'+n+'">'+body+'</div>'
export const button=(key,title,icon='')=>'<button type="button" class="btn small" data-operation="'+key+'">'+(icon?ic(icon,15):'')+h(title)+'</button>'
export const rowsHint=(n,max=80)=>n>max?'<small>'+h((lx('Erste')+' ')+max+' von '+n+(' '+lx('Treffern. Suche eingrenzen oder alle Treffer auswählen.')))+'</small>':''
const fields=(list,values)=>list.map(k=>{
 const [caption,,,unit,integer]=templateFields[k]||ruleFields[k]
 return number(k,caption,values[k],unit,k==='diameter',integer)
}).join('')
const colour=(v,required=false)=>field(required?lx('Filamentfarbe'):lx('Standardfarbe'),('<span class="mb-colour"><input type="color" aria-label="'+lx('Farbe wählen')+'" data-colour')+
 (v?' value="'+h(v)+'"':'')+'><input name="color" placeholder="#RRGGBB" maxlength="7" value="'+h(v||'')+'"'+(required?' required':'')+'></span>')
function bindColour(d){
 const picker=$('[data-colour]',d),text=$('[name=color]',d)
 picker.oninput=()=>{text.value=picker.value.toUpperCase()}
 text.oninput=()=>{if(/^#[a-f0-9]{6}$/i.test(text.value))picker.value=text.value}
}
const titleRow=(s,detail='')=>identity(chip(s.color),s.name,[s.code,s.lot,s.location,detail].filter(Boolean).join(' · '))
const caption=s=>[s.name,s.code,s.type,s.lot,s.location].filter(Boolean).join(' · ')

// The selection is never inferred from colour. Bulk actions show the number
// of selected physical rolls even when the visible search changes.
export function chooseRows(host,{rows,groups=[],current='',selected=[],exclusive=false,reason=null}){
 const ids=new Set(selected)
 const source=rows.map(v=>({...v,words:[v.s.name,v.s.type,v.s.code,v.s.lot,v.s.location,v.s.brand,v.s.color,v.detail].map(x=>label(x)).join(' ')}))
 const search='<label class="search">'+ic('search',15)+('<input type="search" data-search maxlength="130" aria-label="'+lx('Spulen durchsuchen')+'" placeholder="'+lx('Spule, Charge, Code, Ort …')+'"></label>')
 const filters=groups.length?('<select data-scope aria-label="'+lx('Gruppe wählen')+'">')+groups.map(([k,v])=>opt(k,v,current)).join('')+'</select>':''
 host.innerHTML='<div class="mb-filters">'+search+filters+'</div><div class="line"><small data-count aria-live="polite"></small><div class="row wrap">'+
  button('all',lx('Alle Treffer'),'list-checks')+button('clear',lx('Auswahl lösen'),'x')+'</div></div><small data-reason aria-live="polite"></small><div class="mb-scroll mb-options"></div><div data-truncated></div>'
 const query=$('[data-search]',host),scope=$('[data-scope]',host),list=$('.mb-options',host)
 const submit=$('button[type=submit]',host.closest('dialog'))
 let hits=[]
 function count(){
  $('[data-count]',host).textContent=hits.length+(' '+lx('Treffer ·')+' ')+ids.size+(' '+lx('ausgewählt'))
  const picked=source.filter(r=>ids.has(r.s.id))
  const failed=reason?.(picked)||''
  const tip=reason?.([...picked,...hits.filter(r=>!ids.has(r.s.id))])||''
  const hint=$('[data-reason]',host)
  hint.textContent=failed||tip
  hint.hidden=!hint.textContent
  hint.classList.toggle('mb-flag',!!failed)
  if(submit)submit.disabled=!ids.size||!!failed
  $('[data-operation=clear]',host).disabled=!ids.size
  $('[data-operation=all]',host).disabled=!!tip||!hits.length||hits.every(r=>ids.has(r.s.id))
 }
 function draw(){
  const terms=label(query.value).split(/\s+/).filter(Boolean)
  const key=scope?.value
  hits=source.filter(v=>(!key||v.group===key)&&terms.every(w=>v.words.includes(w)))
  list.innerHTML=hits.slice(0,80).map(({s,detail})=>'<label class="mb-choice"><input type="checkbox" value="'+h(s.id)+'"'+
   (ids.has(s.id)?' checked':'')+'>'+titleRow(s,detail)+'<b>'+grams(s.remaining)+'</b></label>').join('')||('<p class="mb-blank">'+lx('Keine passenden Spulen.')+'</p>')
  list.scrollTop=0
  $('[data-truncated]',host).innerHTML=rowsHint(hits.length)
  count()
 }
 query.oninput=draw
 if(scope)scope.onchange=()=>{if(exclusive)ids.clear();draw()}
 list.onchange=e=>{if(e.target.checked)ids.add(e.target.value);else ids.delete(e.target.value);count()}
 $('[data-operation=all]',host).onclick=()=>{for(const r of hits)ids.add(r.s.id);draw()}
 $('[data-operation=clear]',host).onclick=()=>{ids.clear();draw()}
 draw()
 return Object.assign(()=>[...ids],{refresh:count})
}

export function chooseSeed(s){
 const spools=s.ensure().spools.filter(r=>!r.archived)
 if(!spools.length)throw Error(lx('Zuerst eine Spule erfassen.'))
 const d=modal({title:lx('Vorlage aus einer Spule'),icon:'copy-plus',width:590,cls:'mb-dialog',
  body:('<p>'+lx('Die neue Vorlage übernimmt die Materialdaten und den Preis. Charge, Code, Lagerort, Restbestand und Notizen bleiben bei der Spule.')+'</p>')+
   input('search',lx('Suchen'),'',100,'placeholder="Name, Charge oder Code" autofocus')+field(lx('Spule'),'<select name="spool" required></select>'),
  foot:confirmFoot(lx('Weiter'),'arrow-right'),submit:f=>{templateEditor(s,{spool:f.get('spool')})}})
 const search=$('[name=search]',d),select=$('[name=spool]',d)
 function draw(){
  const terms=label(search.value).split(/\s+/)
  const items=spools.filter(v=>terms.every(w=>label(caption(v)).includes(w)))
  select.innerHTML=opt('',items.length?lx('Spule wählen'):lx('Keine Treffer'))+items.map(v=>opt(v.id,caption(v))).join('')
 }
 search.oninput=draw;draw()
}
export function templateEditor(s,{id,duplicate,spool}={}){
 const b=s.index.book
 const old=id?product(b,id):null,source=spool?physical(s.ensure(),spool):null
 const t=old||(duplicate?product(b,duplicate):source?fromSpool(source):{})
 const rules=t.rules||{}
 const name=duplicate?t.name+(' '+lx('· Kopie')):t.name
 const types=[...new Set([...Object.keys(materialDensities),...S.meta.materials.map(m=>m.type)])].filter(Boolean).sort()
 const seed=source?'<div class="line mb-info">'+rollMark(source)+('<small>'+lx('Die bestehende Spule bleibt unverändert.')+'</small></div>'):''
 const body=seed+inline(input('brand',lx('Hersteller'),t.brand,80)+input('name',lx('Sorte'),name,100,'required autofocus'))+
  inline(input('type',lx('Materialart'),t.type,32,'list="mb-polymers" required')+'<datalist id="mb-polymers">'+types.map(v=>opt(v,v)).join('')+'</datalist>'+
   input('article',lx('Artikel oder Variante'),t.article,80)+fields(['diameter'],t),3)+
  inline(colour(t.color)+field(lx('Bevorzugtes Materialprofil'),'<select name="profile"></select>'))+
  group(lx('Vorgaben für neue Spulen'),inline(fields(['total','tare','density','price','threshold'],t),3)+
   ('<small>'+lx('Fehlende Angaben kannst du beim Anlegen der Rollen ergänzen. Änderungen gelten nur für neue Spulen.')+'</small>'),true)+
  group(lx('Lagerung und Trocknung'),inline(fields(['maxRH','checkDays'],rules))+
   ('<h3>'+lx('Eigene Herstellerangaben')+'</h3>')+inline(fields(['dryMaxC','bodyMaxC','dryMinMinutes','dryMaxMinutes'],rules))+
   ('<small>'+lx('Lass fehlende Werte frei. Diese Grenzen dienen ausschließlich zum Abgleich deiner Einträge. Es wird keine Trocknung gestartet.')+'</small>'),!!old)+
  group(lx('Drucktemperaturen laut Datenblatt'),inline(fields(['nozzleMin','nozzleMax','bedMin','bedMax'],rules))+
   ('<small>'+lx('Vergleich mit der aktuell verknüpften Spule. Es werden keine Druckprofile oder Einstellungen geändert.')+'</small>'))+
  input('source',lx('Datenblatt, Ausgabe oder Quelle'),t.source,280,'placeholder="z. B. Abschnitt, Ausgabe und Datum"')+
  field(lx('Hinweise zur Sorte'),'<textarea name="notes" rows="3" maxlength="2400">'+h(t.notes)+'</textarea>')+
  (source?('<label class="mb-consent"><input type="checkbox" name="link" checked><span>'+lx('Zuordnung der ursprünglichen Spule nach dem Speichern prüfen')+'</span></label>'):'')
 const d=modal({title:old?lx('Sorte bearbeiten'):lx('Filamentsorte anlegen'),subtitle:lx('Sortenname, Materialart und Durchmesser sind erforderlich.'),icon:'book-open',
  width:776,cls:'mb-dialog mb-editor',body,foot:confirmFoot(lx('Sorte speichern'),'save'),submit:async(f,d)=>{
   const saved=saveTemplate(s.ensure(),Object.fromEntries(f),old)
   d.close('ok')
   await s.finish(lx('Sorte gespeichert.'),{view:'grade',id:saved.id})
   if(source&&f.has('link')&&s.d.open){
    try{linkReview(s,saved.id,[source.id])}catch(e){toast(err(e),'warn')}
   }
  }})
 bindColour(d)
 const type=$('[name=type]',d),profile=$('[name=profile]',d)
 function update(initial=false){
  const value=initial?t.profile:profile.value
  const materials=S.meta.materials.filter(m=>label(m.type)===label(type.value))
  const previous=initial&&value&&!materials.some(m=>m.name===value)
  profile.innerHTML=opt('',lx('Beim Verwenden wählen'))+materials.map(m=>opt(m.name,shortMat(m.name),value)).join('')+
   (previous?opt(value,shortMat(value)+(' '+lx('· bisheriges Profil')),value):'')
 }
 type.oninput=()=>update()
 update(true)
}

function linkReview(s,template,spools,parent){
 const review=reviewLinks(s.ensure(),{key:uid(),template,spools})
 const n=review.rows.length
 const list=review.rows.map(v=>{
  const details=[v.code,v.old?(lx('Bisher ·')+' ')+v.old:''].filter(Boolean).join(' · ')
  return '<div class="line">'+identity(chip(v.color),v.name,details)+stack(grams(v.remaining),v.warnings.join(' · '),v.warnings.length?'mb-flag':'')+'</div>'
 }).join('')
 const body=facts([[lx('Gewählte Rollen'),fmtCount(n)],[lx('Vorher'),grams(review.grams)],[lx('Nachher'),grams(review.grams)]],'mb-three')+
  hint(lx('Es ändert sich nur die Zuordnung. Alle Bestände, Preise, Chargen, Lagerorte und bisherigen Buchungen bleiben erhalten.'))+
  '<div class="mb-scroll mb-review">'+list+'</div>'+
  (review.replace?consent('replace',lx('Die bisherigen Zuordnungen sollen durch die gewählte Sorte ersetzt werden.')):'')+
  (review.different?consent('different',lx('Die Rollen gehören trotz abweichender Angaben zur gewählten Sorte. Die Daten jeder Spule bleiben erhalten.')):'')+
  consent('actual',template?lx('Ich habe die gewählten Spulen und die Sorte abgeglichen.'):lx('Die Spule soll keiner Sorte mehr zugeordnet sein.'))
 modal({title:template?lx('Zuordnung prüfen'):lx('Zuordnung lösen'),subtitle:review.template||lx('Bestehende Rolle behalten'),icon:'link-2',width:730,
  cls:'mb-dialog',body,foot:confirmFoot(template?lx('Zuordnen'):lx('Zuordnung lösen'),'check'),submit:async(f,d)=>{
   applyLinks(s.ensure(),review,{actual:f.has('actual'),replace:f.has('replace'),different:f.has('different')})
   d.close('ok');if(parent?.open)parent.close()
   await s.finish(template?lx('Zuordnung gespeichert.'):lx('Zuordnung gelöst.'))
  }})
}
const fmtCount=n=>n.toLocaleString(numberLocale())
export function linkMany(s,id){
 const t=product(s.index.book,id),choices=candidates(s.ensure(),t).filter(v=>!v.current)
 if(!choices.length)throw Error(lx('Keine weiteren passenden Spulen. Materialart, Durchmesser und Hersteller prüfen.'))
 const rows=choices.map(v=>({s:v.s,group:v.prior?'taken':'free',detail:[v.prior?(lx('Bereits bei')+' ')+templateName(v.prior):'',...v.warnings].filter(Boolean).join(' · ')}))
 const scope=[['free',lx('Ohne Zuordnung')],['taken',lx('Mit anderer Sorte')],['',lx('Alle passenden Spulen')]]
 let selected
 const d=modal({title:lx('Vorhandene Spulen zuordnen'),subtitle:templateName(t)+' · '+materialTitle(t),icon:'link-2',width:790,cls:'mb-dialog',
  body:('<p>'+lx('Materialart und Durchmesser müssen passen. Zwei unterschiedlich angegebene Hersteller sind ausgeschlossen. Bestehende Spulendaten werden nicht überschrieben.')+'</p>')+
   '<div class="mb-picker"></div>',foot:confirmFoot(lx('Zuordnung prüfen'),'arrow-right'),
  submit:()=>{linkReview(s,id,selected(),d);return false}})
 selected=chooseRows($('.mb-picker',d),{rows,groups:scope,current:rows.some(v=>v.group==='free')?'free':'taken'})
}
export function assignOne(s,id){
 const r=s.index.byId.get(id)
 const options=s.index.grades.filter(v=>!v.t.archived&&v.t.id!==r.t?.id&&!matchTemplate(v.t,r.s).problem)
 if(!options.length){
  const d=modal({title:lx('Passende Sorte anlegen'),subtitle:r.s.name,icon:'book-plus',cls:'mb-dialog',
   body:('<p>'+lx('Es gibt keine weitere aktive Sorte mit passender Materialart, passendem Durchmesser und Hersteller. Du kannst eine Vorlage aus den Daten dieser Spule anlegen.')+'</p>'),
   foot:confirmFoot(lx('Vorlage anlegen'),'plus'),submit:()=>{d.close();templateEditor(s,{spool:id})}})
  return
 }
 const list=[['',lx('Sorte wählen')],...options.map(({t})=>[t.id,templateName(t)+' · '+materialTitle(t)])]
 const d=modal({title:lx('Sorte auswählen'),subtitle:r.s.name,icon:'book-marked',width:585,cls:'mb-dialog',
  body:rollMark(r.s)+select('template',lx('Passende Vorlagen'),list,'','required'),foot:confirmFoot(lx('Weiter'),'arrow-right'),
  submit:f=>{linkReview(s,f.get('template'),[id],d);return false}})
}
export const removeLink=(s,id)=>linkReview(s,null,[id])

function seriesReview(s,request,parent){
 const v=reviewSeries(s.ensure(),request)
 const n=v.rows.length
 const list=v.rows.map(row=>'<div class="line">'+titleRow(row)+'<b>'+grams(row.remaining)+'</b></div>').join('')
 const body=facts([[lx('Neue Rollen'),fmtCount(n)],[lx('Bestand zusätzlich'),grams(v.grams)],[lx('Wert zusätzlich'),money(v.cost)]],'mb-three')+
  '<div class="mb-scroll mb-review">'+list+'</div>'+hint(lx('Jede neue Rolle erhält eine eigene Kennung und einen Anfangsbestand. Keine vorhandene Spule wird verändert.'))+
  consent('actual',lx('Diese Rollen liegen vor und sind im Filamentlager noch nicht erfasst.'))
 modal({title:lx('Neuen Bestand prüfen'),subtitle:v.template,icon:'package-plus',width:720,cls:'mb-dialog',body,
  foot:confirmFoot(n===1?lx('Spule anlegen'):lx('Spulen anlegen'),'plus'),submit:async(f,d)=>{
   const next=createSeries(s.ensure(),v,f.has('actual'))
   d.close('ok');parent.close()
   await s.finish(plural(next.length,lx('Spule'),lx('Spulen'))+' erfasst.',{view:'grade',id:request.template},true)
  }})
}
export function orderSeries(s,id){
 const t=product(s.index.book,id),key=uid()
 const packageOptions=[['unknown',lx('Unbekannt')],['sealed',lx('Original verschlossen')],['open',lx('Geöffnet')]]
 const body=inline(input('name',lx('Spulenname'),t.name,90,'required autofocus')+colour(t.color,true))+
  inline(input('lot',lx('Charge'),'',80)+input('location',lx('Lagerort'))+input('bought',lx('Kaufdatum'),'',12),3)+
  inline(select('packaging',lx('Verpackungsstatus'),packageOptions,'unknown')+'<div data-open-date hidden>'+field(lx('Öffnungsdatum'),'<input type="date" name="opened">')+'</div>')+
  inline(number('total',lx('Nenngewicht'),t.total,'g',true)+number('remaining',lx('Rest ohne Spule'),t.total,'g',true)+number('tare',lx('Leerspule'),t.tare,'g'),3)+
  inline(number('density',lx('Dichte'),t.density,'g/cm³',true)+number('price',lx('Preis je kg'),t.price,'€',true)+number('threshold',lx('Warnschwelle'),t.threshold,'g'),3)+
  ('<small>'+lx('Alle Mengen und Preise gelten je Rolle. Fehlende Angaben für Leerspule und Warnschwelle werden mit 0 im Lager gespeichert.')+'</small>')+
  group(lx('Anzahl und eigene Codes'),inline(number('count',lx('Anzahl'),1,'',true,true)+input('code',lx('Code oder Präfix'),'',100)+
   number('first',lx('Startnummer'),1,'',true,true),3)+('<small>'+lx('Bis zu 100 identische Spulen. Bei mehreren Rollen werden Name und optionaler Code fortlaufend nummeriert.')+'</small>'),true)
 const d=modal({title:lx('Spulen aus Vorlage'),subtitle:templateName(t)+' · '+materialTitle(t),icon:'spool',width:770,cls:'mb-dialog',body,
  foot:confirmFoot(lx('Bestand prüfen'),'clipboard-check'),submit:f=>{
   seriesReview(s,{...Object.fromEntries(f),key,template:id},d)
   return false
  }})
 bindColour(d)
 const get=k=>$('[name='+k+']',d)
 get('bought').type='date'
 const status=()=>{
  const open=get('packaging').value==='open'
  $('[data-open-date]',d).hidden=!open
  get('opened').required=open
  get('remaining').readOnly=get('packaging').value==='sealed'
  if(get('remaining').readOnly)get('remaining').value=get('total').value
 }
 get('packaging').onchange=status
 let prior=get('total').value
 get('total').oninput=()=>{
  if(get('remaining').readOnly||get('remaining').value===prior)get('remaining').value=get('total').value
  prior=get('total').value
 }
 status()
}
