import {lx,isEnglish} from './language.mjs'
import {S,$,$$,h,ic,ib,btn,opt,field,hint,tag,numberInput,modal,confirmFoot,submitBtn,ask,fmt,grams,time,date,toast,saveSoon,err} from './base.mjs'
import {jobStates,issues,verdicts,stages,ratings} from './journal-labels.mjs'
import {reviewOf,saveReview,removeReview,journalRows} from '../core/journal.mjs'

const options=(catalog,value,placeholder=lx('Keine Angabe'))=>opt('',placeholder,value)+Object.entries(catalog).map(([k,label])=>opt(k,label,value)).join('')
const tone={ready:'good',rework:'warn',scrap:'bad'}
export const verdictBadge=v=>v?.verdict?tag(verdicts[v.verdict],tone[v.verdict]):''
export function stars(rating){
 if(!rating)return ''
 return '<span class="journal-stars" role="img" aria-label="'+rating+(isEnglish()?' out of 5 stars':' von 5 Sternen')+'" data-tip="'+h(ratings[rating])+'">'+
  [1,2,3,4,5].map(n=>ic('star',15,n<=rating?'filled':'')).join('')+'</span>'
}
export function journalSummary(job){
 const v=reviewOf(job)
 const detail=v?'<div class="row wrap gap6">'+stars(v.rating)+verdictBadge(v)+(v.issue?tag(issues[v.issue]):'')+'</div>'+
  (v.observation?'<p class="copy">'+h(v.observation)+'</p>':'')+
  (v.next?'<p class="copy">'+ic('arrow-right',14)+' '+h(v.next)+'</p>':'')+
  (v.scrap!=null||v.minutes!=null?'<small>'+[v.scrap!=null?grams(v.scrap)+' verworfen':'',v.minutes!=null?fmt(v.minutes,2)+(' '+lx('min Nacharbeit')):''].filter(Boolean).join(' · ')+'</small>':''):''
 return '<div class="line"><h3 class="row">'+ic('notebook-pen',17)+(lx('Drucktagebuch')+'</h3>')+
  btn('journalReview',v?lx('Bearbeiten'):lx('Eintrag anlegen'),v?'pencil':'plus','small',job.id)+'</div>'+detail
}
function picker(current,rows,selected,onSelect){
 const candidates=rows.filter(r=>r.start<current.start)
 if(!candidates.length)throw Error(lx('Es gibt keinen früheren Druck zum Verknüpfen.'))
 const body='<label class="search">'+ic('search',15)+('<input type="search" aria-label="'+lx('Früheren Druck suchen')+'" placeholder="'+lx('Auftrag oder Drucker suchen')+'" autofocus></label>')+
 '<div class="journal-references mt"></div>'
 const d=modal({title:lx('Vergleichsdruck wählen'),subtitle:lx('Nur frühere Aufträge · ohne Änderungen am Original'),icon:'git-compare',width:620,body,foot:btn('dismiss',lx('Zurück'))})
 const list=$('.journal-references',d),search=$('input',d)
 function draw(){
  const q=search.value.toLowerCase().trim().split(/\s+/)
  const filtered=candidates.filter(r=>{
   const hay=[r.name,r.device,r.job.file,r.usage.name].join(' ').toLowerCase()
   return q.every(w=>hay.includes(w))
  })
  list.innerHTML=filtered.slice(0,100).map(row=>
   '<button type="button" class="journal-ref row '+(row.id===selected?'chosen':'')+'" data-ref="'+h(row.id)+'"><span class="journal-stack grow">'+
   '<b class="clip">'+h(row.name)+'</b><small class="clip">'+date(row.start,true)+' · '+h(row.device)+'</small></span>'+
   stars(row.review?.rating)+tag(jobStates[row.state])+ic('chevron-right',16)+'</button>').join('')+
   (filtered.length>100?('<p class="small mt">'+lx('100 von')+' ')+filtered.length+(' '+lx('Treffern. Suche eingrenzen.')+'</p>'):'')+
   (!filtered.length?('<p class="copy mt">'+lx('Keine früheren Aufträge für diese Suche.')+'</p>'):'')
 }
 list.onclick=e=>{
  const value=e.target.closest('[data-ref]')?.dataset.ref
  if(value){onSelect(value);d.close()}
 }
 search.oninput=draw;draw()
}
function ratingInput(value){
 return ('<div><span class="form-title">'+lx('Druckqualität')+'</span><div class="row gap6 journal-rating" role="radiogroup" aria-label="'+lx('Qualität in Sternen')+'">')+
  [1,2,3,4,5].map(n=>'<label class="rating-choice" data-tip="'+n+' · '+ratings[n]+'">'+
   '<input type="radio" name="rating" value="'+n+'" aria-label="'+h(n+' · '+ratings[n])+'"'+(n===value?' checked':'')+'>'+ic('star',23)+'</label>').join('')+
  ('<button type="button" class="ib tiny" data-rating-reset aria-label="'+lx('Bewertung aufheben')+'" data-tip="'+lx('Bewertung aufheben')+'">')+ic('x',15)+'</button>'+
  '<small data-rating-label></small></div></div>'
}
export function reviewDialog(id,refresh,nextId='',rows=journalRows(S.inventory,S.devices)){
 const inv=S.inventory,row=rows.find(r=>r.id===id)
 if(!row)throw Error(lx('Druck nicht mehr im Verlauf.'))
 const v=row.review||{}
 const body='<div class="line journal-context"><span class="clip">'+h(row.device)+' · '+date(row.start,true)+
  (row.seconds?' · '+time(row.seconds):'')+'</span>'+tag(jobStates[row.state])+'</div>'+
  (!row.closed?'<div class="mt">'+hint(lx('Im Vergleich erscheint deine Bewertung erst mit einem bekannten Druckergebnis.'))+'</div>':'')+
  '<div class="journal-grade mt20">'+ratingInput(v.rating)+field(lx('Nutzbarkeit des Bauteils'),'<select name="verdict">'+options(verdicts,v.verdict,lx('Noch offen'))+'</select>')+'</div>'+
  '<div class="grid2 mt">'+field(lx('Hauptgrund oder Auffälligkeit'),'<select name="issue">'+options(issues,v.issue)+'</select>')+
  field(lx('Bemerkt in der Phase'),'<select name="stage">'+options(stages,v.stage)+'</select>')+'</div>'+
  '<div class="grid2 mt">'+field(lx('Beobachtung'),('<textarea rows="3" maxlength="1200" name="observation" placeholder="'+lx('Was ist dir am Druck aufgefallen?')+'">')+h(v.observation)+'</textarea>')+
  field(lx('Beim nächsten Versuch'),('<textarea rows="3" maxlength="650" name="next" placeholder="'+lx('Welche Änderung möchtest du testen?')+'">')+h(v.next)+'</textarea>')+'</div>'+
  '<div class="journal-extra mt">'+field(lx('Verworfenes Filament'),numberInput('scrap',v.scrap??'',0,1e7,'any','g','placeholder="–"'))+
  field(lx('Nacharbeit'),numberInput('minutes',v.minutes??'',0,1e5,'any','min','placeholder="–"'))+
  field(lx('Stichwörter'),('<input name="tags" maxlength="260" placeholder="'+lx('Mit Komma trennen')+'" value="')+h(v.tags?.join(', '))+'">')+'</div>'+
  ('<p class="small copy mt6">'+lx('Leer bedeutet unbekannt. Die Mengen dienen der Auswertung und ändern den Bestand nicht.')+'</p>')+
  '<input type="hidden" name="reference" value="'+h(row.previousId)+'"><div class="journal-reference mt"></div>'
 const foot=(row.review?'<button type="button" class="btn red ghost" data-review-remove>'+ic('trash-2',16)+(lx('Eintrag entfernen')+'</button>'):'')+
  '<span class="grow"></span>'+btn('dismiss',lx('Zurück'))+submitBtn(lx('Speichern'))+(nextId?('<button type="submit" class="btn" data-review-next>'+lx('Speichern und weiter'))+ic('arrow-right',16)+'</button>':'')
 let openNext=false
 const update=()=>{
  saveSoon()
  refresh()
  for(const node of $$('[data-journal-job]'))if(node.dataset.journalJob===id)node.innerHTML=journalSummary(row.job)
 }
 const d=modal({title:lx('Drucktagebuch'),subtitle:row.name,icon:'notebook-pen',width:750,body,cls:'journal-editor',foot,
  submit:f=>{
   if(S.inventory!==inv)throw Error(lx('Der Verlauf wurde ersetzt. Öffne den Eintrag erneut.'))
   saveReview(inv,id,Object.fromEntries(f))
   update()
   if(!openNext)toast(lx('Eintrag gespeichert.'))
  },
  onClose:result=>{if(result==='ok'&&openNext)refresh(nextId)}
 })
 // Only the explicit "next" button advances to the following entry.
 $('form',d).addEventListener('submit',e=>{openNext=!!e.submitter?.hasAttribute('data-review-next')},true)
 const remove=$('[data-review-remove]',d)
 if(remove)remove.onclick=async()=>{
  if(await ask(lx('Tagebucheintrag entfernen?'),lx('Bewertung, Beobachtungen und die Verknüpfung zum früheren Druck werden gelöscht. Der Druck, seine Notizen und alle Buchungen bleiben erhalten.'),lx('Entfernen'),true)){
   if(S.inventory===inv&&removeReview(inv,id))update()
   d.close()
  }
 }
 const radios=$$('[name=rating]',d)
 function paint(){
  const n=+radios.find(el=>el.checked)?.value||0
  for(const el of radios)el.parentElement.classList.toggle('filled',+el.value<=n)
  $('[data-rating-label]',d).textContent=ratings[n]||lx('Offen')
  $('[data-rating-reset]',d).disabled=!n
 }
 for(const radio of radios)radio.onchange=paint
 $('[data-rating-reset]',d).onclick=()=>{for(const r of radios)r.checked=false;paint()}
 const reference=$('[name=reference]',d),area=$('.journal-reference',d)
 function link(key){
  reference.value=key||''
  const r=rows.find(r=>r.id===key),any=rows.some(r=>r.start<row.start)
  area.innerHTML='<div class="line"><span class="journal-stack grow"><b class="clip">'+(r?h(r.name):lx('Vergleichsdruck'))+'</b>'+
   '<small class="clip">'+(r?date(r.start,true)+' · '+h(r.device):any?lx('Verbinde einen früheren Versuch für den Vorher-Nachher-Vergleich.'):lx('Kein früherer Druck im Verlauf.'))+'</small></span>'+
   (r?stars(r.review?.rating)+('<button type="button" class="ib tiny" data-ref-clear aria-label="'+lx('Verknüpfung lösen')+'">')+ic('x',16)+'</button>':'')+
   '<button type="button" class="btn small" data-ref-select'+(any?'':' disabled')+'>'+ic('git-compare',15)+(r?lx('Ändern'):lx('Verknüpfen'))+'</button></div>'
  if(r)$('[data-ref-clear]',d).onclick=()=>link('')
  $('[data-ref-select]',d).onclick=()=>{try{picker(row,rows,reference.value,link)}catch(e){toast(err(e),'error')}}
 }
 paint();link(reference.value)
}
