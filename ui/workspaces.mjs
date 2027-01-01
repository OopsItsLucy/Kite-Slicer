import {lx,labels,isEnglish} from './language.mjs'
import {S,api,$,$$,use,ic,ib,act,btn,h,field,opt,toggle,modal,toast,ask,saveSoon,err,call,run,confirmFoot} from './base.mjs'
import {theme,repaint,tools,modeLabels} from './shell.mjs'
import {layoutName,normalizeLayout,normalizeLayouts,encodeLayout,decodeLayout,activeScheme,accentFor,templates,defaultAccents,maxLayouts} from '../core/workspace-style.mjs'

const schemeLabels=labels({dark:'Dunkel',light:'Hell',night:'Nacht'})
const clean=x=>call('normalizedTools',x)
const normalized=x=>normalizeLayout(x,clean)
const available=()=>normalizeLayouts(S.config.layouts,clean)
const currentDark=()=>matchMedia('(prefers-color-scheme: dark)').matches
const palette=['#52e0bc','#6fb1f7','#9087f5','#df86be','#ee775d','#efb751','#93c779']
const switches=[['grid','Raster'],['volume','Bauvolumen'],['bedLabel','Druckername auf dem Bett'],['clearUnderside','Platte von unten transparent'],['shadows','Modellschatten'],['motion','Ansicht animieren'],['hints','Schnellhilfen']]
function mini(c){
 const scheme=activeScheme(c,currentDark())
 const {accent,adjusted}=accentFor(c.accent,scheme)
 const night=scheme==='night',light=scheme==='light'
 const stage=light?'#e7ebf3':night?'#161619':'#202631',panel=light?'#fff':night?'#101012':'#171b22'
 const text=light?'#29354a':night?'#dbcab1':'#d7e6f4',box=light?'#aab8ca':night?'#594f49':'#455369'
 const w=c.railWidth||({compact:315,normal:344,large:380})[c.density]
 const rail=Math.round(w*.27),right=c.railSide==='right',left=right?0:rail,cx=left+(408-rail)/2
 const rect=(x,y,n,m,fill,r=1,opacity=1)=>'<rect x="'+x+'" y="'+y+'" width="'+n+'" height="'+m+'" rx="'+r+'" fill="'+fill+'" opacity="'+opacity+'"/>'
 const p=(points,fill,opacity=1)=>'<polygon points="'+points+'" fill="'+fill+'" opacity="'+opacity+'"/>'
 const pitch=c.density==='compact'?10:c.density==='large'?16:13
 let bar=''
 for(let i=0;i<8;i++)bar+=rect(9,53+i*pitch,rail*.58-(i%3)*6,3,text,1,.45)+rect(rail-27,51+i*pitch,17,7,box,2,.77)
 const toolbar=tools.length-c.hiddenTools.length
 const g=c.grid?Array.from({length:8},(_,i)=>'<path d="M'+(-129+129*(i+1)/9)+' '+(48.5*(i+1)/9)+'l129 -48.5 M'+(-129+129*(i+1)/9)+' '+(-48.5*(i+1)/9)+'l129 48.5" stroke="'+text+'" stroke-width=".5" opacity=".27"/>').join(''):''
 const art=('<svg class="ws-mini" viewBox="0 0 408 205" role="img" aria-label="'+lx('Vorschau der Oberfläche')+'">')+rect(0,0,408,205,stage,6)+rect(0,0,408,18,panel,1)+rect(7,5,8,8,accent,2)+rect(19,7,26,4,text)+Array.from({length:5},(_,i)=>rect(124+i*34,7,23,4,i?text:accent,2,.85)).join('')+
 '<g transform="translate('+(right?408-rail:0)+' 18)">'+rect(0,0,rail,187,panel,0)+rect(8,10,rail-16,16,box,3,.51)+rect(14,16,rail*.51,4,text,1,.8)+rect(8,34,rail-16,9,box,2,.42)+rect(8+(rail-16)*Object.keys(modeLabels).indexOf(c.mode)/3,34,(rail-16)/3,9,accent,2)+bar+'</g>'+
 '<g transform="translate('+cx+' 110) scale(.92 .86)">'+p('-129,0 0,-48.5 129,0 0,48.5',box,.6)+g+
 (c.volume?'<path d="M-129 0v-56L0-105l129 49V0M-129-56L0-8l129-48M0-8v56" fill="none" stroke="'+text+'" opacity=".22" stroke-width=".7"/>':'')+
 (c.shadows&&c.graphics!=='low'?'<ellipse cx="9" cy="3" rx="43" ry="12" fill="#06070e" opacity=".23"/>':'')+
 '<g transform="translate(0 5)">'+[0,1,2,3,4,5].map(i=>'<g transform="translate(0 '+(-i*7)+') rotate('+(i*3-9)+')">'+p('-39,-10 0,6 39,-10 39,-4 0,12 -39,-4',accent)+p('0,6 39,-10 39,-4 0,12','#061a26',.36)+p('-39,-10 0,-26 39,-10 0,6',accent)+p('-39,-10 0,-26 39,-10 0,6','#fff',.18)+'</g>').join('')+'</g></g>'+
 rect(cx-toolbar*7-4,25,toolbar*14+8,15,panel,3)+Array.from({length:toolbar},(_,i)=>rect(cx-toolbar*7+8+i*14,30,6,6,i?text:accent,1,.8)).join('')+
 rect(left,182,408-rail,23,panel,0)+rect(left+9,188,41,10,box,2,.45)+rect(left+408-rail-67,187,59,12,accent,3)+'</svg>'
 return art+'<div class="ws-summary"><span><i style="background:'+accent+'"></i>'+schemeLabels[scheme]+' · '+modeLabels[c.mode]+'</span><span>'+c.toolbox.pins.length+(' '+lx('Favoriten')+'</span></div>')+
 (adjusted?('<p class="small">'+lx('Akzent für bessere Lesbarkeit angepasst.')+'</p>'):'')
}
function settings(c){
 const select=(key,items)=>'<select name="'+key+'">'+Object.entries(items).map(([v,n])=>opt(v,n,c[key])).join('')+'</select>'
 const section=(k,html)=>'<div class="ws-section" data-ws-section="'+k+'">'+html+'</div>'
 const fieldTime=(key,name)=>field(name,'<input type="time" required name="'+key+'" value="'+c[key]+'">')
 const controls=section('layout',
  '<div class="grid2">'+field(lx('Bedienung'),select('mode',modeLabels))+field(lx('Darstellungsgröße'),select('density',{compact:lx('Kompakt'),normal:lx('Standard'),large:lx('Groß')}))+
  field(lx('Seitenleiste'),select('railSide',{left:lx('Links vom Modell'),right:lx('Rechts vom Modell')}))+field(lx('Grafik'),select('graphics',{auto:lx('Normale Qualität'),low:lx('Leistung bevorzugen')}))+'</div>'+
  ('<div class="ws-width"><div class="line"><b>'+lx('Seitenbreite')+'</b><span data-ws-size></span></div><div class="row"><input type="range" min="310" max="480" step="1" value="')+(c.railWidth||344)+('" name="railWidth" aria-label="'+lx('Seitenbreite in Pixel')+'"><button type="button" class="btn small" data-ws-default>'+lx('Automatisch')+'</button></div><small>'+lx('Bei schmalen Fenstern hat die Druckplatte Vorrang.')+'</small></div>')+
  '<div class="grid2 ws-switches">'+switches.map(([key,label])=>toggle(key,c[key],lx(label))).join('')+'</div>')
 const appearance=section('theme',('<div class="ws-color-row"><b>'+lx('Farbmodus')+'</b><div class="segment">')+Object.entries({...schemeLabels,system:lx('System')}).map(([key,title])=>'<button type="button" data-color-mode="'+key+'">'+title+'</button>').join('')+'</div></div>'+
  ('<h3>'+lx('Akzent')+'</h3><div class="ws-palette"><button type="button" data-color="" aria-label="'+lx('Standardfarbe')+'" data-tip="'+lx('Standardfarbe')+'">')+ic('rotate-ccw',16)+'</button>'+palette.map((value,i)=>'<button type="button" data-color="'+value+'" aria-label="'+[lx('Mint'),lx('Blau'),lx('Violett'),lx('Rosa'),lx('Koralle'),lx('Gold'),lx('Grün')][i]+'" style="--sw:'+value+'"></button>').join('')+
  '<input type="color" name="accent" value="'+h(c.accent||defaultAccents[c.theme])+('" aria-label="'+lx('Eigene Akzentfarbe')+'"></div><hr>')+
  toggle('nightSchedule',c.nightSchedule,lx('Automatisch in den Nachtmodus wechseln'))+
  '<div class="ws-times grid2">'+fieldTime('nightStart',lx('Von'))+fieldTime('nightEnd',lx('Bis'))+('</div><p class="small">'+lx('Es gilt die Ortszeit dieses Computers. Danach kehrt Kite zur gewählten Darstellung zurück. „System“ folgt der hellen oder dunklen Ansicht des Betriebssystems.')+'</p>'))
 const toolbar=section('bar',('<h3>'+lx('Über der Druckplatte')+'</h3><div class="ws-tool-options">')+tools.slice(1).map(([key,icon,name])=>'<label class="ws-choose"><input type="checkbox" name="tools" value="'+key+'" '+(!c.hiddenTools.includes(key)?'checked':'')+'>'+ic(icon,17)+h(lx(name).split(' · ')[0])+'</label>').join('')+
 ('</div><p class="small">'+lx('Die Werkzeuge bleiben über den Werkzeugkasten und über Kürzel erreichbar.')+'</p><hr>')+toggle('show',c.toolbox.show,lx('Favoriten neben „Platte slicen“ zeigen'))+('<p class="small mt">'+lx('Favoriten und eigene Kürzel werden mit dem Arbeitsplatz gespeichert. Du änderst sie im Werkzeugkasten mit')+' ')+(/Mac/.test(navigator.platform)?'⌘J':lx('Strg+J'))+'.</p>')
 return controls+appearance+toolbar
}
function workspaces(){
 if(!S.config||S.working||$('dialog[open].ws-modal'))return
 const before=normalized(S.config),list=available()
 let draft,reference,selected='current',tab='layout',imported=null
 const liveMatch=list.find(x=>JSON.stringify(x.style)===JSON.stringify(before))
 const initial={name:liveMatch?.name||'',style:before}
 const d=modal({title:lx('Arbeitsplätze'),subtitle:lx('Oberfläche, Favoriten und eigene Tastenkürzel'),width:1056,icon:'panels-top-left',cls:'ws-modal',
 body:'<div class="ws-wrap"><aside class="ws-list"></aside><div class="ws-content"><main><div class="ws-tabs segment">'+[['layout',lx('Aufteilung'),'panels-top-left'],['theme',lx('Farben'),'palette'],['bar',lx('Werkzeuge'),'wrench']].map(([key,title,icon])=>'<button type="button" data-ws-tab="'+key+'">'+ic(icon,15)+title+'</button>').join('')+'</div><div class="ws-settings"></div></main>'+
 '<aside class="ws-preview"><div data-ws-mini></div><div class="ws-naming">'+field(lx('Name für eine eigene Vorlage'),('<input name="name" maxlength="55" placeholder="'+lx('z. B. Meine Werkbank')+'">'))+
 '<button type="button" class="btn full" data-ws-save>'+ic('save',16)+(lx('Vorlage speichern')+'</button><button type="button" class="btn ghost small full" data-ws-delete>')+ic('trash-2',15)+(lx('Vorlage löschen')+'</button></div><p class="small">'+lx('Deine Modelle, Drucker und Druckwerte bleiben unverändert.')+'</p></aside></div></div>'),
 foot:'<button type="button" class="btn ghost" data-ws-import>'+ic('upload',16)+(lx('Einlesen')+'</button><button type="button" class="btn ghost" data-ws-export>')+ic('download',16)+(lx('Teilen …')+'</button><small class="ws-feedback grow" role="status"></small>')+confirmFoot(lx('Anwenden')),
 submit:async()=>{
  valid()
  const next=normalized(draft)
  const recent=clean(S.config.toolbox).recent
  Object.assign(S.config,next,{toolbox:{...next.toolbox,recent}})
  S.mode=next.mode;S.filterText='';S.onlyChanged=false
  theme();repaint('all')
  await saveSoon(true)
  toast(lx('Arbeitsplatz angewendet.'))
 }})
 const get=selector=>$(selector,d),slot=get('.ws-settings'),name=get('[name=name]'),note=get('.ws-feedback'),nav=get('.ws-list')
 const input=key=>get('[name="'+key+'"]')
 const item=id=>id==='current'?initial:id==='import'?imported:id.startsWith('b')?templates[+id.slice(1)]:list[+id.slice(1)]
 const status=(text,bad=false)=>{note.textContent=text;note.classList.toggle('warn',bad)}
 const changed=()=>JSON.stringify([layoutName(name.value),draft])!==reference
 const track=()=>{reference=JSON.stringify([layoutName(name.value),draft])}
 const allowSwitch=async()=>!changed()||await ask(lx('Entwurf verwerfen?'),lx('Deine letzten Änderungen an dieser Ansicht wurden noch nicht als Vorlage gespeichert.'),lx('Verwerfen'))
 const valid=()=>{
  if(draft.nightSchedule&&(!draft.nightStart||!draft.nightEnd||draft.nightStart===draft.nightEnd)){
   openTab('theme')
   throw Error(lx('Unterschiedliche Start- und Endzeiten wählen.'))
  }
 }
 function renderList(){
  const row=(id,icon,label,small='')=>'<button type="button" class="ws-layout" data-layout="'+id+'" aria-pressed="'+(id===selected)+'">'+ic(icon,17)+'<span><b class="clip">'+h(label)+'</b>'+(small?'<small>'+h(small)+'</small>':'')+'</span></button>'
  nav.innerHTML=row('current','monitor',lx('Aktuelle Ansicht'))+(imported?row('import','file-input',imported.name,lx('Aus Datei')):'')+('<h4>'+(isEnglish()?'Presets':'Vorlagen')+'</h4>')+templates.map((t,i)=>row('b'+i,t.icon,lx(t.name),lx(t.description))).join('')+('<h4>'+lx('Meine Arbeitsplätze')+'</h4>')+(list.length?list.map((x,i)=>row('s'+i,'bookmark',x.name)).join(''):('<p class="small">'+lx('Speichere rechts deine erste eigene Vorlage.')+'</p>'))
 }
 function openTab(k){
  tab=k
  for(const node of $$('[data-ws-section]',d))node.hidden=node.dataset.wsSection!==tab
  for(const node of $$('[data-ws-tab]',d)){
   const active=node.dataset.wsTab===k
   node.classList.toggle('active',active)
   node.setAttribute('aria-pressed',String(active))
  }
  slot.scrollTop=0
 }
 function paint(){
  get('[data-ws-mini]').innerHTML=mini(draft)
  get('[data-ws-size]').textContent=draft.railWidth?draft.railWidth+' px':lx('Automatisch')
  get('[data-ws-default]').disabled=!draft.railWidth
  const dark=draft.systemTheme?'system':draft.theme
  for(const b of $$('[data-color-mode]',d)){
   b.classList.toggle('active',b.dataset.colorMode===dark)
   b.setAttribute('aria-pressed',String(b.dataset.colorMode===dark))
  }
  for(const b of $$('[data-color]',d))b.setAttribute('aria-pressed',String(b.dataset.color===(draft.accent||'')))
  for(const k of ['nightStart','nightEnd'])input(k).disabled=!draft.nightSchedule
  input('shadows').disabled=draft.graphics==='low'
  get('[data-ws-delete]').hidden=!selected.startsWith('s')
  get('[data-ws-save]').disabled=!layoutName(name.value)
 }
 function pick(id){
  const found=item(id)
  if(!found)return
  selected=id
  draft=normalized(found.style)
  name.value=found.name
  renderList()
  slot.innerHTML=settings(draft).replaceAll(' data-f=', ' data-ws-input=')
  track();openTab(tab);paint();status('')
  $('[aria-pressed=true]',nav)?.scrollIntoView({block:'nearest'})
 }
 function read(e){
  const a=e.target,k=a.name
  if(k==='tools')draft.hiddenTools=$$('[name=tools]',d).filter(n=>!n.checked).map(n=>n.value)
  else if(k==='show')draft.toolbox.show=a.checked
  else if(k==='railWidth')draft.railWidth=+a.value
  else if(k&&Object.hasOwn(draft,k))draft[k]=a.type==='checkbox'?a.checked:a.value
  else if(k!=='name')return
  paint();status('')
 }
 d.addEventListener('input',read)
 d.addEventListener('change',read)
 async function save(){
  valid()
  const title=layoutName(name.value)
  if(!title)throw Error(lx('Einen Namen für die Vorlage eingeben.'))
  const index=list.findIndex(x=>x.name.toLowerCase()===title.toLowerCase())
  if(index<0&&list.length>=maxLayouts)throw Error((lx('Höchstens')+' ')+maxLayouts+(' '+lx('eigene Arbeitsplätze.')))
  if(index>=0&&!await ask(lx('Vorlage ersetzen?'),isEnglish()?'Replace “'+list[index].name+'” with this view?':'„'+list[index].name+'“ mit dieser Ansicht überschreiben?',lx('Ersetzen')))return
  const entry={name:title,style:normalized(draft)},i=index<0?list.length:index
  list[i]=entry
  S.config.layouts=normalizeLayouts(list,clean)
  await saveSoon(true);pick('s'+i)
  status(lx('Gespeichert. „Anwenden“ aktiviert die Vorlage.'))
 }
 async function remove(){
  if(!selected.startsWith('s'))return
  const n=+selected.slice(1)
  if(!await ask(lx('Vorlage löschen?'),isEnglish()?'Remove “'+list[n].name+'” from your presets? Your current view will stay in place.':'„'+list[n].name+'“ aus deinen Vorlagen entfernen? Die aktuelle Ansicht bleibt bestehen.',lx('Löschen')))return
  list.splice(n,1)
  S.config.layouts=normalizeLayouts(list,clean)
  await saveSoon(true);pick('current')
 }
 async function readFile(){
  if(!await allowSwitch())return
  const item=await api.chooseFiles('backup')
  const bytes=item?.files?.[0]?.data
  if(!bytes)return
  imported=decodeLayout(bytes,clean)
  pick('import')
  status(lx('Vorschau geladen. Vor dem Anwenden prüfen.'))
 }
 async function share(){
  valid()
  const label=layoutName(name.value)||lx('Mein Arbeitsplatz')
  const data=encodeLayout(label,draft,clean)
  if(await api.saveFile({name:label+'-Kite',format:'json',data}))status(lx('Ansicht ohne Drucker- oder Projektdaten exportiert.'))
 }
 d.addEventListener('click',async e=>{
  const b=e.target.closest('button')
  if(!b||b.disabled||!d.open||d.busy)return
  const {layout,wsTab,colorMode,color}=b.dataset
  try{
   if(layout){if(layout!==selected&&await allowSwitch())pick(layout);return}
   if(wsTab){openTab(wsTab);return}
   if(b.hasAttribute('data-ws-save')){await save();return}
   if(b.hasAttribute('data-ws-delete')){await remove();return}
   if(b.hasAttribute('data-ws-import')){await readFile();return}
   if(b.hasAttribute('data-ws-export')){await share();return}
   if(b.hasAttribute('data-ws-default')){draft.railWidth=0;input('railWidth').value=({compact:315,normal:344,large:380})[draft.density]}
   else if(colorMode){draft.systemTheme=colorMode==='system';if(!draft.systemTheme)draft.theme=colorMode}
   else if(color!==undefined)draft.accent=color||null
   else return
   input('accent').value=draft.accent||defaultAccents[activeScheme(draft,currentDark())]
   paint();status('')
  }catch(e){status(err(e),true)}
 })
 pick('current')
}
function syncScheme(){
 if(!S.config||!S.renderer||$('dialog.welcome[open],dialog.app-preferences[open]'))return
 if(activeScheme(S.config,currentDark())!==S.uiTheme)theme()
}
export function registerWorkspaces(){
 use({workspaces})
 // Re-evaluate on resume and system theme changes. The timer never renders unless the scheme changes.
 matchMedia('(prefers-color-scheme: dark)').addEventListener('change',syncScheme)
 window.addEventListener('focus',syncScheme)
 document.addEventListener('visibilitychange',syncScheme)
 setInterval(()=>{if(!document.hidden&&S.config?.nightSchedule)syncScheme()},15000)
}
