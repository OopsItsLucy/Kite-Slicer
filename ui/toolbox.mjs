import {lx,isEnglish} from './language.mjs'
import {commandText} from '../core/command-english.mjs'
import {S,$,$$,use,run,call,on,ic,ib,btn,act,h,toast,modal,saveSoon,ask} from './base.mjs'
import {plates,modeLabels} from './shell.mjs'
import {displayPrinter} from './sidebar.mjs'
import {linkedDevice} from './document.mjs'
import {toolKey,makeCatalog,normalizeTools,rememberTool,filterCatalog,moveTool,keyIssue,groups,recommendations,maxRecent,maxPins} from '../core/toolkit.mjs'
const mac=/Mac/.test(navigator.platform)
let catalog,directory,defaultKeys
const toolTitle=entry=>isEnglish()?(entry.cmd.id==='trial'?lx(entry.title):commandText(entry.cmd).title||lx(entry.title)):entry.title
function state(){
 return normalizeTools(S.config?.toolbox,directory.keys(),defaultKeys)
}
function update(config,refresh=true){
 S.config.toolbox=normalizeTools(config,directory.keys(),defaultKeys)
 if(refresh&&S.view==='prepare')plates()
 saveSoon()
}
const label=k=>call('bindingText',k)
function recentTool(cmd){
 const id=toolKey(cmd)
 if(!directory.has(id))return
 const current=state()
 if(current.recent[0]!==id)update(rememberTool(current,id),false)
}
function toolKeys(){
 const keys=Object.entries(state().bindings)
 if(!keys.length)return ''
 return ('<section><h3>'+lx('Eigene Kürzel')+'</h3>')+keys.map(([id,key])=>'<div class="line"><span>'+h(toolTitle(directory.get(id)))+'</span><span class="row gap4">'+call('bindingText',key,true)+'</span></div>').join('')+'</section>'
}
function reason(x){
 const r=x.cmd,devices=S.devices
 if(S.working)return lx('Laufende Berechnung abschließen')
 if(r.section==='Vorschau'&&S.view!=='preview')return lx('Zuerst die Vorschau öffnen')
 if(r.id==='layerActions'&&S.preview?.external)return lx('Ein eigenes Modell slicen')
 if(r.id==='syncColors'){
  const d=linkedDevice()
  if(!d?.status?.online||!(d.status.cfs||d.status.canvas)||!d.status.slots?.some(t=>t.loaded))return lx('Einen belegten CFS- oder CANVAS-Platz verbinden')
 }
 if(['channels','flushDialog','towerDialog','reassign'].includes(r.id)&&S.meta.cap<2)return lx('Ein Profil mit mehreren Plätzen wählen')
 if(['flushDialog','towerDialog','reassign'].includes(r.id)&&S.tools.length<2)return lx('Zuerst ein zweites Filament anlegen')
 if(['addNetwork','addStation'].includes(r.id)&&devices.length>=24)return lx('Alle 24 Verbindungen belegt')
 if(['openDesk','cameraPin','deviceShelf'].includes(r.id)&&!S.currentDevice)return lx('Zuerst einen Drucker einrichten')
 if(r.id==='deviceShelf'&&['storage','elegoo'].includes(S.currentDevice?.type))return lx('Anderen Drucker mit Dateiliste wählen')
 if(r.id==='cameraPin'&&!S.currentDevice?.cameraPath)return lx('Zuerst eine Kamera einrichten')
 if(['storageRound','stocktake'].includes(r.id)&&!S.inventory?.spools?.some(x=>!x.archived))return lx('Zuerst eine Spule erfassen')
 if(['braces','ears','lattice','bores','ledges'].includes(r.id)&&!r.value&&!S.models.length)return lx('Ein Modell öffnen oder eine Probe wählen')
 if(['preflight','studyOverhang','optimizeMaterial'].includes(r.id)&&!S.models.length)return lx('Zuerst ein Modell einfügen')
 if(call('canCommand',r))return ''
 if(['printMedia','export'].includes(r.id))return lx('Zuerst eine Platte slicen')
 if(r.id==='boolean')return lx('Mindestens zwei Modelle auswählen')
 if(['bores','lattice'].includes(r.id))return lx('Genau ein Modell auswählen')
 if(['nest','export3MFOptions','librarySave'].includes(r.id)||!S.models.length)return lx('Zuerst ein Modell einfügen')
 return lx('Zuerst ein passendes Teil auswählen')
}
function fire(id,d){
 const entry=directory.get(id)
 if(!entry)return
 const blocked=reason(entry)
 if(blocked){toast(blocked,'info');return}
 if(d?.open)d.close()
 return run('performCommand',entry.cmd)
}
function quickTools(){
 const c=state()
 if(!c.show||!c.pins.length)return ''
 return ('<div class="quick-tools" role="group" aria-label="'+lx('Meine Werkzeuge')+'">')+c.pins.slice(0,6).map(id=>{
  const x=directory.get(id),key=c.bindings[id]||x.cmd.key,why=reason(x)
  return '<button type="button" class="ib'+(why?' waiting':'')+'"'+act('quickTool',id,toolTitle(x)+(key?' · '+label(key):'')+(why?' · '+why:''))+'>'+ic(x.cmd.icon,17)+'</button>'
 }).join('')+ib('toolbox','ellipsis',lx('Werkzeuge auswählen und sortieren'),'pins')+'</div>'
}
// Isometric illustrations for the three guided geometry samples.
function sketch(id){
 const polygon=(points,fill='none',op=1)=>'<polygon points="'+points+'" fill="'+fill+'" fill-opacity="'+op+'"/>'
 const line=(d,style='')=>'<path d="'+d+'" '+style+'/>'
 const C='currentColor',base='var(--panel)'
 let art=''
 if(id==='bores/roof'){
  art=polygon('20,26 53,12 88,28 55,42',C,.33)+polygon('55,42 88,28 88,59 55,74',C,.08)+polygon('20,26 55,42 55,74 20,58',C,.17)+
  line('M27 48L37 39L47 56Q48 68 37 63Q27 58 27 48Z','fill="'+base+'"')+line('M28 52L38 48L43 50M38 48L37 39M59 68L84 57','opacity=".6"')
 }else if(id==='ears/sample'){
  art=[[19,43],[46,27],[88,46],[52,64],[53,46]].map(([x,y])=>'<ellipse cx="'+x+'" cy="'+y+'" rx="13" ry="6.6" fill="currentColor" fill-opacity=".26"/><ellipse cx="'+x+'" cy="'+y+'" rx="10" ry="5"/>').join('')+
  polygon('19,36 46,20 88,40 71,48 53,40 43,46 63,55 52,61',base)+polygon('19,36 46,20 88,40 71,48 53,40 43,46 63,55 52,61',C,.35)+polygon('19,36 52,61 63,55 63,61 52,67 19,42',C,.13)+line('M52 61V67M71 48V54L88 46V40M71 54L53 46V40')
 }else{
  art=polygon('11,41 63,17 92,31 39,55',C,.43)+polygon('39,55 92,31 92,54 82,59 82,42 50,57 50,73 39,78',C,.26)+polygon('11,41 39,55 39,78 11,64',C,.12)+
  line('M50 72L41 68M82 58L70 53M82 42L82 57M44 59L44 73M58 54V70M65 51V67M72 48V64M51 74L78 62','stroke-width="2.6"')+line('M58 59L73 52M58 65L73 58','stroke-dasharray="2 2"')
 }
 return '<svg class="tk-sketch" width="104" height="85" viewBox="0 0 106 88" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round">'+line('M3 62L69 32M16 73L84 41M35 81L101 51M63 81L6 53M80 71L25 44M99 62L45 35','opacity=".15"')+art+'</svg>'
}
function localButton(action,id,icon,text,attr=''){
 return '<button type="button" data-'+action+'="'+h(id)+'" aria-label="'+h(text)+'" data-tip="'+h(text)+'" '+attr+'>'+ic(icon,15)+'</button>'
}
function keyEditor(entry,refresh){
 const id=entry.id
 let current=state().bindings[id]||''
 const info=mac?lx('Drücke ⌘ mit einer Ziffer oder ⌘ und ⇧ mit einem Buchstaben.'):lx('Drücke Strg mit einer Ziffer oder Strg und Umschalt mit einem Buchstaben.')
 const d=modal({title:lx('Tastenkürzel'),subtitle:toolTitle(entry),icon:'keyboard',cls:'tk-keys',width:445,
 body:'<p class="copy">'+info+'</p><button class="tk-capture" type="button" autofocus></button><div class="tk-key-hint" role="status"></div>'+
 (entry.cmd.key?('<div class="line"><small>'+lx('Standard bleibt aktiv')+'</small><kbd>')+h(label(entry.cmd.key))+'</kbd></div>':''),
 foot:('<button type="button" class="btn ghost" data-clear-key>'+lx('Lösen')+'</button><div class="grow"></div>')+btn('dismiss',lx('Abbrechen'),'','ghost')+('<button type="submit" class="btn primary">'+lx('Speichern')+'</button>'),
 submit:()=>{
  const next=state()
  if(current&&keyIssue(current,defaultKeys,next,id))return false
  if(current)next.bindings[id]=current;else delete next.bindings[id]
  update(next)
  refresh()
 }})
 const message=$('.tk-key-hint',d)
 function draw(key,changed){
  const c=state(),issue=key?lx(keyIssue(key,defaultKeys,c,id)):''
  current=key
  $('.tk-capture',d).innerHTML=key&&key.length<26?call('bindingText',key,true):lx('Kombination drücken')
  const other=key&&Object.entries(c.bindings).find(([who,k])=>who!==id&&k===key)
  message.textContent=other?lx('Schon vergeben an „')+toolTitle(directory.get(other[0]))+'“.':issue?(mac?issue.replaceAll(/Strg|Ctrl/g,'⌘').replaceAll(/Umschalt|Shift/g,'⇧'):issue):changed?(key?lx('Kombination verfügbar.'):lx('Eigenes Kürzel wird entfernt.')):''
  message.classList.toggle('warn',!!issue)
  $('[data-clear-key]',d).disabled=!key
  $('[type=submit]',d).disabled=!!issue||!changed
 }
 d.addEventListener('keydown',e=>{
  if(['Tab','Enter','Escape','Control','Shift','Alt','Meta'].includes(e.key))return
  e.preventDefault();e.stopPropagation()
  if(e.repeat)return
  const key=(e.ctrlKey||e.metaKey?'Ctrl+':'')+(e.altKey?'Alt+':'')+(e.shiftKey?'Shift+':'')+e.key.toUpperCase()
  draw(key,true)
 })
 $('[data-clear-key]',d).onclick=()=>draw('',true)
 draw(current,false)
}
function toolbox(initial='home'){
 if(S.working||$('dialog.tk-modal[open]'))return
 let category=['home','pins','all','recent','keys',...groups.map(g=>g.key)].includes(initial)?initial:'home'
 let readyOnly=false,dragging=null,first=''
 const tabs=[{key:'home',title:lx('Für dich'),icon:'sparkles'},{key:'all',title:lx('Alle Werkzeuge'),icon:'layout-grid'},{key:'pins',title:lx('Favoriten'),icon:'star'},{key:'recent',title:lx('Zuletzt benutzt'),icon:'history'},{key:'keys',title:lx('Eigene Kürzel'),icon:'keyboard'},...groups.map(g=>({...g,title:lx(g.title)}))]
 const nav=t=>'<button type="button" data-tab="'+t.key+'">'+ic(t.icon,16)+'<span>'+t.title+'</span><small></small></button>'
 const body=('<div class="tk-wrap"><aside aria-label="'+lx('Kategorien')+'">')+tabs.slice(0,5).map(nav).join('')+('<h4>'+lx('Themen')+'</h4>')+tabs.slice(5).map(nav).join('')+'</aside>'+
 '<section class="tk-main"><div class="tk-list"></div></section></div>'
 const d=modal({title:lx('Werkzeugkasten'),subtitle:displayPrinter()+' · '+modeLabels[S.mode],icon:'layout-grid',width:1160,cls:'tk-modal',body,
 foot:('<label class="tk-option"><input type="checkbox" name="toolBar">'+lx('Favoriten an der Platte zeigen')+'</label><div class="grow"></div><small role="status" class="tk-status"></small><button type="button" class="btn ghost small" data-open-workspace>')+ic('panels-top-left',16)+(lx('Arbeitsplätze')+'</button><button type="button" class="btn ghost small" data-all-keys>')+ic('keyboard',16)+(lx('Tastenkürzel')+'</button>')+btn('dismiss',lx('Fertig'),'','primary')})
 $('.dialog-head .grow',d).insertAdjacentHTML('afterend',
  '<label class="tk-search">'+ic('search',18)+('<input type="search" placeholder="'+lx('Werkzeug oder Stichwort suchen')+'" aria-label="'+lx('Alle Werkzeuge durchsuchen')+'" maxlength="120"><kbd>/</kbd></label><button type="button" class="tk-ready" aria-pressed="false" data-tip="'+lx('Nur jetzt nutzbare Werkzeuge zeigen')+'">')+ic('list-filter',16)+(lx('Jetzt nutzbar')+'</button>'))
 const q=$('.tk-search input',d),list=$('.tk-list',d),area=$('.tk-main',d),note=$('.tk-status',d),show=$('[name=toolBar]',d)
 const can=()=>new Map(catalog.map(x=>[x.id,reason(x)]))
 function byIds(ids){return ids.map(id=>directory.get(id)).filter(Boolean)}
 function listArea(rows,section='',manage=false){
  if(!rows.length)return ''
  return (section?'<div class="tk-title"><h3>'+h(section)+'</h3></div>':'')+'<div class="tk-grid">'+rows.map(x=>card(x,manage)).join('')+'</div>'
 }
 let config,reasons,seen
 function tilePin(x){
  const starred=config.pins.includes(x.id)
  return localButton('pin',x.id,'star',starred?lx('Aus Favoriten lösen'):lx('Als Favorit merken'),'class="tk-star" aria-pressed="'+starred+'"')
 }
 function card(x,manage=false){
  const blocked=reasons.get(x.id),index=config.pins.indexOf(x.id),key=config.bindings[x.id]||x.cmd.key
  const tip=(blocked?blocked+' · ':'')+toolTitle(x)+(key?' · '+label(key):'')
  const user=!!config.bindings[x.id]
  if(!first&&!blocked)first=x.id
  seen.add(x.id)
  const controls=manage?
   '<div class="tk-reorder"><span>'+ic('grip-vertical',14)+(index+1)+'</span>'+localButton('prev',x.id,'arrow-left',lx('Nach vorn'),index===0?'disabled':'')+localButton('next',x.id,'arrow-right',lx('Nach hinten'),index===config.pins.length-1?'disabled':'')+'</div>':''
  const desc=blocked&&!manage?'<small class="tk-why">'+ic('info',13)+h(blocked)+'</small>':'<small>'+h(lx(x.detail))+'</small>'
  return '<article class="tk-card tk-'+x.group.tone+(blocked?' blocked':'')+'"'+(manage?' draggable="true" data-order="'+h(x.id)+'"':'')+'>'+
   '<button type="button" data-launch="'+h(x.id)+'" aria-label="'+h(tip)+'" aria-disabled="'+!!blocked+'"><span class="tk-ico">'+ic(x.cmd.icon,19)+'</span><b>'+h(toolTitle(x))+'</b>'+desc+'</button>'+
   '<div class="tk-card-act">'+localButton('keys',x.id,'keyboard',user?(lx('Kürzel ändern ·')+' ')+label(key):lx('Kürzel zuweisen'),'class="tk-key '+(user?'has-key':'')+'"')+tilePin(x)+'</div>'+
   (key?'<kbd data-tip="'+h(label(key))+'">'+h(label(key).replace('Umschalt','⇧'))+'</kbd>':'')+controls+'</article>'
 }
 function intro(){
  const examples=byIds(recommendations.slice(0,3)).filter(x=>!readyOnly||!reasons.get(x.id))
  if(!examples.length)return ''
  const titles=[lx('Bohrung ohne Stützen'),lx('Ecken am Bett halten'),lx('Brücken abstützen')]
  return ('<div class="tk-title"><h3>'+lx('Mit einem Beispiel starten')+'</h3><span>'+lx('Eigene Modelle bleiben erhalten')+'</span></div><div class="tk-examples">')+examples.map((x,i)=>{
   seen.add(x.id)
   if(!first&&!reasons.get(x.id))first=x.id
   return '<div class="tk-sample tk-'+['accent','sky','warm'][i]+'"><button type="button" data-launch="'+x.id+'"><small>'+ic('box',13)+(lx('Probe')+' ')+(i+1)+'</small><b>'+h(titles[i])+('</b><span>'+lx('Ausprobieren')+' ')+ic('arrow-up-right',14)+'</span>'+sketch(x.id)+'</button>'+tilePin(x)+'</div>'
  }).join('')+'</div>'
 }
 function home(rows){
  const recent=byIds(config.recent).filter(x=>rows.includes(x)&&!config.pins.includes(x.id)&&!recommendations.slice(0,3).includes(x.id)).slice(0,3)
  const main=byIds(config.pins).filter(x=>rows.includes(x)).slice(0,6)
  const favorites=(main.length?('<div class="tk-title"><h3>'+lx('Deine Favoriten')+'</h3><button type="button" data-tab="pins">'+lx('Sortieren'))+ic('arrow-right',14)+'</button></div>'+listArea(main):'')
  const examples=intro()
  const activity=listArea(recent,lx('Zuletzt benutzt'))
  const more=byIds(['shape/gear','plaque/qr','photoRelief','materialBook','lattice/sample','diagnosis','stockTab/supply','hardware','newMachine']).filter(x=>!seen.has(x.id)&&rows.includes(x))
  return examples+favorites+activity+listArea(more.slice(0,6),lx('Mehr entdecken'))
 }
 function content(title,rows,manage){
  const headline='<div class="tk-title"><h3>'+h(title)+'</h3><span>'+rows.length+(rows.length===1?(' '+lx('Werkzeug')):(' '+lx('Werkzeuge')))+'</span>'+
   (category==='recent'&&!q.value&&rows.length?('<button type="button" data-clear-recent>'+lx('Verlauf leeren')+'</button>'):'')+'</div>'
  if(!rows.length){
   const search=q.value.trim()
   const [heading,text]=search?[lx('Kein Treffer'),lx('Versuche „Überhang“, „Farbe“ oder „Material“.')]:readyOnly?[lx('Hier ist gerade kein Werkzeug verfügbar.'),lx('Zeige alle Einträge, um die Voraussetzungen zu sehen.')]:category==='keys'?[lx('Kürzel selbst festlegen'),lx('Klicke auf die kleine Tastatur am Werkzeug. Vergebene Kombinationen erscheinen hier.')]:category==='pins'?[lx('Dein erster Favorit'),lx('Markiere Werkzeuge mit dem Stern. Die ersten sechs stehen direkt an der Platte zur Verfügung.')]:[lx('Noch keine Einträge'),(lx('Hier erscheinen die letzten')+' ')+maxRecent+(' '+lx('über den Werkzeugkasten oder die Befehlssuche verwendeten Werkzeuge.'))]
   return '<div class="tk-empty">'+ic(search?'search':'layout-grid',36)+'<h3>'+heading+'</h3><p>'+text+('</p><button type="button" data-tab="all" class="btn">'+lx('Alle Werkzeuge zeigen')+'</button></div>')
  }
  if(category==='all'&&!q.value.trim())return groups.map(g=>listArea(rows.filter(x=>x.group.key===g.key),lx(g.title))).join('')
  return headline+(manage?('<p class="tk-tip">'+lx('Mit der Maus ziehen oder die Pfeile nutzen. Je nach Fensterbreite siehst du bis zu sechs Favoriten neben „Platte slicen“.')+'</p>'):'')+listArea(rows,'',manage)
 }
 function render(reset=false){
  config=state();seen=new Set();first='';reasons=can()
  const rows=catalog.filter(x=>!readyOnly||!reasons.get(x.id)),search=q.value.trim()
  const pop=name=>name==='pins'?byIds(config.pins):name==='recent'?byIds(config.recent):name==='keys'?byIds(Object.keys(config.bindings)):name==='home'||name==='all'?catalog:catalog.filter(x=>x.group.key===name)
  for(const node of $$('aside [data-tab]',d)){
   const k=node.dataset.tab
   node.setAttribute('aria-current',!search&&category===k?'true':'false')
   $('small',node).textContent=k==='home'?'':pop(k).filter(x=>rows.includes(x)).length
  }
  $('button.tk-ready',d).setAttribute('aria-pressed',String(readyOnly))
  show.checked=config.show
  const filtered=search?filterCatalog(rows,search,'',config.pins):pop(category).filter(x=>rows.includes(x))
  const title=search?lx('Suchergebnisse'):tabs.find(x=>x.key===category).title
  list.innerHTML=category==='home'&&!search?home(rows):content(title,filtered,!search&&category==='pins')
  note.textContent=search?filtered.length+(' '+lx('Treffer')):config.pins.length+' '+lx('von')+' '+maxPins+(' '+lx('Favoriten'))
  if(reset)area.scrollTop=0
 }
 function categoryTo(k){
  if(!tabs.some(t=>t.key===k))return
  category=k;q.value='';if(k==='all')readyOnly=false
  render(true)
 }
 function refresh(id,what){
  render()
  if(id&&what)$$('[data-'+what+']',list).find(b=>b.dataset[what]===id&&!b.disabled)?.focus({preventScroll:true})
 }
 function move(id,newIndex,button){
  const c=state()
  update({...c,pins:moveTool(c.pins,id,newIndex)})
  refresh(id,button)
 }
 d.addEventListener('click',async e=>{
  const b=e.target.closest('button')
  if(!b||!d.open||b.disabled)return
  const {tab,pin,keys,launch,prev,next}=b.dataset
  if(tab){categoryTo(tab);return}
  if(b.matches('.tk-ready')){readyOnly=!readyOnly;render(true);return}
  if(b.hasAttribute('data-open-workspace')){d.close();run('workspaces');return}
  if(b.hasAttribute('data-all-keys')){run('keyHelp');return}
  if(b.hasAttribute('data-clear-recent')){
   if(await ask(lx('Verlauf leeren?'),lx('Die Liste der zuletzt verwendeten Werkzeuge wird geleert. Deine Druckhistorie bleibt erhalten.'),lx('Leeren'))){
    update({...state(),recent:[]},false);render()
   }
   return
  }
  if(launch){fire(launch,d);return}
  if(!directory.has(pin||keys||prev||next))return
  if(pin){
   const c=state()
   if(c.pins.includes(pin))c.pins=c.pins.filter(x=>x!==pin)
   else if(c.pins.length>=maxPins){note.textContent=(lx('Zuerst einen der')+' ')+maxPins+(' '+lx('Favoriten lösen.'));return}
   else c.pins.push(pin)
   update(c);refresh(pin,'pin')
  }else if(keys)keyEditor(directory.get(keys),()=>refresh(keys,'keys'))
  else{
   const id=prev||next
   move(id,state().pins.indexOf(id)+(prev?-1:1),prev?'prev':'next')
  }
 })
 d.addEventListener('dragstart',e=>{
  const tile=e.target.closest('[data-order]')
  if(!tile||readyOnly){e.preventDefault();return}
  dragging=tile.dataset.order
  e.dataTransfer.effectAllowed='move'
  e.dataTransfer.setData('text/plain',dragging)
  tile.classList.add('tk-drag')
 })
 const clearDrop=()=>$$('.tk-drop',d).forEach(n=>n.classList.remove('tk-drop'))
 d.addEventListener('dragover',e=>{
  if(!dragging)return
  const tile=e.target.closest('[data-order]')
  clearDrop()
  if(!tile)return
  e.preventDefault();e.dataTransfer.dropEffect='move'
  if(tile.dataset.order!==dragging)tile.classList.add('tk-drop')
 })
 d.addEventListener('drop',e=>{
  if(!dragging)return
  e.preventDefault()
  const target=e.target.closest('[data-order]')?.dataset.order
  if(target&&target!==dragging)move(dragging,state().pins.indexOf(target))
  dragging=null;clearDrop()
 })
 d.addEventListener('dragend',()=>{dragging=null;clearDrop();$('.tk-drag',d)?.classList.remove('tk-drag')})
 show.onchange=()=>{update({...state(),show:show.checked});render()}
 q.oninput=()=>render(true)
 d.addEventListener('keydown',e=>{
  if(e.isComposing)return
  const items=$$('[data-launch]:not([aria-disabled=true])',list)
  if(e.key==='/'&&e.target!==q){e.preventDefault();q.focus();q.select();return}
  if(e.key==='Escape'&&q.value){e.preventDefault();q.value='';render(true);q.focus();return}
  if(e.target===q&&e.key==='Enter'){
   e.preventDefault()
   if(first&&q.value.trim())fire(first,d)
   return
  }
  if(!['ArrowDown','ArrowUp'].includes(e.key))return
  if(e.target===q||items.includes(e.target)){
   e.preventDefault()
   const i=items.indexOf(e.target)
   if(e.key==='ArrowDown'&&i<items.length-1)items[i+1]?.focus()
   if(e.key==='ArrowUp')(i<1?q:items[i-1]).focus()
  }
 })
 d.refreshAvailability=()=>{if(d.open&& !dragging&&!$('dialog.tk-keys[open]')&&
   catalog.some(x=>reasons.get(x.id)!==reason(x)))render()}
 render()
 q.focus()
}
export function registerToolbox(){
 const commands=call('toolCommands')
 catalog=makeCatalog(commands)
 directory=new Map(catalog.map(x=>[x.id,x]))
 defaultKeys=new Set(commands.map(x=>x.key).filter(Boolean))
 use({toolbox,quickTools,recentTool,toolKeys,
  normalizedTools:data=>normalizeTools(data,directory.keys(),defaultKeys),
  quickTool:id=>fire(id),
  toolKeyText:r=>directory.has(toolKey(r))?state().bindings[toolKey(r)]:'',
  assignedTool:key=>{
   if(!key.startsWith('Ctrl+')||!S.config?.toolbox?.bindings)return
   const id=Object.entries(state().bindings).find(([,combo])=>combo===key)?.[0]
   if(!id)return
   const x=directory.get(id)
   if(reason(x)){toast(reason(x),'info');return {id:'blockedTool',section:lx('Allgemein')}}
   return x.cmd
  },
  blockedTool:()=>{}
 })
 on('printer',()=>{$('dialog.tk-modal[open]')?.refreshAvailability?.()})
}
