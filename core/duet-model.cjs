'use strict'
// Project the machine's object model into observations. Ignore raw network,
// plugin, user session, command, alert, and macro content in the response.
const {createHash}=require('node:crypto')
const {DuetError,directory,record,integer}=require('./duet-http.cjs')
const {duetTemplate,duetGeometryIssue}=require('./duet-profile.mjs')
const digest=s=>createHash('sha256').update(s).digest('hex').slice(0,32)
const finite=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max?v:null
const sec=v=>finite(v,0,31536000)
const whole=(v,max)=>integer(v,0,max)?v:0
const normalize=v=>typeof v==='string'&&v.length<=80?v.trim().toLowerCase():''
const filename=value=>{
 if(typeof value!=='string'||value.length>1024||!value.isWellFormed())return ''
 const base=value.split(/[\\/]/).at(-1).trim()
 return /^[^<>\x00-\x1f\x7f:?#%\u202a-\u202e\u2066-\u2069]{1,260}$/.test(base)?base:''
}
const invalidBoard='Der Drucker hat kein unterstütztes Duet-Board bestätigt.'
const modeError='Diese Verbindung ist ausschließlich für Duet im FFF-Modus vorgesehen.'
const versionError='Eine stabile RepRapFirmware ab 3.5 und beim SBC auch DSF ab 3.5 verwenden.'
const models=[
 ['2wifi','Duet 2 WiFi',/^duetwifi(?:10|102)$/],
 ['2ethernet','Duet 2 Ethernet',/^duetethernet(?:10|102)$/],
 ['maestro','Duet 2 Maestro',/^duetmaestro100$/],
 ['mb6hc','Duet 3 MB6HC',/^duet3mb6hc(?:100|101|102)?$/],
 ['mb6xd','Duet 3 MB6XD',/^duet3mb6xd(?:100|101)?$/],
 ['mini5plus','Duet 3 Mini 5+',/^duet5lc(?:wifi|ethernet)$/]
]
const version=v=>typeof v==='string'&&/^[vV]?3\.(?:[5-9]|[1-9]\d{1,2})(?:\.\d{1,5}){0,2}$/.test(v)?v:''
function identity(model,transport){
 const board=model?.boards?.[0]
 if(!Array.isArray(model?.boards)||!record(board))throw new DuetError(invalidBoard,true)
 const key=normalize(board.shortName),name=normalize(board.name)
 const variant=models.find(([short,label])=>short===key&&label.toLowerCase()===name)
 if(!variant||(!transport.sbc&&!variant[2].test(transport.boardType))||
    (transport.sbc&&!variant[1].startsWith('Duet 3 ')))throw new DuetError(invalidBoard,true)
 const firmware=version(board.firmwareVersion)
 const dsfVersion=transport.sbc?version(model.sbc?.dsf?.version):''
 if(!firmware||transport.sbc&&!dsfVersion)throw new DuetError(versionError,true)
 if(model.state?.machineMode!=='FFF')throw new DuetError(modeError,true)
 const raw=board.uniqueId
 const confirmed=typeof raw==='string'&&/^[A-Za-z0-9_-]{8,100}$/.test(raw)&&
  !/^(?:[0-]+|[F-]+|unknown|undefined|unavailable)$/i.test(raw)
 const id=confirmed?digest(key+'\n'+raw):''
 return {board:variant[1],firmware,dsfVersion,id}
}
function buildArea(move){
 const rows=move?.axes,k=move?.kinematics
 if(!Array.isArray(rows)||rows.length!==3||!['delta','cartesian','coreXY','coreXZ'].includes(k?.name))return null
 const bounds={kind:k.name}
 for(const letter of ['X','Y','Z']){
  const axis=rows.find(a=>a?.letter===letter)
  if(!axis||axis.visible===false||finite(axis.min,-10000,10000)==null||
     finite(axis.max,-10000,10000)==null||axis.max<=axis.min)return null
  bounds['min'+letter]=axis.min
  bounds['max'+letter]=axis.max
 }
 if(k.name==='delta'){
  if(!finite(k.printRadius,.1,10000)||!finite(k.homedHeight,bounds.maxZ,10000))return null
  bounds.radius=k.printRadius
 }
 return Object.freeze(bounds)
}
function indices(heat,which){
 const grouped=heat?.[which+'HeaterMapping']
 const legacy=heat?.[which+'Heaters']
 const active=arr=>Array.isArray(arr)&&arr.every(v=>integer(v,-1,255))?arr.filter(v=>v>=0):null
 if(grouped==null)return active(legacy)
 if(!Array.isArray(grouped)||grouped.length>32||grouped.some(x=>x!=null&&!active(x)))return null
 const list=grouped.flatMap(x=>x==null?[]:active(x))
 if(legacy?.length&&JSON.stringify(active(legacy))!==JSON.stringify(list))return null
 return list
}
function hardware(model){
 const {heat={},state={},move}=model
 const tools=Array.isArray(model.tools)?model.tools.filter(record):[]
 const tool=tools.find(t=>t.number===state.currentTool)||
  (tools.length===1&&(state.currentTool===-1||state.currentTool==null)?tools[0]:null)
 const heaters=Array.isArray(heat?.heaters)?heat.heaters:[]
 const lookup=arr=>Array.isArray(arr)&&integer(arr[0],0,255)?heaters[arr[0]]:null
 const beds=indices(heat,'bed'),chambers=indices(heat,'chamber')
 const hot=lookup(tool?.heaters),bed=lookup(beds),box=lookup(chambers)
 const temp=h=>finite(h?.current,-50,600)
 const target=h=>h?.state==='off'?0:finite(h?.state==='standby'?h.standby:h?.active,0,600)
 const faulted=heaters.some(h=>h?.state==='fault'||h?.state==='offline')||state.startupError!=null
 const maxTemp=finite(hot?.max,140,600),maxBed=finite(bed?.max,30,250)
 const valid=(heater,limit)=>limit!=null&&['off','standby','active'].includes(heater?.state)&&
  temp(heater)!=null&&temp(heater)>=0&&temp(heater)<=limit&&target(heater)!=null&&target(heater)<=limit
 const offsets=tool?.offsets
 const single=Array.isArray(model.tools)&&model.tools.length===1&&tools.length===1&&[-1,0].includes(state.currentTool)&&
  tool?.number===0&&tool.extruders?.length===1&&tool.extruders[0]===0&&
  Array.isArray(tool.extruders)&&Array.isArray(tool.heaters)&&tool.heaters.length===1&&beds?.length===1&&beds[0]!==tool.heaters[0]&&
  (!offsets||Array.isArray(offsets)&&offsets.length===3&&offsets.every(x=>x===0))
 const controlled=valid(hot,maxTemp)&&valid(bed,maxBed)&&!heaters.some(h=>h?.state==='tuning')
 const build=buildArea(move)
 const fan=Array.isArray(tool?.fans)&&integer(tool.fans[0],0,255)?model.fans?.[tool.fans[0]]:null
 const rate=finite(fan?.actualValue,0,1)
 const speed=finite(move?.speedFactor??move?.motionSystems?.[0]?.speedFactor,.01,10)
 const tempView={
  nozzle:temp(hot),targetNozzle:target(hot),bed:temp(bed),targetBed:target(bed),chamber:temp(box),
  fan:rate==null?null:rate*100,speedPercent:speed==null?null:speed*100,build
 }
 return {controlled,build,faulted,maxTemp,maxBed,single:!!single,hotend:tool?.heaters?.[0]??null,bed:beds?.[0]??null,tempView}
}
const phases={
 disconnected:'Getrennt',starting:'Startet',updating:'Firmware wird aktualisiert',off:'Ausgeschaltet',
 halted:'Angehalten',held:'Vorschub angehalten',pausing:'Pausiert gleich',paused:'Pausiert',
 resuming:'Wird fortgesetzt',cancelling:'Druck wird abgebrochen',processing:'Druckt',
 simulating:'Simuliert',busy:'Beschäftigt',changingTool:'Werkzeugwechsel',idle:'Bereit'
}
function observeJob(model,id,when,previous,sbc){
 const job=record(model.job)?model.job:{},mode=model.state?.status
 const known=typeof mode==='string'&&Object.hasOwn(phases,mode)
 const file=filename(job.file?.fileName)
 const duration=sec(job.duration)
 const hasFile=!!file||duration!=null&&duration>0
 const active=['processing','pausing','paused','resuming','cancelling'].includes(mode)||
  (mode==='changingTool'||mode==='held')&&hasFile
 const state=!known?'unknown':active?mode==='paused'||mode==='held'?'paused':'printing':
  mode==='idle'&&!hasFile?'idle':mode==='halted'?'failed':'busy'
 const phase=known?mode==='idle'&&hasFile?'Datei ausgewählt':phases[mode]:'Unklarer Gerätestatus'
 const row={active,state,phase,busy:state==='busy',file:active?file:'',percent:0,layer:0,layers:0,elapsed:0,left:0}
 if(!active){
  if(previous?.active&&previous.jobId&&(mode==='idle'||mode==='halted')){
   const ended=filename(job.lastFileName)
   const matching=!!ended&&ended===previous.file&&sec(job.lastDuration)!=null&&job.lastDuration+2>=previous.elapsed
   if(matching&&mode==='idle'&&!hasFile&&sbc&&job.lastFileSimulated!==true){
    if(job.lastFileAborted===true)Object.assign(row,{state:'failed',phase:'Druckfehler'})
    else if(job.lastFileCancelled===true)Object.assign(row,{state:'cancelled',phase:'Abgebrochen'})
    else if(job.lastFileCancelled===false&&job.lastFileAborted===false&&job.lastFileSimulated===false)
     Object.assign(row,{state:'finished',phase:'Fertig',percent:100})
   }
   Object.assign(row,{jobId:previous.jobId,start:previous.start,file:previous.file,
    elapsed:matching?Math.floor(job.lastDuration):previous.elapsed})
  }
  return row
 }
 row.elapsed=Math.floor(duration||0)
 const left=[job.timesLeft?.slicer,job.timesLeft?.filament,job.timesLeft?.file].find(n=>sec(n)>0)
 row.left=Math.floor(left||0)
 const bytes=finite(job.file?.size,1,1e13)
 const position=bytes?finite(job.filePosition,0,bytes):null
 row.percent=position==null?0:100*position/bytes
 row.layers=whole(job.file?.numLayers,1e7)
 row.layer=whole(job.layer,row.layers||1e7)
 if(!file||!id||duration==null)return row
 const same=previous?.active&&previous.jobId&&previous.file===file&&row.elapsed>=previous.elapsed-2
 row.start=same?previous.start:Math.max(1,Math.floor(when/1000)-row.elapsed)
 row.jobId=same?previous.jobId:'duet-'+digest([id,file,row.start].join('\n'))
 return row
}
function canWrite(config,status){
 if(!status.id)return 'Die eindeutige Board-Kennung fehlt. Die Dateiablage bleibt gesperrt.'
 if(status.uptime==null||!status.jobKnown)return 'Sitzung oder aktiver Auftrag sind nicht eindeutig bestätigt.'
 if(!status.storage)return 'Der Standardordner 0:/gcodes ist nicht eindeutig verfügbar.'
 if(status.free==null)return 'Der freie Speicherplatz auf dem Duet ist unbekannt.'
 if(!status.free)return 'Auf dem Duet ist kein Speicherplatz mehr frei.'
 if(status.fields.attention||status.hardware.faulted)return 'Meldung oder Heizungsfehler direkt am Duet prüfen.'
 if(status.fields.state!=='idle')return 'Nur im bestätigten Leerlauf kann eine Druckdatei abgelegt werden.'
 const geometry=duetGeometryIssue(duetTemplate(config.profile),status.hardware.build)
 if(geometry)return geometry
 if(!status.hardware.single)return 'Eine einzelne Düse mit Werkzeug T0 und einem Heizbett ist erforderlich.'
 if(!status.hardware.controlled)return 'Temperaturen und konfigurierte Heizungsgrenzen am Duet prüfen.'
 return ''
}
function parseModel(model,transport,config,when,previous){
 if(!record(model)||!record(model.state))throw new DuetError('Der Duet hat kein gültiges Objektmodell gemeldet.')
 const {id,board,firmware,dsfVersion}=identity(model,transport)
 const h=hardware(model)
 const volume=Array.isArray(model.volumes)?model.volumes[0]:null
 const path=model.directories?.gCodes
 const storage=!!(volume?.mounted===true&&(path===directory||path===directory+'/'))
 const free=storage&&integer(volume.freeSpace,0,Number.MAX_SAFE_INTEGER)?volume.freeSpace:null
 const uptime=finite(model.state.upTime,0,Number.MAX_SAFE_INTEGER)
 const job=observeJob(model,id,when,previous,transport.sbc)
 const jobKnown=record(model.job)&&(model.job.file==null||record(model.job.file))&&
  (model.job.duration==null||sec(model.job.duration)!=null)&&
  (model.job.file?.fileName==null||model.job.file.fileName===''||!!filename(model.job.file.fileName))
 const attention=!!(model.state.messageBox!=null||model.state.startupError!=null||h.faulted||
  ['halted','off','disconnected'].includes(model.state.status))
 const fields={
  ...job,...h.tempView,online:true,seen:when,firmware,board,dsfVersion,model:board,
  readOnly:true,blocked:attention||job.state==='unknown',attention,slots:[],cfs:false,mm:null,flow:null
 }
 const status={fields,id,storage,free,uptime,jobKnown,hardware:h}
 status.issue=canWrite(config,status)
 status.shape=digest(JSON.stringify([id,board,firmware,dsfVersion,storage,h.maxBed,h.maxTemp,h.single,h.hotend,h.bed,h.build]))
 return status
}
module.exports={parseModel,buildArea}
