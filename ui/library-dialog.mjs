import {S, $, $$, h, color, btn, ic, fmt, date, opt, modal, toast, err, shortProcess, shortMat} from './base.mjs'
import {fold, matchesEntry} from '../core/library-model.mjs'
import {canCapture, captureDialog, editEntry} from './library-capture.mjs'
import {exportCollection, importCollection, pruneVersions, storageDialog, purge} from './library-management.mjs'
import {button, iconButton, titleFor, iconFor, count, size, request, dimensions, picture, fail, notice, when, printerName} from './library-common.mjs'

const plural=n=>count(n,'Eintrag','Einträge')
const partCount=n=>count(n,'Bauteil','Bauteile')
const shelves=[
 ['all','Alle Einträge','library'],
 ['star','Favoriten','star'],
 ['profile','Aktuelles Profil','printer'],
 ['project','Projekte',iconFor.project],['plate','Druckplatten',iconFor.plate],['selection','Bauteile',iconFor.selection],
 ['trash','Papierkorb','trash-2']
]
const sorters={
 recent:(a,b)=>b.updated-a.updated,
 name:(a,b)=>a.title.localeCompare(b.title,'de',{numeric:true,sensitivity:'base'}),
 size:(a,b)=>b.bytes-a.bytes,
 parts:(a,b)=>b.latest.summary.parts-a.latest.summary.parts
}
function onShelf(item,shelf){
 if(shelf==='trash')return !!item.trashed
 if(shelf==='profile')return !item.trashed&&item.latest.summary.profile===S.meta.id
 return !item.trashed&&(shelf==='all'||shelf==='star'&&item.star||item.kind===shelf)
}
function starButton(item){
 const extra='data-id="'+item.id+'" aria-pressed="'+item.star+'"'
 return iconButton('star',item.star?'Aus Favoriten entfernen':'Als Favorit markieren','star','lib-star'+(item.star?' is-starred':''),extra)
}
function toolList(summary,slots=summary.slots){
 const used=summary.tools.filter(t=>slots.includes(t.slot))
 return used.length?used:summary.tools
}
function swatch(t){
 return '<i class="lib-colour" title="'+h(t.type||shortMat(t.material))+' · '+h(t.color)+'" style="--lib-colour:'+color(t.color)+'"></i>'
}
function card(item){
 const summary=item.latest.summary
 const caption=summary.plateCount>1?count(summary.plateCount,'Platte','Platten')+' · '+partCount(summary.parts):dimensions(summary.dims)
 const tools=toolList(summary)
 return '<article class="lib-card" data-card="'+item.id+'">'+
  '<button type="button" class="lib-pick" data-lib="select" data-id="'+item.id+'" aria-label="'+h(item.title)+'">'+
  '<span class="lib-cover"><span class="lib-thumb" data-id="'+item.id+'">'+ic(iconFor[item.kind],35)+'</span>'+
  '<span class="lib-badge">'+ic(iconFor[item.kind],13)+h(titleFor[item.kind])+'</span></span>'+
  '<span class="lib-card-body"><b title="'+h(item.title)+'">'+h(item.title)+'</b>'+
  '<small>'+h(caption)+'</small>'+
  '<span class="lib-card-bottom"><span>'+tools.slice(0,6).map(swatch).join('')+(tools.length>6?'+'+(tools.length-6):'')+'</span>'+
   '<small>'+(item.count>1?'V'+item.latest.number+' · ':'')+date(item.trashed||item.updated)+'</small></span></span></button>'+
   (item.trashed?'':starButton(item))+'</article>'
}
function inspectorBody(item,v,plate,canSave){
 const info=v.summary, p=info.plates[plate], old=v.id!==item.latest.id
 const row=(name,value)=>'<dt>'+h(name)+'</dt><dd>'+h(value)+'</dd>'
 const action=item.trashed?
  button('recover','Zurück in die Bibliothek','undo-2','primary')+button('purge','Endgültig löschen','trash-2','ghost red'):
  button('insert','Bauteile einfügen','plus','primary',p.parts?'':'disabled')+
  button('open','Als Kopie öffnen','folder-open')
 return '<div class="lib-detail-title"><h3>'+h(item.title)+'</h3>'+
  (item.trashed?'':iconButton('edit','Name, Schlagwörter und Notizen bearbeiten','pencil'))+'</div>'+
  '<div class="lib-version">'+ic('history',16)+'<select name="lib-version" aria-label="Version auswählen">'+
   item.versions.map(row=>opt(row.id,'Version '+row.number+' · '+when(row.when),v.id)).join('')+'</select></div>'+
  (v.label?'<p class="lib-version-note">'+h(v.label)+'</p>':'')+
  (info.plateCount>1?'<select class="lib-plate" name="lib-plate" aria-label="Druckplatte auswählen">'+
   info.plates.map((p,i)=>opt(i,(i+1)+' · '+p.name+(p.parts?'':' (leer)'),plate)).join('')+'</select>':'')+
  '<div class="lib-zoom"><span class="lib-detail-img"></span>'+
  (p.parts?iconButton('rotate-left','Ansicht nach links drehen','rotate-ccw')+iconButton('rotate-right','Ansicht nach rechts drehen','rotate-cw'):'')+'</div>'+
  '<b class="lib-measure">'+h(dimensions(p.dims))+'</b>'+
  '<div class="lib-cta">'+action+'</div>'+
  (info.plateCount>1&&!item.trashed?'<small>Einfügen nutzt die gewählte Platte. Die Kopie enthält alle '+info.plateCount+' Platten.</small>':'')+
  (old&&!item.trashed?'<div class="lib-restore">'+notice('Du siehst einen früheren Stand. Beim Wiederherstellen bleibt jede Version erhalten.','history')+
   button('restore','Als neueste Version übernehmen','rotate-ccw')+'</div>':'')+
  '<dl class="lib-details">'+row('Inhalt',partCount(p.parts)+(p.models>p.parts?' + '+count(p.models-p.parts,'Hilfskörper','Hilfskörper'):''))+
   (p.events?row('Aktionen',count(p.events,'Schichtaktion','Schichtaktionen')):'')+
   row('Profil',printerName(info.printer))+(info.nozzle?row('Düse',fmt(info.nozzle,2)+' mm'):'')+
   (p.process?row('Prozess',shortProcess(p.process)):'')+row('Größe',size(v.bytes))+'</dl>'+
  '<div class="lib-tools">'+toolList(p.tools?p:info,p.slots).map(t=>'<span>'+swatch(t)+h(t.type||shortMat(t.material))+'</span>').join('')+'</div>'+
  (item.tags.length?'<div class="lib-tags">'+item.tags.map(t=>'<button type="button" data-lib="tag" data-tag="'+h(t)+'">'+h(t)+'</button>').join('')+'</div>':'')+
  (item.notes?'<p class="lib-notes">'+h(item.notes)+'</p>':'')+
  (item.trashed?notice('Im Papierkorb seit '+date(item.trashed)+'. Weitere Stände und Notizen bleiben bis zum endgültigen Löschen erhalten.','trash-2'):
  '<div class="lib-details-actions">'+
   button('version','Neue Version aufnehmen','archive','ghost',canSave?'':'disabled')+
   (item.count>1?button('prune','Alte Versionen entfernen','history','ghost'):'')+
   button('trash','In den Papierkorb','trash-2','ghost red')+'</div>')
}
const emptyBox=(icon,title,description,actions='')=>'<section class="lib-empty"><span>'+ic(icon,32)+'</span><h3>'+h(title)+'</h3><p>'+h(description)+'</p><div>'+actions+'</div></section>'

// URLs only live as long as this dialog. The first page is rendered at once,
// subsequent pages and previews only while approaching the viewport.
function previews(d,grid,items){
 const cache=new Map(),pending=new Map()
 async function show(node,item,version=item.latest,plate=version.summary.cover,direction=0){
  const key=[item.id,version.id,plate,direction].join('/')
  node.dataset.key=key
  if(!version.summary.plates?.[plate]?.parts&&version.summary.plates){
   node.textContent='Platte leer'
   return
  }
  if(!cache.has(key)&&!pending.has(key)){
   const task=request('preview',{id:item.id,version:version.id,plate,direction})
   pending.set(key,task)
   task.then(bytes=>{
    if(!d.open||!bytes)return
    if(cache.size>=80){
     const key=cache.keys().next().value
     URL.revokeObjectURL(cache.get(key));cache.delete(key)
    }
    cache.set(key,picture(bytes))
   },()=>{}).finally(()=>pending.delete(key))
  }
  try{
   if(pending.has(key))await pending.get(key)
   if(!d.open||!node.isConnected||node.dataset.key!==key)return
   if(!cache.has(key)){node.textContent='Keine Vorschau';return}
   const img=new Image()
   img.alt='Vorschau von '+item.title;img.src=cache.get(key)
   node.replaceChildren(img)
  }catch{if(node.dataset.key===key)node.textContent='Vorschau fehlt'}
 }
 const cards=new IntersectionObserver(entries=>{
  for(const entry of entries){
   if(!entry.isIntersecting)continue
   const target=entry.target
   cards.unobserve(target)
   const item=items().find(row=>row.id===target.dataset.id)
   if(item&&target.isConnected)show(target,item)
  }
 },{root:grid,rootMargin:'220px'})
 return {
  show,observe:node=>cards.observe(node),reset:()=>cards.disconnect(),
  close:()=>{cards.disconnect();for(const url of cache.values())URL.revokeObjectURL(url);cache.clear()}
 }
}

export async function openLibrary(scope){
 if(S.working)throw Error('Eine andere Berechnung läuft.')
 if($('dialog.library-dialog[open],dialog.library-form[open]'))return
 let data=await request('list')
 if($('dialog.library-dialog[open],dialog.library-form[open]'))return
 if(scope)return captureDialog(data.items,scope)
 let shelf='all',tag='',rows=[],current=null,revision=null,plate=0,direction=0,selected='',query='',sort='recent'
 let rendered=0,detailToken=0,processing=false
 const canSave=canCapture()
 const save=button('capture','Aufnehmen','plus','primary',canSave?'':'disabled title="Zuerst ein Bauteil öffnen"')
 const head='<div class="lib-toolbar"><label>'+ic('search',17)+
  '<input type="search" name="lib-search" autocomplete="off" placeholder="Namen, Notizen, Material oder Schlagwörter suchen" aria-label="Bibliothek durchsuchen" autofocus></label>'+
  '<select name="lib-sort" aria-label="Einträge sortieren">'+opt('recent','Zuletzt geändert','recent')+opt('name','Name A–Z')+opt('size','Größe')+opt('parts','Anzahl der Teile')+'</select>'+save+'</div>'
 const body=head+'<div class="library-layout"><nav class="library-side" aria-label="Bibliothek filtern"></nav>'+
  '<section class="library-list"><div class="lib-count" aria-live="polite"></div><section class="library-grid" aria-label="Einträge"></section></section>'+
  '<aside class="library-inspector" aria-label="Eintragsdetails"></aside></div>'
 const foot=button('import','Sammlung laden','folder-input','ghost')+button('export','Sammlung sichern','download','ghost')+
  '<span class="grow"></span>'+button('storage','Speicher','hard-drive','ghost')+btn('dismiss','Schließen','','outline')
 const d=modal({title:'Bibliothek',subtitle:'Deine Projekte und Bauteile · lokal auf diesem Rechner',icon:'library',width:1220,cls:'library-dialog',body,foot,
  onClose:()=>{images.close();next.disconnect()}})
 const grid=$('.library-grid',d),sidebar=$('.library-side',d),panel=$('.library-inspector',d),search=$('[name=lib-search]',d)
 const images=previews(d,grid,()=>rows)
 const next=new IntersectionObserver(entries=>{
  if(entries.some(e=>e.isIntersecting&&e.target.isConnected)&&rendered<rows.length)page()
 },{root:grid,rootMargin:'180px'})
 function page(){
  next.disconnect()
  $('[data-lib=more]',grid)?.remove()
  const batch=rows.slice(rendered,rendered+48)
  rendered+=batch.length
  const holder=document.createElement('template')
  holder.innerHTML=batch.map(card).join('')+(rendered<rows.length?button('more','Mehr anzeigen','chevron-down','ghost'):'')
  $$('.lib-thumb',holder.content).forEach(images.observe)
  grid.append(holder.content)
  if(rendered<rows.length)next.observe($('[data-lib=more]',grid))
  highlight()
 }
 function highlight(){
  for(const node of $$('.lib-pick',grid))node.setAttribute('aria-pressed',String(node.dataset.id===selected))
 }
 function filters(){
  const scope=data.items.filter(i=>onShelf(i,shelf))
  const tags=new Map()
  for(const item of scope)for(const t of item.tags){
   const key=fold(t),entry=tags.get(key)||{label:t,n:0}
   entry.n++;tags.set(key,entry)
  }
  if(tag&&!tags.has(fold(tag)))tag=''
  const tagList=[...tags.values()].sort((a,b)=>b.n-a.n||a.label.localeCompare(b.label,'de'))
  const pick=(action,value,label,icon,n,active,attr)=>'<button type="button" class="lib-filter" data-lib="'+action+'" data-'+attr+'="'+h(value)+'" aria-pressed="'+active+'">'+ic(icon,16)+
   '<span title="'+h(label)+'">'+h(label)+'</span><small>'+n+'</small></button>'
  sidebar.innerHTML='<div class="lib-small-title">Ansichten</div>'+shelves.map(([id,label,icon])=>pick('shelf',id,label,icon,data.items.filter(i=>onShelf(i,id)).length,shelf===id,'shelf')).join('')+
   (tagList.length?'<div class="lib-small-title">Schlagwörter</div>'+tagList.map(t=>pick('tag',t.label,t.label,'hash',t.n,fold(tag)===fold(t.label),'tag')).join(''):'')
  $('[data-lib=storage]',d).innerHTML=ic('hard-drive',16)+size(data.usage.bytes.total)+' · Speicher'
  $('[data-lib=export]',d).disabled=!data.usage.items
 }
 function showDetail(){
  const oldScroll=panel.scrollTop
  panel.innerHTML=inspectorBody(current,revision,plate,canSave)
  panel.scrollTop=oldScroll
  refreshPreview()
 }
 function refreshPreview(){
  const preview=$('.lib-detail-img',panel)
  if(preview)images.show(preview,current,revision,plate,direction)
 }
 async function select(id){
  const seq=++detailToken
  selected=id;highlight()
  current=null;revision=null;direction=0
  panel.scrollTop=0
  if(!id){
   panel.innerHTML=emptyBox('book-open','So geht’s','Wähle einen Eintrag, um einzelne Platten einzufügen oder eine ganze Projektkopie zu öffnen.')
   return
  }
  panel.innerHTML='<div class="lib-loading">Details laden …</div>'
  try{
   const entry=await request('entry',{id})
   if(!d.open||seq!==detailToken)return
   current=entry;revision=current.versions[0];plate=revision.summary.cover
   showDetail()
  }catch(e){if(seq===detailToken)panel.innerHTML=notice(h(err(e)),'triangle-alert','warn')}
 }
 function render(prefer=selected,keepPosition=false){
  const oldScroll=grid.scrollTop
  filters()
  rows=data.items.filter(item=>onShelf(item,shelf)&&matchesEntry(item,query,tag)).sort(sorters[sort])
  const shelfName=shelves.find(row=>row[0]===shelf)[1]
  $('.lib-count',d).innerHTML='<b>'+h(shelfName)+'</b>'+
   (tag?button('clear-tag',tag,'x','ghost'):'')+'<span class="grow"></span>'+plural(rows.length)
  rendered=0;images.reset();next.disconnect()
  grid.replaceChildren()
  if(rows.length){
   const index=rows.findIndex(i=>i.id===prefer)
   const wanted=index<0?rows[0].id:prefer
   page()
   while(rendered<=index)page()
   void select(wanted)
   if(keepPosition)grid.scrollTop=oldScroll
   else if(index>0)$('[data-card="'+wanted+'"]',grid)?.scrollIntoView({block:'nearest'})
   else grid.scrollTop=0
   return
  }
  void select('')
  grid.innerHTML=tag||query?
   emptyBox('search','Keine Treffer','Versuche einen anderen Suchbegriff oder setze die Filter zurück.',button('clear','Filter löschen','x')):
   shelf==='trash'?emptyBox('trash-2','Papierkorb ist leer','Hier kannst du entfernte Einträge zurückholen oder endgültig löschen.'):
   shelf==='profile'?emptyBox('printer','Kein passendes Profil','Die Bibliothek hat noch keinen Eintrag für das aktuelle Druckerprofil. Einträge anderer Drucker kannst du beim Einfügen anpassen.',button('clear','Alle Einträge','library')):
   shelf==='star'?emptyBox('star','Noch keine Favoriten','Markiere besonders wichtige Einträge mit dem Stern.',button('clear','Alle Einträge','library')):
   emptyBox('library','Platz für deine Modelle','Hier erscheint nur, was du selbst aufnimmst. Speichere eine Auswahl, eine Druckplatte oder ein komplettes Projekt.',
    (canSave?save:btn('dismiss','Zum Arbeitsbereich','box'))+button('import','Sammlung laden','folder-input'))
 }
 function clear(){
  shelf='all';tag='';query='';search.value=''
 }
 async function reload(id=selected,reset=false){
  data=await request('list')
  if(!d.open)return
  if(reset)clear()
  render(id,!reset)
 }
 async function activate(node){
  const action=node.dataset.lib
  if(action==='select')return select(node.dataset.id)
  if(action==='shelf'){shelf=node.dataset.shelf;tag='';return render('')}
  if(action==='tag'){tag=fold(tag)===fold(node.dataset.tag)?'':node.dataset.tag;return render()}
  if(action==='clear-tag'){tag='';return render()}
  if(action==='clear'){clear();return render('')}
  if(action==='more')return page()
  if(action==='star'){
   const item=rows.find(i=>i.id===node.dataset.id)
   if(item)await request('edit',{id:item.id,expected:item.serial,changes:{star:!item.star}})
   return reload()
  }
  if(action==='storage'){if(await storageDialog(data))await reload();return}
  if(action==='import'){const added=await importCollection();if(added)await reload(added.ids[0],true);return}
  if(action==='export')return exportCollection(data.items,rows,current)
  if(action==='capture'||action==='version'){
   const saved=await captureDialog(data.items,'auto',action==='version'?current:null)
   if(saved)await reload(saved.id,true)
   return
  }
  if(!current)return
  const item=current,id=item.id,expected=item.serial,v=revision,index=plate
  switch(action){
   case 'rotate-right':case 'rotate-left':
    direction=(direction+(action==='rotate-left'?3:1))%4;refreshPreview();break
   case 'edit':if(await editEntry(item))await reload(id);break
   case 'trash':case 'recover':
    await request(action,{id,expected})
    toast(action==='trash'?'In den Papierkorb verschoben':'Zurück in der Bibliothek')
    await reload(id,action==='recover');break
   case 'purge':if(await purge(data,[item]))await reload();break
   case 'prune':if(await pruneVersions(item,v.id))await reload(id);break
   case 'restore':
    await request('restore',{id,expected,version:v.id})
    toast('Version '+v.number+' als neuesten Stand übernommen')
    await reload(id);break
   case 'insert':case 'open':{
    const {openArchive,insertFromLibrary}=await import('./library-insert.mjs')
    const done=action==='open'?await openArchive(item,v):await insertFromLibrary(item,v,index)
    if(done&&d.open)d.close()
    break
   }
  }
 }
 d.addEventListener('click',async e=>{
  const node=e.target.closest('[data-lib]')
  if(!node||!d.contains(node)||processing)return
  processing=true
  try{await activate(node)}
  catch(e){fail(e)}
  finally{processing=false}
 })
 d.addEventListener('change',e=>{
  if(e.target.name==='lib-sort'){sort=e.target.value;render('');return}
  if(!current)return
  if(e.target.name==='lib-version'){
   revision=current.versions.find(v=>v.id===e.target.value)
   plate=revision.summary.cover;direction=0;showDetail()
  }
  if(e.target.name==='lib-plate'){plate=Number(e.target.value);direction=0;showDetail()}
 })
 search.oninput=()=>{query=search.value;render('')}
 render()
 return d
}
