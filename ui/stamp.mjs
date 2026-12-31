import {SVGLoader} from '../lib/loaders/SVGLoader.js'
import {cleanLoop,planarBounds,serialLabels} from '../core/artwork.mjs'
import {extent} from '../core/inspect.mjs'
import {S,api,$,$$,uid,h,ic,ib,chip,opt,field,hint,tag,numberInput,toggle,modal,confirmFoot,btn,ask,clamp,fmt,use,call,toast,err,clone,color,shortMat} from './base.mjs'
import {world,makeModel,edit,appendModels,ground,groupOf,center,arrange,combined,bed,select,nextPlate,process,checkPlate} from './document.mjs'
import {PartView} from './part-view.mjs'
import {fonts} from './fonts.mjs'
import {labelRecipe} from '../core/recipe.mjs'
import {consent,replaceDesign} from './recipes.mjs'
const modes={raise:'Erhaben',engrave:'Graviert',inlay:'Bündige Einlage'}
const newName=(what,message)=>what==='text'?message.trim().slice(0,55):what==='qr'?'QR-Code':'Vektormotiv'
const signs={text:['Schrift','type'],qr:['QR-Code','qr-code'],svg:['Grafik','shapes']}
const accuracy={'1.5':'Schnell · 1,5 mm','0.75':'Normal · 0,75 mm','0.38':'Fein · 0,38 mm'}
const group=(key,label='')=>'<section class="label-block" data-stamp="'+key+'">'+(label?'<h3>'+label+'</h3>':'')
const number=(key,label,value,lo,hi,unit='mm')=>field(label,numberInput(key,value,lo,hi,'any',unit,'required'))
const list=(key,values,selected)=>'<select name="'+key+'">'+Object.entries(values).map(([v,t])=>opt(v,t,selected)).join('')+'</select>'
const selector=(key,values,selected)=>'<div class="label-choices">'+Object.entries(values).map(([v,[text,icon]])=>'<label><input type="radio" name="'+h(key)+'" value="'+h(v)+'" '+(selected===v?'checked':'')+'>'+ic(icon,16)+'<b>'+h(text)+'</b></label>').join('')+'</div>'
const control=(key,title,icon)=>'<button type="button" class="ib" data-cmd="'+key+'" data-tip="'+h(title)+'" aria-label="'+h(title)+'">'+ic(icon,16)+'</button>'
function vectorDesign(file){
 const raw=new TextDecoder().decode(file.data)
 if(/<!DOCTYPE|<!ENTITY|<script|<foreignObject|<image|<use|(?:xlink:)?href\s*=|url\(|@import/i.test(raw.replace(/<!DOCTYPE\s+svg\s+PUBLIC[^>]*>/i,'')))throw Error('Für ein Motiv bitte eigenständige SVG-Pfade mit Füllung wählen.')
 const loader=new SVGLoader()
 const {paths}=loader.parse(raw)
 if(paths.length>2400)throw Error('SVG vor dem Öffnen vereinfachen.')
 const loops=[]
 for(const path of paths){
  const style=path.userData?.style
  if(style?.fill==='none'||style?.fillOpacity===0||style?.opacity===0||style?.visibility==='hidden')continue
  for(const s of SVGLoader.createShapes(path)){
   const {shape,holes}=s.extractPoints(12)
   const xy=p=>p.map(({x,y})=>[x,-y])
   loops.push(cleanLoop(xy(shape)))
   for(const hole of holes)loops.push(cleanLoop(xy(hole),false))
  }
 }
 planarBounds(loops)
 return loops
}
function brightness(hex){
 const n=parseInt(color(hex).slice(1),16)
 const [r,g,b]=[n>>16,(n>>8)&255,n&255].map(v=>(v/255)**2.2)
 return .2126*r+.7152*g+.0722*b
}
function contrast(a,b){
 const levels=[a,b].map(x=>brightness(S.tools[x-1]?.color)+.05)
 return Math.max(...levels)/Math.min(...levels)
}
const otherSlot=n=>S.tools.map((t,i)=>i+1).filter(x=>x!==n).sort((a,b)=>contrast(n,b)-contrast(n,a))[0]||n
function material(label,key,n,locked=false){
 return field(label,'<div class="label-material"><span></span><select name="'+key+'" '+(locked?'disabled':'')+'>'+S.tools.map((t,i)=>opt(i+1,(i+1)+' · '+shortMat(t.material),n)).join('')+'</select></div>')
}
function plateOptions(){
 return group('plate','Schild')+
  '<div class="grid3 mt">'+number('w','Breite',74,8,640)+number('h','Höhe',26,8,640)+number('t','Dicke',2.8,.6,80)+'</div>'+
  '<div class="grid2 mt">'+number('r','Eckradius',4,0,320)+field('Bohrung',list('holes',{none:'Ohne',left:'Links',pair:'Links und rechts'},'left'))+'</div>'+
  '<div class="grid2 mt" data-section="bore">'+number('dia','Durchmesser',4.5,1,25)+'</div></section>'
}
function surfaceOptions(hit){
 const face={...(hit?{picked:'Angeklickte Stelle'}:{}),top:'Oben',front:'Vorne',right:'Rechts',left:'Links',back:'Hinten',bottom:'Unten'}
 const shape={flat:'Ebene',skin:'Oberfläche folgen',cylinder:'Rund um Z'}
 return group('surface','Auflage')+'<div class="grid2 mt">'+field('Ansicht',list('face',face,hit?'picked':'top'))+field('Anlegen',list('shape',shape,hit?'skin':'flat'))+'</div>'+
  '<div data-section="curved" class="grid2 mt">'+field('Auflösung',list('accuracy',accuracy,.75))+'<div data-section="arc">'+number('radius','Radius · 0 für Auto',0,0,2000)+'</div></div>'+
  '<p data-section="arc" class="small mt">Für eine senkrechte Außenwand. Bei 0 nutzt die App die Mitte des Bauteils als Achse.</p></section>'
}
function frontPanel(){
 return '<div class="label-show"><div class="label-stage"><div class="label-camera">'+control('reset','Gesamtansicht','box')+control('orthogonal','Senkrecht zur Fläche','scan')+control('explode','Einlage getrennt zeigen','layers-3')+'</div>'+
  '<div class="label-frame-status"></div><div class="label-legend"></div></div>'+
  '<div class="label-information"><div class="label-metrics"></div><div class="label-messages"></div>'+
  '<div class="line"><small>Links drehen · Rechts verschieben · Rad zoomen</small><span class="label-index" hidden><span>Vorschau</span><select aria-label="Schild in der Vorschau"></select></span></div></div></div>'
}
function optionsPanel({badge,hit,m,kind,width,baseSlot,inkSlot,revision}){
 const multi=S.tools.length>1,mode=multi?'inlay':'raise'
 return '<div class="label-editor">'+selector('kind',signs,kind)+
  '<div class="mt" data-section="content">'+field('Inhalt','<textarea name="message" rows="2" maxlength="8500" spellcheck="false">'+(kind==='qr'?'Bauteil 01':badge?'WERKSTATT':'Slicer')+'</textarea>')+
  (badge&&!revision?'<div class="mt row">'+toggle('batch',false,'Eine Zeile pro Schild')+'<span class="grow"></span><button type="button" class="btn small" data-cmd="numbers">'+ic('list-ordered',15)+'Nummerieren</button></div>':'')+'</div>'+
  '<div data-section="text" class="mt">'+field('Schriftart','<div class="row gap6">'+list('font',fonts,'inter_semibold')+control('font','Eigene TTF- oder OTF-Datei öffnen','folder-open')+'</div>')+'</div>'+
  '<div data-section="qr" class="mt">'+field('Fehlerkorrektur',list('level',{L:'L · niedrig',M:'M · mittel',Q:'Q · hoch',H:'H · sehr hoch'},'M'))+
  '<p class="small mt">Die Breite enthält vier freie Module je Seite. Keine vertraulichen Daten in einen QR-Code schreiben.</p>'+
  '<div class="mt">'+field('Unterschrift · optional','<textarea rows="1" name="caption" maxlength="2400" placeholder="Eine Zeile für alle oder eine je Code"></textarea>')+'</div></div>'+
  '<div data-section="svg" class="mt"><button type="button" data-cmd="vector" class="btn full">'+ic('folder-open',16)+'<span class="clip">Gefüllte SVG öffnen</span></button><p class="small mt">Alle gefüllten Pfade ergeben ein einfarbiges Motiv.</p></div>'+
  '<div class="grid2 mt">'+number('width','Motivbreite',width,.8,640)+number('depth','Tiefe oder Höhe',.8,.08,40)+'</div>'+
  (badge?'<div class="mt">'+toggle('fit',true,'Bei Platzmangel verkleinern')+'</div>':'')+
  group('material')+field('Verfahren',list('method',multi?modes:{raise:modes.raise,engrave:modes.engrave},mode))+
  '<div class="grid2 mt">'+material('Grundkörper','baseSlot',baseSlot,!badge)+'<div data-section="ink">'+material('Motiv','inkSlot',inkSlot,!multi)+'</div></div>'+
  (multi?'':'<p class="small mt">Für eine farbige Einlage zuerst einen zweiten Filamentplatz einrichten.</p>')+'</section>'+
  (badge?plateOptions()+(!revision&&!S.showcase&&S.models.length?'<div class="mt">'+toggle('ownPlate',false,'Auf neuer Druckplatte anlegen')+'</div>':''):surfaceOptions(hit))+
  group('offset','Position')+'<div class="grid3 mt">'+number('dx','Seitlich',0,-900,900)+number('dy','Nach oben',0,-900,900)+number('angle','Drehung',0,-360,360,'°')+'</div></section>'+
  '<details class="label-extra"><summary>Typografie und Feinanpassung</summary>'+
  '<div data-section="type-extra" class="grid2 mt">'+field('Ausrichtung',list('align',{left:'Linksbündig',center:'Zentriert',right:'Rechtsbündig'},'center'))+number('track','Laufweite',0,-12,100,'%')+number('spacing','Zeilenabstand',1.45,.5,4,'×')+number('slant','Neigung',0,-40,40,'°')+'</div>'+
  '<div class="grid2 mt" data-section="shape-extra">'+number('stretch','Vertikal',100,15,500,'%')+number('weight','Konturversatz',0,-6,6)+'</div>'+
  '<div class="mt">'+toggle('mirror',false,'Motiv spiegeln')+'</div></details>'+
  (badge?'<div class="label-block" data-section="recipe">'+toggle('editable',true,'Text im Projekt bearbeitbar speichern')+'<p class="small mt">Inhalt und Einstellungen liegen im .slicer-Projekt im Klartext vor. Eigene Schriftdateien und SVG werden nur als Geometrie übernommen.</p></div>':'')+'</div>'
}
function batchPlace(models){
 const original=S.plate
 appendModels(models,{keep:true})
 let page=original,moved=0
 for(let run=0;run<=48;run++){
  const left=arrange(page,{only:models,gap:S.config.spacing??6,rotate:S.config.allowTurn!==false}).flat()
  if(!left.length)break
  if(left.length===page.models.length||run>=47||S.plates.length>=96)throw Error('Schild passt nicht auf die freie Druckfläche. Abmessungen oder Spülturm prüfen.')
  const set=new Set(left)
  page.models=page.models.filter(x=>!set.has(x))
  page=nextPlate();page.models=left
  moved++
 }
 if(!original.models.some(m=>models.includes(m)))S.current=S.plates.length-moved
 const onPlate=S.models.filter(x=>models.includes(x)),first=onPlate[0]
 if(!first)throw Error('Es konnte kein Schild angeordnet werden.')
 select(groupOf(first),false)
 return moved
}
function keepModel(m){return m.locked||m.hidden||!m.printable||m.role!=='part'}
const annotated=m=>Object.values(m.paint||{}).some(v=>v&&Object.keys(v).length)
async function openStamp({picked,hit,badge=false,kind='text',spools=null,revision=null}={}){
 if(S.view!=='prepare')await call('navigate','prepare')
 let m=picked||S.picked||S.models.find(x=>!keepModel(x))
 if(!badge&&(!m||keepModel(m)))throw Error('Ein sichtbares, druckbares und entsperrtes Bauteil auswählen.')
 if(badge)m=null
 const source=m?world(m):null
 const bounds=source&&extent(source)
 const baseSlot=m?.slot||S.slot||1,inkSlot=otherSlot(baseSlot)
 const width=badge?(kind==='qr'?36:49):Math.max(3,Math.floor(Math.min(60,bounds.w*.57,bounds.d*1.35)))
 const initial={m,hit,badge,kind,width,baseSlot,inkSlot,revision}
 const title=revision?'Schild bearbeiten':spools?'Spulenanhänger':badge?'Schilder und QR-Codes':'Oberfläche beschriften'
 const text=badge?'Schild einfügen':'Bauteil ändern'
 const body=frontPanel()+optionsPanel(initial)
 const foot='<span class="label-foot small muted grow"></span>'+confirmFoot(text,badge?'plus':'check')
 let view,worker,loaded=false,inFlight=false,timeout,delay,version=0,last,custom,graphic,active=false,spread=false,closed=false,angleKey='',ticket
 const d=modal({title,subtitle:revision?'Maße vor der Skalierung · Ausrichtung bleibt erhalten':badge?'Einzelstück oder Serie · mit und ohne Aufhängung':m.name,body,foot,icon:badge?'tags':'type',width:1060,cls:'label-maker',submit:accept,onClose:()=>{
  closed=true;clearTimeout(delay);terminate();view?.dispose()
 }})
 const find=s=>$(s,d)
 const control=k=>find('[name='+k+']')
 const value=k=>control(k)?.value
 const num=k=>+value(k)
 const checked=k=>!!control(k)?.checked
 const cm=k=>find('[data-cmd='+k+']')
 const go=find('[type=submit]')
 const currentKind=()=>find('input[name=kind]:checked').value
 const status=find('.label-frame-status')
 const note=find('.label-foot')
 const listSelect=find('.label-index select')
 const slot=()=>({baseSlot:num('baseSlot'),inkSlot:num('inkSlot')})
 const stock=i=>S.tools[i-1]
 function terminate(){
  clearTimeout(timeout)
  if(worker){worker.terminate();worker=null}
  loaded=inFlight=false
  if(ticket){ticket.reject(Error('Abgebrochen'));ticket=null}
 }
 function sequence(){
  const raw=value('message')
  if(currentKind()==='svg')return ['']
  if(checked('batch'))return raw.replace(/\r/g,'').split('\n').map(s=>s.trim()).filter(Boolean)
  return [raw]
 }
 function section(k,visible){
  for(const node of $$('[data-section="'+k+'"]',d)){
   node.hidden=!visible
   for(const input of $$('input,textarea,select',node)){
    if(input.name==='inkSlot'&&S.tools.length<2)continue
    input.disabled=!visible
   }
  }
 }
 function update(){
  const kind=currentKind(),text=kind==='text',qr=kind==='qr',multi=S.tools.length>1
  section('text',text);section('qr',qr);section('svg',kind==='svg')
  section('recipe',kind==='qr'||text&&value('font')!=='custom')
  section('content',kind!=='svg');section('type-extra',text);section('shape-extra',!qr)
  section('ink',value('method')!=='engrave'&&multi)
  section('curved',value('shape')!=='flat')
  section('arc',value('shape')==='cylinder')
  section('bore',value('holes')!=='none')
  const entries=sequence()
  listSelect.parentElement.hidden=entries.length<=1
  if(listSelect.options.length!==entries.length&&entries.length<=48){
   const selected=clamp(+listSelect.value||0,0,entries.length-1)
   listSelect.innerHTML=entries.map((_,i)=>opt(i,(i+1)+' / '+entries.length,selected)).join('')
  }
  go.textContent=''
  go.innerHTML=revision?ic('check',16)+'Schild aktualisieren':ic(badge?'plus':'check',16)+(badge?(entries.length>1?entries.length+' Schilder einfügen':'Schild einfügen'):'Bauteil ändern')
  for(const label of $$('.label-material',d)){
   const idx=+$('select',label).value
   $('span',label).innerHTML=chip(stock(idx)?.color,idx)
  }
  const inlay=value('method')==='inlay'
  if(inlay&&num('baseSlot')===num('inkSlot')&&multi){
   control('inkSlot').value=otherSlot(num('baseSlot'))
   update()
  }
  if(revision)note.textContent='Grundkörper und Motiv werden gemeinsam aktualisiert.'
  else if(qr&&spools)note.textContent='Die lokale Spulen-ID ist im gedruckten Code enthalten.'
  else if(m&&annotated(m))note.textContent='Ein neues Netz ersetzt die Bemalung dieses Teils.'
  else note.textContent=badge&&entries.length>1?'Die Serie wird bei Bedarf auf zusätzliche Druckplatten verteilt.':'Die Form bleibt über Rückgängig erreichbar.'
 }
 function options(all=false){
  const kind=currentKind()
  const entries=sequence()
  if(!entries.length||entries.length>48)throw Error('Für eine Serie eine bis 48 Zeilen eingeben.')
  const index=Math.min(entries.length-1,+listSelect.value||0)
  const {baseSlot,inkSlot}=slot()
  const opts={width:num('width'),depth:num('depth'),mode:value('method'),shape:value('shape')||'flat',radius:num('radius')||0,
   dx:num('dx'),dy:num('dy'),angle:num('angle'),mirror:checked('mirror'),weight:num('weight'),stretch:num('stretch')/100,
   accuracy:num('accuracy')||.75,fit:checked('fit'),separate:inkSlot!==baseSlot,nozzle:S.meta.nozzle||.4,skin:parseFloat(process().layer_height)||.2}
  const design={kind,level:value('level'),font:value('font'),track:num('track')/100,spacing:num('spacing'),slant:num('slant'),align:value('align')}
  if(kind==='qr'){
   const captions=value('caption').trim().split(/\r?\n/).map(x=>x.trim())
   if(captions.length!==1&&captions.length!==entries.length)throw Error('Eine gemeinsame Unterschrift oder eine Zeile je Schild angeben.')
   const list=entries.map((_,i)=>captions[captions.length===1?0:i])
   design.captions=all?list:[list[index]]
  }
  if(kind==='svg'){
   if(!graphic)throw Error('Öffne eine SVG-Datei mit gefüllten Konturen.')
   design.loops=graphic
  }
  if(kind==='text'&&design.font==='custom')design.custom=custom
  const base=badge?{w:num('w'),h:num('h'),r:num('r'),t:num('t'),dia:num('dia'),holes:value('holes')}:null
  return {opts,design,base,place:{face:value('face'),hit},entries:all?entries:[entries[index]]}
 }
 function busy(on){
  active=on
  $('.label-editor',d).inert=on;listSelect.disabled=on
  go.disabled=on||!last
 }
 function submitWorker(params,signal){
  if(inFlight)terminate()
  return new Promise((resolve,reject)=>{
   ticket={resolve,reject}
   if(!worker){
    worker=new Worker('/ui/stamp-worker.mjs',{type:'module'})
    worker.onerror=e=>{reject(Error(e.message||'Vorschau konnte nicht geladen werden.'));terminate()}
   }
   inFlight=true
   worker.onmessage=({data})=>{
    if(data.id!==signal)return
    if(data.progress){
     status.innerHTML=ic('loader-circle',15,'spin')+'Schild '+data.progress+' / '+data.total
     return
    }
    clearTimeout(timeout)
    inFlight=false;ticket=null
    if(data.error)reject(Error(data.error))
    else resolve(data.list)
   }
   timeout=setTimeout(()=>{reject(Error('Berechnung dauert zu lange. Bitte das Motiv vereinfachen.'));terminate()},params.entries.length>1?135000:30000)
   worker.postMessage({id:signal,...params,...(loaded?{}:{source})})
   loaded=true
  })
 }
 function show(result,params){
  const {baseSlot,inkSlot}=slot()
  const key=params.place.face+':'+params.opts.shape
  const items=result.parts.map((points,i)=>({points,color:stock(i?inkSlot:baseSlot).color}))
  view.set(items,result.frame,{reset:angleKey!==key||badge&&(Math.abs((view.size?.x||0)-params.base.w)>1||Math.abs((view.size?.y||0)-params.base.h)>1),layer:.24})
  angleKey=key
  cm('explode').hidden=items.length<2
  if(items.length<2)spread=false
  cm('explode').classList.toggle('accent',spread)
  view.explode(spread)
  const metrics=result.detail
  const metric=(label,v)=>'<div><small>'+label+'</small><b>'+v+'</b></div>'
  find('.label-metrics').innerHTML=metric('Motiv · mm',fmt(metrics.width,2)+' × '+fmt(metrics.height,2))+
   metric(metrics.pitch?'QR-Modul':params.opts.mode==='raise'?'Höhe':'Tiefe',fmt(metrics.pitch||params.opts.depth,2)+' mm')+
   metric('Volumen',fmt(metrics.volume/1000,2)+' cm³')
  const notes=[...result.warnings]
  if(metrics.pitch&&(items.length<2||brightness(stock(baseSlot).color)<brightness(stock(inkSlot).color)||contrast(baseSlot,inkSlot)<3))notes.push('Am besten lesbar mit dunklem Motiv auf hellem Grund. Den gedruckten Code testen.')
  if(metrics.partBounds.some(b=>b.minZ<-.03)&&m)notes.push('Das Ergebnis reicht unter das Bett. Die gesamte Baugruppe wird aufgesetzt.')
  find('.label-messages').innerHTML=notes.map(s=>hint(s,'triangle-alert','warn')).join('')
  status.innerHTML=ic('circle-check',15)+(metrics.relief>.02?'Höhenausgleich · '+fmt(metrics.relief,2)+' mm':items.length>1?'2 geschlossene Körper':'Volumen berechnet')
  status.classList.remove('warn')
  find('.label-legend').innerHTML=items.map((it,i)=>'<span>'+chip(it.color,i?inkSlot:baseSlot,'tiny')+(i?'Motiv':'Grundkörper')+'</span>').join('')
 }
 function warn(e){
  last=null;go.disabled=true
  status.innerHTML=ic('triangle-alert',15)+'Bitte prüfen'
  status.classList.add('warn')
  find('.label-messages').innerHTML=hint(err(e),'triangle-alert','warn')
  find('.label-stage').classList.add('invalid')
  find('.label-metrics').innerHTML=''
 }
 async function rebuild(turn){
  try{
   const params=options()
   const [result]=await submitWorker(params,turn)
   if(closed||turn!==version)return
   show(result,params)
   find('.label-stage').classList.remove('invalid')
   last={result,params}
   go.disabled=false
  }catch(e){if(!closed&&turn===version)warn(e)}
 }
 function schedule(immediate=false){
  if(closed||active)return
  clearTimeout(delay)
  const turn=++version
  last=null;go.disabled=true
  update()
  if(!find('form').checkValidity()){warn(Error('Eingaben auf der rechten Seite prüfen.'));return}
  status.classList.remove('warn')
  status.innerHTML=ic('loader-circle',15,'spin')+'Vorschau wird berechnet …'
  delay=setTimeout(()=>rebuild(turn),immediate?0:260)
 }
 async function accept(){
  if(!last||closed||active)return false
  if(m&&(!S.models.includes(m)||m.locked||world(m)!==source))throw Error('Das Ausgangsmodell hat sich geändert. Werkzeug erneut aufrufen.')
  if(m&&annotated(m)&&!await ask('Bemalung dieses Bauteils ersetzen?','Die neue Oberfläche bekommt ein neues Dreiecksnetz. Die bisherige Flächenbemalung dieses Bauteils entfällt. Über Rückgängig erhältst du den ursprünglichen Stand.','Bauteil ändern'))return false
  if(!await consent(revision))return false
  busy(true)
  try{
   const params=options(true)
   const {baseSlot,inkSlot}=slot()
   const results=params.entries.length>1?await submitWorker(params,++version):[last.result]
   if(closed||!d.open)return false
   const created=[]
   let moved=0
   for(const [i,result] of results.entries()){
    const name=badge&&!checked('editable')&&params.design.kind==='text'?'Schriftzug':newName(params.design.kind,params.entries[i])
    const label=badge?(params.entries.length>1&&!/^\d+[\s.·_-]/.test(name)?String(i+1).padStart(2,'0')+' · ':'')+name:m.name
    const id=m?.group||(result.parts.length>1?uid():null)
    for(const [j,points] of result.parts.entries()){
     const props={placed:true,slot:j?inkSlot:baseSlot,group:id}
     if(badge&&checked('editable')){
      props.recipe=labelRecipe(find('form'),params,i,j,result.parts.length>1)
     }
     if(m&&!j)Object.assign(props,{id:m.id,settings:clone(m.settings),volumeSettings:clone(m.volumeSettings),heights:clone(m.heights),ranges:clone(m.ranges)})
     created.push(makeModel(points,j?'Motiv · '+name:label,props))
    }
   }
   edit(revision?'Schild bearbeiten':badge?'Schilder einfügen':'Oberfläche beschriften',()=>{
    if(revision)replaceDesign(revision,created)
    else if(badge){
     if(checked('ownPlate')){
      if(S.plates.length>=96)throw Error('Für die Schilder ist keine weitere Druckplatte verfügbar.')
      nextPlate(spools?'Spulenanhänger':'Schilder')
      S.current=S.plates.length-1
     }
     moved=batchPlace(created)
    }
    else{
     const index=S.models.indexOf(m)
     S.models.splice(index,1,...created)
     const set=groupOf(created[0])
     if(combined(set,true).minZ<-.0001)ground(set)
     S.showcase=false
     select([...set.filter(x=>x!==created[0]),created[0]],false)
    }
    S.tool='select'
   },'model',badge)
   if(badge&&!revision)S.renderer.view('home')
   if(moved)toast('Serie auf '+(moved+1)+' Platten verteilt.')
   else if(results.length>1)toast(results.length+' Schilder angelegt.')
   return true
  }catch(e){if(!closed){busy(false);show(last.result,last.params);throw e}}
 }
 async function action(e){
  const cmd=e.target.closest('[data-cmd]')?.dataset.cmd
  if(!cmd)return
  try{
   if(cmd==='numbers'){
    const first=value('message').trim().split('\n')[0]
    return modal({title:'Serie nummerieren',icon:'list-ordered',width:505,body:
     field('Vorlage','<input name="template" maxlength="148" value="'+h(first)+'">','{Nr} wird durch die Nummer ersetzt. Ohne Platzhalter steht die Nummer am Ende.')+
     '<div class="grid3 mt">'+field('Start',numberInput('start',1,0,99999999,1,'','required'))+
     field('Anzahl',numberInput('count',8,1,48,1,'','required'))+
     field('Stellen',numberInput('digits',2,1,8,1,'','required'))+'</div>'+
     '<p class="small mt">Die erzeugten Zeilen ersetzen den bisherigen Inhalt in der Vorschau.</p>',
     foot:confirmFoot('Zeilen erzeugen'),submit:f=>{
      const rows=serialLabels(f.get('template'),+f.get('start'),+f.get('count'),+f.get('digits'))
      control('message').value=rows.join('\n')
      control('batch').checked=true
      schedule(true)
     }})
   }
   if(cmd==='reset'||cmd==='orthogonal')return view.reset(cmd==='orthogonal')
   if(cmd==='explode'){spread=!spread;view.explode(spread);cm('explode').classList.toggle('accent',spread);return}
   if(cmd==='font'){
    const file=await api.chooseFiles('font')
    if(!file||closed)return
    custom=new Uint8Array(file.data)
    control('font').innerHTML=listOptions(fonts,file.name)
    control('font').value='custom'
    schedule(true)
   }
   if(cmd==='vector'){
    const file=await api.chooseFiles('vector')
    if(!file||closed)return
    graphic=vectorDesign(file)
    $('span',cm('vector')).textContent=file.name
    schedule(true)
   }
  }catch(e){toast(err(e),'error')}
 }
 function listOptions(fonts,extra){return Object.entries({...fonts,custom:extra}).map(([k,v])=>opt(k,v)).join('')}
 function defaults(kind){
  if(!badge)return
  const qr=kind==='qr'
  control('w').value=qr?'46':'74'
  control('h').value=qr?'46':'26'
  control('width').value=qr?'36':'49'
  control('holes').value=qr?'none':'left'
  if(qr&&S.tools.length>1){
   const order=S.tools.map((x,i)=>({n:i+1,v:brightness(x.color)})).sort((a,b)=>a.v-b.v)
   control('baseSlot').value=order.at(-1).n
   control('inkSlot').value=order[0].n
   control('method').value='inlay'
  }
 }
 if(kind==='qr')defaults('qr')
 if(revision){
  const {base,ink}=revision
  const {values,message,caption}=base.recipe
  for(const [key,val] of Object.entries({...values,message,caption})){
   const el=control(key)
   if(!el||val==null)continue
   if(el.type==='checkbox')el.checked=val
   else if(el.tagName!=='SELECT'||[...el.options].some(o=>o.value===val))el.value=val
  }
  control('baseSlot').value=base.slot
  control('inkSlot').value=ink?.slot||base.slot
  if(!ink&&value('method')==='inlay')control('method').value='raise'
 }
 if(spools?.length){
  control('message').value=spools.map(s=>'slicer-spool:'+s.id).join('\n')
  control('caption').value=spools.map(s=>s.type.slice(0,8)+' · '+s.id.slice(0,6).toUpperCase()).join('\n')
  control('batch').checked=spools.length>1
  for(const [k,v] of Object.entries({holes:'left',dia:4,w:55,h:55,t:2,width:43,depth:.72}))control(k).value=v
  if(control('ownPlate'))control('ownPlate').checked=true
 }
 d.addEventListener('click',action)
 const editor=find('.label-editor')
 editor.oninput=e=>{
  const key=e.target.name
  if(key==='kind')defaults(currentKind())
  if(key==='baseSlot'&&value('method')==='inlay'&&num('baseSlot')===num('inkSlot'))control('inkSlot').value=otherSlot(num('baseSlot'))
  if(key==='method'&&value('method')==='inlay'&&num('baseSlot')===num('inkSlot'))control('inkSlot').value=otherSlot(num('baseSlot'))
  schedule()
 }
 editor.onchange=e=>{if(e.target.type==='file')schedule()}
 listSelect.onchange=()=>schedule(true)
 try{
  view=new PartView(find('.label-stage'))
  cm('explode').hidden=true
  schedule(true)
 }catch(e){d.close();throw e}
}
export function registerStamps(){
 use({
  plaque:kind=>openStamp({badge:true,kind:kind==='qr'?'qr':'text'}),
  reviseLabel:revision=>openStamp({badge:true,kind:revision.base.recipe.kind,revision}),
  makeSpoolPlaques:spools=>openStamp({badge:true,kind:'qr',spools}),
  stampTop:()=>openStamp(),
  stampHit:hit=>{
   if(!hit?.m)return
   if(keepModel(hit.m))throw Error('Die Beschriftung benötigt ein entsperrtes Druckteil.')
   const point=hit.point.toArray(),normal=hit.normal.toArray()
   return openStamp({picked:hit.m,hit:{point,normal}})
  }
 })
}
