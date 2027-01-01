import {S,api,$,$$,h,ic,opt,tag,hint,modal,fmt,time,grams,chip,empty,err,call,toast,date,run} from './base.mjs'
import {task} from './tasks.mjs'
import {inspectFile,filePlan,relatedJobs} from '../core/file-plan.mjs'
import {jobStates} from '../core/ledger.mjs'

const pageSize=24
const sizes=b=>b>1e9?fmt(b/1e9,2)+' GB':b>=1e6?fmt(b/1e6,2)+' MB':b>=1e3?fmt(b/1e3,1)+' kB':b>0?b+' B':'–'
const length=n=>n>0?fmt(n/1000,n<1000?3:2)+' m':'–'
const duration=n=>!n?'–':n>=3600?time(n):n>=60?Math.floor(n/60)+' min '+Math.round(n%60)+' s':fmt(n,0)+' s'
const filename=s=>s.replace(/\.gcode\.3mf$|\.(?:3mf|gcode|gco|g)$/i,'')
const normalized=s=>s.toLocaleLowerCase('de-DE').normalize('NFD').replace(/\p{M}/gu,'').replace(/[_-]/g,' ')
const textCode=f=>/\.(gcode|gco|g)$/i.test(f.name)
const pack=f=>/\.3mf$/i.test(f.name)
const row=(name,x)=>'<div class="line"><small>'+h(name)+'</small><b>'+h(x)+'</b></div>'
const distinct=f=>[...new Set(f.channels.map(x=>x.type).filter(Boolean))]
const element=(label,icon,action,cls='',disabled=false,tip='')=>'<button type="button" class="btn '+cls+'" data-dev-file="'+h(action)+'"'+(disabled?' disabled':'')+(tip?' aria-label="'+h(tip)+'" data-tip="'+h(tip)+'"':'')+'>'+ic(icon,16)+h(label)+'</button>'
const placeholders=f=>ic(f.folder?'folder':pack(f)?'package':'file-code-2',36)
const materialTag=f=>{
 const shown=f.channels.filter(x=>x.color).slice(0,8)
 return '<span class="df-hues">'+shown.map(x=>chip(x.color)).join('')+'</span>'
}
function listing(f,selected){
 const sub=f.folder?f.free?sizes(f.free)+' frei':'Ordner':(time(f.seconds)!=='–'?time(f.seconds)+' · ':'')+sizes(f.bytes)
 return '<button type="button" role="option" aria-selected="'+(f.id===selected)+'" data-item="'+h(f.id)+'" class="df-item">'+
 '<div class="df-pic" data-thumb="'+h(f.id)+'">'+placeholders(f)+'</div>'+materialTag(f)+'<div class="df-txt"><strong data-tip="'+h(f.name)+'">'+h(filename(f.name))+'</strong>'+
 '<div class="line"><small>'+h(sub)+'</small></div></div></button>'
}
function liveComparison(f,device){
 const p=filePlan(f,device,S.inventory,S.config.rates?.reserve)
 if(!p.rows.length)return ''
 if(device.type!=='creality'||!p.fresh||!p.rows[0].target){
  return '<section><h3>In der Datei</h3>'+p.rows.map(({source:s})=>'<div class="line">'+(s.color?chip(s.color,s.slot):tag('Nr. '+s.slot))+'<span class="grow">'+h(s.type||'Material unbekannt')+'</span>'+(s.old?'<small>Früher Platz '+s.old+'</small>':'')+'<b>'+length(s.mm)+'</b></div>').join('')+(device.type==='creality'?'<p class="small">Keine aktuellen CFS-Farben für einen Vergleich.</p>':'')+'</section>'
 }
 return '<section class="df-match"><div class="line"><h3>CFS-Abgleich</h3>'+tag(p.matching?'Farben ähnlich':'Bitte prüfen',p.matching?'good':'warn')+'</div>'+
 '<div class="df-legend"><small>Datei</small><small>Früher</small><small>Vorschlag heute</small></div>'+
 p.rows.map(({source:s,previousFits,target:t,reason,stock,fits,low,needed,quantity})=>'<div class="df-match-row"><div class="df-legend">'+
 '<div class="row gap4">'+(s.color?chip(s.color,s.slot):tag(s.slot))+'<b class="clip">'+h(s.type||'–')+'</b></div>'+
 '<span class="'+(s.old&&!previousFits?'df-warn':'')+'">'+(s.old?'Platz '+s.old:'Unbekannt')+'</span><div class="row gap4">'+(t.color?chip(t.color,t.slot):tag(t.slot))+'<b class="clip">'+h(t.type||'–')+'</b></div></div>'+
 '<div class="line"><span class="df-reason '+(fits?'df-ok':'df-warn')+'">'+ic(fits?'check':'triangle-alert',13)+h(reason)+'</span><small>'+(quantity?'ca. '+grams(quantity):s.mm?length(s.mm):'')+'</small></div>'+
 (stock?'<div class="df-rest'+(low?' df-warn':'')+'"><div class="line"><b class="clip">'+h(stock.name)+'</b><span>'+grams(stock.remaining)+' übrig</span></div>'+
 (needed?'<small>Bedarf inkl. Reserve '+grams(needed)+(low?' · '+grams(needed-stock.remaining)+' fehlen':'')+'</small>':'')+'</div>':'')+'</div>').join('')+
 '<p class="small">Vergleich der gemeldeten Farbtöne. Früher zeigt die gespeicherte Zuordnung. Der Vorschlag ändert weder die Datei noch die Belegung.</p></section>'
}
function details(f,d,loading,error){
 const jobs=relatedJobs(f,d.id,S.inventory)
 const badge=pack(f)?'3MF':textCode(f)?'G-Code':'Druckdatei'
 return '<div class="df-big" data-thumb="'+h(f.id)+'">'+placeholders(f)+'</div><div class="df-core"><div class="line">'+tag(badge)+'<small>'+(f.at?date(f.at,true)+' · ':'')+sizes(f.bytes)+'</small></div>'+
 '<h2>'+h(f.name)+'</h2>'+(f.area?'<p class="df-area">'+h(f.area)+'</p>':'')+
 '<section class="df-nums">'+row('Druckzeit',duration(f.seconds))+row('Filament',length(f.mm)+(f.grams>0?' · '+(f.estimate?'≈ ':'')+grams(f.grams):''))+
 (f.channels.length?row('Material',distinct(f).join(' / ')||'–'):'')+
 (f.layer||f.layers?row(f.layers?'Schichten':'Schichthöhe',(f.layers?fmt(f.layers,0)+(f.layer?' · ':''):'')+(f.layer?fmt(f.layer,3)+' mm':'')):'')+
 (f.heat||f.bed?row('Düse / Bett',(f.heat?fmt(f.heat,0)+' °C':'–')+' / '+(f.bed?fmt(f.bed,0)+' °C':'–')):'')+
 (f.read?row('Werkzeugwechsel',fmt(f.changes||0,0)):'')+'</section>'+
 (loading?'<p class="small row">'+ic('loader-circle',15,'spin')+' Details laden …</p>':'')+
 (error?hint(error,'info'):'')+
 '<div class="df-live">'+liveComparison(f,d)+'</div>'+
 (jobs.length?'<section><h3>Gleicher Name im Verlauf</h3>'+jobs.slice(0,6).map(j=>'<button type="button" data-job="'+h(j.id)+'" class="line df-job"><span>'+h(date(j.start,true))+'</span><span>'+h(jobStates[j.state]||'Offen')+'</span>'+ic('arrow-up-right',14)+'</button>').join('')+'</section>':'')+
 '<p class="small">'+(f.read?'Aus dem G-Code ergänzt. Werte können vom Drucker abweichen.':f.tooLarge?'Größer als 150 MiB. Es sind nur Dateiangaben verfügbar.':['duet','dsf'].includes(d.type)?'Duet zeigt die Dateiliste im Ordner 0:/gcodes. Zum Öffnen die lokale Datei verwenden.':!f.canOpen?'Für dieses Format ist keine direkte Vorschau verfügbar.':'Zeit und Bedarf sind Schätzungen. Angaben zum Speicher stammen vom Gerät.')+'</p></div>'
}
export function deviceShelf(id){
 const dev=S.devices.find(x=>x.id===id)||S.currentDevice
 if(!dev){call('navigate','devices');toast('Zuerst einen lokalen Drucker verbinden.');return}
 if(dev.type==='storage'||dev.type==='elegoo'){toast(dev.type==='storage'?'Die Kopierbelege findest du unter Drucker.':'Dateien am Centauri Carbon aufrufen.');return}
 let timeRead=''
 let list=[],byId=new Map(),tree=[],selected='',page=0,stopped=false,pending=false,loadError='',busy='',loaded=false,truncated=false
 let watch,views=[],active=0,observer,past='',cached=null
 const images=new Map(),failed=new Set(),inflight=new Set(),results=new Map()
 const available=()=>S.devices.find(x=>x.id===dev.id)||{...dev,status:{online:false}}
 const fetchItem=(op,token)=>api.deviceFiles({id:dev.id,op,token})
 const select=(key,label,values)=>'<select aria-label="'+h(label)+'" name="'+h(key)+'">'+values.map(x=>opt(...x)).join('')+'</select>'
 const listOnly=['duet','dsf'].includes(dev.type)
 const toolbar='<div class="df-toolbar"><label class="df-search">'+ic('search',16)+'<input type="search" name="query" placeholder="'+(listOnly?'Dateinamen suchen':'Datei, Ordner oder Material suchen')+'" aria-label="Druckdateien durchsuchen" autofocus></label>'+
 select('filter','Dateien filtern',listOnly?[['all','Alle Dateien'],['linked','Mit Verlauf']]:[['all','Alle Dateien'],['multi','Mehrfarbig'],['single','Einfarbig'],['linked','Mit Verlauf'],['match','Ähnliche CFS-Farben'],['3mf','3MF-Dateien'],['code','G-Code']])+
 select('sort','Dateien sortieren',[['time','Neueste zuerst'],['name','Name A–Z'],['size','Größte zuerst'],...listOnly?[]:[['short','Kürzeste Druckzeit'],['long','Längste Druckzeit'],['mm','Höchster Bedarf']]])+
 element('','refresh-cw','refresh','',false,'Neu vom Drucker laden')+'</div>'
 const body='<div class="df-grid"><div class="df-left">'+toolbar+'<div class="df-summary"></div><div class="df-list" role="listbox" aria-label="Dateien auf dem Drucker"></div><div class="df-bottom"></div></div>'+
 '<aside class="df-side"><div class="df-detail"></div><div class="df-actions"></div></aside></div>'
 const dialog=modal({title:'Druckerspeicher',subtitle:dev.name+(listOnly?' · 0:/gcodes · Dateiliste':' · Nur lesen'),width:1140,icon:'hard-drive',body,cls:'shelf-dialog',onClose:()=>{
  stopped=true;clearInterval(watch);observer?.disconnect();images.clear();views=[];cached=null
 }})
 const root=$('.df-list',dialog),side=$('.df-detail',dialog),actions=$('.df-actions',dialog),bar=$('.df-summary',dialog),bottom=$('.df-bottom',dialog)
 const q=$('[name=query]',dialog),filter=$('[name=filter]',dialog),sort=$('[name=sort]',dialog)
 function pushImage(token,src){
  for(const el of $$('[data-thumb="'+token+'"]',dialog)){
   if(el.firstChild?.tagName==='IMG')continue
   const img=new Image()
   img.alt='';img.src=src
   img.onerror=()=>el.replaceChildren()
   el.replaceChildren(img)
  }
 }
 function renderImages(){
  if(stopped)return
  observer?.disconnect()
  views=[]
  observer=new IntersectionObserver(events=>{
   for(const e of events)if(e.isIntersecting){
    const t=e.target.dataset.thumb
    if(!views.includes(t))views.push(t)
    observer.unobserve(e.target)
   }
   pump()
  },{rootMargin:'60px'})
  for(const el of $$('[data-thumb]',dialog)){
   const t=el.dataset.thumb
   if(images.has(t))pushImage(t,images.get(t))
   else if(byId.get(t)?.image&&!failed.has(t)){
    if(t===selected)views.unshift(t)
    else observer.observe(el)
   }
  }
  pump()
 }
 function pump(){
  while(!stopped&&views.length&&active<2){
   const t=views.shift()
   if(!byId.has(t)||images.has(t)||inflight.has(t)||failed.has(t))continue
   active++;inflight.add(t)
   fetchItem('image',t).then(src=>{
    if(stopped||!byId.has(t))return
    if(images.size>40)images.delete(images.keys().next().value)
    images.set(t,src);pushImage(t,src)
   }).catch(()=>failed.add(t)).finally(()=>{active--;inflight.delete(t);pump()})
  }
 }

 function paintActions(f){
  actions.hidden=!f
  const can=f?.canOpen
  actions.innerHTML=!f?'':busy?'<div class="row">'+ic('loader-circle',16,'spin')+h(busy)+'</div>':
    (can&&!f.read&&textCode(f)?element('Bedarf je Farbe lesen','chart-no-axes-combined','read','full',false,'G-Code laden und die Mengen je Filament prüfen'):'')+
    (can?element(pack(f)?'3MF öffnen …':'Schichten ansehen',pack(f)?'package-open':'layers-3','open','primary full'):'')+
    (!can?element('Schließen','x','dismiss','full'):'')
 }
 function emptyRight(){
  side.innerHTML=empty('file-search','Keine Auswahl','Wähle eine Druckdatei aus.')
  paintActions(null)
 }
 function detail(f,preserve=false){
  if(!f){emptyRight();return}
  const top=side.scrollTop
  side.innerHTML=details(f,available(),f.detail&&!results.has(f.id),results.get(f.id))
  paintActions(f)
  side.scrollTop=preserve?top:0
 }
 async function pick(token,preserve=false){
  const f=byId.get(token)
  if(stopped||f?.folder)return
  selected=f?.id||''
  for(const el of $$('[data-item]',root))el.setAttribute('aria-selected',String(el.dataset.item===selected))
  detail(f,preserve)
  renderImages()
  if(!f?.detail||results.has(f.id))return
  results.set(f.id,'')
  try{Object.assign(f,await fetchItem('detail',f.id))}
  catch(e){results.set(f.id,err(e))}
  if(stopped||selected!==token)return
  detail(f,true)
  const tile=$('[data-item="'+f.id+'"]',root)
  if(tile){
   const label=$('.df-txt',tile)
   const template=document.createElement('template');template.innerHTML=listing(f,selected)
   label.replaceWith($('.df-txt',template.content))
   $('.df-hues',tile).replaceWith($('.df-hues',template.content))
  }
  renderImages()
 }
 function filtered(){
  const query=normalized(q.value).trim().split(/\s+/).filter(Boolean)
  const filters={
   all:()=>true, multi:f=>f.channels.length>1, single:f=>f.channels.length===1,
   match:f=>filePlan(f,available(),S.inventory,S.config.rates?.reserve).matching,
   '3mf':pack,code:textCode
  }
  const historyNames=filter.value==='linked'?new Set(S.inventory.jobs.filter(j=>j.device===dev.id).map(j=>String(j.file||'').trim().normalize('NFC').toLowerCase())):null
  const include=historyNames?f=>historyNames.has(f.name.trim().normalize('NFC').toLowerCase()):filters[filter.value]||filters.all
  const sortBy={
   name:(a,b)=>a.name.localeCompare(b.name,'de',{numeric:true}),
   time:(a,b)=>b.at-a.at,size:(a,b)=>b.bytes-a.bytes,short:(a,b)=>(a.seconds||1e16)-(b.seconds||1e16),
   long:(a,b)=>b.seconds-a.seconds,mm:(a,b)=>b.mm-a.mm
  }
  return list.filter(f=>{
   if(f.folder)return true
   if(!include(f))return false
   if(!query.length)return true
   const words=normalized([f.name,f.area,...f.channels.flatMap(x=>[x.type,x.color])].join(' '))
   return query.every(piece=>words.includes(piece))
  }).sort((a,b)=>!!b.folder-!!a.folder||sortBy[sort.value](a,b)||sortBy.name(a,b))
 }
 function draw(reset=false){
  if(stopped)return
  if(reset)page=0
  if(pending||loadError||!loaded)return
  const rows=filtered(),all=rows.filter(x=>!x.folder)
  const pages=Math.max(1,Math.ceil(rows.length/pageSize))
  page=Math.max(0,Math.min(pages-1,page))
  const visible=rows.slice(pageSize*page,pageSize*(page+1))
  const active=visible.find(f=>f.id===selected)||visible.find(f=>!f.folder)
  const amount=all.reduce((n,f)=>n+f.bytes,0)
  const count=fmt(all.length,0)+(all.length===1?' Datei':' Dateien')+(amount?' · '+sizes(amount):'')
  const colored=all.filter(x=>x.channels.length>1).length
  const back=tree.length?element('','arrow-left','up','ghost small',false,'Eine Ebene höher')+'<span class="df-path clip" title="'+h(tree.map(t=>t.name).join(' / '))+'">'+h(tree.at(-1).name)+'</span>':''
  bar.innerHTML='<div class="row">'+back+'<b>'+count+'</b>'+(colored?'<small>'+colored+' mehrfarbig</small>':'')+(truncated?tag('Auszug','warn'):'')+'</div><small>'+h(timeRead)+' Uhr</small>'
  root.innerHTML=visible.length?visible.map(f=>listing(f,active?.id)).join(''):empty('file-search','Keine Treffer',list.length?'Probiere einen anderen Filter oder Suchtext.':'Keine passenden Dateien auf diesem Gerät.',list.length?element('Filter löschen','x','clear'):'')
  root.scrollTop=0
  bottom.innerHTML='<small>'+(visible.length?(1+page*pageSize)+'–'+(pageSize*page+visible.length)+' von '+fmt(rows.length,0):'')+'</small><div class="row">'+element('','chevron-left','prev','small',page===0,'Zurück')+'<span>Seite '+(page+1)+' / '+pages+'</span>'+element('','chevron-right','next','small',page>=pages-1,'Weiter')+'</div>'
  pick(active?.id)
 }
 async function readList(token=''){
  if(stopped||pending||busy)return
  pending=true;loaded=false;loadError=''
  q.disabled=filter.disabled=sort.disabled=true
  root.innerHTML=empty('hard-drive','Druckerspeicher lesen','Dateien werden abgerufen …')
  emptyRight();bar.innerHTML='';bottom.innerHTML=''
  selected='';list=[];byId.clear();failed.clear();images.clear();results.clear();views=[];cached=null
  try{
   const result=await fetchItem('list',token)
   timeRead=new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})
   list=result.items;tree=result.tree;truncated=result.truncated
   for(const f of list)byId.set(f.id,f)
   loaded=true
  }catch(e){
   loadError=err(e)
   root.innerHTML=empty('wifi-off','Dateien nicht verfügbar',loadError,element('Erneut versuchen','refresh-cw','root'))
  }finally{pending=false;q.disabled=filter.disabled=sort.disabled=false}
  draw(true)
 }
 async function act(key){
  if(key==='dismiss'){dialog.close();return}
  if(busy||pending)return
  if(key==='root'||key==='refresh')return readList(key==='root'?'':tree.at(-1)?.id)
  if(key==='up'){q.value='';filter.value='all';return readList(tree.at(-2)?.id)}
  if(key==='clear'){q.value='';filter.value='all';draw(true);q.focus();return}
  if(key==='prev'||key==='next'){page+=key==='next'?1:-1;draw();return}
  const before=byId.get(selected)
  if(!before||!before.canOpen||!['read','open'].includes(key))return
  busy='Datei wird gelesen …';paintActions(before)
  try{
   if(cached?.id!==before.id)cached={id:before.id,file:await fetchItem('open',before.id)}
   if(stopped||!dialog.open||selected!==before.id)return
   const file=cached.file
   if(key==='open'){
    dialog.close()
    await call('fromFiles',{files:[file]})
   }else{
    busy='Bahnen auswerten …';paintActions(before)
    const result=await task('readFileStats',{code:new TextDecoder().decode(file.data)},true)
    if(stopped||!dialog.open||selected!==before.id)return
    Object.assign(before,inspectFile(before,result.stats,result.layers))
    detail(before);renderImages()
    $('.df-live',dialog)?.scrollIntoView({block:'nearest'})
   }
  }catch(e){toast(err(e),'error')}finally{busy='';if(!stopped)paintActions(byId.get(selected))}
 }
 dialog.addEventListener('click',e=>{
  const item=e.target.closest('[data-item]'),b=e.target.closest('[data-dev-file]'),job=e.target.closest('[data-job]')
  if(item&&!busy){
   const token=item.dataset.item
   if(byId.get(token)?.folder){
    q.value='';filter.value='all';readList(token)
   }else pick(token)
  }else if(b)act(b.dataset.devFile)
  else if(job)run('jobDetail',job.dataset.job)
 })
 root.onkeydown=e=>{
  const item=e.target.closest('[data-item]')
  if(!item||busy||pending||e.altKey||e.ctrlKey||e.metaKey)return
  const items=$$('[data-item]',root),i=items.indexOf(item)
  const width=items.filter(x=>x.offsetTop===items[0].offsetTop).length
  const next=({ArrowLeft:i-1,ArrowRight:i+1,ArrowDown:i+width,ArrowUp:i-width,Home:0,End:items.length-1})[e.key]
  if(next==null)return
  e.preventDefault()
  const b=items[next]
  if(!b)return
  b.focus()
  if(!byId.get(b.dataset.item)?.folder)pick(b.dataset.item)
 }
 root.ondblclick=e=>{
  const b=e.target.closest('[data-item]')
  if(b&&byId.get(b.dataset.item)?.canOpen&&b.dataset.item===selected)act('open')
 }
 q.oninput=filter.onchange=sort.onchange=()=>draw(true)
 watch=setInterval(()=>{
  if(!dialog.open||!loaded)return
  const s=available().status
  const key=JSON.stringify([s.online,s.boxSeen&&Date.now()-s.boxSeen<36000,s.slots?.map(t=>[t.key,t.loaded,t.type,t.color]),S.inventory.entries?.length])
  if(key===past)return
  past=key
  const f=byId.get(selected)
  if(filter.value==='match'&&!busy)draw()
  else if(f&&$('.df-live',side))$('.df-live',side).innerHTML=liveComparison(f,available())
 },2200)
 readList()
 return dialog
}
