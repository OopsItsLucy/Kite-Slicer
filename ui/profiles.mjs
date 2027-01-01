import {lx,isEnglish,languageOptions,uiLanguage} from './language.mjs'
import {printerName} from '../core/printer-name.mjs'
import {matchPrinter,orderPrinterRows,printerQuery} from '../core/printer-finder.mjs'
import {setupFinder} from './printer-finder.mjs'
import {fitsDevice,machineKey} from '../core/machine.mjs'
import {displayedDevice,welcomeName} from './printer-name.mjs'
import {mateIssue,tandemNotice} from '../core/tandem.mjs'
import {materialForSlot} from '../core/variant.mjs'
import {$,$$,api,S,ic,ib,btn,act,tag,field,modal,h,fmt,clamp,clone,uid,call,run,emit,on,use,saveSoon,toast,time,grams,menu,menuItem,textPrompt,ask,chip,readable,shortMat,shortProcess,opt,opts,toggle,hint,confirmFoot,submitBtn,numberInput,empty,color} from './base.mjs'
import {bed,linkedDevice,edit,changed,record,putSetup,defaultSetup,meta,tower,shownSlots,groupOf,center,shift,ground,grouped,fit,select,process,snapshot,restore,activeProcess} from './document.mjs'
import {modeLabels,theme,header,dock,footer,plates,repaint,switchLanguage} from './shell.mjs'
import {printerImage,displayPrinter,plateLabel,searchable} from './sidebar.mjs'
import {normalizePreset} from '../core/options.mjs'
import {materialIssue} from '../core/material-guard.mjs'
import {machineSheet} from './hardware.mjs'
import {remapSlots} from '../core/annotations.mjs'
import {channels,channelRows,makeTool,saveChannels,growChannels,palette} from './channels.mjs'
import {matrixDialog} from './purge.mjs'
import {growMatrix} from '../core/channels.mjs'
import {machineDialog,loadMachine} from './machine.mjs'
import {pullSlots,slotSnapshot,validColor,sourceLabel} from '../core/connected-slots.mjs'

const brand=v=>({BBL:'Bambu Lab',PrusaResearch:'Prusa Research',Custom:lx('Eigene Drucker'),Creality:'Creality',Qidi:'QIDI'})[v]||v.replace(/_/g,' ')
const boxText=e=>[e.W,e.D,e.H].map(v=>fmt(v)).join(' × ')+' mm'
const machineDesc=e=>fmt(e.nozzle,2)+(' '+lx('mm Düse ·')+' ')+boxText(e)
const currentInfo=()=>S.boot.catalog.find(x=>x.id===S.meta.id)
const themes=[['dark','Dunkel'],['light','Hell'],['night','Nacht']]
const modeInfo={easy:'Wähle ein Ziel. Der Slicer stellt die passenden Werte ein.',advanced:'Passe Qualität, Wände, Tempo und Stützen direkt an.',expert:'Nutze auch Spezialoptionen und einzelne Flussfaktoren.'}
export async function activatePrinter(id,preset,initial=false){
 const e=await meta(id)
 if(e.block)throw Error((lx('Profil deaktiviert ·')+' ')+e.block)
 if(!preset&&id===S.meta.id&&!S.setup.preset&&!Object.keys(S.setup.machine||{}).length)return
 const prev=bed(),current=S.setup
 let before=snapshot()
 let oldColorCount=0
 for(let p of S.plates)oldColorCount=Math.max(oldColorCount,...shownSlots(p.models),0)
 if(oldColorCount>e.cap&&!await ask(lx('Weniger Filamentplätze'),(lx('Das ausgewählte Profil bietet')+' ')+e.cap+(' '+lx('Plätze. Höhere Nummern und ihre Markierungen werden auf Platz 1 abgebildet.')),lx('Profil wechseln')))return false
 try{
  const cache=S.profiles.last??={}
  cache[prev.id]=clone(S.setup)
  const values=preset?{...clone(preset.setup),preset:preset.id}:clone(cache[e.id]||{})
  if(!preset){delete values.preset;delete values.machine}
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
  const route=linkedDevice()
  if(route)S.config.device=route.id
  S.config.recentPrinters=[e.id,...(S.config.recentPrinters||[]).filter(v=>v!==e.id)].slice(0,8)
  S.tool='select'
  if(!initial)record(lx('Drucker wechseln'),false,before)
  changed('profile');S.renderer?.view('home',true)
  if(initial)S.dirty=false
 }catch(error){restore(before);emit('reset');throw error}
 return true
}
function machineCatalog({choose,compare=false,active=S.meta.id,variant=active===S.meta.id?S.setup.preset:null,hideSaved=false}={}){
 const chosen=choose||activatePrinter
 const favorite=e=>e.custom?.id||e.id
 const isActive=e=>e.id===active&&((hideSaved?null:variant)||null)===(e.custom?.id||null)
 const extras=hideSaved?'':'<button type="button" class="btn ghost" id="import-machine">'+ic('upload',16)+(lx('Profil laden')+'</button><button type="button" class="btn soft" id="new-machine">')+ic('plus',16)+(lx('Eigener Drucker')+'</button>')
 const manufacturer=[...new Set(S.boot.catalog.map(x=>x.v))].sort((a,b)=>brand(a).localeCompare(brand(b)))
 const allowBench=!choose&&!hideSaved
 let filter='all',count=30
 const fav=S.config.favorites??=[]
 const content='<div class="picker-filters"><label class="search">'+ic('search',17)+('<input autofocus type="search" id="printer-query" placeholder="'+lx('Name, Modell oder Hersteller suchen')+'" aria-label="'+lx('Drucker suchen')+'"></label>')+
 ('<select aria-label="'+lx('Hersteller')+'" id="brand"><option value="">'+lx('Alle Hersteller')+'</option>')+manufacturer.map(key=>opt(key,brand(key))).join('')+('</select><select id="diameter" aria-label="'+lx('Düse')+'"><option value="">'+lx('Alle Düsen')+'</option>')+[...new Set(S.boot.catalog.flatMap(x=>x.nozzles))].filter(x=>x<=2).sort((a,b)=>a-b).map(d=>opt(d,fmt(d,2)+' mm')).join('')+'</select><button type="button" class="btn" data-pc-filters>'+ic('sliders-horizontal',15)+(lx('Filter')+'</button></div>')+
 '<div class="line picker-nav"><div class="row gap6">'+[['all',lx('Alle')],['mine',lx('Meine Drucker')],['fav',lx('Favoriten')],['multi',lx('Mehrfarbig')],['custom',lx('Vorlagen')]].map(([key,title])=>'<button type="button" class="btn small '+(key==='all'?'active':'ghost')+'" data-filter="'+key+'">'+title+'</button>').join('')+'</div><div class="row gap6"><small id="picker-total"></small>'+(allowBench?'<button type="button" class="btn small soft" data-pc-mode>'+ic('columns-2',15)+(lx('Vergleich')+'</button>'):'')+'</div></div><div class="pc-recap" hidden></div><div class="pc-tray" hidden></div><div class="printer-grid"></div>'
 const d=modal({title:lx('Drucker wählen'),subtitle:manufacturer.length+(' '+lx('Hersteller und Vorlagen ·')+' ')+S.boot.catalog.filter(x=>x.passed).length+(' '+lx('digital geprüfte Kombinationen')),icon:'printer',width:927,cls:'printer-picker',body:content,foot:('<span class="muted small grow">'+lx('Düse und Hardware am Gerät abgleichen.')+'</span>')+(allowBench?'<button type="button" class="btn ghost" data-pc-proof>'+ic('chart-column',16)+(lx('Profiltests')+'</button>'):'')+extras+btn('dismiss',lx('Schließen'))})
 if(!hideSaved){
  $('#new-machine',d).onclick=()=>machineDialog({fresh:true,parent:d,choose:chosen}).catch(e=>toast(e.message,'error'))
  $('#import-machine',d).onclick=()=>loadMachine({parent:d,choose:chosen}).catch(e=>toast(e.message,'error'))
 }
 const holder=$('.printer-grid',d),query=$('#printer-query',d),br=$('#brand',d),noz=$('#diameter',d)
 function draw(){
  const q=query.value.trim(),matchText=printerQuery(q)
  const filters={...finder.params,vendor:br.value,diameter:+noz.value}
  const machines=hideSaved?[]:S.profiles.machines||[]
  let special=machines.map(item=>({...S.boot.catalog.find(x=>x.id===item.setup.id),custom:item})).filter(x=>x.id)
  const recent=S.config.recentPrinters||[]
  const saved=new Map()
  if(!choose&&!hideSaved)for(const d of S.devices){
   const e=d.variant?special.find(m=>m.custom.id===d.variant&&m.id===d.profile):S.boot.catalog.find(x=>x.id===d.profile)
   if(!e)continue
   try{if(!fitsDevice(d,e.id,machineKey(e,e.custom?.setup.machine)))continue}catch{continue}
   if(!saved.has(e))saved.set(e,[])
   saved.get(e).push(d)
  }
  const stationLabel=d=>d.name&&d.name!==d.ip?d.name:lx('Drucker')
  const names=e=>(saved.get(e)||[]).map(stationLabel).join(' ')
  let items=[...special,...S.boot.catalog].filter(e=>{
   if(!matchPrinter(e,filters))return false
   if(q&&!matchText([displayPrinter(e,e.custom||null),names(e),e.custom?.name,e.machine,e.model,e.series,e.v,brand(e.v)],e.system))return false
   if(filter==='mine')return e.personal||e.custom||e.id===active||S.devices.some(d=>d.profile===e.id)||recent.includes(e.id)
   if(filter==='fav')return fav.includes(favorite(e))
   if(filter==='multi')return e.cap>1
   if(filter==='custom')return e.v==='Custom'&&!e.custom
   return true
  })
  const score=e=>(e.block?500:0)-(e.custom?100:e.id===active?99:e.personal?97:fav.includes(favorite(e))?90:recent.includes(e.id)?80:0)+(e.nozzle===.4?-5:0)+(['Creality','BBL','Prusa','Elegoo','Anycubic','PrusaResearch'].includes(e.v)?-10:0)
  items.sort((x,y)=>score(x)-score(y))
  let models=new Map()
  for(let e of items){
   const key=e.custom?.id|| (e.personal?e.id:e.v+'-'+e.series)
   if(!models.has(key))models.set(key,[])
   models.get(key).push(e)
  }
  const list=orderPrinterRows([...models.values()],filters.order)
  $('#picker-total',d).textContent=list.length+(list.length===1?(' '+lx('Modell')):(' '+lx('Modelle')))
  function render(rows){
   const el=document.createDocumentFragment()
   for(let group of rows){
    let selectedStation=''
    let current=group.find(isActive)||group.find(x=>fav.includes(favorite(x)))||group[0]
    const cell=document.createElement('article')
    cell.className='printer-entry'
    function fill(){
     let e=current
     cell.classList.toggle('picked',isActive(e))
     const stations=saved.get(e)||[]
     const match=q&&stations.find(x=>matchText([stationLabel(x)]))
     const shown=displayedDevice(e,e.custom||null)
     const station=stations.length>1?(stations.find(x=>x.id===selectedStation)||match||stations.find(x=>x.id===shown?.id)||stations[0]):null
     const title=station?stationLabel(station):displayPrinter(e,e.custom||null,true)
     const detail=e.custom?.setup.machine?.size
     cell.innerHTML='<div class="line"><small class="clip">'+h(e.personal?(lx('Eigenes Profil · Z')+' ')+fmt(e.offset||0,3)+' mm':brand(e.v))+'</small><div class="row gap4">'+(e.system?tag(e.system):'')+('<button type="button" class="ib tiny" data-info aria-label="'+lx('Profil und Probeschnitt')+'" data-tip="'+lx('Profil und Probeschnitt')+'">')+ic('info',15)+'</button><button type="button" class="ib tiny '+(fav.includes(favorite(e))?'active':'')+('" data-favorite aria-label="'+lx('Favorit')+'">')+ic('star',15)+'</button></div></div>'+
     '<button type="button" data-pick '+(e.block?'disabled':'')+'>'+printerImage(e,'large',rows.length<14||isActive(e)||rows.indexOf(group)<6,station||shown)+'<b>'+h(title)+'</b><small>'+h(detail?[detail.width,detail.depth,detail.height].join(' × ')+' mm':boxText(e))+'</small></button>'+
     (station?('<select class="picker-device" aria-label="'+lx('Gespeicherten Drucker wählen')+'">')+stations.map(x=>opt(x.id,stationLabel(x),station.id)).join('')+'</select>':'')+
     ('<div class="picker-row"><select aria-label="'+lx('Düsendurchmesser')+'">')+group.map((x,i)=>opt(i,x.nozzles.length>1&&new Set(x.nozzles).size>1?[...new Set(x.nozzles)].map(d=>fmt(d,2)).join(' + ')+' mm':fmt(x.nozzle,2)+' mm',group.indexOf(current))).join('')+'</select>'+(e.block?'<button type="button" class="pc-reason tag warn" data-tip="'+h(e.block)+'">'+ic('info',13)+(lx('Gesperrt')+'</button>'):btn('',lx('Auswählen'),'check','small '+(isActive(e)?'soft':'')))+'</div>'
     $('.picker-row select',cell).onchange=e=>{current=group[+e.target.value];selectedStation='';fill()}
     if(station)$('.picker-device',cell).onchange=event=>{selectedStation=event.target.value;fill()}
     $('[data-favorite]',cell).onclick=()=>{const i=fav.indexOf(favorite(e));if(i===-1)fav.push(favorite(e));else fav.splice(i,1);saveSoon();fill()}
     const use=async()=>{
      if(e.block)return
      try{
       const live=station&&S.devices.find(x=>x.id===station.id)
       if(station&&!fitsDevice(live,e.id,machineKey(e,e.custom?.setup.machine)))throw Error(lx('Das Gerät wurde geändert. Die Druckerauswahl erneut öffnen.'))
       const done=choose?await choose(e.id,e.custom):await activatePrinter(e.id,e.custom)
       if(done!==false&&station){
        if(!fitsDevice(S.devices.find(x=>x.id===station.id),S.meta.id,machineKey(S.meta,S.setup.machine)))throw Error(lx('Die Gerätezuordnung bitte erneut prüfen.'))
        S.config.device=station.id
        for(const p of S.previews.values())if(!p.external&&p.id===e.id)p.profile=stationLabel(station)
        if(S.preview&&!S.preview.external&&S.preview.id===e.id)S.preview.profile=stationLabel(station)
        await saveSoon(true);repaint('profile')
        toast(lx('Spulen und Filamentplätze am gewählten Gerät prüfen.'),'info')
       }
       if(done!==false){d.close();if(!choose)toast((lx('Aktiv ·')+' ')+displayPrinter(e,e.custom||null)+' · '+fmt(e.nozzle,2)+' mm')}
      }catch(error){toast(error.message,'error')}
     }
     $('[data-pick]',cell).onclick=use
     $('[data-info]',cell).onclick=()=>machineSheet(e,use).catch(error=>toast(error.message,'error'))
     const why=$('.pc-reason',cell)
     if(why)why.onclick=()=>$('[data-info]',cell).click()
     const ok=$('.btn',cell)
     if(ok)ok.onclick=use
     finder.bind(cell,e,station||shown,title)
    }
    fill();el.append(cell)
   }
   holder.append(el)
  }
  holder.innerHTML=''
  render(list.slice(0,count))
  if(list.length>count){
   const more=document.createElement('button')
   more.className='btn more';more.type='button';more.textContent=lx('Weitere Modelle zeigen')
   more.onclick=()=>{let start=count;count+=36;more.remove();render(list.slice(start,count));if(count<list.length)holder.append(more)}
   holder.append(more)
  }
  if(!items.length)holder.innerHTML=empty('search-x',lx('Kein Treffer'),lx('Versuche einen kürzeren Namen oder eine andere Düse.'))
 }
 const refresh=()=>{count=30;draw();holder.scrollTop=0}
 const finder=setupFinder(d,allowBench,compare,refresh)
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
 return '<div class="theme-choice">'+themes.map(([id,label])=>'<button type="button" class="theme-sample '+(value===id?'chosen':'')+'" data-theme-id="'+id+'"><span class="mock-theme mock-'+id+'"><i></i><b></b><em></em><u></u></span><small>'+lx(label)+ic(value===id?'circle-check':'circle',15)+'</small></button>').join('')+'</div>'
}
function modeChoices(value){
 return '<div class="mode-choice">'+Object.entries(modeLabels).map(([id,label],i)=>'<button type="button" class="mode-card '+(value===id?'chosen':'')+'" data-mode-id="'+id+'">'+ic(['sparkles','sliders-horizontal','settings-2'][i],19)+'<div class="grow"><b>'+label+'</b><p>'+lx(modeInfo[id])+'</p></div>'+ic(value===id?'circle-check':'circle',16)+'</button>').join('')+'</div>'
}
export function welcome(pending){
 const resume=pending?.draftNames instanceof Map?pending:null
 let tour=false
 const first=!S.config.introduced
 const e=bed()
 let data=resume?.data||{id:e.id,preset:S.profiles.machines?.find(x=>x.id===S.setup.preset),theme:S.config.theme,mode:S.mode}
 const body=('<div class="start-grid"><div><p class="eyebrow">'+lx('01 · Dein Drucker')+'</p><div id="intro-device"></div><label class="intro-nickname"><span>'+lx('Anzeigename in Kite')+' <small>'+lx('Optional')+'</small></span><input id="intro-printer-name" autocomplete="off" maxlength="60"></label><p class="eyebrow">'+lx('02 · Bedienung')+'</p><div id="intro-modes">')+modeChoices(data.mode)+'</div></div>'+
 ('<div><p class="eyebrow">'+lx('03 · Darstellung')+'</p><div id="intro-themes">')+themeChoices(data.theme)+('</div><div class="intro-help"><h3>'+lx('Dein erster Druck')+'</h3>')+
 [['folder-open',lx('Modell öffnen'),lx('Ziehe eine Datei auf die Druckplatte oder probiere den Spiralbecher aus.')],['layers-3',lx('Platte slicen'),lx('Wähle das passende Filament und ein Profil. Die Vorschau zeigt jede Schicht.')],['file-check-2',lx('Druckdatei prüfen'),lx('Kontrolliere Düse, erste Schicht und Farbplätze. Speichere oder übertrage die Datei.')]].map(([icon,title,text])=>'<div class="row">'+ic(icon,18)+'<div><b>'+title+'</b><p>'+text+'</p></div></div>').join('')+'</div></div></div>'
 const d=modal({title:lx('Willkommen bei Kite Slicer'),subtitle:lx('Richte deinen Arbeitsplatz ein. Alles lässt sich später ändern.'),width:825,cls:'welcome',body,closable:!first,foot:'<span class="row muted small grow">'+ic('hard-drive',15)+(lx('Lokal gespeichert · Kein Konto nötig')+'</span>')+'<button type="button" class="btn ghost small" data-a="handbook" data-v="ENGLISH" lang="en">English quick start</button><button type="button" class="btn" id="start-lessons">'+ic('compass',16)+(lx('Mit Rundgang')+'</button>')+submitBtn(first?lx('Loslegen'):lx('Übernehmen'),'arrow-right','primary icon-r'),submit:async()=>{
  const name=nickname.value.trim()?printerName(nickname.value):''
  if(await activatePrinter(data.id,data.preset,first)===false)return false
  if(name&&name!==nickname.placeholder)await welcomeName(name,nickname.dataset.device)
  Object.assign(S.config,{introduced:true,theme:data.theme,mode:data.mode});S.mode=data.mode
  theme();repaint('all');await saveSoon(true)
  if(first)requestAnimationFrame(()=>run('afterWelcome',tour))
  else if(tour)requestAnimationFrame(()=>run('startTour','first',true))
 }})
 $('#start-lessons',d).onclick=()=>{tour=true;$('form',d).requestSubmit()}
 $('[type=submit]',d).addEventListener('click',()=>{tour=false})
 const nickname=$('#intro-printer-name',d),draftNames=resume?.draftNames||new Map()
 const button=document.createElement('button')
 button.id='intro-language';button.type='button';button.className='btn small'
 button.lang=isEnglish()?'de':'en'
 button.textContent=isEnglish()?'Deutsch':'English'
 button.setAttribute('aria-label',isEnglish()?'Auf Deutsch umstellen':'Switch to English')
 button.onclick=()=>{
  if(d.busy)return
  draftNames.set(nickname.dataset.key,nickname.value)
  d.addEventListener('close',()=>{
    switchLanguage(isEnglish()?'de':'en')
    const next=welcome({data,draftNames})
    document.documentElement.dataset.theme=data.theme
    $('#intro-language',next).focus()
  },{once:true})
  d.close('language')
 }
 $('.dialog-head .grow',d).after(button)
 function printer(){
  if(nickname.dataset.key)draftNames.set(nickname.dataset.key,nickname.value)
  const e=S.boot.catalog.find(x=>x.id===data.id),device=displayedDevice(e,data.preset||null)
  nickname.dataset.key=JSON.stringify([e.id,data.preset?.id,device?.id])
  nickname.dataset.device=device?.id||''
  nickname.placeholder=displayPrinter(e,data.preset||null)
  nickname.value=draftNames.get(nickname.dataset.key)||''
  $('#intro-device',d).innerHTML='<button type="button" class="printer-select">'+printerImage(e,'',true,device,data.preset?.id)+'<span class="grow"><b class="clip">'+h(nickname.placeholder)+'</b><small>'+(data.preset?.setup.machine?.size?fmt(e.nozzle,2)+(' '+lx('mm Düse ·')+' ')+['width','depth','height'].map(k=>fmt(data.preset.setup.machine.size[k])).join(' × ')+' mm':machineDesc(e))+'</small></span>'+ic('chevrons-up-down',16)+'</button>'
  $('#intro-device button',d).onclick=()=>machineCatalog({active:data.id,variant:data.preset?.id||null,choose:(key,preset)=>{data.id=key;data.preset=preset;printer()}})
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
const relatedNames={temp:'Düsentemperatur',firstTemp:'Düse am Anfang',plate:'Druckbett',firstPlate:'Bett am Anfang',flow:'Flussfaktor',volumetric:'Max. Volumenstrom',fanMin:'Lüfter min.',fanMax:'Lüfter max.',density:'Dichte',price:'Preis je kg',pressure:'Pressure Advance'}

export function paletteHTML(inputName){
 return '<div class="colors">'+palette.map(c=>'<button type="button" class="swatch" style="--sw:'+c+'"'+act('colorChoice',inputName+'|'+c,c)+'></button>').join('')+'</div>'
}
export function material(num=1){
 const n=+(num||S.slot||1)-1
 const fresh=n===S.tools.length&&n<S.meta.cap
 const t=fresh?makeTool(S.tools):S.tools[n]
 if(!t)return
 if(!fresh){S.slot=n+1;call('materialsSection')}
 const e=S.meta,items=e.materials.map(m=>materialForSlot(m,n+1)),area=bed(),numTools=S.tools.length+Number(fresh)
 const issue=(mat,changes={})=>materialIssue(area,mat,S.setup.bed,changes,numTools)
 const profiles=(S.profiles.materials||[]).filter(f=>f.id===e.id)
 const pick=field(lx('Materialprofil'),'<select name="material" id="material-choice">'+(profiles.length?'<optgroup label="Eigene Materialien">'+profiles.map(p=>opt('saved:'+p.uid,p.name,t.profile?'saved:'+t.profile:'')).join('')+'</optgroup>':'')+'<optgroup label="Materialvorlagen">'+items.map(x=>opt(x.name,shortMat(x.name)+' · '+x.temp+' °C'+(issue(x)?(' '+lx('· Prüfen')):''),!t.profile?t.material:'')).join('')+'</optgroup></select>')
 const list=S.inventory.spools?.filter(sp=>!sp.archived&&Math.abs((S.setup.machine?.feed||items[0]?.diameter||1.75)-sp.diameter)<.05)||[]
 let body='<div class="row gap16"><div class="grow">'+pick+('</div><label class="field"><span>'+lx('Farbe')+'</span><input type="color" name="color" value="')+color(t.color)+('" aria-label="'+lx('Filamentfarbe')+'"></label></div>')+paletteHTML('color')+
 '<div class="mt">'+field(lx('Spule für Planung und Kosten'),('<select name="spool"><option value="">'+lx('Keine verknüpfte Spule')+'</option>')+list.map(sp=>opt(sp.id,sp.name+' · '+grams(sp.remaining),t.spool)).join('')+'</select>')+'</div><div id="mat-fields"></div>'+
 ('<div class="line mt"><label class="toggle"><input type="checkbox" name="newprofile"><span></span><b>'+lx('Als eigenes Material speichern')+'</b></label><input style="width:44%" name="nickname" aria-label="'+lx('Materialname')+'" placeholder="'+lx('Profilname')+'" maxlength="70"></div>')
 if(e.tandem)body+='<div class="mt">'+field(lx('Spule am zweiten Druckkopf'),('<select name="twinSpool"><option value="">'+lx('Keine verknüpfte Spule')+'</option>')+list.map(sp=>opt(sp.id,sp.name+' · '+grams(sp.remaining),t.twinSpool)).join('')+'</select>')+'</div><div class="mt">'+hint(tandemNotice(e.tandem))+'</div>'
 if(S.chosen.length)body+=('<div class="mt"><label class="toggle"><input type="checkbox" name="use"><span></span><b>'+lx('Ausgewählten Objekten zuweisen')+'</b></label></div>')
 let selected,overrides={}
 const d=modal({title:'Filament '+(n+1),subtitle:displayPrinter(e)+' · '+plateLabel[S.setup.bed],icon:'spool',width:622,body,foot:'<div class="grow">'+(!fresh&&S.tools.length>1?btn('removeMaterial',lx('Platz entfernen'),'minus','ghost red small',n+1):'')+'</div>'+confirmFoot(),submit:f=>{
  if(!selected)throw Error(lx('Filamentprofil auswählen.'))
  const spool=list.find(s=>s.id===f.get('spool'))
  if(spool&&String(spool.type).toUpperCase()!==String(selected.type).toUpperCase())throw Error(lx('Material der ausgewählten Spule stimmt nicht mit dem Profil überein.'))
  let o={}
  for(let el of $$('#mat-fields input',d)){
   let k=el.name
   if(el.value!==''&&(+el.dataset.base!==+el.value||Object.hasOwn(overrides,k)))o[k]=+el.value
  }
  if((o.fanMin??selected.fanMin)>(o.fanMax??selected.fanMax))throw Error(lx('Lüfterminimum liegt über dem Maximum.'))
  const twinSpool=e.tandem?f.get('twinSpool'):null
  const trouble=issue(selected,o)||mateIssue({spool:spool?.id,twinSpool},selected,list,S.setup.machine?.feed)
  if(trouble)throw Error(trouble)
  let profile=profiles.find(p=>'saved:'+p.uid===f.get('material'))?.uid
  const nextColor=String(f.get('color')).toUpperCase()
  if(f.has('newprofile')){
   const name=String(f.get('nickname')).trim()||shortMat(selected.name)+(' '+lx('· Eigene Werte'))
   profile=uid()
   ;(S.profiles.materials??=[]).push({name,uid:profile,id:e.id,material:selected.name,color:nextColor,overrides:o})
   saveSoon()
  }
  edit(lx('Filament ändern'),()=>{
   const tool={color:nextColor,material:selected.name,overrides:o,profile:profile||null,spool:spool?.id||null,...(twinSpool?{twinSpool}:{})}
   if(fresh)growChannels(n,tool);else S.tools[n]=tool
   if(f.has('use'))for(let m of S.chosen)if(m.role==='part')m.slot=n+1
  },'settings')
 }})
 function fields(original){
  const value=$('#material-choice',d).value,custom=profiles.find(p=>'saved:'+p.uid===value)
  const item=items.find(m=>m.name===(custom?.material||value))||items[0]
  selected=item;overrides=original?t.overrides:custom?.overrides||{}
  if(!original&&custom)$('[name=color]',d).value=color(custom.color)
  const [plate,firstPlate]=item.bedTemps[S.setup.bed]
  const lo=item.low||140,hi=Math.min(item.high||320,area.operation?.maxTemp||Infinity),maxBed=Math.min(130,area.operation?.maxBed??130)
  const parameters=[
   ['temp',item.temp,lo,hi,'°C'],['firstTemp',item.initial||item.temp,lo,hi,'°C'],['volumetric',item.volumetric,.1,100,'mm³/s'],
   ['plate',plate,0,maxBed,'°C'],['firstPlate',firstPlate,0,maxBed,'°C'],['flow',item.flow,.7,1.3,'×'],
   ['fanMin',item.fanMin,0,100,'%'],['fanMax',item.fanMax,0,100,'%'],['density',item.density,.1,10,'g/cm³'],['price',item.price,0,9999,'€'],['pressure','',0,1,'']
  ]
  $('#mat-fields',d).innerHTML='<div class="line mt20"><h3>'+h(item.type)+(item.variant&&e.nozzles.length>1?' · '+h(item.variant):'')+' · '+fmt(S.setup.machine?.feed||item.diameter,2)+' mm</h3><small>'+lo+' – '+hi+' °C</small></div><div class="grid3 mt">'+parameters.map(([k,v,min,max,unit])=>field(lx(relatedNames[k]),numberInput(k,overrides?.[k]??v,min,max,'any',unit,'data-base="'+v+'" placeholder="Profil"'))).join('')+'</div>'+'<div class="material-problem" aria-live="polite"></div>'
  const validate=()=>{
   const edits=Object.fromEntries($$('#mat-fields input',d).filter(el=>el.value!=='').map(el=>[el.name,+el.value]))
   const message=issue(item,edits)||(!plate&&!item.beds.includes(S.setup.bed)&&!edits.plate?lx('Keine Betttemperatur für diese Platte hinterlegt. Material und Druckplatte abgleichen.'):'')
   $('.material-problem',d).innerHTML=message?'<div class="mt">'+hint(message,'triangle-alert','warn')+'</div>':''
  }
  $('#mat-fields',d).oninput=validate
  validate()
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
function syncColors(){
 const d=linkedDevice(),src=d?.status
 const slots=slotSnapshot(d,S.meta.cap)
 if(!src?.online||!slots.some(x=>x.loaded))throw Error(lx('Kein belegter Mehrfarbplatz gemeldet.'))
 const system=sourceLabel(d)
 const serial=S.serial
 const info=slots.map(x=>{
  const t=S.tools[x.slot-1]
  const choices=x.loaded&&x.type&&validColor(x.color)?S.meta.materials.filter(y=>y.type.toLocaleUpperCase()===x.type.toLocaleUpperCase()):[]
  const best=choices.find(y=>shortMat(y.name)===shortMat(t?.material)||shortMat(y.name)===shortMat(x.name))||choices[0]
  return {...x,choices,best}
 })
 const body=info.map(x=>{
  const details=x.choices.length?'<select name="slot'+x.slot+'" aria-label="Materialprofil für Platz '+x.slot+'">'+opt('',lx('Nicht ändern'),x.best.name)+x.choices.map(y=>opt(y.name,shortMat(y.name),x.best.name)).join('')+'</select>':'<small>'+h(x.loaded?lx('Angaben oder Profil fehlen · unverändert'):lx('Belegung bleibt unverändert'))+'</small>'
  return '<div class="row gap12 mb">'+chip(x.color,x.slot,'big')+'<div style="width:28%"><b class="clip">'+h(x.loaded?x.name||x.type||lx('Unbekannt'):lx('Leer'))+'</b><p class="small">'+(x.selected?lx('Aktiv'):(lx('Platz')+' ')+x.slot)+'</p></div><div class="grow">'+details+'</div></div>'
 }).join('')+hint(lx('Übernimmt Farben und passende Profile in das Projekt. Das Gerät und dein Spulenbestand bleiben unverändert. Prüfe danach die Spülmatrix.'))
 modal({title:system+(' '+lx('übernehmen')),subtitle:d.name,icon:'refresh-cw',body,foot:confirmFoot(),submit:f=>{
  if(serial!==S.serial||linkedDevice()!==d)throw Error(lx('Projekt oder Drucker wurde gewechselt. Erneut öffnen und prüfen.'))
  const choices=Object.fromEntries(info.map(x=>[x.slot,f.get('slot'+x.slot)]))
  const tools=pullSlots(d,S.inventory,S.meta,S.setup,slots,choices)
  const matrix=growMatrix(S.setup.matrix,tools.map(t=>t.color),null,S.meta.flush)
  edit(system+(' '+lx('übernehmen')),()=>{S.setup.tools=tools;S.setup.matrix=matrix},'settings')
 }})
}
function towerDialog(){
 const t=tower(),e=bed()
 const d=modal({title:lx('Spülturm'),subtitle:(lx('Position auf')+' ')+S.plate.name,icon:'move',body:'<div class="grid2">'+field('X',numberInput('x',t.x,e.minX,e.maxX,'any','mm','required'))+field('Y',numberInput('y',t.y,e.minY,e.maxY,'any','mm','required'))+'</div><div class="mt">'+hint(lx('Die Arbeitsfläche markiert den geschätzten Platzbedarf. Bei automatischer Platzierung prüft der Slicer nach Bedarf eine zweite Position. Eine festgelegte Position bleibt unverändert.'))+'</div>',foot:'<button type="button" class="btn ghost" id="tower-auto">'+ic('scan',15)+(lx('Automatisch')+'</button><span class="grow"></span>')+confirmFoot(lx('Festlegen')),submit:f=>edit(lx('Turm verschieben'),()=>{S.plate.tower={x:+f.get('x'),y:+f.get('y')}})})
 $('#tower-auto',d).onclick=()=>{d.close();edit(lx('Spülturm automatisch platzieren'),()=>{S.plate.tower=null})}
}
function preferences(){
 let c=clone(S.config)
 let modified=false
 const body='<div class="row mb"><label class="row gap4 small"><span>'+lx('Sprache')+'</span><select name="language" aria-label="Sprache · Language">'+languageOptions()+'</select></label><span class="grow small">'+(c.systemTheme?lx('Farben wie im System'):lx('Darstellung'))+(c.nightSchedule?(' '+lx('· Nachtmodus nach Zeitplan')):'')+'</span><button type="button" class="btn small" id="pref-workspace">'+ic('panels-top-left',15)+(lx('Arbeitsplätze …')+'</button></div><div id="options-theme">')+themeChoices(c.theme)+'</div><div class="grid2 mt20">'+field(lx('Darstellungsgröße'),'<select name="density">'+Object.entries({compact:lx('Kompakt'),normal:lx('Standard'),large:lx('Groß')}).map(([v,k])=>opt(v,k,c.density||'normal')).join('')+'</select>')+field(lx('Grafik'),'<select name="graphics">'+opt('auto',lx('Normale Qualität'),c.graphics)+opt('low',lx('Leistung bevorzugen'),c.graphics)+'</select>')+
 field(lx('Akzentfarbe'),'<div class="row"><input type="color" value="'+color(c.accent||getComputedStyle(document.documentElement).getPropertyValue('--accent').trim())+('" name="tint"><button type="button" class="btn small" id="default-accent">'+lx('Standard')+'</button></div>'))+field(lx('Bedienung'),'<select name="mode">'+Object.entries(modeLabels).map(([v,k])=>opt(v,k,c.mode)).join('')+'</select>')+('</div><hr><h3 class="mb">'+lx('Druckplatte')+'</h3><div class="grid2">')+field(lx('Objektabstand'),numberInput('spacing',c.spacing??6,1,100,.5,'mm','required'))+field(lx('Überhang ab Senkrechter'),numberInput('overhangAngle',c.overhangAngle??48,1,89,1,'°','required'))+
 [['snapBed',lx('Nach Drehen aufsetzen')],['allowTurn',lx('Anordnen mit Drehung')],['grid',lx('Raster')],['thumbnails',lx('Vorschaubilder im Export')],['packets',lx('Druckpakete vorbereiten')],['volume',lx('Bauvolumen anzeigen'),false],['shadows',lx('Schatten')],['motion',lx('Ansicht animieren')],['autosave',lx('Automatische Sicherung')],['hints',lx('Schnellhilfen')]].map(([key,label,yes=true])=>'<label class="toggle"><input type="checkbox" name="'+key+'" '+((c[key]??yes)?'checked':'')+'><span></span><b>'+label+'</b></label>').join('')+
  ('</div><hr><h3 class="mb">'+lx('Lokale Daten')+'</h3><div class="grid2 mb20">')+toggle('logJobs',c.logJobs!==false,lx('Druckverlauf erfassen'))+toggle('printNotice',c.printNotice!==false,lx('Druckende anzeigen'))+'</div><div class="row wrap">'+btn('backup',lx('Sichern'),'download')+btn('restoreBackup',lx('Einlesen'),'upload')+btn('welcome',lx('Einführung'),'book-open')+btn('about',lx('Über Kite Slicer'),'info','ghost')+('</div><p class="small mt">'+lx('Einstellungen, eigene Profile, Material und Verlauf bleiben auf diesem Computer. Eine Sicherung enthält keine API-Schlüssel. Ohne Druckverlauf pausiert auch die automatische Verbrauchserfassung.')+'</p>')
 const d=modal({title:lx('Einstellungen'),cls:'app-preferences',body,icon:'settings-2',foot:confirmFoot(lx('Speichern')),width:620,submit:f=>{
  for(let k of ['snapBed','allowTurn','grid','volume','shadows','motion','autosave','hints','logJobs','printNotice','thumbnails','packets'])c[k]=f.has(k)
  if(c.logJobs!==S.config.logJobs)call('monitorReset')
  for(let k of ['density','graphics','mode'])c[k]=f.get(k)
  c.spacing=+f.get('spacing');c.overhangAngle=+f.get('overhangAngle')
  for(const k of ['snapBed','allowTurn','grid','volume','shadows','motion','autosave','hints','logJobs','printNotice','thumbnails','packets','density','graphics','mode','spacing','overhangAngle','theme','accent','systemTheme','nightSchedule'])S.config[k]=c[k]
  S.mode=c.mode
  if(f.get('language')!==uiLanguage())switchLanguage(f.get('language'),{persist:false})
  theme();saveSoon();repaint('all')
 },onClose:()=>theme()})
 d.addEventListener('click',event=>{
  const id=event.target.closest('[data-theme-id]')?.dataset.themeId
  if(!id)return
  c.theme=id;c.systemTheme=false;c.nightSchedule=false;modified=true;$('#options-theme',d).innerHTML=themeChoices(id);document.documentElement.dataset.theme=id
 })
 d.addEventListener('input',()=>{modified=true})
 $('#pref-workspace',d).onclick=async()=>{
  if(modified&&!await ask(lx('Zu den Arbeitsplätzen wechseln?'),lx('Ungespeicherte Einstellungen verwerfen?'),lx('Verwerfen')))return
  d.close();run('workspaces')
 }
 $('[name=tint]',d).oninput=e=>c.accent=e.target.value
 $('#default-accent',d).onclick=()=>{c.accent=null;modified=true;$('[name=tint]',d).value=({dark:'#52e0bc',light:'#087c67',night:'#e7ad73'})[c.theme]}
}
export function registerProfiles(){
 use({
  welcome,preferences,hardware:()=>machineSheet({...currentInfo(),custom:S.profiles.machines?.find(m=>m.id===S.setup.preset)}),printers:()=>machineCatalog(),comparePrinters:()=>machineCatalog({compare:true}),catalog:machineCatalog,machineEdit:()=>machineDialog({choose:activatePrinter}),
  newMachine:()=>machineDialog({fresh:true,choose:activatePrinter}),importMachine:()=>loadMachine({choose:activatePrinter}),
  machineReset:async(v,b)=>{await activatePrinter(S.meta.id,null);b.closest('dialog').close()},
  forgetMachine:async(id,b)=>{
   if(!await ask(lx('Eigene Variante löschen?'),lx('Das Originalprofil bleibt verfügbar.'),lx('Löschen'),true))return
   S.profiles.machines=S.profiles.machines.filter(x=>x.id!==id)
   S.config.favorites=S.config.favorites?.filter(x=>x!==id)
   await activatePrinter(S.meta.id,null);b.closest('dialog').close();saveSoon()
  },
  channels,material,flushDialog:matrixDialog,towerDialog,syncColors,
  colorChoice:(value,b)=>{
   const [key,c]=value.split('|'),target=$('[name="'+key+'"]',b.closest('form'))
   target.value=c;target.dispatchEvent(new Event('input',{bubbles:true}))
  },
  materialsMenu:(v,b)=>{
   const multi=S.meta.cap>1,status=linkedDevice()?.status
   const html=menuItem('material',lx('Material bearbeiten'),'pencil',S.slot)+menuItem('navigate',lx('Spulen verwalten'),'spool','filaments')+menuItem('manageMaterials',lx('Eigene Materialien'),'bookmark')+menuItem('colorSteps',lx('Farbwechsel sparen …'),'layers-3')+(multi?'<hr>'+menuItem('channels',lx('Filamentplätze einrichten'),'palette')+menuItem('addMaterial',lx('Platz hinzufügen'),'plus','','',S.tools.length>=S.meta.cap)+menuItem('reassign',lx('Farben zuordnen'),'palette')+menuItem('syncColors',sourceLabel(linkedDevice())+(' '+lx('übernehmen')),'refresh-cw','','',!status?.online||!status.slots?.length)+menuItem('flushDialog',lx('Spülmatrix'),'grid-3x3','','',S.tools.length<2)+menuItem('towerDialog',lx('Turmposition'),'move','','',S.tools.length<2):'')
   menu(b,html)
  },
  addMaterial:()=>{
   if(S.tools.length>=S.meta.cap)throw Error(lx('Alle Plätze dieses Profils sind belegt.'))
   return material(S.tools.length+1)
  },
  removeMaterial:async(num,b)=>{
   const rows=channelRows()
   if(rows.length<=1)return
   rows.splice(+num-1,1)
   if(await saveChannels(rows,Math.max(0,+num-2)))b.closest('dialog').close()
  },
  manageMaterials:()=>{
   const all=S.profiles.materials||[]
   modal({title:lx('Eigene Materialien'),icon:'spool',body:'<div class="column">'+(all.map(x=>'<div class="row">'+chip(x.color)+'<div class="grow"><b>'+h(x.name)+'</b><p class="small">'+h(x.material)+'</p></div>'+ib('forgetMaterial','trash-2',lx('Löschen'),x.uid,'red')+'</div>').join('')||('<p>'+lx('Speichere über einen Filamentplatz ein Material mit eigenen Werten.')+'</p>'))+'</div>',foot:btn('dismiss',lx('Fertig'),'','primary')})
  },
  forgetMaterial:async(id,b)=>{
   if(!await ask(lx('Materialprofil löschen?'),lx('Aktuelle Farben und Werte auf der Platte bleiben bestehen.'),lx('Löschen'),true))return
   S.profiles.materials=S.profiles.materials.filter(x=>x.uid!==id)
   for(let t of S.tools)if(t.profile===id)t.profile=null
   S.config.lastSetup=clone(S.setup)
   saveSoon();b.closest('dialog').close();call('manageMaterials')
  }
 })
}
