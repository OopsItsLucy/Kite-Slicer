import {lx,labels,localSetting,isEnglish} from './language.mjs'
import {$,$$,api,S,ic,ib,btn,act,tag,field,modal,h,fmt,clamp,clone,uid,call,run,emit,on,use,saveSoon,toast,time,grams,menu,menuItem,textPrompt,ask,chip,readable,shortMat,shortProcess,opt,opts,toggle,hint} from './base.mjs'
import {bed,linkedDevice,process,edit,changed,record,putSetup,defaultSetup,meta,tower,shownSlots,groupOf,activeProcess,copyProcess} from './document.mjs'
import {modeLabels,header,dock,footer,plates} from './shell.mjs'
import {options,groups,intents,intent,check,paired,effective,bounds,scalar,supportsScope,localName} from '../core/options.mjs'

import {printerImage} from './printer-picture.mjs'
export const plateLabel=labels({
 'Textured PEI Plate':'Strukturierte PEI-Platte','High Temp Plate':'Glatte Hochtemperaturplatte','Cool Plate':'Kühle Druckplatte','Engineering Plate':'Technische Druckplatte','Supertack Plate':'Haftstarke Platte','Textured Cool Plate':'Kühle Strukturplatte'
})
import {displayPrinter,renamePrinter} from './printer-name.mjs'
export {displayPrinter}
export {printerImage}
function headPrinter(){
 const e=bed(),d=linkedDevice(),custom=S.profiles.machines?.find(x=>x.id===S.setup.preset)
 const received=d?.status?.online
 const material=S.meta.materials.find(t=>t.name===S.tools[0].material)
 const plates=[...new Set([...(material?.beds||[]),S.setup.bed])]
 return ('<section class="panel-top printer-panel"><div class="line"><h3>'+lx('Drucker')+'</h3><div class="row gap4">')+(d?'<button class="connection '+(received?'connected':'')+'"'+act('navigate','devices')+'><i class="led '+(received?'on':'')+'"></i>'+(d.type==='storage'?lx('Datenträger'):received?'Online':'Offline')+'</button>':S.meta.v==='Anycubic'?'<button class="connection"'+act('addStation','',lx('Als Drucker ohne IP-Adresse speichern'))+'>'+ic('usb',13)+(' '+lx('Einrichten')+'</button>'):'')+ib('renamePrinter','pencil',lx('Drucker umbenennen'),'','tiny')+ib('hardware','info',lx('Profil und Probeschnitt'),'','tiny')+ib('machineEdit','sliders-horizontal',lx('Druckerprofil anpassen'),'','tiny')+'</div></div>'+
 '<button class="printer-select"'+act('printers','',lx('Drucker oder Düse wechseln'))+'>'+printerImage(e,'',true,d||null,custom?.id)+'<span class="grow"><b class="clip">'+h(displayPrinter(e,custom))+'</b><small>'+fmt(e.nozzle,2)+(' '+lx('mm Düse ·')+' ')+[e.W,e.D,e.H].map(x=>fmt(x)).join(' × ')+'</small></span>'+ic('chevrons-up-down',16)+'</button>'+
 '<div class="bed-choice">'+ic('layers-2',15)+('<select aria-label="'+lx('Druckplatte')+'" data-f="bed">')+plates.map(x=>opt(x,plateLabel[x]||x,S.setup.bed)).join('')+'</select>'+ic('chevron-down',14)+'</div></section>'
}
export function materialTypes(items){
 const list=[...new Set(items.map(x=>x.type).filter(Boolean))]
 const main=['PLA','PETG','ABS','TPU','ASA']
 return [...main.filter(k=>list.includes(k)),...list.filter(k=>!main.includes(k)).sort()]
}
import {swatchIcon} from './spool-icon.mjs'
export function materialsSection(){
 const el=$('#material-box')
 if(!el)return
 const d=linkedDevice(),status=d?.status
 const multi=S.meta.cap>1
 const slots=S.tools.map((t,i)=>{
  const num=i+1
  const label=shortMat(t.material)
  const type=S.meta.materials.find(m=>m.name===t.material)?.type||label
  const active=status?.online&&status?.slot===num
  const spool=S.inventory.spools?.find(x=>x.id===t.spool)
  const tip=[(lx('Platz')+' ')+num+' · '+label,spool?.name,active?lx('Am Drucker aktiv'):'',lx('Klick für Farbe und Material')].filter(Boolean).join('\n')
  const badge=S.tools.length<3?'<span class="slot-roll">'+swatchIcon(t.color,39,spool?100*spool.remaining/Math.max(1,spool.total):100)+(S.tools.length>1?'<i>'+num+'</i>':'')+'</span>':chip(t.color,num)
  return '<button class="slot '+(S.slot===num?'current':'')+(active?' loaded':'')+'"'+act('material',num,tip)+'>'+badge+'<span class="clip">'+h(S.tools.length>=3?type:label)+'</span>'+(S.tools.length<3?ic('chevron-down',14):'')+'</button>'
 }).join('')
 let right=''
 if(S.meta.system)right+=tag(S.meta.system,status?.online&&(status?.cfs||status?.canvas)?'good':'')
 if(multi)right+=ib('channels','palette',lx('Filamentplätze einrichten'),'','tiny')
 if(multi&&status?.online&&status.slots?.length)right+=ib('syncColors','refresh-cw',lx('Belegung vom Drucker übernehmen'),'','tiny')
 if(S.tools.length<S.meta.cap)right+=ib('addMaterial','plus',lx('Weiteres Filament'),'','tiny')
 const types=materialTypes(S.meta.materials)
 const summary=types.slice(0,4).join(' · ')+(types.length>4?' +'+(types.length-4):'')
 const editLabel=isEnglish()?'Choose material':'Material wählen'
 const rejoin=S.plate.materialProfile?'<button type="button" class="supply-rejoin"'+act('useProjectMaterials','',lx('Projektmaterial verwenden'))+'>'+ic('layers',14)+lx('Eigenes Material')+'<span>'+lx('Zurücksetzen')+'</span></button>':''
 const switcher='<button type="button" class="material-link"'+act('material',S.tools[S.slot-1]?S.slot:1,editLabel+' · '+types.join(', '))+'><b>'+editLabel+'</b><span class="clip">'+h(summary)+'</span>'+ic('chevron-right',14)+'</button>'
 el.innerHTML='<div class="line"><h3>Filament</h3><div class="row gap6">'+right+ib('materialsMenu','ellipsis',lx('Filament und Spülmatrix'),'','tiny')+'</div></div><div class="slotbar '+(S.tools.length>8?'compact':'')+'" style="--count:'+(S.tools.length>8?8:Math.min(4,S.tools.length))+'">'+slots+'</div>'+switcher+rejoin
}
export function userProcesses(){
 return (S.profiles.processes||[]).filter(f=>f.id===S.meta.id)
}
function processHead(){
 const scope=S.plate.processProfile?(lx('Platte')+' ')+(S.current+1):lx('Projekt')
 const mark=(S.plates.length>1||S.plate.processProfile||S.plate.note)?'<div class="line plate-scope">'+btn('processScope',scope,S.plate.processProfile?'layers-2':'layers','small ghost')+(S.plate.note?btn('plateNote',S.plate.calibration?lx('Prüfplan'):lx('Notiz'),'notebook-pen','small ghost'):'')+'</div>':''
 const e=S.meta,q=process()
 const custom=userProcesses()
 const select=('<div class="process-line"><select aria-label="'+lx('Druckprofil')+'" data-f="process">')+(custom.length?'<optgroup label="Meine Profile">'+custom.map(v=>opt('saved:'+v.uid,v.name,activeProcess().processUid?'saved:'+activeProcess().processUid:'')).join('')+'</optgroup>':'')+
 '<optgroup label="Druckprofile">'+e.processes.map(p=>opt(p.name,shortProcess(p.name),!activeProcess().processUid?activeProcess().process:'')).join('')+'</optgroup></select>'+ib('saveProcess','bookmark-plus',lx('Als eigenes Druckprofil speichern'),'','outline')+'</div>'
 const modes=Object.entries(modeLabels).map(([v,label])=>'<button type="button" class="'+(v===S.mode?'active':'')+'"'+act('mode',v)+'>'+label+'</button>').join('')
 const altered=Object.keys(activeProcess().settings).length
 return ('<div class="line"><h3>'+lx('Prozess')+'</h3><div class="row gap4">')+(altered?btn('diffProcess',altered+(' '+lx('geändert')),'','ghost small'):'')+ib('resetProcess','rotate-ccw',lx('Änderungen zurücksetzen'),'','tiny',!altered)+ib('processMenu','ellipsis',lx('Druckprofile verwalten'),'','tiny')+'</div></div><div class="segment mode">'+modes+'</div>'+select+mark
}
function simple(){
 const q=process()
 const grid=intents.map(p=>'<button type="button" class="'+(activeProcess().intent===p.id?'current':'')+'"'+act('intent',p.id,lx(p.hint))+'>'+ic(p.icon,17)+'<span>'+lx(p.label)+'</span></button>').join('')
 const summary='<div class="summary-pills"><div><strong>'+fmt(parseFloat(q.layer_height),3)+(' <em>mm</em></strong><small>'+lx('Schichthöhe')+'</small></div><div><strong>')+h(q.wall_loops)+('</strong><small>'+lx('Wandlinien')+'</small></div><div><strong>')+fmt(parseFloat(q.sparse_infill_density),1)+(' <em>%</em></strong><small>'+lx('Füllung')+'</small></div></div>')
 const extra=(key,label,yes,tip)=>'<div class="simple-opt"><span data-tip="'+h(tip)+'">'+label+'</span>'+toggle('easy',yes,'',key,label)+'</div>'
 return '<div class="simple-grid">'+grid+'</div>'+summary+'<div class="simple-options">'+extra('support',lx('Stützmaterial'),q.enable_support==='1',lx('Trägt kritische Flächen. In der Vorschau prüfen.'))+extra('brim',lx('Haftrand'),!['no_brim','auto_brim'].includes(q.brim_type),lx('Ergänzt einen Rand zur besseren Haftung. Aus verwendet die automatische Vorgabe.'))+extra('iron',lx('Oberseite glätten'),q.ironing_type!=='no ironing',lx('Ein weiterer Durchgang glättet die Deckflächen.'))+'</div>'+
 '<button class="assist-link"'+act('guideOverhang')+'>'+ic('scan-line',17)+('<span>'+lx('Überhänge prüfen')+'</span>')+ic('chevron-right',15)+'</button>'
}
function showWhen(k,current){
 const v=current
 if(/^tree_support_|^tree_hybrid/.test(k))return v.enable_support==='1'&&v.support_type?.startsWith('tree')
 if(/^(support_|independent_support_|enforce_support_)/.test(k)&&!/(filament|speed|line_width|flow_ratio)/.test(k))return v.enable_support==='1'
 if(/^(ironing_|support_ironing_)/.test(k)&&k!=='ironing_type')return k.startsWith('support')?v.support_ironing==='1':v.ironing_type!=='no ironing'
 if(k.startsWith('fuzzy_skin_'))return !['none','disabled_fuzzy'].includes(v.fuzzy_skin)
 if(k.startsWith('seam_slope_')&&k!=='seam_slope_type'||k.startsWith('scarf_'))return v.seam_slope_type!=='none'
 if(k.startsWith('make_overhang_printable_'))return v.make_overhang_printable==='1'
 if(k.startsWith('overhang_')&&k.endsWith('_speed'))return v.enable_overhang_speed==='1'
 if(k.startsWith('brim_ears'))return v.brim_type==='brim_ears'
 if(k.startsWith('brim_')&&k!=='brim_type')return v.brim_type!=='no_brim'
 if(k.startsWith('raft_')&&k!=='raft_layers')return +v.raft_layers>0
 if(k.startsWith('skirt_')&&k!=='skirt_loops')return +v.skirt_loops>0
 if(k.startsWith('spiral_mode_'))return v.spiral_mode==='1'
 if(k.startsWith('wall_transition')||['min_bead_width','min_feature_size','wall_distribution_count'].includes(k))return v.wall_generator==='arachne'
 if(k.startsWith('interlocking_')&&k!=='interlocking_beam')return v.interlocking_beam==='1'
 return true
}
export function control(o,value,current={},scope='option',reset=false){
 o=localSetting(o)
 const key=o.key
 let input='',v=String(value??o.base)
 const props=' data-f="'+h(scope)+'" data-v="'+h(key)+'" aria-label="'+h(o.label)+'"'
 if(o.kind==='bool')input=toggle(scope,v==='1','',key,o.label)
 else if(o.kind==='slot')input='<select'+props+'>'+opt(0,lx('Automatisch'),v)+S.tools.map((t,i)=>opt(i+1,(i+1)+' · '+shortMat(t.material),v)).join('')+'</select>'
 else if(o.kind==='enum'){
  const choices=o.choices.filter(x=>key!=='support_style'||x.value==='default'||(current.support_type?.startsWith('tree')?['tree_slim','tree_strong','tree_hybrid','organic'].includes(x.value):['grid','snug'].includes(x.value)))
  input='<select'+props+'>'+(choices.some(c=>c.value===v)?'':opt(v,lx(localName(v,key)),v))+opts(choices,v)+'</select>'
 }else{
  const percentage=o.percent||o.relative&&v.endsWith('%')
  const [lo,hi]=bounds(o,bed(),S.tools.length,percentage)
  let unit=percentage?'%':o.relative&&o.unit==='%'?'mm':o.unit
  const editable=o.relative&&!o.percent
  input='<span class="number"><input type="number" step="'+(o.integer?'1':'any')+'" min="'+lo+'" max="'+hi+'" value="'+parseFloat(v)+'" data-percent="'+Number(percentage)+'"'+props+'>'+
  (editable?'<button type="button" class="unit"'+act('units',key,lx('Zwischen relativen und absoluten Werten wechseln'))+'>'+h(unit||'×')+'</button>':unit?'<em>'+h(unit)+'</em>':'')+'</span>'
 }
 const changed=reset?ib('resetField','rotate-ccw',lx('Profilwert wiederherstellen'),key,'tiny'):''
 return '<div class="setting-row '+(reset?'altered ':'')+(o.kind==='bool'?'check':'')+'" id="'+scope+'-'+key+'"><span class="field-name" data-tip="'+h(o.desc)+'">'+h(o.label)+'</span><div class="setting-control">'+changed+input+'</div></div>'
}
export function optionHTML(show,scope='option'){
 const q=process(),s=activeProcess().settings
 return show.map(o=>control(o,q[o.key],q,scope,Object.hasOwn(s,o.key))).join('')
}
export function searchable(query,scope='process'){
 const needle=query.toLocaleLowerCase().trim().split(/\s+/)
 return options(S.meta.engine).all.filter(o=>supportsScope(o.key,scope)&&needle.every(q=>[o.key,o.label,o.sub,o.desc,groups.find(g=>g.id===o.section)?.label,localSetting(o).label,lx(o.sub),lx(groups.find(g=>g.id===o.section)?.label)].join(' ').toLocaleLowerCase().includes(q)))
}
function renderGroups(){
 const el=$('#option-list');if(!el)return
 const q=process(),needle=S.filterText?.trim()||'',visible=needle?searchable(needle):options(S.meta.engine).all
 const groupsToShow=groups.filter(g=>g.id!=='multi'||S.meta.cap>1)
 let count=0,all=''
 for(const g of groupsToShow){
  const show=visible.filter(o=>o.section===g.id&&(needle||S.mode==='expert'||!o.expert)&&(needle||showWhen(o.key,q)||Object.hasOwn(activeProcess().settings,o.key)||S.showAll)&&(!S.onlyChanged||Object.hasOwn(activeProcess().settings,o.key)))
  if(!show.length)continue
  count+=show.length
  const modified=show.filter(o=>Object.hasOwn(activeProcess().settings,o.key)).length
  let opened=!!needle||S.onlyChanged||S.expanded.has(g.id)
  let rows=''
  if(opened){
   if(g.id==='multi')rows+='<div class="row">'+btn('flushDialog',lx('Spülmatrix'),'grid-3x3','small')+btn('towerDialog',lx('Turmposition'),'move','small')+'</div>'
   let prior
   for(let o of show){
    if(prior!==o.sub)rows+='<div class="setting-sub">'+h(lx(o.sub))+'</div>'
    prior=o.sub;rows+=optionHTML([o])
    if(o.key==='make_overhang_printable'&&q[o.key]==='1')rows+=hint(lx('Ändert die Druckgeometrie. Öffnungen und Passungen in der Vorschau prüfen.'),'triangle-alert','warn')
   }
  }
  all+='<section class="setting-group '+(opened?'opened':'')+'"><button class="group-title"'+act('optionGroup',g.id)+' aria-expanded="'+opened+'">'+ic(g.icon,16)+'<b>'+lx(g.label)+'</b><small>'+(modified?modified+(' '+lx('geändert')):show.length)+'</small>'+ic(opened?'chevron-up':'chevron-down',15)+'</button>'+(opened?'<div class="group-rows">'+rows+'</div>':'')+'</section>'
 }
 el.innerHTML=(needle||S.onlyChanged?'<small class="result-label">'+count+(' '+lx('Treffer')+'</small>'):'')+(all||('<div class="empty"><p>'+lx('Keine passende Einstellung.')+'</p></div>'))
}
function advanced(){
 return '<div class="row gap6 find-settings"><label class="search grow">'+ic('search',15)+'<input type="search" value="'+h(S.filterText)+('" data-f="settingsSearch" placeholder="'+lx('Einstellung suchen')+'" aria-label="'+lx('Einstellung suchen')+'"></label>')+ib('onlyChanged','list-filter',lx('Nur Änderungen anzeigen'),'',S.onlyChanged?'active':'')+ib('groupMenu','list-collapse',lx('Ansicht der Kategorien'))+'</div><div id="option-list"></div>'
}
export function sidebar(){
 if(S.view!=='prepare')return
 const el=$('#rail'),scroll=$('.rail-scroll',el)?.scrollTop||0
 el.innerHTML='<div class="rail-scroll">'+headPrinter()+'<section class="panel-top" id="material-box"></section><section class="panel-top process-box"><div class="process-head">'+processHead()+'</div><div id="settings-body">'+(S.mode==='easy'?simple():advanced())+'</div></section></div>'
 materialsSection();renderGroups()
 $('.rail-scroll',el).scrollTop=scroll
}
function setMode(mode){
 S.mode=S.config.mode=mode;saveSoon();S.filterText='';S.onlyChanged=false
 sidebar()
}
function adjust(key,raw){
 const value=check(key,raw,S.meta,S.tools.length)
 const current=process()
 const pairedChanges=paired(key,value,S.meta,current)
 for(let [k,v] of Object.entries(pairedChanges))check(k,v,S.meta,S.tools.length)
 edit(lx('Prozess anpassen'),()=>{
  Object.assign(activeProcess().settings,pairedChanges);activeProcess().intent=null
 },'settings',true)
}
function changeProcess(value){
 const item=value.startsWith('saved:')?userProcesses().find(x=>x.uid===value.slice(6)):null
 if(!item&&!S.meta.processes.some(x=>x.name===value))throw Error(lx('Profil ist nicht verfügbar.'))
 edit(lx('Druckprofil wechseln'),()=>{
  activeProcess().process=item?.process||value;activeProcess().settings=clone(item?.settings||{});activeProcess().intent=item?.intent||null;activeProcess().processUid=item?.uid||null
 },'settings')
}
export function revealSetting(key){
 const o=options(S.meta.engine).byKey[key]
 if(!o)return
 if(S.view!=='prepare')call('navigate','prepare')
 S.expanded.add(o.section);S.showAll=true
 setMode(o.expert?'expert':S.mode==='easy'?'advanced':S.mode)
 requestAnimationFrame(()=>{
  const row=$('#option-'+key)
  row?.scrollIntoView({block:'center',behavior:'smooth'});row?.classList.add('flash')
  setTimeout(()=>row?.classList.remove('flash'),2100)
 })
}
export function registerSidebar(){
 S.filterText='';S.expanded=new Set(['quality'])
 use({
  sidebar,renamePrinter,materialsSection,mode:setMode,revealSetting,
  processScope:async()=>{
   const own=!!S.plate.processProfile
   if(!await ask(own?lx('Wieder das Projektprofil verwenden?'):lx('Eigenes Profil für diese Platte?'),own?lx('Die Platte übernimmt wieder den Prozess aus dem Projekt. Ihre lokalen Prozesswerte werden zurückgesetzt.'):lx('Diese Platte erhält eine Kopie des aktuellen Prozesses. Profil und Druckeinstellungen kannst du danach separat ändern. Drucker, Filament und Spülmatrix gelten im ganzen Projekt.'),own?lx('Projektprofil verwenden'):lx('Separat einstellen')))return
   edit(lx('Prozess der Druckplatte'),()=>{S.plate.processProfile=own?null:copyProcess()},'process')
  },
  online:()=>{const p=$('.printer-panel');if(p)p.outerHTML=headPrinter();materialsSection()},
  intent:id=>edit(lx('Voreinstellung'),()=>{Object.assign(activeProcess(),intent(S.meta,id),{processUid:null})},'settings'),
  resetField:key=>edit(lx('Einstellung zurücksetzen'),()=>{delete activeProcess().settings[key];activeProcess().intent=null},'settings'),
  resetProcess:()=>edit(lx('Druckprofil zurücksetzen'),()=>{activeProcess().settings={};activeProcess().intent=S.meta.proc===activeProcess().process?'standard':null;activeProcess().processUid=null},'settings'),
  optionGroup:key=>{
   const open=!S.expanded.has(key),top=$('.rail-scroll').scrollTop
   if(open)S.expanded.add(key);else S.expanded.delete(key)
   renderGroups();$('.rail-scroll').scrollTop=top
   if(open)$('[data-a="optionGroup"][data-v="'+key+'"]')?.scrollIntoView({block:'nearest'})
  },
  groupMenu:(v,b)=>menu(b,menuItem('openGroups',lx('Alle aufklappen'),'list-plus')+menuItem('closeGroups',lx('Alle einklappen'),'list-minus')+menuItem('showAll',lx('Abhängige Werte zeigen'),S.showAll?'square-check':'square')),
  onlyChanged:()=>{S.onlyChanged=!S.onlyChanged;sidebar()},
  showAll:()=>{S.showAll=!S.showAll;sidebar()},
  openGroups:()=>{S.expanded=new Set(groups.map(x=>x.id));renderGroups()},
  closeGroups:()=>{S.expanded.clear();S.filterText='';S.onlyChanged=false;sidebar()},
  units:(key,b)=>{
   const el=b.parentElement.querySelector('input'),o=options(S.meta.engine).byKey[key],relative=el.dataset.percent!=='1'
   let [lo,hi]=bounds(o,bed(),S.tools.length,relative)
   el.dataset.percent=Number(relative);el.min=lo;el.max=hi
   b.textContent=relative?'%':o.unit==='%'?'mm':o.unit||'×'
   el.value='';el.placeholder=relative?'%':lx('Wert');el.focus()
  },
  processMenu:(v,b)=>menu(b,menuItem('saveProcess',lx('Profil speichern'),'bookmark-plus')+menuItem('manageProcesses',lx('Eigene Profile'),'book-marked')+menuItem('diffProcess',lx('Werte vergleichen'),'columns-2')+'<hr>'+menuItem('exportSettings',lx('Profil exportieren'),'download')+menuItem('importSettings',lx('Profil importieren'),'upload')+menuItem('importOrca',lx('OrcaSlicer-Profile …'),'folder-open')),
  saveProcess:async()=>{
   let name=await textPrompt(lx('Druckprofil speichern'),'Name',shortProcess(activeProcess().process)+(' '+lx('· Anpassung')),lx('Speichern'))
   if(!name)return
   const items=S.profiles.processes??=[]
   let previous=items.find(v=>v.name===name&&v.id===S.meta.id)
   if(previous&&!await ask(lx('Profil aktualisieren?'),lx('Die bisherigen Werte von „')+name+lx('“ werden ersetzt.'),lx('Aktualisieren')))return
   let item={name,id:S.meta.id,uid:previous?.uid||uid(),settings:clone(activeProcess().settings),intent:activeProcess().intent,process:activeProcess().process}
   if(previous)items[items.indexOf(previous)]=item;else items.push(item)
   activeProcess().processUid=item.uid;S.config.lastSetup=clone(S.setup);saveSoon();sidebar();toast(lx('Druckprofil gespeichert.'))
  },
  manageProcesses:()=>{
   const all=S.profiles.processes||[]
   modal({title:lx('Eigene Druckprofile'),icon:'book-marked',body:'<div class="column">'+(all.map(x=>'<div class="line"><div class="grow"><b>'+h(x.name)+'</b><p class="small">'+h(x.id.split('/').slice(1).join('/'))+' · '+Object.keys(x.settings).length+(' '+lx('Änderungen')+'</p></div>')+(x.id===S.meta.id?btn('useProcess',lx('Anwenden'),'','small',x.uid):'')+ib('forgetProcess','trash-2',lx('Entfernen'),x.uid,'red')+'</div>').join('')||('<p>'+lx('Speichere zuerst ein angepasstes Profil.')+'</p>'))+'</div>',foot:btn('dismiss',lx('Fertig'),'','primary')})
  },
  useProcess:(v,b)=>{changeProcess('saved:'+v);b.closest('dialog').close()},
  forgetProcess:async(v,b)=>{
   if(!await ask(lx('Profil löschen?'),lx('Deine aktuellen Einstellungen bleiben auf der Druckplatte erhalten.'),lx('Löschen'),true))return
   S.profiles.processes=S.profiles.processes.filter(x=>x.uid!==v)
   if(activeProcess().processUid===v)activeProcess().processUid=null
   saveSoon();sidebar();b.closest('dialog').close();call('manageProcesses')
  },
  diffProcess:()=>{
   const base=effective(S.meta,activeProcess().process),optionsByKey=options(S.meta.engine).byKey
   const rows=Object.entries(activeProcess().settings).map(([k,v])=>{
    const f=optionsByKey[k]
    const show=x=>f?.kind==='bool'?x==='1'?lx('An'):lx('Aus'):lx(localName(x,k))+(f?.unit&&!String(x).endsWith('%')&&f.unit!=='%'?' '+f.unit:'')
    return '<tr><td>'+h(f?.label||k)+'</td><td class="muted">'+h(show(base[k]))+'</td><td class="accent">'+h(show(v))+'</td></tr>'
   }).join('')
   modal({title:lx('Abweichungen vom Profil'),subtitle:shortProcess(activeProcess().process),icon:'columns-2',body:rows?('<table class="table"><thead><tr><th>'+lx('Einstellung')+'</th><th>'+lx('Profil')+'</th><th>'+lx('Aktuell')+'</th></tr></thead><tbody>')+rows+'</tbody></table>':('<p>'+lx('Du verwendest das unveränderte Profil.')+'</p>'),foot:btn('dismiss',lx('Fertig'),'','primary'),width:650})
  }
 },{
  process:changeProcess,
  bed:value=>edit(lx('Druckplatte wechseln'),()=>{S.setup.bed=value},'settings'),
  option:(v,el,k)=>adjust(k,el.dataset.percent==='1'?v+'%':v),
  easy:(v,el,k)=>adjust(({support:'enable_support',brim:'brim_type',iron:'ironing_type'})[k],k==='brim'?v?'outer_only':'auto_brim':k==='iron'?v?'top':'no ironing':v)
 },{
  settingsSearch:v=>{S.filterText=v;renderGroups()}
 })
}
