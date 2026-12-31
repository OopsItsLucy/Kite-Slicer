// Generated G-code only. No driver, script interpreter or device connection.
// Check the native slicer's slot numbers and manufacturer-specific markers
// before passing the result to the viewer, exporter or printer dialog.
const lines=/^[ \t]*(?:N\d+[ \t]*)?((?:T[-+\d]|M(?:104|109|140|190|600|6211|8200)(?!\d)|BOX_PRINT_START\b|PRINT_START\b|START_PRINT\b|TOOL_CHANGE_(?:START|END)\b|UNLOAD_T\d|EXTRUSION_AND_FLUSH\b|SET_HEATER_TEMPERATURE\b)[^;\r\n]*)/gim
const fail=message=>{throw Error('Filamentwechsel prüfen. '+message)}
function temperature(line,e){
 const limits=e.operation||e
 const temp=(number,max,part)=>{
  if(number!=null&&max>0&&+number>max)throw Error(part+' überschreitet in der Druckdatei '+max+' °C.')
 }
 const heater=line.match(/^M(104|109|140|190)(?!\d)/)
 if(heater){
  for(const param of line.matchAll(/[SR]([+.\d]+)/g)){
   if(+heater[1]>=140)temp(param[1],limits.maxBed,'Das Heizbett')
   else temp(param[1],limits.maxTemp,'Die Düse')
  }
 }else if(/^SET_HEATER_TEMPERATURE\b/.test(line)){
  const target=line.match(/\bTARGET=([+.\d]+)/)?.[1]
  if(/\bHEATER=EXTRUDER\d*\b/.test(line))temp(target,limits.maxTemp,'Die Düse')
  if(/\bHEATER=HEATER_BED\b/.test(line))temp(target,limits.maxBed,'Das Heizbett')
 }else if(/^M6211\b/.test(line)){
  // Q/R/S encode old, limit and new temperatures for CANVAS. L is length.
  for(const param of line.matchAll(/\b[QRS]([+.\d]+)/g))temp(param[1],limits.maxTemp,'Die Düse')
 }
 temp(line.match(/\b(?:EXTRUDER_TEMP|HOTENDTEMP|HOTEND)=([+.\d]+)/)?.[1],limits.maxTemp,'Die Düse')
 temp(line.match(/\b(?:BED_TEMP|BEDTEMP|BED)=([+.\d]+)/)?.[1],limits.maxBed,'Das Heizbett')
}
// Confirm slots of ordinary, printable objects. Painting, process- or
// volume-specific extruders, layer events and sacrificial objects may
// legitimately replace the base filament entirely.
function confirmBase(job,a,selected){
 if(!job?.models||job.events?.some(ev=>ev.type==='tool'))return
 const routed=settings=>settings&&Object.keys(settings).some(k=>/(?:_filament(?:_id)?|^extruder|^flush_into_objects)$/.test(k)&&+settings[k]>0)
 if(routed(a)||job.models.some(m=>m.role&&m.role!=='part'||m.printable===false||routed(m.settings)||routed(m.volumeSettings)||m.ranges?.length))return
 for(const m of job.models){
  if(Object.keys(m.paint?.color||{}).length||Object.keys(m.paint?.detail?.color||{}).length)continue
  if(!selected.has((m.slot||1)-1))fail('Für Filamentplatz '+(m.slot||1)+' fehlt die Werkzeugwahl.')
 }
}
export function verifyFeed(code,ctx,job){
 const {e,n,a}=ctx
 if(!e.feeder)return
 const {kind,slots}=e.feeder
 if(!Number.isInteger(n)||n<1||n>slots)fail('Anzahl der eingerichteten Plätze stimmt nicht.')
 const paired=kind==='canvas'||(kind==='nano'&&e.feeder.paired)
 const selected=new Set()
 let last=null,pending=null,box=null
 function slot(value){
  if(!/^\d+$/.test(value??'')||+value>=n)fail('Die Druckdatei verlangt einen nicht eingerichteten Filamentplatz.')
  return +value
 }
 function announce(value){
  if(pending!==null||n===1&&last!==null)fail('Mehrfache Ankündigung einer Werkzeugwahl.')
  pending=slot(value)
 }
 for(const match of code.matchAll(lines)){
  const line=match[1].trim().toUpperCase()
  if(line.startsWith('T')&&!line.startsWith('TOOL_')){
   const next=slot(line.match(/^T(\d+)(?:\s|$|\*)/)?.[1])
   if((paired||pending!==null)&&pending!==next)fail('Angekündigter und gewählter Filamentplatz stimmen nicht überein.')
   if(kind==='qidi'){
    if(box){
     if(!box.unloaded||box.loaded||next!==box.to)fail('Ladefolge der QIDI BOX ist unvollständig.')
     box.loaded=true
    }else if(last!==null&&last!==next)fail('Werkzeugwechsel ohne QIDI-BOX-Sequenz.')
   }
   pending=null
   last=next
   selected.add(next)
  }else if(/^M6211(?!\d)/.test(line)){
   if(kind!=='canvas')fail('Unerwarteter CANVAS-Befehl.')
   announce(line.match(/\bT(\d+)\b/)?.[1])
   temperature(line,e)
  }else if(/^M8200(?!\d)/.test(line)){
   if(kind!=='nano'||!paired)fail('Unerwartete CFS-Sequenz.')
   if(/^M8200\s+L\b/.test(line))announce(line.match(/\bI(\d+)\b/)?.[1])
  }else if(/^BOX_PRINT_START\b/.test(line)||kind==='qidi'&&/^PRINT_START\b/.test(line)){
   if(kind!=='qidi'||last!==null)fail('Unerwartete QIDI-BOX-Startsequenz.')
   announce(line.match(/\bEXTRUDER=(\d+)\b/)?.[1])
   temperature(line,e)
  }else if(/^TOOL_CHANGE_START\b/.test(line)){
   if(kind!=='qidi'||box||n<2)fail('Unerwarteter Beginn eines Werkzeugwechsels.')
   const from=slot(line.match(/\bF=(\d+)\b/)?.[1]),to=slot(line.match(/\bT=(\d+)\b/)?.[1])
   if(last!==from)fail('Die QIDI BOX erwartet ein anderes Ausgangsfilament.')
   box={from,to,loaded:false,unloaded:false}
  }else if(/^UNLOAD_T/.test(line)){
   if(!box||box.unloaded||box.from!==slot(line.match(/^UNLOAD_T(\d+)\b/)?.[1]))fail('Falscher Entladeplatz der QIDI BOX.')
   box.unloaded=true
  }else if(/^TOOL_CHANGE_END\b/.test(line)){
   if(!box?.loaded)fail('Die QIDI BOX hat keinen vollständigen Ladeauftrag.')
   box=null
  }else if(/^M600(?!\d)/.test(line)){
   fail('Die Druckdatei fordert einen manuellen Filamentwechsel an.')
  }else temperature(line,e)
 }
 if(pending!==null||box)fail('Unvollständige Wechselfolge am Dateiende.')
 if(n>1){
  if(!selected.size)fail('Die Druckdatei enthält keine erkennbare Werkzeugwahl.')
  confirmBase(job,a,selected)
 }
}
