import {S,h,ic,$,$$,opt,fmt,grams,shortMat,color,clamp} from './base.mjs'
import {isEnglish,lx} from './language.mjs'
import {swatchIcon} from './spool-icon.mjs'

const t=(de,en)=>isEnglish()?en:de
const lower=v=>String(v||'').trim().normalize('NFKC').toLowerCase()
const ratio=sp=>sp?clamp(sp.remaining/Math.max(1,sp.total)*100,0,100):100
const nameOf=m=>shortMat(m.name)
const tint={PLA:'#5ddfc2',PETG:'#61abf0',TPU:'#b08ce5',ABS:'#f28b54',ASA:'#e0bf83',PC:'#bdc9d6',PA:'#d4cdad',PVA:'#a8d98b'}
function previewColor(m={}){
 return color(m.color,tint[m.type]||tint[String(m.type).split(/[- +]/)[0]]||'#a3adc8')
}
export function supplyScope(fresh=false){
 const many=S.plates.length>1
 if(!many&&!S.plate?.materialProfile)return ''
 if(fresh)return '<p class="supply-new">'+ic('info',15)+t('Der neue Platz steht auf allen Platten zur Verfügung.','The new slot is available on all plates.')+'</p>'
 const label=t('Nur diese Platte','This plate only')
 return '<div class="supply-scope"><span class="clip">'+ic('layers',16)+h(S.plate.name)+'</span><div role="group" aria-label="'+t('Gültig für','Apply to')+'">'+
  '<label><input type="radio" name="scope" value="plate" checked><span>'+label+'</span></label>'+
  '<label><input type="radio" name="scope" value="all"><span>'+t('Für alle Platten','All plates')+'</span></label></div></div>'
}
export function pickerBody({tabs,pick,link,settings,count,fresh}){
 const search=t('Material, Marke oder Farbe suchen','Search material, brand or colour')
 return supplyScope(fresh)+'<div class="supply-pick"><section class="supply-source">'+
  '<div class="supply-modes"><button type="button" data-source="roll">'+ic('spool',16)+t('Meine Spulen','My spools')+' <small>'+count+'</small></button>'+
  '<button type="button" data-source="profile">'+ic('book-marked',16)+t('Materialprofile','Material profiles')+'</button></div>'+
  '<label class="supply-search">'+ic('search',16)+'<input type="search" autocomplete="off" id="supply-query" placeholder="'+search+'" aria-label="'+search+'"></label>'+
  tabs+'<div class="supply-guide"></div><div class="supply-grid" role="group" aria-label="'+t('Filament auswählen','Choose filament')+'"></div>'+
  '</section><section class="supply-inspector">'+
  '<div class="supply-hidden" hidden>'+pick+link+'</div>'+
  '<div class="supply-overview"></div><div class="supply-linked"></div><p class="supply-note" hidden></p><div class="material-problem" aria-live="polite"></div>'+
  '<div class="line supply-colour"><h3>'+lx('Farbe')+'</h3><span></span><input type="color" name="color" value="#ffffff" aria-label="'+lx('Filamentfarbe')+'"></div>'+
  settings+'</section></div>'
}
export function mountPicker(d,{items,profiles,list,choice,family,filter,fields,issue,firstColor,initial}){
 const find=s=>$(s,d)
 const grid=find('.supply-grid'),query=find('#supply-query')
 const field=find('[name=color]'),stock=find('[name=spool]')
 field.value=color(firstColor)
 let source=stock.value||list.length?'roll':'profile'
 let limit=40
 const current=()=>{
  const saved=profiles.find(x=>'saved:'+x.uid===choice.value)
  return items.find(m=>m.name===(saved?.material||choice.value))||items[0]
 }
 const currentSpool=()=>list.find(x=>x.id===stock.value)
 const generic=m=>/^generic\b/i.test(m.vendor||'')||/^generic\b/i.test(m.name||'')
 const recommended=type=>{
  const matching=items.filter(m=>lower(m.type)===lower(type))
  return matching.find(m=>generic(m)&&!issue(m))||matching.find(m=>!issue(m))||matching[0]
 }
 const sameType=(m,sp)=>m&&sp&&lower(m.type)===lower(sp.type)
 function fit(sp){
  const valid=items.filter(m=>sameType(m,sp))
  return valid.find(m=>m.name===sp.profile)||valid.find(m=>m.name===current().name)||
   valid.find(m=>sp.brand&&lower(m.vendor)===lower(sp.brand)&&!issue(m))||recommended(sp.type)
 }
 function showPreview(){
  const m=current(),sp=currentSpool()
  const tone=field.value.toUpperCase()
  const saved=profiles.find(x=>'saved:'+x.uid===choice.value)
  const name=saved?.name||nameOf(m)
  const subtitle=[m.type,fmt(S.setup.machine?.feed||m.diameter||1.75,2)+' mm'].filter(Boolean).join(' · ')
  const temp=Number(find('[name=temp]')?.value||m.temp)
  const plate=Number(find('[name=plate]')?.value||m.bedTemps?.[S.setup.bed]?.[0]||0)
  find('.supply-overview').innerHTML=swatchIcon(tone,104,ratio(sp))+'<div><small>'+h(subtitle)+'</small><b>'+h(name)+'</b><div class="supply-temperatures">'+
   ic('thermometer',14)+fmt(temp,0)+' °C '+ic('layers-2',14)+fmt(plate,0)+' °C</div></div>'
  find('.supply-linked').innerHTML=sp?
    '<i style="--colour:'+color(sp.color)+'"></i><span class="clip">'+h(sp.name)+'</span><strong>'+grams(sp.remaining)+'</strong><button type="button" data-unlink class="ib tiny" title="'+t('Spule lösen','Unlink spool')+'" aria-label="'+t('Spule lösen','Unlink spool')+'">'+ic('x',15)+'</button>':
    ic('spool',15)+'<span>'+t('Keine Spule verknüpft','No spool linked')+'</span>'
  const note=find('.supply-note')
  const mismatch=sp&&tone!==color(sp.color).toUpperCase()
  note.textContent=mismatch?t('Die Projektfarbe weicht von der verknüpften Spule ab.','The project colour differs from the linked spool.'):
   sp&&sp.profile!==m.name?t('Profilvorschlag · Werte der Spule prüfen.','Suggested profile · check your spool settings.'):''
  note.hidden=!note.textContent
  find('.supply-colour span').textContent=tone
  for(const swatch of $$('.colors .swatch',d))swatch.setAttribute('aria-pressed',String(swatch.dataset.v?.split('|')[1]?.toUpperCase()===tone))
 }
 function entry(row){
  const {m,sp,p,idx}=row
  const label=sp?.name||p?.name||nameOf(m)
  const active=sp?sp.id===stock.value:choice.value===(p?'saved:'+p.uid:m.name)
  const c=color(sp?.color||p?.color,active?field.value:previewColor(m))
  const type=sp?.type||m.type
  const secondary=sp?[sp.brand,type].filter(Boolean).join(' · '):[p?t('Eigenes Profil','Saved profile'):m.vendor,m.type].filter(Boolean).join(' · ')
  const primary=sp?grams(sp.remaining):fmt(p?.overrides?.temp??m.temp,0)+' °C'
  const note=!m?t('Kein passendes Profil','No matching profile'):issue(m,p?.overrides)?lx('Prüfen'):''
  const tooltip=[label,secondary,primary,c.toUpperCase(),note].filter(Boolean).join(' · ')
  return '<button type="button" class="supply-option" data-entry="'+idx+'" aria-pressed="'+active+'" title="'+h(tooltip)+'"'+(!m?' disabled':'')+'>'+
    swatchIcon(c,66,ratio(sp))+'<span><small class="clip">'+h(secondary||type)+'</small><b class="clip">'+h(label)+'</b><span>'+
    '<i style="--colour:'+c+'"></i>'+h(primary)+(note?'<em class="clip">'+h(note)+'</em>':'')+'</span></span>'+
    (active?'<u>'+ic('check',12)+'</u>':'')+(sp?'<span class="supply-meter"><span style="width:'+ratio(sp)+'%;background:'+c+'"></span></span>':'')+'</button>'
 }
 const first=[...new Set(items.map(m=>m.type))].map(recommended).filter(Boolean)
 const ordered=[...first,...items.filter(m=>!first.includes(m))]
 const profileRows=[...profiles.map(p=>({p,m:items.find(m=>m.name===p.material)})).filter(r=>r.m),...ordered.map(m=>({m}))]
 let shown=[]
 function draw(reset=true){
  if(reset){limit=40;grid.scrollTop=0}
  const typed=family.value,q=lower(query.value)
  const fromStock=source==='roll'
  for(const b of $$('[data-source]',d))b.setAttribute('aria-pressed',String(b.dataset.source===source))
  const rows=fromStock?list.map(sp=>({sp,m:fit(sp)})):profileRows
  shown=rows.filter(({sp,p,m})=>{
   if(typed&&lower(typed)!==lower(sp?.type||m?.type))return false
   return !q||lower([sp?.name,sp?.type,sp?.brand,sp?.color,sp?.colorName,p?.name,p?.color,m?.name,m?.vendor,m?.type].join(' ')).includes(q)
  })
  const note=fromStock?t('Passend zum Filamentdurchmesser · Restmenge in g','Matching filament diameter · remaining grams'):
   t('Vorschaufarben für Standardprofile · frei wählbar','Preview colours for stock profiles · editable')
  find('.supply-guide').textContent=note
  const apply=find('[type=submit]')
  apply.disabled=!!typed&&current().type!==typed
  if(apply.disabled)find('.supply-guide').textContent=t('Wähle eine passende Spule aus.','Choose a matching spool.')
  const scroll=grid.scrollTop
  grid.innerHTML=shown.length?shown.slice(0,limit).map((row,idx)=>entry({...row,idx})).join('')+
    (shown.length>limit?'<button type="button" class="btn" data-more>'+t('Weitere anzeigen','Show more')+' · '+(shown.length-limit)+'</button>':''):
    '<div class="supply-empty">'+ic(fromStock?'spool':'search',32)+'<b>'+(!list.length&&fromStock?t('Noch keine passende Spule','No matching spool yet'):t('Keine Treffer','No matches'))+'</b>'+
    (!list.length&&fromStock?'<span>'+t('Lege eine Spule unter Filament an oder wähle ein Materialprofil.','Add a spool under Filament or choose a material profile.')+'</span>':'')+
    '<button type="button" class="btn small" data-empty>'+t('Alle Profile anzeigen','Show all profiles')+'</button></div>'
  grid.scrollTop=scroll
 }
 function select(row){
  const {sp,p,m}=row
  if(!m)return
  const key=p?'saved:'+p.uid:m.name
  const same=choice.value===key
  if(sp)stock.value=sp.id
  else if(!sameType(currentSpool(),m))stock.value=''
  const linked=currentSpool()
  if(!same){
   filter(family.value,key)
   fields(key===initial)
  }
  if(linked)field.value=color(linked.color)
  else if(p)field.value=color(p.color)
  else if(!same)field.value=previewColor(m)
  showPreview()
 }
 function kind(value){
  family.value=value
  if(value&&source==='profile'&&current()?.type!==value){
   const m=recommended(value)
   if(m)select({m})
  }
  for(const b of $$('[data-kind]',d))b.setAttribute('aria-pressed',String(b.dataset.kind===value))
  draw()
 }
 grid.onclick=e=>{
  if(e.target.closest('[data-more]')){limit+=40;draw(false);$('button[data-entry="'+(limit-40)+'"]',grid)?.focus();return}
  if(e.target.closest('[data-empty]')){source='profile';query.value='';kind('');return}
  const b=e.target.closest('button[data-entry]')
  if(!b||b.disabled)return
  const value=family.value
  select(shown[+b.dataset.entry])
  family.value=value
  for(const el of $$('[data-kind]',d))el.setAttribute('aria-pressed',String(el.dataset.kind===value))
  draw(false)
  $('button[data-entry="'+b.dataset.entry+'"]',grid)?.focus({preventScroll:true})
 }
 find('.supply-modes').onclick=e=>{
  const b=e.target.closest('button[data-source]')
  if(!b)return
  source=b.dataset.source
  query.value=''
  kind('')
 }
 find('.supply-linked').onclick=e=>{
  if(e.target.closest('[data-unlink]')){stock.value='';showPreview();draw(false)}
 }
 query.oninput=()=>draw()
 query.onkeydown=e=>{
  if(e.key==='Enter'||e.key==='ArrowDown'){e.preventDefault();$('button[data-entry]:enabled',grid)?.focus()}
  if(e.key==='Escape'&&query.value){e.preventDefault();e.stopPropagation();query.value='';draw()}
 }
 family.onchange=()=>kind(family.value)
 for(const button of $$('[data-kind]',d))button.onclick=()=>kind(family.value===button.dataset.kind?'':button.dataset.kind)
 choice.onchange=()=>{
  if(!sameType(currentSpool(),current()))stock.value=''
  fields(choice.value===initial);showPreview();draw(false)
 }
 stock.onchange=()=>{
  const sp=currentSpool()
  if(sp){const m=fit(sp);if(m)select({sp,m})}
  showPreview();draw(false)
 }
 field.addEventListener('input',()=>{
  showPreview()
  // Keep the large preview responsive while the system colour picker moves.
  const svg=$('.supply-option[aria-pressed=true] .roll-svg',grid)
  if(svg&&source==='profile'&&!choice.value.startsWith('saved:'))svg.outerHTML=swatchIcon(field.value,66)
 })
 find('#mat-fields').addEventListener('input',showPreview)
 showPreview()
 draw()
}
