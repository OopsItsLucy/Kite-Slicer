import {$,$$,api,S,ic,ib,btn,act,tag,field,modal,h,fmt,clamp,clone,uid,call,run,emit,on,use,saveSoon,toast,time,grams,menu,menuItem,textPrompt,ask,chip,readable,shortMat,shortProcess} from './base.mjs'
import {bed,world,bounds,combined,groupOf,applyAround,shift,ground,center,makeMatrix,setMatrix,snapshot,restore,record,changed,pick,select,roleColors,hasTower,towerRect,checkPlate,canUndo,canRedo,undo,edit,arrange,autoPlates,nextPlate,copyModels,newPlate} from './document.mjs'
const views=[
 ['prepare','Vorbereiten','box'],
 ['preview','Vorschau','layers-3'],
 ['devices','Drucker','printer'],
 ['filaments','Filament','spool'],
 ['history','Verlauf','chart-no-axes-combined'],
 ['workshop','Werkstatt','wrench']
]
export const modeLabels={easy:'Einfach',advanced:'Fortgeschritten',expert:'Experte'}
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
 $('#head').innerHTML='<div class="brand"><button class="logo"'+act('fileMenu','','Kite Slicer · Datei und Projekt')+'><img src="/assets/mark.svg" height="32" width="32" alt=""><b>Kite</b>'+ic('chevron-down',14)+'</button><span class="sep"></span><button class="title-edit clip"'+act('renameProject','','Projekt umbenennen')+'><span class="clip">'+h(S.name)+'</span>'+(S.dirty?'<i></i>':'')+'</button></div><nav>'+views.map(([key,label,icon])=>'<button type="button" class="nav-tab '+(S.view===key?'current':'')+'"'+act('navigate',key)+' aria-label="'+label+'" aria-current="'+(S.view===key?'page':'false')+'">'+ic(icon,17)+'<span>'+label+'</span>'+(key==='devices'&&S.devices.some(d=>d.status?.online)?'<u></u>':'')+'</button>').join('')+'</nav><div class="head-tools">'+ib('save','save','Projekt speichern · Strg+S')+'<button type="button" class="tool-launch"'+act('toolbox','','Werkzeugkasten · '+(/Mac/.test(navigator.platform)?'⌘J':'Strg+J'))+'>'+ic('layout-grid',17)+'<span>Werkzeuge</span></button>'+ib('search','search','Befehl oder Einstellung suchen · Strg+K')+'<span class="sep"></span>'+ib('eventsLog','bell','Druckerhinweise','','event-bell '+(S.unread?'unread':''))+ib('help','circle-help','Kurzanleitung · F1')+ib('preferences','settings-2','Einstellungen')+'</div>'
 document.title=(S.dirty?'• ':'')+S.name+' – Kite Slicer'
}
const modeNames={attention:'Eingriff erforderlich',busy:'Beschäftigt',idle:'Bereit',printing:'Druckt',finished:'Fertig',failed:'Fehler',cancelled:'Abgebrochen',paused:'Pausiert',unknown:'Verbunden'}
export function deviceStatus(d){return d?.type==='storage'?'Datenträger':d?.status?.online?d.status.attention?'Eingriff erforderlich':d.status.phase||modeNames[d.status.state]||'Verbunden':d?.enabled===false?'Getrennt':'Offline'}
export function footer(){
 const d=S.currentDevice,status=d?.status
 const separate=d&&d.profile!==S.setup?.id&&['prepare','preview'].includes(S.view)
 const deviceHint=separate?'Status von '+d.name+' · Für diese Platte ist ein anderes Druckerprofil gewählt.':'Drucker anzeigen'
 let left=d?'<button class="foot-printer"'+act('navigate','devices',deviceHint)+'><span class="led '+(status?.online?'on':'')+'"></span><span class="clip">'+(separate?'Gerät · ':'')+h(d.name)+'</span><span>'+h(deviceStatus(d))+'</span>'+(status?.online&&status.active?'<b>'+fmt(status.percent,0)+' %</b>':'')+'</button>':'<button class="row gap6"'+act('addDevice')+'>'+ic('printer',14)+'Drucker hinzufügen</button>'
 const live=status?.online?'<span class="row gap4" data-tip="Düsentemperatur">'+ic('thermometer',14)+(status.nozzle==null?'–':fmt(status.nozzle,0))+' °C</span><span class="row gap4" data-tip="Druckbett">'+ic('heater',14)+(status.bed==null?'–':fmt(status.bed,0))+' °C</span>'+(status.slot?'<span class="row gap4" data-tip="Aktives Filament">'+chip(status.slots.find(x=>x.key===status.slotKey)?.color,'','tiny')+'T'+(status.slot-1)+'</span>':''):''
 const e=bed()
 let right='<span class="row gap6">'+ic('box',14)+[e.W,e.D,e.H].map(x=>fmt(x)).join(' × ')+' mm</span>'
 if(S.view==='prepare'){
  const models=S.models.filter(x=>x.printable)
  const tris=models.reduce((sum,m)=>sum+m.points.length/9,0)
  right='<span class="foot-tip">Links drehen · Rechts verschieben · Rad zoomen</span><span class="sep"></span><span>'+fmt(tris,0)+' Dreiecke</span>'+right
 }else if(S.view==='preview'&&S.preview)right='<span>'+fmt(S.preview.segments,0)+' Segmente</span>'+right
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
  return '<button type="button" class="plate-tab '+(S.current===i?'current':'')+'"'+act('switchPlate',i,p.name+(data?' · '+time(data.stats.seconds):''))+'><span class="mini-plate">'+(i+1)+'</span><span class="clip">'+h(p.name)+'</span>'+(data?ic('circle-check',14):'')+'</button>'
 }).join('')
 let busy=S.working
 let actions=is?'<div class="split-button">'+btn('export','G-Code speichern','download','big primary')+ib('exportMenu','chevron-up','Weitere Ausgaben')+'</div>':'<div class="split-button">'+btn('slice','Platte slicen','layers-3','big primary','','Druckdatei berechnen · Strg+R',!S.models.some(x=>x.printable)||!!S.meta.block)+ib('sliceMenu','chevron-up','Weitere Optionen')+'</div>'
 if(is&&!external&&S.preview?.token)actions=ib('enqueue','list-plus','Für später vormerken','','outline')+(S.devices.some(x=>x.profile===S.meta.id&&x.type!=='storage')?btn('transfer','Übertragen','send','big'):btn('printMedia','Datenträger','usb','big'))+actions
 if(busy)actions='<div class="row busy-action">'+ic('loader-circle',20,'spin')+'<span class="clip" id="progress-label">'+h(S.progress||'Berechne …')+'</span>'+btn('abortWork','Abbrechen','x','small')+'</div>'
 const add=(is?'':ib('addPlate','plus','Druckplatte hinzufügen')+ib('plateMenu','ellipsis','Platte umbenennen, duplizieren oder entfernen'))+(S.plates.length>1&&!busy?ib('archive','list-checks','Druckplan, Aufträge und ZIP'):'')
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
 const bar=pre?'<div class="row">'+btn('navigate','Bearbeiten','arrow-left','small','prepare')+'</div>':'<div class="import-group">'+btn('open','Importieren','folder-open','small','','Modelle oder Projekte importieren')+ib('addMenu','plus','Form, Text oder Beispiel einfügen')+'</div><span class="sep"></span>'+ib('undo','undo-2',canUndo()?'Rückgängig · '+canUndo():'Rückgängig · Strg+Z','','',!canUndo()||S.working)+ib('redo','redo-2',canRedo()?'Wiederherstellen · '+canRedo():'Wiederherstellen · Strg+Y','','',!canRedo()||S.working)+'<span class="sep"></span>'+tools.filter(([key])=>key==='select'||!Array.isArray(S.config.hiddenTools)||!S.config.hiddenTools.includes(key)||S.tool===key).map(([key,icon,name])=>(key==='cut'?'<span class="sep"></span>':'')+ib('tool',icon,name,key,S.tool===key?'active':'',disabled&&key!=='select')).join('')+'<span class="sep"></span>'+ib('arrange','layout-grid','Automatisch anordnen · A','','',disabled)
 const views=ib('camera','house','Gesamtansicht · H','home')+ib('camera','scan','Auf Auswahl zoomen · Z','focus')+ib('zoom','zoom-in','Vergrößern','.78')+ib('zoom','zoom-out','Verkleinern','1.28')+'<hr>'+ib('viewMenu','eye','Darstellung')+(pre?'':ib('analysis','triangle-right','Überhänge einfärben · O','',S.analysis?'active':'',disabled))
 let state=''
 if(!pre&&!S.models.length)state='<div class="drop-prompt glass">'+ic('box',30)+'<h3>Deine Druckplatte ist leer</h3><span>Ziehe ein Modell hierher oder öffne eine Datei.</span><div class="row">'+btn('open','Datei öffnen','folder-open','primary')+btn('addMenu','Form hinzufügen','plus')+'</div></div>'
 else if(!pre){
  const issues=checkPlate()
  S.issues=issues
  if(issues.length){
   const count=issues.filter(x=>x.level==='block').length
   state='<button class="issue-pill glass '+(count?'bad':'')+'"'+act('preflight','','Druckplatte prüfen')+'>'+ic('triangle-alert',16)+'<span class="clip">'+h(issues[0].text)+'</span>'+(issues.length>1?tag('+'+(issues.length-1)):'')+ic('chevron-right',15)+'</button>'
  }else if(S.showcase&&!S.dirty)state='<div class="demo-label glass">'+ic('box',15)+'<span>Beispiel · Spiralbecher</span>'+ib('removeSample','x','Beispiel entfernen','','tiny')+'</div>'
  if(S.analysis)state+='<div class="heat-info glass"><strong>Überhänge ab '+h(S.config.overhangAngle||48)+'°</strong><span>'+chip('#fc4958','','tiny')+'Kritisch</span><span>'+chip('#ffa848','','tiny')+'Grenzbereich</span><span>'+chip('#38d7a4','','tiny')+'Bodenkontakt</span>'+ib('analysis','x','Ausblenden','','tiny')+'</div>'
 }
 stage.innerHTML='<div class="h-tools glass">'+bar+'</div><div class="v-tools glass">'+views+'</div>'+state
 if(!pre)stage.innerHTML+='<div class="object-trigger glass">'+btn('objectList','Objekte · '+S.models.length,'list-tree','ghost small'+(S.tree?' active':''))+'</div>'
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
 if(S.working)throw Error('Vor dem Wechsel die laufende Berechnung abschließen oder abbrechen.')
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
  if(['all','profile','settings','process','plates'].includes(kind))call('sidebar')
  else call('materialsSection')
  call('inspector');call('tree')
 }
 if(S.view==='preview'&&kind!=='preview')call('previewSidebar')
 header();plates();dock();footer()
}
function fileMenu(v,b){
 let recent=S.boot.recent.slice(0,5)
 const noParts=!S.plates.some(p=>p.models.some(m=>m.printable&&m.role==='part'))
 menu(b,menuItem('new','Neues Projekt','file-plus-2','','Strg+N')+menuItem('open','Datei öffnen …','folder-open','','Strg+O')+menuItem('save','Projekt speichern …','save','','Strg+S')+menuItem('library','Bibliothek öffnen','library-big','','Strg+L')+menuItem('librarySave','In Bibliothek aufnehmen …','book-plus','','',!S.plates.some(p=>p.models.length))+'<hr>'+menuItem('export3MF','3MF-Projekt speichern …','package','','',noParts)+menuItem('export3MFOptions','3MF zum Teilen …','share-2','','',noParts)+menuItem('exportSTL','Als STL speichern …','box','','',!S.models.length)+menuItem('export','G-Code speichern …','file-code-2','','Strg+E',!S.previews.has(S.plate.id)&&S.view!=='preview')+'<hr>'+menuItem('renameProject','Projekt umbenennen','pencil')+menuItem('snapshot','Bildschirmfoto …','image')+(recent.length?'<hr><small>Zuletzt geöffnet</small>'+recent.map(r=>menuItem('recent',r.name.length>34?r.name.slice(0,29)+'…':r.name,'file',r.id)).join(''):'')+'<hr>'+menuItem('workspaces','Arbeitsplätze','panels-top-left','','Strg+Umschalt+J')+menuItem('about','Über Kite Slicer','info'),285)
}
function plateMenu(v,b){
 const own=S.plate.processProfile
 menu(b,menuItem('processScope',own?'Projektprofil verwenden':'Prozess für diese Platte','layers-2')+menuItem('plateNote','Notiz zur Platte','notebook-pen')+'<hr>'+menuItem('renamePlate','Umbenennen','pencil')+menuItem('duplicatePlate','Platte duplizieren','copy')+menuItem('arrangeAll','Auf Platten verteilen','panels-top-left')+menuItem('nest','Platten optimieren …','layout-grid','','⇧ A')+'<hr>'+menuItem('clearPlate','Platte leeren','eraser')+menuItem('deletePlate','Platte entfernen','trash-2','','',S.plates.length===1))
}
function viewMenu(v,b){
 const row=(key,label,enabled)=>menuItem('toggleView',label,enabled?'square-check':'square',key)
 menu(b,row('grid','Raster',S.config.grid!==false)+row('zones','Sperrzonen',S.config.zones!==false)+row('volume','Bauvolumen',S.config.volume)+row('bedLabel','Druckername auf Bett',S.config.bedLabel!==false)+row('axes','Achsen',S.config.axes!==false)+row('shadows','Schatten',S.config.shadows!==false)+row('wireframe','Drahtmodell',S.wireframe)+'<hr>'+menuItem('camera','Von oben','arrow-down-to-line','top')+menuItem('camera','Von vorn','arrow-up-to-line','front')+menuItem('camera','Isometrisch','box','iso'))
}
function switchPlate(index){
 if(index<0||index>=S.plates.length||S.working||+index===S.current)return
 if(S.view==='preview'){if(S.previews.has(S.plates[index].id))return call('showSlice',S.previews.get(S.plates[index].id),+index);navigate('prepare')}
 S.current=+index;S.tool='select';select([],false);S.analysis=false
 S.renderer?.cutPlane(null);S.renderer?.measure([]);repaint('all')
}
export function registerShell(){
 use({
  navigate,fileMenu,plateMenu,viewMenu,switchPlate,
  undo:()=>undo(false),redo:()=>undo(true),
  camera:name=>S.renderer.view(name||'home'),zoom:f=>S.renderer.zoom(+f),
  toggleView:key=>{
   if(key==='wireframe')S.wireframe=!S.wireframe
   else S.config[key]=key==='volume'?!S.config[key]:S.config[key]===false
   saveSoon();S.renderer.sync(true)
  },
  analysis:()=>{S.analysis=!S.analysis;if(S.analysis&&S.tool==='paint')call('tool','select');S.renderer.refreshColors();dock();call('inspector')},
  snapshot:async()=>{if(await api.snapshot(S.name))toast('Bildschirmfoto gespeichert.')},
  renameProject:async()=>{const name=await textPrompt('Projekt umbenennen','Projektname',S.name);if(name)edit('Umbenennen',()=>{S.name=name})},
  renamePlate:async()=>{const name=await textPrompt('Druckplatte umbenennen','Bezeichnung',S.plate.name);if(name)edit('Platte umbenennen',()=>{S.plate.name=name})},
  addPlate:()=>edit('Druckplatte ergänzen',()=>{nextPlate();S.current=S.plates.length-1;S.showcase=false;S.tool='select';select([],false)},'plates'),
  duplicatePlate:()=>edit('Druckplatte duplizieren',()=>{
   const p=S.plate,b=nextPlate(p.name+' · Kopie')
   b.processProfile=clone(p.processProfile);b.note=p.note;b.calibration=p.calibration;if(p.braces)b.braces=clone(p.braces)
   b.models=copyModels(p.models,true);b.events=clone(p.events);b.tower=clone(p.tower);S.current=S.plates.length-1;S.tool='select';select([],false);S.showcase=false
  },'plates'),
  deletePlate:async()=>{
   if(S.plates.length<2||!await ask('Platte entfernen?',S.plate.name+' und alle enthaltenen Modelle entfernen.','Entfernen',true))return
   edit('Druckplatte entfernen',()=>{S.plates.splice(S.current,1);S.current=Math.max(0,S.current-1);select([],false);S.tool='select'},'all')
  },
  clearPlate:async()=>{if(S.models.length&&await ask('Platte leeren?','Modelle und Schichtaktionen von dieser Platte entfernen.','Leeren',true))call('removeSample')},
  removeSample:()=>edit('Platte leeren',()=>{S.plate.models=[];S.plate.events=[];delete S.plate.braces;S.showcase=false;S.tool='select';select([],false)}),
  arrange:()=>edit('Automatisch anordnen',()=>{
   const left=arrange(S.plate,{gap:S.config.spacing??6,rotate:S.config.allowTurn!==false})
   if(left.length)throw Error('Nicht alles passt auf die Platte. Nutze „Auf Platten verteilen“.')
  }),
  arrangeAll:()=>edit('Auf Platten verteilen',()=>{autoPlates();S.showcase=false},'all'),
  preflight:()=>{
   const rows=checkPlate()
   modal({title:'Platte prüfen',icon:'scan',body:'<div class="column">'+(rows.length?rows.map(r=>'<div class="notice '+(r.level==='block'?'error':'warn')+'">'+ic(r.level==='block'?'circle-x':'triangle-alert',17)+'<div class="grow">'+h(r.text)+'</div>'+(r.id?ib('locate','scan','Zum Objekt',r.id,'tiny'):'')+'</div>').join(''):'<p>Die gewählten Bauteile passen in den hinterlegten Bauraum.</p>')+'</div>',foot:btn('dismiss','Schließen')+btn('arrangeHere','Anordnen','layout-grid','primary')})
  },
  arrangeHere:(v,b)=>{b.closest('dialog').close();call('arrange')},
  locate:(id,b)=>{b.closest('dialog')?.close();select([id]);S.renderer.view('focus')}
 })
 on('change',repaint)
 on('selection',()=>{if(S.analysis)S.renderer.refreshColors();S.renderer.selection();call('inspector');call('tree');dock()})
 on('reset',()=>repaint('all'))
 on('invalid',()=>{call('sidebar');call('inspector')})
}
