'use strict'
// Queue entries are immutable products of earlier versions. A new printer
// preset must never silently change their tool mapping or their start code.
const {checkFeedUnits}=require('./feed-units.mjs')
const {veloIssue}=require('./velo.mjs')
const {fixedIssue}=require('./fixed-head.mjs')
const {feedConfirmation}=require('./feeds.mjs')
const field=(code,key)=>code.match(new RegExp('^;[ \\t]*'+key+'[ \\t]*=[ \\t]*([^\\r\\n]+)','mi'))?.[1]?.trim()||''
function reviewQueued(code,entry){
 if(!entry||entry.block)return {issue:'Das Druckerprofil ist nicht mehr verfügbar. Bitte neu slicen.'}
 const printer=field(code,'printer_settings_id')
 if(printer!==entry.machine)return {issue:'Die Profilkennung passt nicht zur vorgemerkten Datei. Bitte neu slicen.'}
 if(entry.model==='Anycubic Kobra 2 Pro'&&(!/^G1\s+Y222(?:\.0*)?\s+F1800\b/im.test(code)||/^G1\s+Y226\b/im.test(code)))
  return {issue:'Frühere Reinigungsfahrt für den Kobra 2 Pro erkannt. Bitte den Auftrag neu slicen.'}
 const colors=field(code,'filament_colou?r').split(/[,;]/,65).filter(s=>s.trim())
 const flows=field(code,'filament_flow_ratio').split(/[,;]/,65).filter(s=>s.trim())
 const slots=Math.max(1,colors.length,flows.length)
 const issue=checkFeedUnits(code,entry.machine,slots)||fixedIssue(code,entry.machine,slots)||veloIssue(code,entry.machine,slots)
 if(issue)return {issue}
 if(slots>entry.cap)return {issue:'Diese Datei nutzt mehr Plätze, als das gewählte Druckerprofil unterstützt. Bitte neu slicen.'}
 if(slots>1&&!(entry.source==='cp'&&entry.v==='Creality')){
  const columns=Array.from({length:slots},(_,i)=>i+1).join(',')
  if(field(code,'filament_self_index').replace(/\s/g,'')!==columns)
   return {issue:'Diese ältere Druckdatei kann den Fluss eines Filaments für weitere Plätze verwenden. Bitte mit den aktuellen Einstellungen neu slicen.'}
  if(entry.nozzles?.length>1&&field(code,'filament_map_mode')!=='Manual')
   return {issue:'Diese ältere Druckdatei ordnet die Druckköpfe automatisch zu. Bitte die Plätze prüfen und neu slicen.'}
 }
 return {slots}
}
function equipment(rows,catalog){
 const byId=new Map(catalog.map(e=>[e.id,e]))
 const groups=new Map()
 for(const row of rows){
  const e=byId.get(row.id)
  if(!e||e.block)throw Error('Das Druckerprofil fehlt. Bitte neu slicen.')
  if(!e.feeder)continue
  if(!Number.isInteger(row.slots)||row.slots<1||row.slots>e.cap)throw Error('Die Anzahl der Filamentplätze ist unklar. Bitte neu slicen.')
  groups.set(e.id,Math.max(groups.get(e.id)||0,row.slots))
 }
 return [...groups].map(([id,count])=>feedConfirmation(byId.get(id),count)).filter(Boolean).join('\n\n')
}
module.exports={equipment,reviewQueued}
