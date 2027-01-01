import * as T from 'three'
import {S, $, $$, call, emit, h, color, fmt, ic, opt, field, toggle, numberInput, toast, err, shortProcess, shortMat, clone} from './base.mjs'
import {reshapeMaterials} from '../core/plate-materials.mjs'
import {bed, plateSetup, copyPlateSupply, process, grouped, copyModels, checkPlate, edit, select, applyAround, shift, newPlate} from './document.mjs'
import {working, task} from './tasks.mjs'
import {restoreDoc} from './import.mjs'
import {sourcePalette, mapTools, fitPercentage, transferable, prepareTransfer} from '../core/library-insert.mjs'
import {placementInput} from '../core/library-placement.mjs'
import {rememberPlacement} from '../core/nest-proof.mjs'
import {corners} from '../core/bed.mjs'
import {request, button, count, dimensions, formDialog, notice, printerName} from './library-common.mjs'

async function read(item,v){
 if(S.working)throw Error('Eine andere Berechnung läuft.')
 return working('Bibliotheksstand laden',async check=>{
  const data=await request('read',{id:item.id,version:v.id,expected:item.serial})
  check()
  return task('unpack',data)
 })
}
export async function openArchive(item,v){
 const doc=await read(item,v)
 if(S.dirty&&!await call('confirmReplace'))return false
 doc.name=item.title+' · Kopie'
 if(!await restoreDoc(doc,{exchange:true}))return false
 S.dirty=true
 call('resetHistory');emit('loaded',true)
 toast('Projektkopie geöffnet · '+item.title+' · Version '+v.number)
 return true
}
function diagram(plan){
 const rounded=v=>+v.toFixed(3)
 const path=paths=>paths.map(p=>'M'+p.map(([x,y])=>rounded(x)+' '+rounded(y)).join('L')+'Z').join('')
 const x=plan.border.map(p=>p[0]),y=plan.border.map(p=>p[1])
 const xmin=Math.min(...x),xmax=Math.max(...x),ymin=Math.min(...y),ymax=Math.max(...y)
 const w=xmax-xmin,d=ymax-ymin,pad=Math.max(w,d)*.025
 const shapes=plan.row.placed.map(loc=>{
  const part=plan.parts.find(p=>p.id===loc.id)
  return '<path transform="translate('+rounded(loc.x)+' '+rounded(loc.y)+') rotate('+rounded(loc.angle)+')" d="'+path(part.paths)+'" class="'+(loc.fixed?'lib-stationary':'lib-incoming')+'"><title>'+h(part.name)+'</title></path>'
 }).join('')
 const tower=plan.row.towerBox?'<path d="'+path([corners(plan.row.towerBox)])+'" class="lib-tower"/>':''
 return '<svg role="img" aria-label="Geprüfte Einfügeposition auf der Druckplatte" viewBox="'+[xmin-pad,ymin-pad,w+2*pad,d+2*pad].join(' ')+'" fill-rule="evenodd">'+
  '<g transform="translate(0 '+(ymin+ymax)+') scale(1 -1)"><path d="'+path([plan.border])+'" class="lib-bed"/>'+
  plan.blocked.map(p=>'<path d="'+path([p])+'" class="lib-zone"/>').join('')+tower+shapes+'</g></svg>'
}
const toolName=t=>'Platz '+t.slot+' · '+(t.type||shortMat(t.material))+' · '+t.color
const dot=t=>'<i class="lib-colour" style="--lib-colour:'+color(t.color)+'" title="'+h(t.color)+'"></i>'
function paletteRows(palette,meta){
 const single=palette.target.length>=meta.cap
 return palette.source.map((t,i)=>{
  const choices=palette.target.map(to=>opt(to.slot,toolName(to),palette.initial[i])).join('')
  const more=!single&&t.local?opt('new','Neu · '+shortMat(t.local)+' · '+t.color):''
  return '<div class="lib-colour-row"><span title="'+h(toolName(t))+'">'+dot(t)+'<span>'+h(t.type||shortMat(t.material))+'<small>'+h(t.color)+'</small></span></span>'+
   ic('arrow-right',16)+'<label>'+dot(palette.target.find(to=>to.slot===palette.initial[i]))+
   '<select name="lib-channel" aria-label="'+h('Ziel für '+toolName(t))+'">'+choices+more+'</select></label></div>'
 }).join('')
}
function changeSummary(mapping){
 const a=mapping.result,rows=[]
 if(a.unlike)rows.push(count(a.unlike,'abweichende Materialart','abweichende Materialarten'))
 if(a.merged)rows.push(count(a.merged,'Farbplatz zusammengelegt','Farbplätze zusammengelegt'))
 if(a.different)rows.push(count(a.different,'abweichende Farbe','abweichende Farben'))
 if(mapping.added.length)rows.push(count(mapping.added.length,'neuer Platz','neue Plätze'))
 return rows.length?notice(rows.join(' · '),a.unlike||a.merged?'triangle-alert':'info',a.unlike||a.merged?'warn':''):''
}
function renderResult(plan,prepared){
 const row=plan.row,notes=plan.notes.slice()
 if(prepared.ignored)notes.unshift(count(prepared.ignored,'nicht passender Profilwert','nicht passende Profilwerte')+' ausgelassen.')
 const tags=[['incoming','Neu']]
 if(row.placed.some(p=>p.fixed))tags.push(['stationary','Vorhanden'])
 if(row.towerBox)tags.push(['tower','Spülturm'])
 if(plan.blocked.length)tags.push(['zone','Gesperrt'])
 const dims=prepared.dims.slice()
 if(Math.round(plan.target.angle/90)%2)[dims[0],dims[1]]=[dims[1],dims[0]]
 return '<div class="lib-plan-canvas">'+diagram(plan)+'</div><div class="lib-map-key">'+tags.map(([k,text])=>'<span><i class="lib-'+k+'"></i>'+h(text)+'</span>').join('')+
  '</div><div class="lib-result"><b>'+ic('circle-check',17)+'Position geprüft</b><span>'+h(dimensions(dims))+' · '+fmt(plan.target.angle,1)+'°</span></div>'+
  (notes.length?'<div class="lib-plan-notes">'+notes.map(text=>'<p>'+h(text)+'</p>').join('')+'</div>':'')
}
function assertSameInput(original,again){
 // Recheck the *world vertices*, not just the document's dirty flag.
 // This also catches direct in-place edits while a dialog was open.
 const stale=()=>{throw Error('Die Zielplatte hat sich geändert. Bitte die Einfügeposition neu prüfen.')}
 const shape=v=>JSON.stringify(v,(key,value)=>key==='meshes'?value.map(p=>p.length):value)
 if(shape(original)!==shape(again))stale()
 for(const [i,row] of original.items.entries())for(const [j,p] of row.meshes.entries()){
  const fresh=again.items[i].meshes[j]
  for(let k=0;k<p.length;k++)if(p[k]!==fresh[k])stale()
 }
}
function apply(item,prepared,plan){
 const {models,mapping,newTarget,replaceSample,plateName}=prepared
 if(!plan?.checked)throw Error('Bitte die Einfügeposition prüfen.')
 if(plan.target.angle)applyAround(models,new T.Matrix4().makeRotationZ(plan.target.angle*Math.PI/180),{...plan.origin,z:0})
 shift(models,plan.target.x-plan.origin.x,plan.target.y-plan.origin.y,-plan.origin.z)
 edit('Aus Bibliothek einfügen',()=>{
  if(mapping.added.length){
   reshapeMaterials(S.plates,S.plate,S.setup,[...S.tools,...mapping.added],mapping.matrix,null,S.meta.flush)
  }
  if(newTarget){
   const p={...copyPlateSupply(newPlate(plateName)),processProfile:prepared.processProfile,events:prepared.events}
   if(prepared.braces&&!plan.target.angle)p.braces=clone(prepared.braces)
   if(replaceSample){S.plates=[p];S.current=0;S.name=item.title}
   else{S.plates.push(p);S.current=S.plates.length-1}
  }
  S.plate.models.push(...models)
  if(plan.row.tower)S.plate.tower=clone(plan.row.tower)
  const issue=checkPlate(S.plate).find(e=>e.level==='block')
  if(issue)throw Error(issue.text)
  rememberPlacement(S.plate,S.serial+1)
  select(models,false);S.tool='select';S.showcase=false;S.analysis=false;S.tree=false
 },'all')
}
export async function insertFromLibrary(item,v,plateIndex){
 const doc=await read(item,v),plate=doc.plates[plateIndex],summary=v.summary
 if(!plate?.models.length)throw Error('Auf der gewählten Druckplatte liegen keine Teile.')
 const e=bed(),meta={...S.meta,H:e.H},s=summary.plates[plateIndex]
 const serial=S.serial,current=S.plate.id
 const replaceSample=!!S.showcase&&!S.dirty
 const palette=sourcePalette(plate,{tools:s.tools||summary.tools,slots:s.slots},meta,S.tools)
 const profile=transferable(doc,plate,meta)
 const destination=replaceSample?'new':'active'
 const defaultGap=Math.max(0,Math.min(15,Number(S.config.spacing)||2))
 const options=(replaceSample?'':opt('active',S.plate.name+' · aktive Platte',destination))+opt('new',replaceSample?'Neue Platte anstelle des Beispiels':'Neue Druckplatte',destination)
 const allowAdd=meta.cap>palette.target.length&&palette.source.some((t,i)=>{
  const to=palette.target.find(v=>v.slot===palette.initial[i])
  return t.local&&(t.color.toLowerCase()!==to.color.toLowerCase()||t.type&&to.type!==t.type||palette.initial.indexOf(to.slot)<i)
 })
 const mismatch=!profile.same?notice('Anderes Druckerprofil · Die Platte verwendet die Düse und den Prozess des Zielprojekts. Nur passende Objektwerte lassen sich übernehmen.','info'):''
 const body='<div class="lib-insert-layout"><section class="lib-insert-inputs">'+
  '<div class="lib-origin"><span>Bibliothek</span><b>'+h(item.kind==='selection'?count(s.parts,'Bauteil','Bauteile'):s.name)+'</b><small>'+h(dimensions(s.dims))+' · '+h(printerName(summary.printer))+'</small></div>'+
  field('Einfügen auf','<select name="lib-target">'+options+'</select>')+
  '<div class="lib-dest-summary"></div>'+
  '<div class="lib-sizing">'+field('Maßstab',numberInput('lib-ratio',100,.1,1000,'any','%'))+
  field('Abstand',numberInput('lib-gap',defaultGap,0,150,'any','mm'))+
  button('fit','Einpassen','shrink','outline','title="Bei Bedarf verkleinern. Die genaue Position wird danach geprüft."')+'</div>'+
  '<div class="lib-rotate-row">'+toggle('lib-rotate',true,'Drehung in 90°-Schritten erlauben')+button('reset-size','Originalgröße','undo-2','link')+'</div>'+
  '<section class="lib-group-box"><div class="lib-group-title"><b>Filament zuordnen</b>'+
  (allowAdd?button('add-colors','Farben ergänzen','plus','link'):'')+'</div>'+
  '<div class="lib-colour-rows">'+paletteRows(palette,meta)+'</div>'+
  '<div class="lib-channel-result" aria-live="polite"></div><small>Vorhandene Plätze und Spulenzuweisungen bleiben erhalten.</small></section>'+
  '<section class="lib-transfer"><b>Einstellungen</b>'+mismatch+
  toggle('lib-object',true,'Passende Objektwerte und Schichthöhen')+
  (profile.profile?'<div class="lib-process-option">'+toggle('lib-process',false,'Prozess der Vorlage übernehmen')+'<small>'+h(shortProcess(profile.process))+' · nur für diese neue Platte</small></div>':'')+
  (s.events&&profile.same?'<div class="lib-events-option">'+toggle('lib-events',false,count(s.events,'Schichtaktion übernehmen','Schichtaktionen übernehmen'))+
   '<small class="lib-event-values"></small></div>':'')+
  '<div class="lib-event-info"></div></section></section>'+
  '<aside class="lib-preview"><div class="lib-origin"><span>Zielprofil</span><b>'+h(printerName(meta.machine))+'</b><small>'+
   h(dimensions([e.W,e.D,e.H]))+' · Düse '+fmt(meta.nozzle,2)+' mm</small></div>'+
   '<div class="lib-stage" aria-live="polite"></div></aside></div>'
 let worker=null,timer=null,seq=0,checked=null
 function stop(){
  seq++;checked=null
  clearTimeout(timer);worker?.terminate();worker=null
 }
 const result=await formDialog({title:'Bauteile einfügen',subtitle:item.title+' · Version '+v.number,icon:'box',width:946,cls:'library-insert',body,label:'Einfügen',action:'plus',close:stop,
  init:d=>{
   const form=$('form',d),go=$('button[type=submit]',d),stage=$('.lib-stage',d),field=name=>form.elements.namedItem(name)
   const channels=$$('[name=lib-channel]',d)
   function prepare(){
    if(S.serial!==serial||S.plate.id!==current)throw Error('Bitte die Bibliothek erneut öffnen. Die Zielplatte wurde geändert.')
    const newTarget=field('lib-target').value==='new'
    if(newTarget&&!replaceSample&&S.plates.length>=200)throw Error('Im Zielprojekt sind bereits 200 Platten.')
    const choices=channels.map(node=>node.value==='new'?'new':+node.value)
    const mapping=mapTools(palette,choices,meta,plateSetup())
    $('.lib-channel-result',d).innerHTML=changeSummary(mapping)
    const ratio=field('lib-ratio').valueAsNumber/100
    const info=$('.lib-event-values',d)
    if(info)info.textContent=plate.events.slice(0,6).map(a=>(a.type==='pause'?'Pause':a.type==='tool'?'Wechsel auf Platz '+mapping.slots.get(a.tool):'Temperatur '+a.temp+' °C')+' bei '+fmt(a.z*ratio,2)+' mm').join(' · ')+(plate.events.length>6?' …':'')
    const values=prepareTransfer({doc,plate,models:copyModels(plate.models,true),meta,mapping,ratio,
     keepSettings:field('lib-object').checked,keepProcess:newTarget&&field('lib-process')?.checked,
     keepEvents:newTarget&&field('lib-events')?.checked})
    const dest=newTarget?values:S.plate
    const settings=process(dest)
    const input=placementInput({bed:e,meta,existing:newTarget?[]:grouped(S.plate.models),incoming:grouped(values.models),
     settings,events:dest.events,tower:dest.tower,targets:mapping.targets,matrix:mapping.matrix,gap:field('lib-gap').valueAsNumber,rotate:field('lib-rotate').checked})
    const plateName=(item.kind==='project'?plate.name:item.title).slice(0,140)
    return {...values,mapping,newTarget,replaceSample,plateName,input,...(plate.braces&&ratio===1?{braces:plate.braces}:{})}
   }
   function refresh(){
    stop();go.disabled=true
    const active=field('lib-target').value==='active'
    for(const node of $$('.lib-events-option,.lib-process-option',d))node.hidden=active
    const currentProfile=(active&&S.plate.processProfile||S.setup).process
    const targetProcess=!active&&field('lib-process')?.checked?profile.process:currentProfile
    $('.lib-dest-summary',d).textContent=shortProcess(targetProcess)+' · '+(active?'Vorhandene Modelle bleiben an ihrem Platz.':'Alle Modelle bleiben zueinander ausgerichtet.')
    const existingActions=active&&S.plate.events.length
    $('.lib-event-info',d).innerHTML=(existingActions?notice('Die aktive Platte enthält Schichtaktionen. Sie gelten auch für die neuen Bauteile.','triangle-alert','warn'):'')+
     (s.events&&(active||!profile.same)?notice('Schichtaktionen der Vorlage lassen sich nur auf einer neuen Platte desselben Profils übernehmen.'):'')
    for(const [i,node] of channels.entries()){
     const t=node.value==='new'?palette.source[i]:palette.target.find(t=>t.slot===+node.value)
     node.previousElementSibling.style.setProperty('--lib-colour',color(t.color))
     node.previousElementSibling.title=t.color
    }
    const token=seq
    const loading=text=>{stage.innerHTML='<div class="lib-in-progress">'+ic('loader-circle',24)+'<p>'+h(text)+'</p></div>'}
    const failure=e=>{
     checked=null;go.disabled=true
     stage.innerHTML='<div class="lib-place-error">'+notice(h(err(e)),'triangle-alert','warn')+
      '<p>Prüfe Maßstab, Abstand und Profil. Eine neue Platte lässt die bisherige Belegung unangetastet.</p></div>'
    }
    $('.lib-channel-result',d).innerHTML=''
    loading('Einfügeposition berechnen …')
    timer=setTimeout(()=>{
     if(!d.open||token!==seq)return
     try{
      const prepared=prepare()
      worker=new Worker(new URL('./library-worker.mjs',import.meta.url),{type:'module'})
      worker.onerror=e=>{if(token===seq){worker.terminate();worker=null;failure(e)}}
      worker.onmessage=({data})=>{
       if(seq!==token||!d.open)return
       if(data.progress){loading(data.progress);return}
       worker.terminate();worker=null
       if(data.error)return failure(data.error)
       const plan=data.result
       if(!plan?.checked)return failure('Die Positionsprüfung fehlt.')
       if(prepared.events.length&&Math.abs(plan.origin.z)>.002)return failure('Die Platte würde in Z verschoben. Bitte ohne Schichtaktionen einfügen.')
       stage.innerHTML=renderResult(plan,prepared)
       checked={input:prepared.input,plan,prepare};go.disabled=false
      }
      worker.postMessage(prepared.input)
     }catch(e){failure(e)}
    },145)
   }
   form.addEventListener('input',refresh)
   $('[data-lib=fit]',d).onclick=()=>{
    try{
     field('lib-ratio').value=fitPercentage(s.dims,e,8,field('lib-rotate').checked)
     refresh()
    }catch(e){toast(err(e),'error')}
   }
   $('[data-lib=reset-size]',d).onclick=()=>{field('lib-ratio').value=100;refresh()}
   const add=$('[data-lib=add-colors]',d)
   if(add)add.onclick=()=>{
    let n=meta.cap-palette.target.length
    const used=new Set()
    for(const [i,node] of channels.entries()){
     const s=palette.source[i],to=palette.target.find(t=>t.slot===palette.initial[i])
     const exact=to.color.toLowerCase()===s.color.toLowerCase()&&(!s.type||to.type===s.type)
     if(n&&s.local&&(!exact||used.has(to.slot))){node.value='new';n--}
     else{node.value=String(to.slot);used.add(to.slot)}
    }
    refresh()
   }
   refresh()
  },
  submit:()=>{
   if(!checked)throw Error('Bitte die Positionsprüfung abwarten.')
   const prepared=checked.prepare()
   assertSameInput(checked.input,prepared.input)
   apply(item,prepared,checked.plan)
   return true
  }})
 if(result){
  await call('navigate','prepare');call('prepare');S.renderer?.view('home')
  toast(item.title+' eingefügt · Rückgängig ist möglich')
 }
 return !!result
}
