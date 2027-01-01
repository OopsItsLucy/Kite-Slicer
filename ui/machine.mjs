import {lx} from './language.mjs'
import {S,api,$,$$,uid,h,ic,ib,btn,tag,field,hint,numberInput,chip,submitBtn,ask,modal,toast,err,call,clone,saveSoon,opt,fmt,grams,time,shortProcess,shortMat} from './base.mjs'
import {defaultSetup,meta} from './document.mjs'
import {displayPrinter,printerImage} from './sidebar.mjs'
import {customBed,exclusions} from '../core/bed.mjs'
import {driveOptions,operatingLimits,editableArea,normalizeMachine,sequences,script,testCube,checkCube,machineCard,importCard} from '../core/machine.mjs'

const templateLabel=x=>x.machine.replace(/\s+[\d.]+\s+nozzle$/i,'').replace(/^MyKlipper/,'Klipper').replace(/^MyMarlin/,'Marlin').replace(/^MyRepetier/,'Repetier').replace(/^MyRRF/,'RepRapFirmware').replace(/^MyToolChanger/,lx('Klipper · Werkzeugwechsler'))
const dims=e=>[e.W,e.D,e.H].map(v=>fmt(v,2)).join(' × ')+' mm'
const button=(id,label,icon,cls='')=>'<button type="button" class="btn '+cls+'" id="machine-'+id+'">'+ic(icon,16)+h(label)+'</button>'
const text=(name,value,n=90)=>'<input name="'+name+'" value="'+h(value)+'" maxlength="'+n+'" required>'
const number=(key,label,value,lo,hi,unit='mm',required=true)=>field(label,numberInput(key,value??'',lo,hi,'any',unit,required?'required':'placeholder="–"'))
const tabs=[['area','Druckfläche','square-dashed'],['drive','Extruder','settings-2'],['limits','Grenzwerte','gauge'],['start','Start und Ende','file-code-2']]
function mapDrawing(e,multi){
 const width=260,height=194,pad=14
 const zoom=Math.min((width-2*pad)/e.W,(height-2*pad)/e.D)
 const x=v=>+(width/2+(v-e.cx)*zoom).toFixed(2),y=v=>+(height/2+(e.cy-v)*zoom).toFixed(2)
 const poly=points=>points.map(([u,v])=>x(u)+','+y(v)).join(' ')
 let grid=''
 const step=Math.max(e.W,e.D)<160?10:Math.max(e.W,e.D)<450?20:50
 for(let n=Math.ceil(e.minX/step)*step;n<e.maxX;n+=step)grid+='M'+x(n)+' 0 V'+height
 for(let n=Math.ceil(e.minY/step)*step;n<e.maxY;n+=step)grid+='M0 '+y(n)+' H'+width
 const origin=x(0)>=0&&x(0)<=width&&y(0)>=0&&y(0)<=height
 const loc=origin?'<g transform="translate('+x(0)+','+y(0)+')"><path d="M0 0 H22 M18 -3 L22 0 L18 3" stroke="#f08979" stroke-width="2" fill="none"/><path d="M0 0 V-22 M-3 -18 L0 -22 L3 -18" stroke="#76cc8c" stroke-width="2" fill="none"/><circle cx="0" cy="0" r="3" fill="var(--text)"/></g>':''
 return ('<svg viewBox="0 0 260 194" class="bed-map" role="img" aria-label="'+lx('Druckfläche mit Sperrflächen')+'"><defs><clipPath id="machine-area-clip"><polygon points="')+poly(e.area)+'"/></clipPath></defs>'+
 '<polygon points="'+poly(e.area)+'" fill="var(--ctrl)" stroke="var(--accent)" stroke-width="1.3"/><g clip-path="url(#machine-area-clip)"><path d="'+grid+'" stroke="var(--muted)" stroke-opacity=".22" stroke-width=".8" fill="none"/>'+
 exclusions(e,multi?2:1).map(z=>'<polygon points="'+poly(z)+'" stroke="var(--warm)" fill="var(--warm)" fill-opacity=".52"/>').join('')+'</g>'+loc+'</svg>'
}
function zoneLine(z,i){
 const input=(key,label,v,min,max)=>'<input type="number" step="any" name="zone'+i+key+'" aria-label="'+label+(' '+lx('der Sperrfläche')+' ')+(i+1)+'" value="'+h(v)+'" min="'+min+'" max="'+max+'" required>'
 return '<div class="zone-line">'+input('x','X',z.x,-2000,2000)+input('y','Y',z.y,-2000,2000)+input('w',lx('Breite'),z.w,.1,2000)+input('d',lx('Tiefe'),z.d,.1,2000)+'<button type="button" class="ib tiny" data-remove-zone="'+i+('" aria-label="'+lx('Sperrfläche entfernen')+'">')+ic('x',15)+'</button></div>'
}
function formParts(e,setup,stored,name,canPick){
 const a=setup.machine||{},m=e.machineData,active=customBed(e,a)
 const custom=e.v==='Custom',resize=editableArea(e)
 const templates=S.boot.catalog.filter(x=>x.v==='Custom'&&!x.block)
 const initial=e.nozzles.length>1&&custom?'Toolchanger':e.firmware
 const family=x=>x.nozzles.length>1?'Toolchanger':x.firmware
 const list=templates.filter(x=>family(x)===initial).sort((a,b)=>a.nozzle-b.nozzle)
 const options=[...new Map(templates.map(x=>[family(x),templateLabel(x)])).entries()]
 let form='<div class="machine-top">'+field(lx('Name deiner Variante'),text('name',name))+(canPick?field(lx('Vorlage'),'<select name="family">'+options.map(([k,label])=>opt(k,label,initial)).join('')+'</select>')+field(lx('Düse'),'<select name="base">'+list.map(x=>opt(x.id,fmt(x.nozzle,2)+' mm',e.id)).join('')+'</select>'):('<div class="machine-fixed"><small>'+lx('Vorlage und Düse')+'</small><b class="clip">')+h(displayPrinter(e))+' · '+fmt(e.nozzle,2)+' mm</b></div>')+'</div>'
 form+='<div class="machine-tabs">'+tabs.map(([k,v,icon])=>'<button type="button" data-section="'+k+'">'+ic(icon,16)+h(lx(v))+'</button>').join('')+'</div>'
 let area=''
 if(resize){
  if(custom)area+='<div class="grid2 mb">'+field(lx('Bettform'),'<select name="kind">'+opt('rect',lx('Rechteck'),a.size?.kind)+opt('circle',lx('Rund'),a.size?.kind)+'</select>')+field(lx('Koordinatenursprung'),'<select name="origin">'+opt('corner',lx('Vorn links'),a.size?.origin)+opt('center',lx('Mitte'),a.size?.origin)+'</select>')+'</div>'
  area+='<div class="grid3 mb" id="size-params">'+number('width',lx('Breite'),active.W,20,custom?2000:e.W)+number('depth',lx('Tiefe'),active.D,20,custom?2000:e.D)+number('height',lx('Höhe'),active.H,5,custom?2000:e.H)+'</div>'
  if(!custom)area+=('<p class="small mt6">'+lx('Du kannst den Bauraum innerhalb der Herstellervorgabe begrenzen. Start- und Parkpositionen bleiben erhalten.')+'</p>')
 }else area+=('<p class="small">'+lx('Die Bettgeometrie ist durch das Geräteprofil vorgegeben.')+'</p>')
 area+=('<div class="line mt"><h3>'+lx('Zusätzliche Sperrflächen')+'</h3>')+button('new-zone',lx('Hinzufügen'),'plus','small ghost')+('</div><p class="small mt6">'+lx('X und Y bezeichnen die Ecke vorn links in mm. Auch Fahrten ohne Extrusion und Startmakros auf Hindernisse prüfen.')+'</p><div id="zones" class="mt"></div>')
 form+='<section data-part="area">'+area+'</section>'
 let drive='<div class="grid3">'+driveOptions.map(([k,l,min,max,u,base])=>number(k,lx(l),a[k]??(base==='offset'?e.offset:m[base]),k.includes('speed')?0:min,max,u)).join('')
 if(custom)drive+=field(lx('Filament'),'<select name="feed">'+[1.75,2.85,3].map(v=>opt(v,fmt(v,2)+' mm',a.feed||1.75)).join('')+'</select>')
 form+='<section data-part="drive">'+drive+'</div><div class="mt20">'+hint(lx('Übernimm nur einen gemessenen Z-Versatz. Prüfe, welche Korrektur die Firmware bereits anwendet.'),'triangle-alert','warn')+'</div></section>'
 form+='<section data-part="limits"><div class="grid3">'+operatingLimits.map(([k,label,low,high,u])=>number(k,lx(label),a.operation?.[k],low,k==='maxTemp'&&e.maxTemp?Math.min(high,e.maxTemp):high,u,false)).join('')+'</div>'+
 '<div class="mt20">'+hint(lx('Leere Felder lassen die Profilvorgaben bestehen. Das Drucktempo und der Volumenstrom begrenzen die berechneten Bahnen. Bei überschrittenen Temperaturen stoppt die Ausgabe. Die Firmware und ihre Makros haben eigene Grenzen.'))+'</div></section>'
 const seq=sequences(e)
 form+='<section data-part="start">'+(seq.length?field(lx('Startvariante'),'<select name="sequence">'+seq.map(([k,label])=>opt(k,lx(label),a.sequence||seq[0][0])).join('')+'</select>'):'')+
 ('<div class="mt" id="machine-macros"></div><details class="fold mt"><summary>'+lx('Start- und Endsequenz ansehen')+'</summary><h4>'+lx('Start')+'</h4><pre id="start-script"></pre><h4>'+lx('Ende')+'</h4><pre id="end-script"></pre></details></section>')
 return form
}

function readValues(form,e,setup,ignoreZones=false){
 const f=new FormData(form),m=e.machineData
 const a={operation:{}}
 if(editableArea(e)){
  let width=+f.get('width'),height=+f.get('height'),kind=f.get('kind')||'rect',origin=f.get('origin')||'corner'
  const depth=kind==='circle'?width:+f.get('depth')
  if(width!==e.W||depth!==e.D||height!==e.H||kind!=='rect'||origin!=='corner')a.size={width,depth,height,kind,origin}
 }
 for(const [k,,,,,source] of driveOptions){
  const value=+f.get(k),base=source==='offset'?e.offset:m[source]
  if(value!==+base)a[k]=value
 }
 for(const [k] of operatingLimits)if(f.get(k)!=='')a.operation[k]=+f.get(k)
 if(f.has('feed')&&+f.get('feed')!==1.75)a.feed=+f.get('feed')
 if(f.has('sequence')&&f.get('sequence')!==sequences(e)[0][0])a.sequence=f.get('sequence')
 if(!ignoreZones)a.keepOut=readZones(form)
 return {...setup,id:e.id,machine:normalizeMachine(e,a)}
}
function readZones(form){
 return $$('#zones .zone-line:has(input)',form).map(row=>{
  const [x,y,w,d]=$$('input',row).map(v=>v.value)
  return {x,y,w,d}
 })
}
function footer(e,stored,fresh){
 return (stored?btn('forgetMachine',lx('Löschen'),'trash-2','red ghost',stored.id):'')+
 (!fresh?btn('machineReset','Original','rotate-ccw','ghost'):'')+
 '<span class="grow"></span>'+(e.personal?('<span class="muted small" title="'+lx('Persönliche Vorlagen bleiben auf diesem Computer')+'">'+lx('Nur lokal')+'</span>'):button('export',lx('Profil exportieren'),'download','ghost'))+
 btn('dismiss',lx('Zurück'))+submitBtn(lx('Variante speichern'),'bookmark-plus')
}
function zoneSheet(d,zones){
 $('#zones',d).innerHTML=zones.length?('<div class="zone-line"><small>X</small><small>Y</small><small>'+lx('Breite')+'</small><small>'+lx('Tiefe')+'</small></div>')+zones.map(zoneLine).join(''):''
 $('#machine-new-zone',d).disabled=zones.length>=12
}
const baseProfile='Custom/MyKlipper 0.4 nozzle'
const emptyInfo='Der Test berechnet ein kleines Objekt mit dem gewählten Material. Er sendet keine Befehle an den Drucker.'
export async function machineDialog({base,fresh=false,input,parent,choose}={}){
 let e=await meta(base||input?.setup.id||(fresh?baseProfile:S.meta.id))
 const canPick=fresh&&!input
 const stored=!fresh&&S.profiles.machines?.find(x=>x.id===S.setup.preset)
 let setup=clone(input?.setup||(fresh?defaultSetup(e):S.setup))
 let name=input?.name||stored?.name||(fresh?lx('Mein Drucker'):displayPrinter(e)+' · '+fmt(e.nozzle,2)+' mm')
 let serial=0,pending=false,last=''
 const d=modal({title:input?lx('Druckerprofil importieren'):fresh?lx('Eigenen Drucker einrichten'):lx('Druckerprofil anpassen'),
 subtitle:input?lx('Prüfe Druckfläche, Grenzwerte und Startsequenz vor dem Übernehmen.'):lx('Die Vorlage bleibt erhalten. Du findest die Variante später unter „Meine Drucker“.'),
 icon:'printer',width:952,cls:'machine-dialog',body:'<div class="machine-grid"><div class="machine-editor"></div><aside class="machine-readout"><div class="map-box"></div>'+button('check',lx('Profil testen'),'scan-line','soft')+'<div class="result" aria-live="polite"></div></aside></div>',
 foot:footer(e,stored,fresh),
 onClose:()=>{serial++;if(pending)api.cancel().catch(()=>{})},
 submit:async()=>{
  if(pending||editor.inert)return false
  const draft=valid()
  if(!draft)return false
  const offset=draft.machine.zOffset,orig=!fresh?S.setup.machine?.zOffset:undefined
  if(offset!=null&&offset!==orig&&!await ask(lx('Z-Versatz bestätigen'),(lx('Du änderst den Versatz auf')+' ')+fmt(offset,4)+(' '+lx('mm. Prüfe, ob der Drucker bereits einen Versatz verwendet.')),lx('Übernehmen')))return false
  const id=stored&&name===stored.name?stored.id:uid()
  const variant={name,id,setup:{...draft,preset:id}}
  const list=S.profiles.machines??=[]
  const index=list.findIndex(x=>x.id===id)
  const before=list[index]
  if(index>=0)list[index]=variant;else list.push(variant)
  let applied=false
  try{
   if(await choose(e.id,variant)===false)return false
   applied=true
   await saveSoon(true)
  }finally{if(!applied){if(index>=0)list[index]=before;else list.splice(list.indexOf(variant),1)}}
  parent?.close()
  toast(name+' gespeichert.')
 }})
 const form=$('form',d),editor=$('.machine-editor',d),map=$('.map-box',d),result=$('.result',d),test=$('#machine-check',d),download=$('#machine-export',d)
 form.noValidate=true
 function goto(section){
  for(const el of $$('button[data-section]',editor)){
   const active=el.dataset.section===section
   el.classList.toggle('active',active)
   el.setAttribute('aria-pressed',String(active))
  }
  for(const el of $$('section[data-part]',editor))el.hidden=el.dataset.part!==section
 }
 function valid(){
  name=$('[name=name]',editor).value.trim()
  if(!name)throw Error(lx('Gib der Variante einen Namen.'))
  const invalid=$(':invalid',editor)
  if(invalid){goto(invalid.closest('[data-part]')?.dataset.part||'area');invalid.reportValidity();return null}
  return readValues(form,e,setup)
 }
 function update(){
  const ring=$('[name=kind]',editor)?.value==='circle'
  if(editableArea(e)){
   const depth=$('[name=depth]',editor)
   depth.closest('.field').hidden=ring;depth.disabled=ring
   $('#size-params',editor).className=(ring?'grid2':'grid3')+' mb'
   $('[name=width]',editor).closest('label').firstChild.textContent=ring?lx('Durchmesser'):lx('Breite')
  }
  const seq=$('[name=sequence]',editor)?.value
  const macro=script(e,{sequence:seq},e.machineData)||e.machineData
  $('#start-script',editor).textContent=macro.start||lx('Keine Vorgabe')
  $('#end-script',editor).textContent=macro.end||lx('Keine Vorgabe')
  $('#machine-macros',editor).innerHTML=hint(seq==='basic'?lx('Diese Folge fährt die Referenzpunkte an und heizt. Prüfe die Reihenfolge, Nivellierung, Reinigung und Parkposition für deine Mechanik.'):lx('Vergleiche die vorgesehenen Start- und Endbefehle mit der Firmware. Bewegungen in Makros lassen sich in der Vorschau nicht kontrollieren.'),'file-check-2')
  let status
  try{
   const draft=readValues(form,e,setup),eff=customBed(e,draft.machine)
   const z=exclusions(eff,draft.tools.length).length
   map.innerHTML=('<div class="line"><b>'+lx('Bauraum')+'</b>')+tag(fmt(e.nozzle,2)+(' '+lx('mm Düse')))+'</div>'+mapDrawing(eff,draft.tools.length>1)+
   '<strong>'+dims(eff)+'</strong><p class="small">'+(eff.cx===0&&eff.cy===0?lx('Ursprung in der Mitte'):'X '+fmt(eff.minX)+' '+lx('bis')+' '+fmt(eff.maxX)+' · Y '+fmt(eff.minY)+' '+lx('bis')+' '+fmt(eff.maxY))+'</p>'+
   '<div class="machine-material">'+chip(draft.tools[0].color)+'<span class="clip">'+h(shortMat(draft.tools[0].material))+' · '+h(shortProcess(draft.process))+'</span></div>'+
   (z?'<small class="machine-zones">'+ic('square-dashed',13)+z+(z===1?(' '+lx('Sperrfläche')):(' '+lx('Sperrflächen')))+'</small>':'')
   status=JSON.stringify(draft)
   test.disabled=false
  }catch(error){
   map.innerHTML=hint(err(error),'triangle-alert','warn')
   test.disabled=true
   status=''
  }
  if(!last||last!==status)result.innerHTML='<p class="small">'+lx(emptyInfo)+'</p>'
  last=status
 }
 function render(){
  editor.innerHTML=formParts(e,setup,stored,name,canPick)
  zoneSheet(editor,setup.machine?.keepOut||[])
  goto('area')
  update()
 }

 editor.onclick=event=>{
  const section=event.target.closest('button[data-section]')?.dataset.section
  if(section){goto(section);return}
  const del=event.target.closest('[data-remove-zone]')
  const add=event.target.closest('#machine-new-zone')
  if(!(del||add))return
  const zones=readZones(form)
  if(del)zones.splice(+del.dataset.removeZone,1)
  if(add){
   try{
    const eff=customBed(e,readValues(form,e,setup,true).machine)
    const w=Math.min(22,Math.floor(eff.W*.2)),depth=Math.min(10,Math.floor(eff.D*.15))
    const y=eff.rectangle?eff.minY:eff.minY+eff.D*.04
    zones.push({x:+(eff.rectangle?eff.minX:eff.cx-w/2).toFixed(3),y:+y.toFixed(3),w,d:depth})
   }catch(error){toast(err(error),'error');return}
  }
  zoneSheet(editor,zones);update()
  if(add)$$('#zones .zone-line',editor).at(-1)?.querySelector('input')?.select()
 }
 editor.oninput=event=>{
  if(!['family','base'].includes(event.target.name))update()
 }
 editor.onchange=async event=>{
  const target=event.target
  if(!canPick||!['family','base'].includes(target.name))return
  const val=target.value
  let next=val
  if(target.name==='family'){
   const choices=S.boot.catalog.filter(x=>x.v==='Custom'&&!x.block&&(x.nozzles.length>1?'Toolchanger':x.firmware)===val)
   next=(choices.find(x=>x.nozzle===e.nozzle)||choices.find(x=>x.nozzle===.4)||choices[0]).id
  }
  const key=++serial
  editor.inert=true
  try{
   name=$('[name=name]',editor).value
   const values=readValues(form,e,setup).machine
   const entry=await meta(next)
   if(key!==serial)return
   if(entry.firmware!==e.firmware||!sequences(entry).some(x=>x[0]===values.sequence))delete values.sequence
   const draft={...defaultSetup(entry),machine:normalizeMachine(entry,values)}
   e=entry
   setup=draft
   render()
  }catch(error){
   if(target.name==='family')target.value=e.nozzles.length>1?'Toolchanger':e.firmware
   else target.value=e.id
   toast(err(error),'error')
  }finally{editor.inert=false}
 }
 function lock(value){
  pending=value;editor.inert=value
  for(const b of $$('.dialog-foot button',d))b.disabled=value
  test.innerHTML=value?ic('square',16)+lx('Test abbrechen'):ic('scan-line',16)+lx('Profil testen')
 }
 test.onclick=async()=>{
  if(pending){await api.cancel().catch(()=>{});return}
  if(editor.inert||S.working)return
  const key=++serial
  try{
   const draft=valid()
   if(!draft)return
   const area=customBed(e,draft.machine),cube=testCube(area)
   lock(true)
   result.innerHTML=('<p class="small">'+lx('Druckbahnen werden berechnet und geprüft …')+'</p>')
   const {stats,warnings}=await api.estimate({...draft,tools:draft.tools.map(({color,material,overrides})=>({color,material,overrides})),models:[cube.model]})
   if(serial!==key)return
   const v=checkCube(area,cube,stats)
   result.innerHTML='<div class="line"><b class="good">'+ic('circle-check',15)+(' '+lx('Digital geprüft')+'</b><small>')+v.layers+(' '+lx('Schichten')+'</small></div><p class="small">')+
    [time(v.seconds),grams(v.grams),fmt(v.maxSpeed,2)+' mm/s'].join(' · ')+('</p><p class="small">'+lx('Versatz der Würfelmitte')+' ')+fmt(v.error,3)+' mm</p>'+
    ('<small>'+lx('Prüft die berechneten Wände. Vor dem Drucken Hardware und Startbefehle abgleichen.')+'</small>')+
    (warnings?.length?('<details><summary>'+lx('Hinweise')+'</summary>')+warnings.map(x=>'<p class="small">'+h(x)+'</p>').join('')+'</details>':'')
  }catch(error){if(serial===key)result.innerHTML=hint(err(error),'triangle-alert','warn')}
  finally{if(serial===key)lock(false)}
 }
 if(download)download.onclick=async()=>{
  try{
   const draft=valid()
   if(!draft)return
   const card=machineCard(e,name,draft)
   if(await api.saveFile({name:name+lx('-Drucker'),format:'json',data:JSON.stringify(card,null,2)}))toast(lx('Druckerprofil exportiert.'))
  }catch(error){toast(err(error),'error')}
 }
 render()
 return d
}
export async function loadMachine({parent,choose}={}){
 const files=await api.chooseFiles('backup')
 if(!files?.files?.length)return
 const {data}=files.files[0]
 if(!data?.byteLength||data.byteLength>1024*1024)throw Error(lx('Profil ist leer oder größer als 1 MB.'))
 let raw
 try{
  raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data).replace(/^\uFEFF/,''),(k,v)=>['prototype','constructor','__proto__'].includes(k)?undefined:v)
 }catch{throw Error(lx('Ein Druckerprofil im JSON-Format wählen.'))}
 if(raw?.format!=='Slicer machine'||!S.boot.catalog.some(e=>e.id===raw.setup?.id&&!e.personal&&!e.block))throw Error(lx('Druckerprofil oder Vorlage ist nicht verfügbar.'))
 const e=await meta(raw.setup.id),input=importCard(e,raw)
 return machineDialog({fresh:true,input,parent,choose})
}
