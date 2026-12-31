import {$,$$,api,S,ic,ib,btn,act,tag,field,modal,h,fmt,clamp,clone,uid,call,run,emit,on,use,saveSoon,toast,time,grams,menu,menuItem,textPrompt,ask,chip,readable,shortMat,shortProcess,opt,opts,toggle,hint,confirmFoot,submitBtn,numberInput,empty,color} from './base.mjs'
import {bed,edit,changed,record,putSetup,defaultSetup,meta,tower,shownSlots,groupOf,center,shift,ground,grouped,fit,select,process,snapshot,restore,activeProcess} from './document.mjs'
import {modeLabels,theme,header,dock,footer,plates,repaint} from './shell.mjs'
import {printerImage,displayPrinter,plateLabel,searchable} from './sidebar.mjs'
import {normalizePreset} from '../core/options.mjs'
import {remapSlots} from '../core/annotations.mjs'
import {binding,signature} from '../core/ledger.mjs'

const brand=v=>({BBL:'Bambu Lab',PrusaResearch:'Prusa Research',Custom:'Eigene Drucker',Creality:'Creality',Qidi:'QIDI'})[v]||v.replace(/_/g,' ')
const boxText=e=>[e.W,e.D,e.H].map(v=>fmt(v)).join(' × ')+' mm'
const machineDesc=e=>fmt(e.nozzle,2)+' mm Düse · '+boxText(e)
const currentInfo=()=>S.boot.catalog.find(x=>x.id===S.meta.id)
const themes=[['dark','Dunkel'],['light','Hell'],['night','Nacht']]
const modeInfo={easy:'Wähle ein Ziel. Der Slicer stellt die passenden Werte ein.',advanced:'Passe Qualität, Wände, Tempo und Stützen direkt an.',expert:'Nutze auch Spezialoptionen und einzelne Flussfaktoren.'}
const cp=(s)=>String(s).toLowerCase().replace(/[\W_\s]+/g,'').trim()
export async function activatePrinter(id,preset,initial=false){
 const e=await meta(id)
 if(e.block)throw Error('Profil deaktiviert · '+e.block)
 if(!preset&&id===S.meta.id&&!S.setup.preset)return
 const prev=bed(),current=S.setup
 let before=snapshot()
 let oldColorCount=0
 for(let p of S.plates)oldColorCount=Math.max(oldColorCount,...shownSlots(p.models),0)
 if(oldColorCount>e.cap&&!await ask('Weniger Filamentplätze','Das ausgewählte Profil bietet '+e.cap+' Plätze. Höhere Nummern und ihre Markierungen werden auf Platz 1 abgebildet.','Profil wechseln'))return false
 try{
  const cache=S.profiles.last??={}
  cache[prev.id]=clone(S.setup)
  const values=preset?{...clone(preset.setup),preset:preset.id}:clone(cache[e.id]||{})
  if(!preset&&id===prev.id){values.machine={};delete values.preset}
  if(!preset&&values.preset&&!S.profiles.machines?.some(p=>p.id===values.preset)){delete values.preset;delete values.machine}
  const upTo=Math.min(e.cap,oldColorCount)
  if(upTo>1){
   values.tools??=defaultSetup(e).tools
   while(values.tools.length<upTo){
    const t=current.tools[values.tools.length]
    values.tools.push({material:e.fil,color:t?.color||'#66aaff',overrides:{}})
   }
  }
  putSetup(e,values)
  const next=bed()
  for(let p of S.plates){
   p.tower=null
    p.events=p.events.filter(x=>x.z<=next.H&&(x.type!=='tool'||x.tool<=S.tools.length))
    if(p.processProfile){
     const settings=normalizePreset(p.processProfile.settings,e,S.tools.length).settings
     p.processProfile={settings,process:e.proc,intent:null,processUid:null}
    }
   for(let m of p.models){
    if(m.slot>S.tools.length)m.slot=1
    remapSlots(m.paint,x=>x>S.tools.length?1:x)
    if(id!==prev.id){
     if(m.heights?.length)m.heights=m.heights.map((v,i)=>i%2?clamp(v,e.minLayer,e.maxLayer):v)
     for(let r of m.ranges||[])if(r.settings?.layer_height)r.settings.layer_height=String(clamp(+r.settings.layer_height,e.minLayer,e.maxLayer))
     for(let values of [m.settings,m.volumeSettings,...(m.ranges||[]).map(r=>r.settings)]){
      for(let k of normalizePreset(values,e,S.tools.length).ignored)delete values[k]
     }
    }
   }
   shift(p.models,next.cx-prev.cx,next.cy-prev.cy,0)
   if(S.showcase&&p.models.length)fit(p.models,next,9)
  }
  const route=S.devices.find(d=>d.profile===e.id)
  if(route)S.config.device=route.id
  S.config.recentPrinters=[e.id,...(S.config.recentPrinters||[]).filter(v=>v!==e.id)].slice(0,8)
  S.tool='select'
  if(!initial)record('Drucker wechseln',false,before)
  changed('profile');S.renderer?.view('home',true)
  if(initial)S.dirty=false
 }catch(error){restore(before);emit('reset');throw error}
 return true
}
function machineCatalog({choose,active=S.meta.id,hideSaved=false}={}){
 const manufacturer=[...new Set(S.boot.catalog.map(x=>x.v))].sort((a,b)=>brand(a).localeCompare(brand(b)))
 let filter='all',count=30
 const fav=S.config.favorites??=[]
 const content='<div class="picker-filters"><label class="search">'+ic('search',17)+'<input autofocus type="search" id="printer-query" placeholder="Modell oder Hersteller suchen" aria-label="Drucker suchen"></label>'+
 '<select aria-label="Hersteller" id="brand"><option value="">Alle Hersteller</option>'+manufacturer.map(key=>opt(key,brand(key))).join('')+'</select><select id="diameter" aria-label="Düse"><option value="">Alle Düsen</option>'+[...new Set(S.boot.catalog.flatMap(x=>x.nozzles))].filter(x=>x<=2).sort((a,b)=>a-b).map(d=>opt(d,fmt(d,2)+' mm')).join('')+'</select></div>'+
 '<div class="line picker-nav"><div class="row gap6">'+[['all','Alle'],['mine','Meine Drucker'],['fav','Favoriten'],['multi','Mehrfarbig'],['custom','Vorlagen']].map(([key,title])=>'<button type="button" class="btn small '+(key==='all'?'active':'ghost')+'" data-filter="'+key+'">'+title+'</button>').join('')+'</div><small id="picker-total"></small></div><div class="printer-grid"></div>'
 const d=modal({title:'Drucker wählen',subtitle:manufacturer.length+' Hersteller und Vorlagen · '+S.boot.catalog.filter(x=>x.passed).length+' digital geprüfte Kombinationen',icon:'printer',width:927,cls:'printer-picker',body:content,foot:'<span class="muted small grow">Die Profilprüfung verwendet ein Testmodell. Düse und Hardware am Gerät abgleichen.</span>'+btn('dismiss','Schließen')})
 const holder=$('.printer-grid',d),query=$('#printer-query',d),br=$('#brand',d),noz=$('#diameter',d)
 function draw(){
  const q=cp(query.value),v=br.value,size=+noz.value
  const machines=hideSaved?[]:S.profiles.machines||[]
  let special=machines.map(item=>({...S.boot.catalog.find(x=>x.id===item.setup.id),custom:item})).filter(x=>x.id)
  const recent=S.config.recentPrinters||[]
  let items=[...special,...S.boot.catalog].filter(e=>{
   if(q&&!cp([e.custom?.name,e.machine,e.model,e.series,e.v,brand(e.v),e.system].join(' ')).includes(q)||v&&e.v!==v||size&&e.nozzle!==size)return false
   if(filter==='mine')return e.personal||e.custom||e.id===active||S.devices.some(d=>d.profile===e.id)||recent.includes(e.id)
   if(filter==='fav')return fav.includes(e.id)
   if(filter==='multi')return e.cap>1
   if(filter==='custom')return e.v==='Custom'&&!e.custom
   return true
  })
  const score=e=>(e.block?500:0)-(e.custom?100:e.id===active?99:e.personal?97:fav.includes(e.id)?90:recent.includes(e.id)?80:0)+(e.nozzle===.4?-5:0)+(['Creality','BBL','Prusa','Elegoo','Anycubic','PrusaResearch'].includes(e.v)?-10:0)
  items.sort((x,y)=>score(x)-score(y))
  let models=new Map()
  for(let e of items){
   const key=e.custom?.id|| (e.personal?e.id:e.v+'-'+e.series)
   if(!models.has(key))models.set(key,[])
   models.get(key).push(e)
  }
  const list=[...models.values()]
  $('#picker-total',d).textContent=list.length+' Modelle'
  function render(rows){
   const el=document.createDocumentFragment()
   for(let group of rows){
    let current=group[0]
    const cell=document.createElement('article')
    cell.className='printer-entry'
    function fill(){
     let e=current
     cell.classList.toggle('picked',e.id===active&&!e.custom)
     const title=e.custom?.name||(e.personal?displayPrinter(e):e.series)
     const detail=e.custom?.setup.machine?.size
     cell.innerHTML='<div class="line"><small class="clip">'+h(brand(e.v))+'</small><div class="row gap4">'+(e.system?tag(e.system):'')+'<button type="button" class="ib tiny '+(fav.includes(e.id)?'active':'')+'" data-favorite aria-label="Favorit">'+ic('star',15)+'</button></div></div>'+
     '<button type="button" data-pick '+(e.block?'disabled':'')+'>'+printerImage(e,'large')+'<b>'+h(title)+'</b><small>'+h(detail?[detail.width,detail.depth,detail.height].join(' × ')+' mm':boxText(e))+'</small></button>'+
     '<div class="picker-row"><select aria-label="Düsendurchmesser">'+group.map((x,i)=>opt(i,x.nozzles.length>1&&new Set(x.nozzles).size>1?x.nozzles.join(' + ')+' mm':fmt(x.nozzle,2)+' mm',group.indexOf(current))).join('')+'</select>'+(e.block?'<span class="tag warn" data-tip="'+h(e.block)+'">Gesperrt</span>':btn('','Auswählen','check','small '+(e.id===active?'soft':'')))+'</div>'
     $('select',cell).onchange=e=>{current=group[+e.target.value];fill()}
     $('[data-favorite]',cell).onclick=()=>{const i=fav.indexOf(e.id);if(i===-1)fav.push(e.id);else fav.splice(i,1);saveSoon();fill()}
     const use=async()=>{
      if(e.block)return
      try{
       const done=choose?await choose(e.id,e.custom):await activatePrinter(e.id,e.custom)
       if(done!==false){d.close();if(!choose)toast('Aktiv · '+(e.custom?.name||displayPrinter(e))+' · '+fmt(e.nozzle,2)+' mm')}
      }catch(error){toast(error.message,'error')}
     }
     $('[data-pick]',cell).onclick=use
     const ok=$('.btn',cell)
     if(ok)ok.onclick=use
    }
    fill();el.append(cell)
   }
   holder.append(el)
  }
  holder.innerHTML=''
  render(list.slice(0,count))
  if(list.length>count){
   const more=document.createElement('button')
   more.className='btn more';more.type='button';more.textContent='Weitere Modelle zeigen'
   more.onclick=()=>{let start=count;count+=36;more.remove();render(list.slice(start,count));if(count<list.length)holder.append(more)}
   holder.append(more)
  }
  if(!items.length)holder.innerHTML=empty('search-x','Kein Treffer','Versuche einen kürzeren Namen oder eine andere Düse.')
 }
 const refresh=()=>{count=30;draw();holder.scrollTop=0}
 query.oninput=refresh;br.onchange=refresh;noz.onchange=refresh
 for(let el of $$('button[data-filter]',d))el.onclick=()=>{
  filter=el.dataset.filter
  for(let x of $$('[data-filter]',d)){x.classList.toggle('active',x===el);x.classList.toggle('ghost',x!==el)}
  refresh()
 }
 draw()
 return d
}
function themeChoices(value){
 return '<div class="theme-choice">'+themes.map(([id,label])=>'<button type="button" class="theme-sample '+(value===id?'chosen':'')+'" data-theme-id="'+id+'"><span class="mock-theme mock-'+id+'"><i></i><b></b><em></em><u></u></span><small>'+label+ic(value===id?'circle-check':'circle',15)+'</small></button>').join('')+'</div>'
}
function modeChoices(value){
 return '<div class="mode-choice">'+Object.entries(modeLabels).map(([id,label],i)=>'<button type="button" class="mode-card '+(value===id?'chosen':'')+'" data-mode-id="'+id+'">'+ic(['sparkles','sliders-horizontal','settings-2'][i],19)+'<div class="grow"><b>'+label+'</b><p>'+modeInfo[id]+'</p></div>'+ic(value===id?'circle-check':'circle',16)+'</button>').join('')+'</div>'
}
export function welcome(){
 const first=!S.config.introduced
 const e=bed()
 let data={id:e.id,theme:S.config.theme,mode:S.mode}
 const body='<div class="start-grid"><div><p class="eyebrow">01 · Dein Drucker</p><div id="intro-device"></div><p class="eyebrow">02 · Bedienung</p><div id="intro-modes">'+modeChoices(data.mode)+'</div></div>'+
 '<div><p class="eyebrow">03 · Darstellung</p><div id="intro-themes">'+themeChoices(data.theme)+'</div><div class="intro-help"><h3>Dein erster Druck</h3>'+
 [['folder-open','Modell öffnen','Ziehe eine Datei auf die Druckplatte oder probiere den Spiralbecher aus.'],['layers-3','Platte slicen','Wähle das passende Filament und ein Profil. Die Vorschau zeigt jede Schicht.'],['file-check-2','Druckdatei prüfen','Kontrolliere Düse, erste Schicht und Farbplätze. Speichere oder übertrage die Datei.']].map(([icon,title,text])=>'<div class="row">'+ic(icon,18)+'<div><b>'+title+'</b><p>'+text+'</p></div></div>').join('')+'</div></div></div>'
 const d=modal({title:'Willkommen bei Slicer',subtitle:'Richte deinen Arbeitsplatz ein. Alles lässt sich später ändern.',width:825,cls:'welcome',body,closable:!first,foot:'<span class="row muted small grow">'+ic('hard-drive',15)+'Lokal gespeichert · Kein Konto nötig</span>'+submitBtn(first?'Loslegen':'Übernehmen','arrow-right','primary icon-r'),submit:async()=>{
  if(await activatePrinter(data.id,data.preset,first)===false)return false
  Object.assign(S.config,{introduced:true,theme:data.theme,mode:data.mode});S.mode=data.mode
  theme();repaint('all');await saveSoon(true)
  if(first)requestAnimationFrame(()=>run('afterWelcome'))
 }})
 function printer(){
  const e=S.boot.catalog.find(x=>x.id===data.id)
  $('#intro-device',d).innerHTML='<button type="button" class="printer-select">'+printerImage(e)+'<span class="grow"><b class="clip">'+h(data.preset?.name||displayPrinter(e))+'</b><small>'+machineDesc(e)+'</small></span>'+ic('chevrons-up-down',16)+'</button>'
  $('#intro-device button',d).onclick=()=>machineCatalog({active:data.id,choose:(key,preset)=>{data.id=key;data.preset=preset;printer()}})
 }
 printer()
 d.addEventListener('click',e=>{
  let t=e.target.closest('[data-theme-id]'),m=e.target.closest('[data-mode-id]')
  if(t){data.theme=t.dataset.themeId;$('#intro-themes',d).innerHTML=themeChoices(data.theme);document.documentElement.dataset.theme=data.theme}
  if(m){data.mode=m.dataset.modeId;$('#intro-modes',d).innerHTML=modeChoices(data.mode)}
 })
 d.addEventListener('close',()=>theme())
 return d
}
function machineEdit(){
 const e=S.meta,active=bed(),m=e.machineData,a=S.setup.machine||{}
 const custom=e.v==='Custom'
 const canResize=e.rectangle&&e.minX===0&&e.minY===0
 const stored=(S.profiles.machines||[]).find(x=>x.id===S.setup.preset)
 const num=(key,label,value,lo,hi,unit='mm')=>field(label,numberInput(key,value,lo,hi,'any',unit,'required'))
 const body='<div class="line"><div class="row">'+printerImage(e)+'<div><b>'+h(e.machine)+'</b><p>'+h(e.firmware)+' · '+machineDesc(e)+'</p></div></div>'+(e.personal?tag('Persönlich','good'):e.v==='Custom'?tag('Vorlage'):tag(e.passed||currentInfo()?.passed?'Digital geprüft':'Profil'))+'</div><hr>'+
 field('Name der eigenen Variante','<input name="name" maxlength="90" value="'+h(stored?.name||displayPrinter(e)+' · '+fmt(e.nozzle,2)+' mm')+'" required>')+
 '<h3 class="mt20">Arbeitsbereich</h3>'+(canResize?'<div class="grid3 mt">'+num('width','Breite',active.W,20,custom?2000:e.W)+num('depth','Tiefe',active.D,20,custom?2000:e.D)+num('height','Höhe',active.H,5,custom?2000:e.H)+'</div><p class="small mt6">'+(custom?'Die Maße der Vorlage werden durch diese Angaben ersetzt.':'Der Arbeitsbereich lässt sich innerhalb des Herstellerprofils verkleinern.')+'</p>':'<p class="mt">Geometrie des Herstellerprofils · '+boxText(e)+'</p>')+
 '<h3 class="mt20">Düse und Rückzug</h3><div class="grid3 mt">'+num('zOffset','Z-Versatz',a.zOffset??e.offset,-1,1)+num('retraction_length','Rückzugslänge',a.retraction_length??m.retraction,0,20)+num('z_hop','Z-Hub',a.z_hop??m.zHop,0,5)+num('retraction_speed','Rückzugstempo',a.retraction_speed??m.retractSpeed,0,120,'mm/s')+num('deretraction_speed','Vorschub',a.deretraction_speed??m.returnSpeed,0,120,'mm/s')+'</div><div class="mt">'+hint('Ein falscher Z-Versatz kann das Bett beschädigen. Nur am Gerät ermittelte Werte übernehmen.','triangle-alert','warn')+'</div>'+
 '<details class="fold mt"><summary>Start- und Endsequenzen der Vorlage</summary><p class="copy mb">Die Originalbefehle der ausgewählten Düse bleiben erhalten. Vor dem ersten Druck mit den Makros am Gerät vergleichen.</p><h4>Start</h4><pre>'+h(m.start)+'</pre><h4>Ende</h4><pre>'+h(m.end)+'</pre></details>'
 const dialog=modal({title:'Druckerprofil anpassen',icon:'sliders-horizontal',body,width:670,foot:(stored?'<div class="grow">'+btn('forgetMachine','Löschen','trash-2','red ghost',stored.id)+'</div>':'')+btn('machineReset','Original','','ghost')+btn('dismiss','Zurück')+submitBtn('Variante speichern','bookmark-plus'),submit:async f=>{
  let values={},name=String(f.get('name')).trim()
  if(!name)throw Error('Profilname fehlt.')
  for(let [key,base] of Object.entries({zOffset:e.offset,retraction_length:m.retraction,retraction_speed:m.retractSpeed,deretraction_speed:m.returnSpeed,z_hop:m.zHop})){
   const v=+f.get(key)
   if(v!==base){
    if(key.includes('speed')&&v<1)throw Error('Geschwindigkeiten müssen mindestens 1 mm/s betragen.')
    values[key]=v
   }
  }
  if(canResize){
   const size={width:+f.get('width'),depth:+f.get('depth'),height:+f.get('height')}
   if(size.width!==e.W||size.depth!==e.D||size.height!==e.H)values.size=size
  }
  if(values.zOffset!=null&&values.zOffset!==a.zOffset&&!await ask('Z-Versatz bestätigen','Du änderst den Versatz auf '+fmt(values.zOffset,4)+' mm. Prüfe, ob der Drucker selbst bereits einen Versatz verwendet.','Übernehmen'))return false
  let id=stored&&name===stored.name?stored.id:uid()
  let variant={name,id,setup:{...clone(S.setup),machine:values,preset:id}}
  const list=S.profiles.machines??=[]
  const index=list.findIndex(x=>x.id===id)
  if(index>=0)list[index]=variant;else list.push(variant)
  await activatePrinter(e.id,variant);saveSoon()
  toast('Eigene Variante gespeichert.')
 }})
}
const relatedNames={temp:'Düsentemperatur',firstTemp:'Düse am Anfang',plate:'Druckbett',firstPlate:'Bett am Anfang',flow:'Flussfaktor',volumetric:'Max. Volumenstrom',fanMin:'Lüfter min.',fanMax:'Lüfter max.',density:'Dichte',price:'Preis je kg',pressure:'Pressure Advance'}
const palette=['#3DDF57','#C55129','#121518','#FFE333','#F3F4EF','#6A7483','#B5C4D8','#CDA774','#824830','#B8353B','#E9618C','#946AE8','#324BAA','#2499DB','#29C8B3','#277254']
export function paletteHTML(inputName){
 return '<div class="colors">'+palette.map(c=>'<button type="button" class="swatch" style="--sw:'+c+'"'+act('colorChoice',inputName+'|'+c,c)+'></button>').join('')+'</div>'
}
export function material(num=1){
 const n=+num-1
 const t=S.tools[n]
 if(!t)return
 S.slot=n+1;call('materialsSection')
 const e=S.meta,items=e.materials
 const profiles=(S.profiles.materials||[]).filter(f=>f.id===e.id)
 const pick=field('Materialprofil','<select name="material" id="material-choice">'+(profiles.length?'<optgroup label="Eigene Materialien">'+profiles.map(p=>opt('saved:'+p.uid,p.name,t.profile?'saved:'+t.profile:'')).join('')+'</optgroup>':'')+'<optgroup label="Kompatible Materialien">'+items.map(x=>opt(x.name,shortMat(x.name)+' · '+x.temp+' °C',!t.profile?t.material:'')).join('')+'</optgroup></select>')
 const list=S.inventory.spools?.filter(sp=>!sp.archived)||[]
 let body='<div class="row gap16"><div class="grow">'+pick+'</div><label class="field"><span>Farbe</span><input type="color" name="color" value="'+color(t.color)+'" aria-label="Filamentfarbe"></label></div>'+paletteHTML('color')+
 '<div class="mt">'+field('Spule für Planung und Kosten','<select name="spool"><option value="">Keine verknüpfte Spule</option>'+list.map(sp=>opt(sp.id,sp.name+' · '+grams(sp.remaining),t.spool)).join('')+'</select>')+'</div><div id="mat-fields"></div>'+
 '<div class="line mt"><label class="toggle"><input type="checkbox" name="newprofile"><span></span><b>Als eigenes Material speichern</b></label><input style="width:44%" name="nickname" aria-label="Materialname" placeholder="Profilname" maxlength="70"></div>'
 if(S.chosen.length)body+='<div class="mt"><label class="toggle"><input type="checkbox" name="use"><span></span><b>Ausgewählten Objekten zuweisen</b></label></div>'
 let selected,overrides={}
 const d=modal({title:'Filament '+(n+1),subtitle:displayPrinter(e)+' · '+plateLabel[S.setup.bed],icon:'spool',width:622,body,foot:'<div class="grow">'+(S.tools.length>1?btn('removeMaterial','Platz entfernen','minus','ghost red small',n+1):'')+'</div>'+confirmFoot(),submit:f=>{
  if(!selected)throw Error('Filamentprofil auswählen.')
  const spool=list.find(s=>s.id===f.get('spool'))
  if(spool&&String(spool.type).toUpperCase()!==String(selected.type).toUpperCase())throw Error('Material der ausgewählten Spule stimmt nicht mit dem Profil überein.')
  let o={}
  for(let el of $$('#mat-fields input',d)){
   let k=el.name
   if(el.value!==''&&(+el.dataset.base!==+el.value||Object.hasOwn(overrides,k)))o[k]=+el.value
  }
  if((o.fanMin??selected.fanMin)>(o.fanMax??selected.fanMax))throw Error('Lüfterminimum liegt über dem Maximum.')
  let profile=profiles.find(p=>'saved:'+p.uid===f.get('material'))?.uid
  const nextColor=String(f.get('color')).toUpperCase()
  if(f.has('newprofile')){
   const name=String(f.get('nickname')).trim()||shortMat(selected.name)+' · Eigene Werte'
   profile=uid()
   ;(S.profiles.materials??=[]).push({name,uid:profile,id:e.id,material:selected.name,color:nextColor,overrides:o})
   saveSoon()
  }
  edit('Filament ändern',()=>{
   S.tools[n]={color:nextColor,material:selected.name,overrides:o,profile:profile||null,spool:spool?.id||null}
   if(f.has('use'))for(let m of S.chosen)if(m.role==='part')m.slot=n+1
  },'settings')
 }})
 function fields(original){
  const value=$('#material-choice',d).value,custom=profiles.find(p=>'saved:'+p.uid===value)
  const item=items.find(m=>m.name===(custom?.material||value))||items[0]
  selected=item;overrides=original?t.overrides:custom?.overrides||{}
  if(!original&&custom)$('[name=color]',d).value=color(custom.color)
  const [plate,firstPlate]=item.bedTemps[S.setup.bed]
  const lo=item.low||140,hi=item.high||320
  const parameters=[
   ['temp',item.temp,lo,hi,'°C'],['firstTemp',item.initial||item.temp,lo,hi,'°C'],['volumetric',item.volumetric,.1,100,'mm³/s'],
   ['plate',plate,0,130,'°C'],['firstPlate',firstPlate,0,130,'°C'],['flow',item.flow,.7,1.3,'×'],
   ['fanMin',item.fanMin,0,100,'%'],['fanMax',item.fanMax,0,100,'%'],['density',item.density,.1,10,'g/cm³'],['price',item.price,0,9999,'€'],['pressure','',0,1,'']
  ]
  $('#mat-fields',d).innerHTML='<div class="line mt20"><h3>'+h(item.type)+' · '+fmt(item.diameter,2)+' mm</h3><small>'+lo+' – '+hi+' °C</small></div><div class="grid3 mt">'+parameters.map(([k,v,min,max,unit])=>field(relatedNames[k],numberInput(k,overrides?.[k]??v,min,max,'any',unit,'data-base="'+v+'" placeholder="Profil"'))).join('')+'</div>'+(plate===0&&!item.beds.includes(S.setup.bed)?'<div class="mt">'+hint('Keine Betttemperatur für diese Platte hinterlegt. Material und Druckplatte abgleichen.','triangle-alert','warn')+'</div>':'')
 }
 fields(true)
 $('#material-choice',d).onchange=()=>fields(false)
 $('[name=spool]',d).onchange=event=>{
  const sp=list.find(x=>x.id===event.target.value);if(!sp)return
  $('[name=color]',d).value=color(sp.color)
  const fit=items.find(x=>x.name===sp.profile)||items.find(x=>x.type.toLowerCase()===sp.type.toLowerCase())
  if(fit){$('#material-choice',d).value=fit.name;fields(false)}
 }
 return d
}
function recalcLoss(colors){
 const tone=c=>{const [r,g,b]=color(c).slice(1).match(/../g).map(v=>parseInt(v,16));return .2126*r+.7152*g+.0722*b}
 return colors.flatMap((c,i)=>colors.map((target,j)=>i===j?0:Math.round(480+1.6*Math.max(0,tone(target)-tone(c)))))
}
function matrixDialog(){
 if(S.tools.length<2)throw Error('Füge zunächst ein zweites Filament hinzu.')
 const colors=S.tools.map(t=>t.color),n=colors.length,values=S.setup.matrix||recalcLoss(colors)
 const table=matrix=>'<table class="matrix"><thead><tr><th>Von / zu</th>'+colors.map((c,i)=>'<th>'+chip(c,i+1)+'</th>').join('')+'</tr></thead><tbody>'+colors.map((c,i)=>'<tr><td>'+chip(c,i+1)+'</td>'+colors.map((t,j)=>'<td>'+(i===j?'–':numberInput(i*n+j,matrix[i*n+j],0,1800,1,'','required aria-label="Von '+(i+1)+' nach '+(j+1)+'"'))+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
 const d=modal({title:'Spülvolumen',subtitle:'Werte in mm³ · Zeile ist die bisherige Farbe, Spalte die nächste.',icon:'grid-3x3',width:Math.min(900,174+n*86),body:'<div id="matrix-fields">'+table(values)+'</div>'+field('Gemeinsamer Spülfaktor',numberInput('mult',parseFloat(process().flush_multiplier)||1,.1,3,.01,'×','required'))+'<div class="mt">'+hint('Dunkel zu hell erfordert häufig mehr Material. Der Schätzwert berücksichtigt die Helligkeit. Ein Farbtest bleibt nötig.')+'</div>',foot:'<div class="grow"><button type="button" class="btn small" id="estimate">Schätzen</button></div>'+confirmFoot(),submit:f=>{
  const matrix=values.map((_,i)=>i%(n+1)===0?0:+f.get(String(i)))
  edit('Spülmatrix',()=>{S.setup.matrix=matrix;activeProcess().settings.flush_multiplier=String(f.get('mult'))},'settings')
 }})
 $('#estimate',d).onclick=()=>{$('#matrix-fields',d).innerHTML=table(recalcLoss(colors))}
}
function syncColors(){
 const d=S.devices.find(x=>x.profile===S.meta.id),src=d?.status
 let slots=src?.slots?.filter(x=>!x.external&&x.slot<=S.meta.cap&&x.slot>0)
 if(!src?.online||!slots?.some(x=>x.loaded))throw Error('Kein belegter Mehrfarbplatz gemeldet.')
 const info=slots.map(x=>{
  let t=S.tools[x.slot-1]
  const choices=S.meta.materials.filter(y=>y.type.toLocaleUpperCase()===x.type.toLocaleUpperCase())
  const best=choices.find(y=>shortMat(y.name)===shortMat(t?.material)||shortMat(y.name)===shortMat(x.name))||choices[0]
  return {...x,choices,best}
 })
 const body=info.map(x=>'<div class="row gap12 mb">'+chip(x.color,x.slot,'big')+'<div style="width:28%"><b>'+h(x.loaded?x.name:'Leer')+'</b><p class="small">'+(x.selected?'Aktiv':'Platz '+x.slot)+'</p></div><div class="grow">'+(x.choices.length?'<select name="slot'+x.slot+'">'+x.choices.map(y=>opt(y.name,shortMat(y.name),x.best.name)).join('')+'</select>':'<small>Belegung bleibt erhalten</small>')+'</div></div>').join('')+hint('Übernimmt Farben und passende Profile in das Projekt. Das Gerät und dein Spulenbestand bleiben unverändert.')
 modal({title:'CFS übernehmen',subtitle:d.name,icon:'refresh-cw',body,foot:confirmFoot(),submit:f=>{
  edit('CFS übernehmen',()=>{
   while(S.tools.length<Math.max(...info.map(x=>x.slot)))S.tools.push({color:'#adb6c2',material:S.meta.fil,overrides:{}})
   for(let x of info)if(x.loaded&&x.choices.length){
    const material=f.get('slot'+x.slot),t=S.tools[x.slot-1]
    const keep=t.material===material
     const link=binding(S.inventory,d.id,x.key)
     const sp=link?.signature===signature(x)&&link.spool
     S.tools[x.slot-1]={material,color:color(x.color,t.color),overrides:{...(keep?t.overrides:{}),...(sp?{density:sp.density,price:sp.price}:{})},spool:sp?.id||(keep&&t.color===x.color?t.spool:null)}
   }
   if(S.setup.matrix?.length!==S.tools.length**2)S.setup.matrix=S.meta.flush.length===S.tools.length**2?clone(S.meta.flush):null
  },'settings')
 }})
}
function towerDialog(){
 const t=tower(),e=bed()
 const d=modal({title:'Spülturm',subtitle:'Position auf '+S.plate.name,icon:'move',body:'<div class="grid2">'+field('X',numberInput('x',t.x,e.minX,e.maxX,'any','mm','required'))+field('Y',numberInput('y',t.y,e.minY,e.maxY,'any','mm','required'))+'</div><div class="mt">'+hint('Die Arbeitsfläche markiert den geschätzten Platzbedarf. Bei automatischer Platzierung prüft der Slicer nach Bedarf eine zweite Position. Eine festgelegte Position bleibt unverändert.')+'</div>',foot:'<button type="button" class="btn ghost" id="tower-auto">'+ic('scan',15)+'Automatisch</button><span class="grow"></span>'+confirmFoot('Festlegen'),submit:f=>edit('Turm verschieben',()=>{S.plate.tower={x:+f.get('x'),y:+f.get('y')}})})
 $('#tower-auto',d).onclick=()=>{d.close();edit('Spülturm automatisch platzieren',()=>{S.plate.tower=null})}
}
function preferences(){
 let c=clone(S.config)
 const body='<div id="options-theme">'+themeChoices(c.theme)+'</div><div class="grid2 mt20">'+field('Darstellungsgröße','<select name="density">'+Object.entries({compact:'Kompakt',normal:'Standard',large:'Groß'}).map(([v,k])=>opt(v,k,c.density||'normal')).join('')+'</select>')+field('Grafik','<select name="graphics">'+opt('auto','Normale Qualität',c.graphics)+opt('low','Leistung bevorzugen',c.graphics)+'</select>')+
 field('Akzentfarbe','<div class="row"><input type="color" value="'+color(c.accent||getComputedStyle(document.documentElement).getPropertyValue('--accent').trim())+'" name="tint"><button type="button" class="btn small" id="default-accent">Standard</button></div>')+field('Bedienung','<select name="mode">'+Object.entries(modeLabels).map(([v,k])=>opt(v,k,c.mode)).join('')+'</select>')+'</div><hr><h3 class="mb">Druckplatte</h3><div class="grid2">'+field('Objektabstand',numberInput('spacing',c.spacing??6,1,100,.5,'mm','required'))+field('Überhang ab Senkrechter',numberInput('overhangAngle',c.overhangAngle??48,1,89,1,'°','required'))+
 [['snapBed','Nach Drehen aufsetzen'],['allowTurn','Anordnen mit Drehung'],['grid','Raster'],['thumbnails','Vorschaubilder im Export'],['packets','Druckpakete vorbereiten'],['volume','Bauvolumen anzeigen',false],['shadows','Schatten'],['motion','Ansicht animieren'],['autosave','Automatische Sicherung'],['hints','Schnellhilfen']].map(([key,label,yes=true])=>'<label class="toggle"><input type="checkbox" name="'+key+'" '+((c[key]??yes)?'checked':'')+'><span></span><b>'+label+'</b></label>').join('')+
  '</div><hr><h3 class="mb">Lokale Daten</h3><div class="grid2 mb20">'+toggle('logJobs',c.logJobs!==false,'Druckverlauf erfassen')+toggle('printNotice',c.printNotice!==false,'Druckende anzeigen')+'</div><div class="row wrap">'+btn('backup','Sichern','download')+btn('restoreBackup','Einlesen','upload')+btn('welcome','Einführung','book-open')+btn('about','Über Slicer','info','ghost')+'</div><p class="small mt">Einstellungen, eigene Profile, Material und Verlauf bleiben auf diesem Computer. Eine Sicherung enthält keine API-Schlüssel. Ohne Druckverlauf pausiert auch die automatische Verbrauchserfassung.</p>'
 const d=modal({title:'Einstellungen',body,icon:'settings-2',foot:confirmFoot('Speichern'),width:620,submit:f=>{
  for(let k of ['snapBed','allowTurn','grid','volume','shadows','motion','autosave','hints','logJobs','printNotice','thumbnails','packets'])c[k]=f.has(k)
  if(c.logJobs!==S.config.logJobs)call('monitorReset')
  for(let k of ['density','graphics','mode'])c[k]=f.get(k)
  c.spacing=+f.get('spacing');c.overhangAngle=+f.get('overhangAngle')
  Object.assign(S.config,c);S.mode=c.mode
  theme();saveSoon();repaint('all')
 },onClose:()=>theme()})
 d.addEventListener('click',event=>{
  const id=event.target.closest('[data-theme-id]')?.dataset.themeId
  if(!id)return
  c.theme=id;$('#options-theme',d).innerHTML=themeChoices(id);document.documentElement.dataset.theme=id
 })
 $('[name=tint]',d).oninput=e=>c.accent=e.target.value
 $('#default-accent',d).onclick=()=>{c.accent=null;$('[name=tint]',d).value=({dark:'#52e0bc',light:'#087c67',night:'#e7ad73'})[c.theme]}
}
export function registerProfiles(){
 use({
  welcome,preferences,printers:()=>machineCatalog(),catalog:machineCatalog,machineEdit,
  machineReset:async(v,b)=>{await activatePrinter(S.meta.id,null);b.closest('dialog').close()},
  forgetMachine:async(id,b)=>{
   if(!await ask('Eigene Variante löschen?','Das Originalprofil bleibt verfügbar.','Löschen',true))return
   S.profiles.machines=S.profiles.machines.filter(x=>x.id!==id)
   await activatePrinter(S.meta.id,null);b.closest('dialog').close();saveSoon()
  },
  material,flushDialog:matrixDialog,towerDialog,syncColors,
  colorChoice:(value,b)=>{
   const [key,c]=value.split('|'),target=$('[name="'+key+'"]',b.closest('form'))
   target.value=c;target.dispatchEvent(new Event('input',{bubbles:true}))
  },
  materialsMenu:(v,b)=>{
   const multi=S.meta.cap>1,status=S.devices.find(x=>x.profile===S.meta.id)?.status
   const html=menuItem('material','Material bearbeiten','pencil',S.slot)+menuItem('navigate','Spulen verwalten','spool','filaments')+menuItem('manageMaterials','Eigene Materialien','bookmark')+(multi?'<hr>'+menuItem('addMaterial','Platz hinzufügen','plus','','',S.tools.length>=S.meta.cap)+menuItem('reassign','Farben zuordnen','palette')+menuItem('syncColors','CFS übernehmen','refresh-cw','','',!status?.online||!status.slots?.length)+menuItem('flushDialog','Spülmatrix','grid-3x3','','',S.tools.length<2)+menuItem('towerDialog','Turmposition','move','','',S.tools.length<2):'')
   menu(b,html)
  },
  addMaterial:()=>{
   if(S.tools.length>=S.meta.cap)throw Error('Alle Plätze dieses Profils sind belegt.')
   edit('Filament ergänzen',()=>{
    let next=clone(S.tools.at(-1))
    next.color=palette.find(c=>!S.tools.some(t=>t.color.toLowerCase()===c.toLowerCase()))||'#eeb336'
    next.spool=null
    S.tools.push(next);S.slot=S.tools.length;S.setup.matrix=null
   },'settings')
   material(S.slot)
  },
  removeMaterial:async(num,b)=>{
   const n=+num
   if(S.tools.length<=1)return
   if(S.plates.some(p=>shownSlots(p.models).has(n)||p.events.some(x=>x.type==='tool'&&x.tool===n))&&!await ask('Belegten Platz entfernen?','Die betroffenen Bereiche erhalten Platz 1. Höhere Plätze rücken nach und Wechsel zu diesem Platz entfallen.','Entfernen',true))return
   edit('Filament entfernen',()=>{
    const remap=j=>j===n?1:j>n?j-1:j
    S.tools.splice(n-1,1);S.setup.matrix=null;S.slot=remap(S.slot)
    for(let p of S.plates){
      for(let [k,v] of Object.entries(p.processProfile?.settings||{}))if(/_filament(_id)?$/.test(k))p.processProfile.settings[k]=String(remap(+v))
     p.events=p.events.filter(x=>x.type!=='tool'||x.tool!==n)
     for(let ev of p.events)if(ev.type==='tool')ev.tool=remap(ev.tool)
     for(let m of p.models){m.slot=remap(m.slot);remapSlots(m.paint,remap)}
    }
    for(let [k,v] of Object.entries(S.setup.settings))if(/_filament(_id)?$/.test(k))S.setup.settings[k]=String(remap(+v))
   },'settings')
   b.closest('dialog').close()
  },
  manageMaterials:()=>{
   const all=S.profiles.materials||[]
   modal({title:'Eigene Materialien',icon:'spool',body:'<div class="column">'+(all.map(x=>'<div class="row">'+chip(x.color)+'<div class="grow"><b>'+h(x.name)+'</b><p class="small">'+h(x.material)+'</p></div>'+ib('forgetMaterial','trash-2','Löschen',x.uid,'red')+'</div>').join('')||'<p>Speichere über einen Filamentplatz ein Material mit eigenen Werten.</p>')+'</div>',foot:btn('dismiss','Fertig','','primary')})
  },
  forgetMaterial:async(id,b)=>{
   if(!await ask('Materialprofil löschen?','Aktuelle Farben und Werte auf der Platte bleiben bestehen.','Löschen',true))return
   S.profiles.materials=S.profiles.materials.filter(x=>x.uid!==id)
   for(let t of S.tools)if(t.profile===id)t.profile=null
   S.config.lastSetup=clone(S.setup)
   saveSoon();b.closest('dialog').close();call('manageMaterials')
  }
 })
}
