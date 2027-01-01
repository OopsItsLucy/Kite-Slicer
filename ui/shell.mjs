import {lx,isEnglish,labels,setLanguage,uiLanguage} from './language.mjs'
import {$,$$,api,S,ic,ib,btn,act,tag,field,modal,h,fmt,clamp,clone,uid,call,run,emit,on,use,saveSoon,toast,time,grams,menu,menuItem,textPrompt,ask,chip,readable,shortMat,shortProcess,color} from './base.mjs'
import {materialsFor,shownSlots,bed,world,bounds,combined,groupOf,applyAround,shift,ground,center,makeMatrix,setMatrix,snapshot,restore,record,changed,pick,select,roleColors,hasTower,towerRect,checkPlate,canUndo,canRedo,undo,edit,arrange,autoPlates,nextPlate,copyModels,newPlate} from './document.mjs'
import {fitsDevice} from '../core/machine.mjs'
import {canShare} from './anycubic.mjs'
import {canTransfer,canRequestPrint} from '../core/print-capability.mjs'
const views=[
 ['home','Start','house'],
 ['prepare','Vorbereiten','box'],
 ['preview','Vorschau','layers-3'],
 ['devices','Drucker','printer'],
 ['filaments','Filament','spool'],
 ['history','Verlauf','chart-no-axes-combined'],
 ['workshop','Werkstatt','wrench']
]
export const modeLabels=labels({easy:'Einfach',advanced:'Fortgeschritten',expert:'Experte'})
import {activeScheme,accentFor} from '../core/workspace-style.mjs'
export function theme(){
 const root=document.documentElement,c=S.config
 const scheme=activeScheme(c,matchMedia('(prefers-color-scheme: dark)').matches),previous=S.uiTheme
 root.dataset.theme=S.uiTheme=scheme
 root.dataset.density=['compact','normal','large'].includes(c.density)?c.density:'normal'
 root.dataset.rail=c.railSide==='right'?'right':'left'
 const width=c.railWidth
 if(Number.isInteger(width)&&width>=310&&width<=480){
  const min=({large:365,normal:321,compact:310})[root.dataset.density]
  root.style.setProperty('--left','max('+min+'px,min('+width+'px,100vw - 600px))')
 }else root.style.removeProperty('--left')
 if(c.accent&&typeof c.accent==='string'&&/^#[a-f\d]{6}$/i.test(c.accent)){
  const {accent,on}=accentFor(c.accent,scheme)
  root.style.setProperty('--accent',accent)
  root.style.setProperty('--hot','color-mix(in srgb,'+accent+' 80%, '+(on==='#ffffff'?'black':'white')+')')
  root.style.setProperty('--on',on)
  root.style.setProperty('--soft','color-mix(in srgb,'+accent+' 13%,transparent)')
  root.style.setProperty('--shade','color-mix(in srgb,'+accent+' 18%,var(--panel))')
 }else for(const k of ['accent','hot','on','soft','shade'])root.style.removeProperty('--'+k)
 if(S.renderer)S.renderer.sync(true)
 if(previous&&previous!==scheme)api.deskTheme(scheme).catch(()=>{})
}
export function header(){
 $('#head').innerHTML='<div class="brand"><button class="logo"'+act('fileMenu','',lx('Kite Slicer · Datei und Projekt'))+'><img src="/assets/mark.svg" height="32" width="32" alt=""><b>Kite</b>'+ic('chevron-down',14)+'</button><span class="sep"></span><button class="title-edit clip"'+act('renameProject','',lx('Projekt umbenennen'))+'><span class="clip">'+h(S.name)+'</span>'+(S.dirty?'<i></i>':'')+'</button></div><nav>'+views.map(([key,label,icon])=>'<button type="button" class="nav-tab '+(S.view===key?'current':'')+'"'+act('navigate',key)+' aria-label="'+lx(label)+'" aria-current="'+(S.view===key?'page':'false')+'">'+ic(icon,17)+'<span>'+lx(label)+'</span>'+(key==='devices'&&S.devices.some(d=>d.status?.online)?'<u></u>':'')+'</button>').join('')+'</nav><div class="head-tools">'+ib('save','save',lx('Projekt speichern · Strg+S'))+'<button type="button" class="tool-launch"'+act('toolbox','',(lx('Werkzeugkasten ·')+' ')+(/Mac/.test(navigator.platform)?'⌘J':lx('Strg+J')))+'>'+ic('layout-grid',17)+('<span>'+lx('Werkzeuge')+'</span></button>')+ib('search','search',lx('Befehl oder Einstellung suchen · Strg+K'))+'<span class="sep"></span>'+ib('eventsLog','bell',lx('Druckerhinweise'),'','event-bell '+(S.unread?'unread':''))+ib('help','circle-help',lx('Kurzanleitung · F1'))+ib('preferences','settings-2',lx('Einstellungen'))+'</div>'
 document.title=S.view==='home'?lx('Startseite')+' – Kite Slicer':(S.dirty?'• ':'')+S.name+' – Kite Slicer'
}
const modeNames=labels({attention:'Eingriff erforderlich',busy:'Beschäftigt',idle:'Bereit',printing:'Druckt',finished:'Fertig',failed:'Fehler',cancelled:'Abgebrochen',paused:'Pausiert',unknown:'Verbunden'})
export function deviceStatus(d){return d?.cloud==='anycubic'?'Anycubic Cloud':d?.type==='storage'?lx('Datenträger'):d?.status?.online?d.status.attention?lx('Eingriff erforderlich'):d.status.phase||modeNames[d.status.state]||lx('Verbunden'):d?.enabled===false?lx('Getrennt'):'Offline'}
export function footer(){
 const d=S.currentDevice,status=d?.status
 const separate=d&&d.profile!==S.setup?.id&&['prepare','preview'].includes(S.view)
 const deviceHint=separate?(lx('Status von')+' ')+d.name+(' '+lx('· Für diese Platte ist ein anderes Druckerprofil gewählt.')):lx('Drucker anzeigen')
 let left=d?'<button class="foot-printer"'+act('navigate','devices',deviceHint)+'><span class="led '+(status?.online?'on':'')+'"></span><span class="clip">'+(separate?(lx('Gerät ·')+' '):'')+h(d.name)+'</span><span>'+h(deviceStatus(d))+'</span>'+(status?.online&&status.active?'<b>'+fmt(status.percent,0)+' %</b>':'')+'</button>':'<button class="row gap6"'+act('addDevice')+'>'+ic('printer',14)+(lx('Drucker hinzufügen')+'</button>')
 const live=status?.online?('<span class="row gap4" data-tip="'+lx('Düsentemperatur')+'">')+ic('thermometer',14)+(status.nozzle==null?'–':fmt(status.nozzle,0))+(' °C</span><span class="row gap4" data-tip="'+lx('Druckbett')+'">')+ic('heater',14)+(status.bed==null?'–':fmt(status.bed,0))+' °C</span>'+(status.slot?('<span class="row gap4" data-tip="'+lx('Aktives Filament')+'">')+chip(status.slots.find(x=>x.key===status.slotKey)?.color,'','tiny')+'T'+(status.slot-1)+'</span>':''):''
 const e=bed()
 let right='<span class="row gap6">'+ic('box',14)+[e.W,e.D,e.H].map(x=>fmt(x)).join(' × ')+' mm</span>'
 if(S.view==='prepare'){
  const models=S.models.filter(x=>x.printable)
  const tris=models.reduce((sum,m)=>sum+m.points.length/9,0)
  right=('<span class="foot-tip">'+lx('Links drehen · Rechts verschieben · Rad zoomen')+'</span><span class="sep"></span><span>')+fmt(tris,0)+(' '+lx('Dreiecke')+'</span>')+right
 }else if(S.view==='preview'&&S.preview)right='<span>'+fmt(S.preview.segments,0)+(' '+lx('Segmente')+'</span>')+right
 const html='<div class="row foot-live">'+left+(call('filmFooter')||'')+(live?'<span class="sep"></span>'+live:'')+'</div><div class="row foot-info">'+right+'</div>'
 const target=$('#foot')
 if(target.lastHTML===html)return
 const active=document.activeElement,wasFocused=target.contains(active)
 target.innerHTML=html;target.lastHTML=html
 if(wasFocused)$$('button',target).find(x=>x.dataset.a===active.dataset.a)?.focus({preventScroll:true})
}
export function plates(){
 call('tourRefresh')
 const is=S.view==='preview'
 const external=S.preview?.external&&is
 const tabs=S.plates.map((p,i)=>{
  const data=S.previews.get(p.id)
  const {tools}=materialsFor(p)
  const slots=[...shownSlots(p.models)]
  const selected=(slots.length?slots:[1]).map(n=>tools[n-1]).filter(Boolean)
  const label=selected.map(t=>S.meta.materials.find(m=>m.name===t.material)?.type||shortMat(t.material))
  const filament=S.plates.length>1?'<span class="plate-material">'+selected.slice(0,3).map(t=>'<i style="--colour:'+color(t.color)+'"></i>').join('')+'<b>'+h([...new Set(label)].slice(0,2).join(' + '))+'</b></span>':''
  return '<button type="button" class="plate-tab '+(S.current===i?'current':'')+'"'+act('switchPlate',i,p.name+' · '+selected.map(t=>shortMat(t.material)).join(' + ')+(data?' · '+time(data.stats.seconds):''))+'><span class="mini-plate">'+(i+1)+'</span><span class="clip">'+h(p.name)+'</span>'+filament+(data?ic('circle-check',14):'')+'</button>'
 }).join('')
 let busy=S.working
 let actions=is?'<div class="split-button">'+btn('export',lx('G-Code speichern'),'download','big primary')+ib('exportMenu','chevron-up',lx('Weitere Ausgaben'))+'</div>':'<div class="split-button">'+btn('slice',lx('Platte slicen'),'layers-3','big primary','',lx('Druckdatei berechnen · Strg+R'),!S.models.some(x=>x.printable)||!!S.meta.block)+ib('sliceMenu','chevron-up',lx('Weitere Optionen'))+'</div>'
 if(is&&!external&&S.preview?.token){
  const targets=S.devices.filter(d=>canTransfer(d)&&fitsDevice(d,S.preview.id,S.preview.hardware))
  const direct=S.devices.some(d=>fitsDevice(d,S.preview.id,S.preview.hardware)&&canRequestPrint(d,S.meta.model,S.preview.tools?.length))
  const copy=targets.length?btn('transfer',lx('Nur übertragen'),'send','big store-plate'):btn('printMedia',lx('Datenträger'),'usb','big')
  if(direct)actions='<div class="split-button">'+ib('export','download',lx('G-Code speichern'),'','outline')+ib('exportMenu','chevron-up',lx('Weitere Ausgaben'))+'</div>'+btn('printNow',lx('Druck starten'),'printer','big primary')
  if(!direct&&canShare(S.preview))actions='<div class="split-button">'+ib('export','download',lx('G-Code speichern'),'','outline')+ib('exportMenu','chevron-up',lx('Weitere Ausgaben'))+'</div>'+btn('shareCloud','Anycubic Cloud','cloud-upload','big primary')
  actions=ib('enqueue','list-plus',lx('Für später vormerken'),'','outline')+copy+actions
 }
 if(busy)actions='<div class="row busy-action">'+ic('loader-circle',20,'spin')+'<span class="clip" id="progress-label">'+h(S.progress||lx('Berechne …'))+'</span>'+btn('abortWork',lx('Abbrechen'),'x','small')+'</div>'
 const add=(is?'':ib('addPlate','plus',lx('Druckplatte hinzufügen'))+ib('plateMenu','ellipsis',lx('Platte umbenennen, duplizieren oder entfernen')))+(S.plates.length>1&&!busy?ib('archive','list-checks',lx('Druckplan, Aufträge und ZIP')):'')
 $('#plates').innerHTML='<div class="plate-scroll">'+(external?'<div class="row">'+ic('file-code-2',17)+h(S.preview.name)+'</div>':tabs)+'</div>'+(!external?'<div class="row gap0">'+add+'</div>':'')+'<div class="grow"></div>'+(!is&&!busy?call('quickTools')||'':'')+'<div class="row plate-actions">'+actions+'</div>'
}
export const tools=[
 ['select','mouse-pointer-2','Auswählen · Esc'],['move','move','Verschieben · M'],['rotate','rotate-3d','Drehen · R'],['scale','scaling','Skalieren · S'],['lay','flip-vertical-2','Auf Fläche legen · F'],
 ['cut','scissors','Schneiden · C'],['paint','paintbrush','Farben, Stützen und Nähte malen · P'],['layers','chart-spline','Variable Schichthöhen · V'],['measure','ruler','Messen · D'],['stamp','type','Oberfläche beschriften · T']
]
export function dock(){
 const stage=$('#viewport')
 if(S.view!=='prepare'&&S.view!=='preview'){stage.innerHTML='';return}
 const pre=S.view==='preview'
 const disabled=S.working||!S.models.length
 const bar=pre?'<div class="row">'+btn('navigate',lx('Bearbeiten'),'arrow-left','small','prepare')+'</div>':'<div class="import-group">'+btn('open',lx('Importieren'),'folder-open','small','',lx('Modelle oder Projekte importieren'))+ib('addMenu','plus',lx('Form, Text oder Beispiel einfügen'))+'</div><span class="sep"></span>'+ib('undo','undo-2',canUndo()?(lx('Rückgängig ·')+' ')+canUndo():lx('Rückgängig · Strg+Z'),'','',!canUndo()||S.working)+ib('redo','redo-2',canRedo()?(lx('Wiederherstellen ·')+' ')+canRedo():lx('Wiederherstellen · Strg+Y'),'','',!canRedo()||S.working)+'<span class="sep"></span>'+tools.filter(([key])=>key==='select'||!Array.isArray(S.config.hiddenTools)||!S.config.hiddenTools.includes(key)||S.tool===key).map(([key,icon,name])=>(key==='cut'?'<span class="sep"></span>':'')+ib('tool',icon,lx(name),key,S.tool===key?'active':'',disabled&&key!=='select')).join('')+'<span class="sep"></span>'+ib('arrange','layout-grid',lx('Automatisch anordnen · A'),'','',disabled)
 const views=ib('camera','house',lx('Gesamtansicht · H'),'home')+ib('camera','scan',lx('Auf Auswahl zoomen · Z'),'focus')+ib('zoom','zoom-in',lx('Vergrößern'),'.78')+ib('zoom','zoom-out',lx('Verkleinern'),'1.28')+'<hr>'+ib('viewMenu','eye',lx('Darstellung'))+(pre?'':ib('analysis','triangle-right',lx('Überhänge einfärben · O'),'',S.analysis?'active':'',disabled))
 let state=''
 if(!pre&&!S.models.length)state='<div class="drop-prompt glass">'+ic('box',30)+('<h3>'+lx('Deine Druckplatte ist leer')+'</h3><span>'+lx('Ziehe ein Modell hierher oder öffne eine Datei.')+'</span><div class="row">')+btn('open',lx('Datei öffnen'),'folder-open','primary')+btn('cad','Kite CAD','drafting-compass')+btn('addMenu',lx('Form hinzufügen'),'plus')+'</div></div>'
 else if(!pre){
  const issues=checkPlate()
  S.issues=issues
  if(issues.length){
   const count=issues.filter(x=>x.level==='block').length
   state='<button class="issue-pill glass '+(count?'bad':'')+'"'+act('preflight','',lx('Druckplatte prüfen'))+'>'+ic('triangle-alert',16)+'<span class="clip">'+h(issues[0].text)+'</span>'+(issues.length>1?tag('+'+(issues.length-1)):'')+ic('chevron-right',15)+'</button>'
  }else if(S.showcase&&!S.dirty)state='<div class="demo-label glass">'+ic('box',15)+('<span>'+lx('Beispiel · Spiralbecher')+'</span>')+ib('removeSample','x',lx('Beispiel entfernen'),'','tiny')+'</div>'
  if(S.analysis)state+=('<div class="heat-info glass"><strong>'+lx('Überhänge ab')+' ')+h(S.config.overhangAngle||48)+'°</strong><span>'+chip('#fc4958','','tiny')+(lx('Kritisch')+'</span><span>')+chip('#ffa848','','tiny')+(lx('Grenzbereich')+'</span><span>')+chip('#38d7a4','','tiny')+(lx('Bodenkontakt')+'</span>')+ib('analysis','x',lx('Ausblenden'),'','tiny')+'</div>'
 }
 stage.innerHTML='<div class="h-tools glass">'+bar+'</div><div class="v-tools glass">'+views+'</div>'+state
 if(!pre)stage.innerHTML+='<div class="object-trigger glass">'+btn('objectList',(lx('Objekte ·')+' ')+S.models.length,'list-tree','ghost small'+(S.tree?' active':''))+'</div>'
}
export function showShell(){
 const canvas=['prepare','preview'].includes(S.view)
 $('#stage').hidden=!canvas;$('#page').hidden=canvas
 if(canvas){$('#page').innerHTML='';S.renderer?.mode()}
 $('#frame').dataset.page=S.view
 header();footer();plates();dock()
}
export async function navigate(key){
 if(S.view===key)return
 if(S.working)throw Error(lx('Vor dem Wechsel die laufende Berechnung abschließen oder abbrechen.'))
 if(key==='preview')return call('preview')
 if(!views.some(v=>v[0]===key))return
 const previous=S.view
 S.view=key
 call('cleanupView',previous)
 S.renderer?.abort()
 showShell()
 emit('route',{key,previous})
 if(key==='prepare')call('prepare')
 else call(key)
}
export function repaint(kind){
 if(S.view==='prepare'){
  S.renderer?.sync()
  if(['all','profile','settings','process','plates','plateMaterial'].includes(kind))call('sidebar')
  else call('materialsSection')
  call('inspector');call('tree')
 }
 if(S.view==='preview'&&kind!=='preview')call('previewSidebar')
 header();plates();dock();footer()
 if(S.view==='home')call('home')
}
function fileMenu(v,b){
 let recent=S.boot.recent.slice(0,5)
 const noParts=!S.plates.some(p=>p.models.some(m=>m.printable&&m.role==='part'))
 menu(b,menuItem('new',lx('Neues Projekt'),'file-plus-2','',lx('Strg+N'))+menuItem('open',lx('Datei öffnen …'),'folder-open','',lx('Strg+O'))+menuItem('save',lx('Projekt speichern …'),'save','',lx('Strg+S'))+menuItem('library',lx('Bibliothek öffnen'),'library-big','',lx('Strg+L'))+menuItem('importOrca',lx('OrcaSlicer-Profile …'),'folder-open')+menuItem('librarySave',lx('In Bibliothek aufnehmen …'),'book-plus','','',!S.plates.some(p=>p.models.length))+'<hr>'+menuItem('export3MF',lx('3MF-Projekt speichern …'),'package','','',noParts)+menuItem('export3MFOptions',lx('3MF zum Teilen …'),'share-2','','',noParts)+menuItem('exportSTL',lx('Als STL speichern …'),'box','','',!S.models.length)+menuItem('export',lx('G-Code speichern …'),'file-code-2','',lx('Strg+E'),!S.previews.has(S.plate.id)&&S.view!=='preview')+'<hr>'+menuItem('renameProject',lx('Projekt umbenennen'),'pencil')+menuItem('snapshot',lx('Bildschirmfoto …'),'image')+(recent.length?('<hr><small>'+lx('Zuletzt geöffnet')+'</small>')+recent.map(r=>menuItem('recent',r.name.length>34?r.name.slice(0,29)+'…':r.name,'file',r.id)).join(''):'')+'<hr>'+menuItem('workspaces',lx('Arbeitsplätze'),'panels-top-left','',lx('Strg+Umschalt+J'))+menuItem('switchLanguage',isEnglish()?'Sprache · Deutsch':'Language · English','globe',isEnglish()?'de':'en')+menuItem('updates',lx('Nach Updates suchen'),'refresh-cw')+menuItem('about',lx('Über Kite Slicer'),'info'),285)
}
function plateMenu(v,b){
 const own=S.plate.processProfile
 menu(b,menuItem('processScope',own?lx('Projektprofil verwenden'):lx('Prozess für diese Platte'),'layers-2')+menuItem('plateNote',lx('Notiz zur Platte'),'notebook-pen')+'<hr>'+menuItem('renamePlate',lx('Umbenennen'),'pencil')+menuItem('duplicatePlate',lx('Platte duplizieren'),'copy')+menuItem('arrangeAll',lx('Auf Platten verteilen'),'panels-top-left')+menuItem('nest',lx('Platten optimieren …'),'layout-grid','','⇧ A')+'<hr>'+menuItem('clearPlate',lx('Platte leeren'),'eraser')+menuItem('deletePlate',lx('Platte entfernen'),'trash-2','','',S.plates.length===1))
}
function viewMenu(v,b){
 const row=(key,label,enabled)=>menuItem('toggleView',label,enabled?'square-check':'square',key)
 menu(b,row('grid',lx('Raster'),S.config.grid!==false)+row('zones',lx('Sperrzonen'),S.config.zones!==false)+row('volume',lx('Bauvolumen'),S.config.volume)+row('bedLabel',lx('Druckername auf Bett'),S.config.bedLabel!==false)+row('clearUnderside',lx('Platte von unten transparent'),S.config.clearUnderside!==false)+row('axes',lx('Achsen'),S.config.axes!==false)+row('shadows',lx('Schatten'),S.config.shadows!==false)+row('wireframe',lx('Drahtmodell'),S.wireframe)+'<hr>'+menuItem('camera',lx('Von oben'),'arrow-down-to-line','top')+menuItem('camera',lx('Von unten'),'arrow-up-from-line','bottom')+menuItem('camera',lx('Von vorn'),'arrow-up-to-line','front')+menuItem('camera',lx('Isometrisch'),'box','iso'))
}
function switchPlate(index){
 if(index<0||index>=S.plates.length||S.working||+index===S.current)return
 if(S.view==='preview'){if(S.previews.has(S.plates[index].id))return call('showSlice',S.previews.get(S.plates[index].id),+index);navigate('prepare')}
 S.current=+index;S.tool='select';select([],false);S.analysis=false
 S.renderer?.cutPlane(null);S.renderer?.measure([]);repaint('all')
}
export function switchLanguage(value,{persist=true}={}){
 const previous=uiLanguage()
 const current=setLanguage(value)
 if(previous===current)return
 S.config.language=current
 S.config.commandEnglish=isEnglish()
 if(!S.dirty&&S.plates.length===1&&!S.models.length){
   if(['Druckplatte 1','Plate 1'].includes(S.plate.name))S.plate.name=lx('Druckplatte 1')
   if(['Unbenannt','Untitled'].includes(S.name))S.name=lx('Unbenannt')
 }
 if(persist)saveSoon()
 repaint('all')
 if(!['home','prepare','preview'].includes(S.view))call(S.view)
 emit('languageChanged',current)
}
export function registerShell(){
 use({
  navigate,fileMenu,plateMenu,viewMenu,switchPlate,switchLanguage:value=>switchLanguage(value),
  undo:()=>undo(false),redo:()=>undo(true),
  camera:name=>S.renderer.view(name||'home'),zoom:f=>S.renderer.zoom(+f),
  toggleView:key=>{
   if(key==='wireframe')S.wireframe=!S.wireframe
   else S.config[key]=key==='volume'?!S.config[key]:S.config[key]===false
   saveSoon();S.renderer.sync(true)
  },
  analysis:()=>{S.analysis=!S.analysis;if(S.analysis&&S.tool==='paint')call('tool','select');S.renderer.refreshColors();dock();call('inspector')},
  snapshot:async()=>{if(await api.snapshot(S.name))toast(lx('Bildschirmfoto gespeichert.'))},
  renameProject:async()=>{const name=await textPrompt(lx('Projekt umbenennen'),lx('Projektname'),S.name);if(name)edit(lx('Umbenennen'),()=>{S.name=name})},
  renamePlate:async()=>{const name=await textPrompt(lx('Druckplatte umbenennen'),lx('Bezeichnung'),S.plate.name);if(name)edit(lx('Platte umbenennen'),()=>{S.plate.name=name})},
  addPlate:()=>edit(lx('Druckplatte ergänzen'),()=>{nextPlate();S.current=S.plates.length-1;S.showcase=false;S.tool='select';select([],false)},'plates'),
  duplicatePlate:()=>edit(lx('Druckplatte duplizieren'),()=>{
   const p=S.plate,b=nextPlate(p.name+(' '+lx('· Kopie')))
   b.processProfile=clone(p.processProfile);b.materialProfile=clone(p.materialProfile);b.note=p.note;b.calibration=p.calibration;if(p.braces)b.braces=clone(p.braces)
   b.models=copyModels(p.models,true);b.events=clone(p.events);b.tower=clone(p.tower);S.current=S.plates.length-1;S.tool='select';select([],false);S.showcase=false
  },'plates'),
  deletePlate:async()=>{
   if(S.plates.length<2||!await ask(lx('Platte entfernen?'),S.plate.name+(' '+lx('und alle enthaltenen Modelle entfernen.')),lx('Entfernen'),true))return
   edit(lx('Druckplatte entfernen'),()=>{S.plates.splice(S.current,1);S.current=Math.max(0,S.current-1);select([],false);S.tool='select'},'all')
  },
  clearPlate:async()=>{if(S.models.length&&await ask(lx('Platte leeren?'),lx('Modelle und Schichtaktionen von dieser Platte entfernen.'),lx('Leeren'),true))call('removeSample')},
  removeSample:()=>edit(lx('Platte leeren'),()=>{S.plate.models=[];S.plate.events=[];delete S.plate.braces;S.showcase=false;S.tool='select';select([],false)}),
  arrange:()=>edit(lx('Automatisch anordnen'),()=>{
   const left=arrange(S.plate,{gap:S.config.spacing??6,rotate:S.config.allowTurn!==false})
   if(left.length)throw Error(lx('Nicht alles passt auf die Platte. Nutze „Auf Platten verteilen“.'))
  }),
  arrangeAll:()=>edit(lx('Auf Platten verteilen'),()=>{autoPlates();S.showcase=false},'all'),
  preflight:()=>{
   const rows=checkPlate()
   modal({title:lx('Platte prüfen'),icon:'scan',body:'<div class="column">'+(rows.length?rows.map(r=>'<div class="notice '+(r.level==='block'?'error':'warn')+'">'+ic(r.level==='block'?'circle-x':'triangle-alert',17)+'<div class="grow">'+h(r.text)+'</div>'+(r.id?ib('locate','scan',lx('Zum Objekt'),r.id,'tiny'):'')+'</div>').join(''):('<p>'+lx('Die gewählten Bauteile passen in den hinterlegten Bauraum.')+'</p>'))+'</div>',foot:btn('dismiss',lx('Schließen'))+btn('arrangeHere',lx('Anordnen'),'layout-grid','primary')})
  },
  arrangeHere:(v,b)=>{b.closest('dialog').close();call('arrange')},
  locate:(id,b)=>{b.closest('dialog')?.close();select([id]);S.renderer.view('focus')}
 })
 on('change',repaint)
 on('selection',()=>{if(S.analysis)S.renderer.refreshColors();S.renderer.selection();call('inspector');call('tree');dock()})
 on('reset',()=>repaint('all'))
 on('invalid',()=>{call('sidebar');call('inspector')})
}
