'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process')
const {root}=require('./catalog.cjs')
const {compile}=require('./project.cjs')
const {thermalSteps,verifyTemperatures}=require('./temperature.mjs')
const {addImages}=require('./thumbnail.mjs')
const {packet}=require('./print-packet.cjs')
const {towerFits,towerSize,towerPosition,bedCheck}=require('./bed.mjs')
const {checkOutput}=require('./machine.mjs')
const {verifyFeed}=require('./feeds.mjs')
const {verifyHeads}=require('./heads.mjs')
const {parseMotion}=require('./motion.mjs')
const win=process.platform==='win32'
function binary(engine){
 const base=process.env.SLICER_RUNTIME||path.join(root,'runtime')
 const candidates=engine==='cp'?[process.env.SLICER_ENGINE,path.join(base,'cp',win?'CrealityPrint.exe':'CrealityPrint'),path.join(base,'cp','CrealityPrint.app','Contents','MacOS','CrealityPrint')]:[process.env.SLICER_ORCA,path.join(base,'orca',win?'orca-slicer.exe':'orca-slicer'),path.join(base,'orca','OrcaSlicer.app','Contents','MacOS','OrcaSlicer')]
 const filename=candidates.find(p=>p&&fs.existsSync(p))
 if(!filename)throw Error('Eingebettete Engine fehlt · '+engine)
 return filename
}
function runCLI(engine,dir,opts={}){
 const exe=binary(engine),args=[...(engine==='cp'?['--cli']:[]),'--slice','0',...(engine==='cp'?['--need-gcode-file']:opts.packet?['--export-3mf','job.gcode.3mf']:[]),'--outputdir',dir,path.join(dir,'input.3mf')]
 return new Promise((resolve,reject)=>{
  const env={...process.env,HOME:dir,APPDATA:dir,LOCALAPPDATA:dir,XDG_CONFIG_HOME:dir,XDG_DATA_HOME:dir,TMPDIR:dir,TEMP:dir,TMP:dir}
  const child=cp.spawn(exe,args,{cwd:dir,env,windowsHide:true,stdio:['ignore','pipe','pipe']})
  let log='',timed=false
  const stop=()=>{if(child.exitCode==null)child.kill('SIGKILL')}
  const timeout=setTimeout(()=>{timed=true;stop()},opts.timeout??900000)
  if(opts.background&&child.pid)try{os.setPriority(child.pid,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}
  opts.signal?.addEventListener('abort',stop,{once:true})
  if(opts.signal?.aborted)stop()
  function update(data){
   let str=data.toString();log=(log+str).slice(-6000)
   if(/\b(perimeter|walls|Generating walls)/i.test(str))opts.progress?.('Wände')
   if(/fill(ing)? layers|infill/i.test(str))opts.progress?.('Füllung')
   if(/support material|generating support/i.test(str))opts.progress?.('Stützen')
   if(/exporting g-code|gcode_generate|gcode_processing/i.test(str))opts.progress?.('Werkzeugwege')
  }
  child.stdout.on('data',update);child.stderr.on('data',update)
  child.once('error',e=>{clearTimeout(timeout);reject(e)})
  child.once('close',code=>{
   clearTimeout(timeout);opts.signal?.removeEventListener('abort',stop)
   if(opts.signal?.aborted)return reject(Error('Abgebrochen'))
   if(timed)return reject(Error('Zeitlimit der Engine überschritten.'))
   if(code!==0){
    if((code|0)===-101)return reject(Object.assign(Error('Überlappende Werkzeugwege. Mehr Platz zwischen den Teilen, Stützen und Rändern lassen.'),{overlap:true}))
    let result=path.join(dir,'result.json')
    try{log=JSON.parse(fs.readFileSync(result,'utf8')).error_message||log}catch{}
    return reject(Error(log.trim().split('\n').filter(x=>!x.includes('PERF_TIMING')).slice(-7).join('\n').replaceAll(dir,'Projekt').slice(-650)||'Engine-Fehler '+code))
   }
   resolve()
  })
 })
}
function evaluate(code,ctx,job){
 if(ctx.e.heatedBed===false&&/^\s*(?:N\d+\s*)?M(?:140|190)(?!\d)/im.test(code))throw Error('Unbeheiztes Bett. Unerwarteter Heizbettbefehl in der Druckdatei.')
 let {e}=ctx
 verifyTemperatures(code,thermalSteps(job,ctx))
 verifyHeads(code,ctx)
 verifyFeed(code,ctx,job)
 if(!code.includes('; printer_settings_id = '+e.machine)||!/^; *(LAYER_CHANGE|CHANGE_LAYER)/m.test(code)||!/^G[123] [^;\r\n]*\bE(?:\d|\.)/m.test(code))throw Error('Profilkennung, Schichten oder Extrusionswege fehlen.')
 if(e.multi&&!code.includes('; z_offset = '+e.offset))throw Error('Z-Offset konnte nicht bestätigt werden.')
 if(e.k1&&!/^START_PRINT\b/m.test(code))throw Error('K1-Startsequenz fehlt.')
 // A sacrificial object may be printed entirely by its neighbours' tools.
 // Fully painted parts can likewise use no trace of their base color.
 const usesBase=m=>(!m.role||m.role==='part')&&String(m.settings?.flush_into_objects)!=='1'&&!Object.keys(m.paint?.color||{}).length&&!Object.keys(m.paint?.detail?.color||{}).length
 const used=[...new Set(job.models.filter(usesBase).map(m=>m.slot||1))]
 const commanded=new Set([...code.matchAll(/^T(\d+)\b/gm)].map(x=>+x[1]).filter(x=>x<64))
 if(e.multi&&(!commanded.size||[...commanded].some(t=>t>=ctx.n)||used.some(slot=>!commanded.has(slot-1))))throw Error('CFS-Zuordnung konnte nicht bestätigt werden.')
 let tc=code.match(/^; WIPE_TOWER_BOUNDING = (.+)/m)?.[1].split(',').map(Number)
 const stats={layers:+code.match(/; total layer number: *(\d+)/)?.[1]||0,grams:+code.match(/; total filament used \[g\] = ([0-9.]+)/)?.[1]||0,tower:tc,tools:[...new Set([...code.matchAll(/^T(\d+)\b/gm)].map(x=>+x[1]).filter(x=>x<ctx.n))]}
 return stats
}
async function slice(catalog,job,opts={}){
 const {data,ctx,info}=compile(catalog,job)
 const {e,n,a}=ctx
 const parts=info.filter(m=>m.role==='part').map(m=>m.bounds)
 const allowRetry=!opts.relocated&&(job.autoTower===true||!job.tower)&&n>1&&a.enable_prime_tower==='1'
 function relocate(error){
  if(!allowRetry||opts.signal?.aborted)throw error
  const old={x:+a.wipe_tower_x?.[0],y:+a.wipe_tower_y?.[0]}
  const dims=towerSize(e,n,a)
  if(/outside the printable area/i.test(error.message)){
   dims.d*=1.5
   dims.w*=1.15
  }
  for(let t of error.areas||[]){
   if(!t||t[3]<=t[0]||t[4]<=t[1])continue
   const endX=Math.max(dims.dx+dims.w,t[3]-old.x+2)
   const endY=Math.max(dims.dy+dims.d,t[4]-old.y+2)
   dims.dx=Math.min(dims.dx,t[0]-old.x-2)
   dims.dy=Math.min(dims.dy,t[1]-old.y-2)
   dims.w=endX-dims.dx;dims.d=endY-dims.dy
  }
  const next=towerPosition(e,n,dims,parts,[old])
  if(!next)throw error
  opts.progress?.('Zweite Position für den Spülturm prüfen')
  return slice(catalog,{...job,tower:next},{...opts,relocated:true})
 }
 let dir=fs.mkdtempSync(path.join(opts.parent||os.tmpdir(),'spool-'))
 try{
  fs.writeFileSync(path.join(dir,'input.3mf'),data)
  opts.progress?.('Schichten berechnen')
  await runCLI(ctx.e.engine,dir,opts)
  const file=path.join(dir,'plate_1.gcode')
  if(!fs.existsSync(file))throw Error('Keine Werkzeugwege erstellt.')
  const raw=fs.readFileSync(file,'utf8')
  let stats=evaluate(raw,ctx,job)
  const code=addImages(raw,job.pictures?.images,ctx.a,stats.layers)
  const clip=job.machine?.size||e.keepOut?.length||e.v==='Anycubic'&&e.operation?bedCheck(e,n).segment:null
  const parsed=n>1||clip||e.operation?parseMotion(code,{geometry:!!opts.geometry,clip,pause:e.pause,verifyRelay:opts.verifyRelay,objectTools:opts.objectTools}):null
  if(parsed){
   const areas=[stats.tower,parsed.stats.towerBounds]
   if(areas.some(t=>!towerFits(e,n,t,parts,1.5)))throw Object.assign(Error('Der Spülturm braucht mehr freien Platz. Turm oder Modell verschieben.'),{overlap:true,areas})
   checkOutput(e,parsed.stats)
  }
  const out={code,stats,info,ctx,parsed,relocated:opts.relocated?job.tower:null,dir:opts.keep?dir:undefined}
  const archive=path.join(dir,'job.gcode.3mf')
  if(opts.packet&&ctx.e.engine==='orca'&&fs.existsSync(archive)){
   try{
    if(fs.statSync(archive).size>145*1024**2)throw Error('Druckpaket für den Zwischenspeicher zu groß.')
    out.packet=packet(fs.readFileSync(archive),raw,code,job.pictures,catalog.get(ctx.e.id).model)
   }catch(e){out.packetError=e.message}
  }
  return out
 }catch(error){
  if(error.overlap||/(?:prime|wipe) tower is (?:(?:partially |completely )?outside the printable area|too close to an exclusion area)/i.test(error.message))return relocate(error)
  throw error
 }finally{
  if(!opts.keep)fs.rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:120})
 }
}
module.exports={binary,runCLI,evaluate,slice}
