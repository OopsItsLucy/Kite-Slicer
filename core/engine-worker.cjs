'use strict'
// A long-lived worker keeps profile inheritance, mesh serialization and G-code
// analysis off the Electron UI thread. Each native run uses its own directory.
const {parentPort,workerData}=require('node:worker_threads')
const {init}=require('./catalog.cjs')
const {machineKey}=require('./machine.mjs')
const {compile}=require('./project.cjs')
const {slice,binary}=require('./native.cjs')
const {parseMotion}=require('./motion.mjs')
const {supportMap}=require('./support.mjs')
const {bridgeProbe,bridgeOutput}=require('./bridge-axis.mjs')
const {partProbe}=require('./bridge-parts.mjs')
const {strategySummary}=require('./overhang.mjs')
const {ledgeImpact}=require('./ledge-impact.mjs')
const {relayEvidence}=require('./spool-relay.mjs')
const {writeFileSync}=require('node:fs')
let catalog,active,loadError
try{catalog=init({profileHome:workerData?.profileHome})}catch(e){loadError=e.message}
function availability(){
 return Object.fromEntries(['cp','orca'].map(key=>{
  try{binary(key);return [key,true]}catch{return [key,false]}
 }))
}
function validateJob(job){
 if(!job||!Array.isArray(job.models)||job.models.length>2000)throw Error('Die Druckplatte enthält zu viele Einzelteile.')
 let total=0
 for(let m of job.models){
  if(!(ArrayBuffer.isView(m.points)||Array.isArray(m.points)))throw Error('Das Modell enthält keine Dreiecke.')
  total+=m.points.length/9
  if(typeof m.name!=='string'||m.name.length>280||(m.group!=null&&typeof m.group!=='string'))throw Error('Objektname oder Gruppe ungültig.')
  if(m.ranges?.length>512)throw Error('Zu viele Höhenbereiche.')
 }
 if(total>2200000)throw Error('Mehr als 2,2 Mio. Dreiecke auf der Platte. Bitte Netz vereinfachen.')
 if(job.events?.length>1000)throw Error('Zu viele Schichtaktionen.')
}
async function request(method,data,progress){
 if(!catalog)throw Error('Die lokale Profildatenbank ist nicht verfügbar. '+loadError)
 if(method==='boot'){
  const ready=availability()
  return {catalog:catalog.catalog,def:catalog.def,defaultDevice:catalog.device?.ip?{type:'creality',ip:catalog.device.ip,profile:catalog.def,name:catalog.get().e.model||catalog.get().e.series}:null,ready}
 }
 if(method==='meta')return catalog.meta(data)
 if(method==='compare'){return parseMotion(data,{geometry:false}).stats}
 if(method==='abort'){active?.abort();return true}
 if(active)throw Error('Aktuelle Berechnung bitte abschließen oder abbrechen.')
 if(method==='project'&&Array.isArray(data?.plates)){
  for(const plate of data.plates)validateJob(plate)
  return compile(catalog,data,{exporting:true}).data
 }
 validateJob(data)
 if(method==='project')return compile(catalog,data,{exporting:true}).data
 if(method==='slice'||method==='study'||method==='estimate'){
  active=new AbortController()
  try{
   progress('Modell prüfen')
   const opts={progress,signal:active.signal,background:true,geometry:method==='study',verifyRelay:method!=='study'&&data.verifyRelay===true,objectTools:method==='estimate'&&data.verifyColors===true,packet:method==='slice'&&data.packet&&catalog.get(data.id).e.engine==='orca'}
   let output
   try{output=await slice(catalog,data,opts)}
   catch(e){
    if(!opts.packet||active.signal.aborted||!/3mf|paket|-?106|Engine-Fehler/i.test(e.message))throw e
    output=await slice(catalog,data,{...opts,packet:false})
    output.packetError='Paketexport mit diesem Profil nicht verfügbar.'
   }
   const {code,info,ctx,stats,packet,packetError}=output
   progress('Druckdatei auswerten')
   const parsed=output.parsed||parseMotion(code,{geometry:method==='study',pause:ctx.e.pause,objectTools:opts.objectTools,verifyRelay:opts.verifyRelay})
   if(!parsed.layers.length||!parsed.stats.firstPrint)throw Error('Die Druckdatei enthält keine druckbaren Bahnen.')
   const {e,n,tools,processName}=ctx
   const warnings=[]
   if(e.pellet)warnings.push('Granulat · Vorschub in mm³. Die Spulenverwaltung ist für diesen Druck deaktiviert.')
   if(e.tandem){
    if(parsed.stats.tandem!==e.tandem)throw Error('Mengen für zwei Druckköpfe nicht ermittelbar.')
    warnings.push(require('./tandem.mjs').tandemNotice(e.tandem))
   }
   if(packetError)warnings.push(packetError)
   if(e.v==='Custom')warnings.push('Eigene Maschine · Nullpunkt, Homing, Firmware und Startsequenz am Gerät prüfen.')
   if(e.keepOut?.length)warnings.push('Sperrflächen gelten für die extrudierten Bahnen. Auch Leerfahrten und Makros auf Hindernisse prüfen.')
   if(parsed.stats.badArcs)warnings.push('Nicht alle Bögen ließen sich in der Vorschau auflösen.')
   if(info.some(m=>m.invalid))warnings.push('Entartete Dreiecke wurden ausgelassen.')
   if(data.settings?.make_overhang_printable==='1')warnings.push('Die Geometrie wurde für Überhänge angepasst. Passungen kontrollieren.')
   if(data.settings?.print_sequence==='by object')warnings.push('Freiraum um Druckkopf und Querträger für jedes Objekt prüfen.')
   if(output.relocated)warnings.push('Spülturm automatisch versetzt · X '+output.relocated.x+' mm · Y '+output.relocated.y+' mm. Lage in der Vorschau prüfen.')
   if(method==='estimate'){
    const {events,...stats}=parsed.stats
    const proof=opts.objectTools?{
     pauses:events.filter(e=>e.type==='pause').map(({layer,z})=>({layer,z})),
     paths:parsed.layers.slice(0,4096).map(row=>[row.z,...(row.objectTools||[])])
    }:{}
    if(opts.verifyRelay)proof.relay=relayEvidence(parsed)
    return {stats:{...stats,layerCount:parsed.layers.length},warnings,...proof}
   }
   if(method==='study'){
    progress('Auflage vergleichen')
    const gap=parseFloat(code.match(/^;\s*support_top_z_distance\s*=\s*([0-9.]+)\s*$/im)?.[1])||0
    const multi=data.bridgeParts?partProbe(data,{scan:data.bridgeParts.scan===true,draw:data.bridgeParts.draw===true,machine:e}):null
    const axis=data.bridgeStudy&&!multi?bridgeProbe({scan:data.bridgeStudy.scan===true,draw:true}):null
    const {report}=supportMap({...parsed,opts:{supportGap:gap,maxSpan:data.maxSpan,alignedSupport:/^;\s*independent_support_layer_height\s*=\s*0\s*$/im.test(code)}},undefined,multi||axis)
    return {summary:strategySummary(report),stats:{...parsed.stats,layerCount:parsed.layers.length},warnings,
     ...(axis?{bridge:bridgeOutput(axis,report,parsed,code)}:{}),
     ...(multi?{bridgeParts:multi.output(report,parsed,code)}:{}),
     ...(data.ledgeBands?{impact:ledgeImpact(report,data.ledgeBands)}:{})}
   }
   return {code,packet,pause:e.pause,...(opts.verifyRelay?{relay:relayEvidence(parsed)}:{}),stats:{...parsed.stats,layerCount:parsed.layers.length},nativeStats:stats,warnings,tools:tools.map((t,i)=>({...t,type:String(ctx.a.filament_type?.[i]||'')})),process:processName,machine:e.machine,id:e.id,hardware:machineKey(catalog.get(e.id).e,data.machine)}
  }finally{active=null}
 }
 throw Error('Unbekannte Berechnung.')
}
parentPort.on('message',async ({id,method,data})=>{
 try{
  const result=await request(method,data,progress=>parentPort.postMessage({id,progress}))
  parentPort.postMessage({id,result},result instanceof Uint8Array?[result.buffer]:result?.packet?[result.packet.buffer]:[])
 }catch(error){parentPort.postMessage({id,error:String(error.message||error).slice(-1100)})}
})
