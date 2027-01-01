// Deliberate print starts only. A copy, a saved G-code file and the queue
// do not confer permission to run a physical job. All checks run in the host.
'use strict'
const { createHash } = require('node:crypto')
const { setTimeout: delay } = require('node:timers/promises')
const { parseMoon, parseOcto, request } = require('./devices.cjs')
const { parsePrusa, fetchPrusa } = require('./prusalink.cjs')
const { fitsDevice } = require('./machine.mjs')
const { canRequestPrint, crealityName } = require('./print-capability.mjs')
const { lanSlots } = require('./lan-slots.cjs')
const issued = new WeakMap()

const clean = v => String(v ?? '').trim().toUpperCase()
const localJob = type => type==='bambu' || type==='anycubic'
const singleJob = type => ['duet','dsf','elegoo','acbridge'].includes(type)
const available = s => s?.online && !s.active && !s.busy && !s.blocked && !s.attention && !s.error

function verifyIdle(device, state, model) {
  if (state?.online && (localJob(device.type)||device.type==='acbridge') && (state.readOnly || !state.canStart)) {
    throw Error(state.startIssue || 'Das Gerät erlaubt gerade keinen lokalen Druckstart.')
  }
  if (!available(state)) throw Error('Gerät ist beschäftigt oder meldet einen Fehler.')
  if (device.type === 'creality') {
    if (state.state === 'finished') {
      if (state.readyAfterFinish !== true) throw Error('Druck beendet. Warte, bis der Drucker frei ist und beide Heizungen abgeschaltet sind. Hinweise am Gerät prüfen.')
    } else if (state.state !== 'idle') throw Error('Drucker muss bereit sein. Vorherigen Auftrag am Gerät abschließen.')
    if (!state.model || crealityName(state.model) !== crealityName(model)) throw Error('Gemeldetes Druckermodell und Profil prüfen.')
  } else if (device.type==='acbridge') {
    if(state.state!=='idle'||state.model!==model)throw Error('Gerätestatus und Druckermodell prüfen.')
  } else if (device.type==='elegoo'&&state.canvas) {
    throw Error('Direktstart mit CANVAS ist nicht eingerichtet. Am Gerät starten.')
  } else if (localJob(device.type)) {
    if (!['finished','idle'].includes(state.state) || state.model!==model) throw Error('Gerätestatus und Druckermodell prüfen.')
  } else if (state.state !== 'idle' && !(device.type === 'moonraker' && ['finished','cancelled'].includes(state.state))) {
    throw Error('Der Drucker meldet keine freie Druckplatte.')
  }
}

function materialsOf(item) {
  if (!item.direct || !item.used?.length || !item.tools?.length ||
      item.used.some(n => !Number.isInteger(n) || n < 0 || !item.tools[n])) {
    throw Error('Bitte die aktuelle Druckplatte neu slicen.')
  }
  return [...new Set(item.used)].sort((a,b) => a-b).map(n => ({...item.tools[n], index:n}))
}
function mappingFor(item, state, choice, now=Date.now()) {
  const materials = materialsOf(item)
  if (choice.source === 'external') {
    if (item.slots !== 1 || materials.length !== 1 || materials[0].index !== 0) throw Error('Diese Platte benötigt den Filamentwechsler.')
    return []
  }
  if (choice.source !== 'cfs' || !state.cfs || !state.boxSeen || now-state.boxSeen > 24000 || state.boxSeen > now) {
    throw Error('Keine aktuelle CFS-Belegung. Bitte neu prüfen.')
  }
  const picked = new Set()
  return materials.map(tool => {
    const n=tool.index
    const key=choice.routes?.[n]
    const rows=state.slots?.filter(r => !r.external && r.key===key) || []
    const slot=rows[0]
    if (rows.length!==1 || !slot?.loaded || !Number.isInteger(slot.box) || slot.box<1 || slot.box>8 ||
        !Number.isInteger(slot.index) || slot.index<0 || slot.index>=4 || key!==slot.box+'.'+slot.index ||
        n>=32 || picked.has(key)) throw Error('Jedem Filament einen eigenen belegten CFS-Platz zuweisen.')
    picked.add(key)
    if (!/^[\w+(). /-]{1,24}$/.test(tool.type) || !clean(slot.type) || clean(slot.type)!==clean(tool.type)) {
      throw Error('Filamenttyp im CFS passt nicht zum geslicten Material.')
    }
    if (!/^#[a-f\d]{6}$/i.test(slot.color)) throw Error('Die Farbe dieses CFS-Platzes ist unbekannt.')
    return {
      id:'T'+(1+Math.floor(n/4))+String.fromCharCode(65+n%4), type:tool.type,
      color:slot.color, boxId:slot.box, materialId:slot.index
    }
  })
}
function checkedName(name) {
  if (!/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{1,78}\.gcode$/.test(name) || name.includes('..')) throw Error('Dateiname ungültig.')
  return name
}
const roots=['/usr/data/printer_data/gcodes','/mnt/UDISK/printer_data/gcodes']
function locateCreality(rows,name) {
  checkedName(name)
  const matches=rows.filter(x => x?.name===name)
  if (!matches.length) return null
  if (matches.length!==1) throw Error('Dateiname im Druckerspeicher nicht eindeutig.')
  const found=matches[0]
  const root=roots.find(dir=>[dir,dir+'/',dir+'/'+name].includes(found.path))
  if (!root) throw Error('Der Drucker hat keinen bekannten G-Code-Pfad bestätigt.')
  return root+'/'+name
}
async function k1path(link,name,check) {
  for (let n=0;n<5;n++) {
    await delay(n===0?300:850)
    check()
    const file=locateCreality(await link.files(),name)
    if (file) return file
  }
  throw Error('Die übertragene Datei fehlt noch im Druckerspeicher.')
}
function routes(type,name,storage) {
  const part=encodeURIComponent(checkedName(name))
  switch(type) {
    case 'creality': return { read:'/downloads/gcode/'+part }
    case 'moonraker': return { read:'/server/files/gcodes/'+part, start:'/printer/print/start' }
    case 'octoprint': return { read:'/downloads/files/local/'+part, start:'/api/files/local/'+part }
    case 'prusalink': {
      if (!/^\/[a-zA-Z0-9_-]{1,32}$/.test(storage)) throw Error('Speicherort nicht eindeutig.')
      const path='/api/v1/files'+storage+'/'+part
      return { read:path+'/raw',start:path }
    }
    default: throw Error('Direktstart auf diesem Gerät nicht verfügbar.')
  }
}
async function verifyRemote(device,key,endpoint,file) {
  const headers={Accept:'application/octet-stream, text/plain'}
  const prusa=device.type==='prusalink'
  if (key && !prusa) headers['X-Api-Key']=key
  const opts={headers,redirect:'error',signal:AbortSignal.timeout(180000)}
  const response=prusa?await fetchPrusa(device,endpoint,opts,key):
    await fetch('http://'+device.ip+':'+device.port+endpoint,opts)
  if (response.status!==200 || !response.body) {
    await response.body?.cancel().catch(()=>{})
    throw Error('Datei lässt sich zum Abgleich nicht lesen.')
  }
  const hash=createHash('sha256')
  let size=0
  for await (const chunk of response.body) {
    size+=chunk.byteLength
    if (size>file.bytes) throw Error('Die Datei auf dem Gerät ist größer als erwartet.')
    hash.update(chunk)
  }
  if (!size || size!==file.bytes || hash.digest('hex')!==file.sha) throw Error('Die Gerätedatei stimmt nicht mit der Vorschau überein.')
}
async function checkHttp(device,key) {
  const get=path=>request(device,path,{},key)
  if (device.type==='moonraker') {
    const {result}=await get('/printer/objects/query?webhooks&print_stats&virtual_sdcard&idle_timeout')
    const s=result?.status
    if (s?.webhooks?.state!=='ready' || s.virtual_sdcard?.is_active!==false || !['Ready','Idle'].includes(s.idle_timeout?.state))
      throw Error('Klipper ist nicht bereit.')
    return parseMoon(s)
  }
  if (device.type==='octoprint') {
    const [printer,job]=await Promise.all([get('/api/printer'),get('/api/job')])
    const f=printer?.state?.flags
    if (!f?.ready || !f.operational || f.error || f.closedOrError || f.cancelling || f.pausing || f.resuming ||
        f.sdReady && f.printing || job?.state!=='Operational') throw Error('OctoPrint ist nicht bereit.')
    return parseOcto(job,printer)
  }
  if (device.type==='prusalink') {
    const data=await get('/api/v1/status')
    if (data?.job) throw Error('Auf dem Prusa-Drucker ist ein Auftrag aktiv.')
    return parsePrusa(data)
  }
  throw Error('Unbekannte Verbindung.')
}
function pending(link) {
  const x=issued.get(link)
  if (!x) return false
  if (link.latest?.active || Date.now()-x.at>=90000) {issued.delete(link);return false}
  return true
}
function checkPlan({device,link,item,profile,choice,shown}) {
  if (!fitsDevice(device,item.id,item.hardware) || profile?.id!==item.id || profile.block ||
      !canRequestPrint(device,profile.model,item.slots)) throw Error('Die Druckervariante passt nicht zum Direktstart.')
  if (!link.isFresh() || !shown?.online) throw Error('Druckerstatus veraltet.')
  if (pending(link)) throw Error('Start bereits angefordert. Status am Drucker prüfen.')
  if (choice.checked!==true) throw Error('Bitte die freie Druckplatte, Düse und Material prüfen.')
  materialsOf(item)
  verifyIdle(device,shown,profile.model)
  verifyIdle(device,link.latest,profile.model)
  if (singleJob(device.type)) {
    if(device.type==='acbridge'&&[shown,link.latest].some(s=>s.nozzleDiameter!=null&&s.nozzleDiameter!==profile.nozzle))throw Error('Düsendurchmesser am Gerät und im Profil stimmen nicht überein.')
    if(item.slots!==1||choice.source!=='external'||item.used.length!==1||item.used[0]!==0)throw Error('Für diesen Direktstart wird eine einfarbige Platte benötigt.')
    return []
  }
  if (localJob(device.type)) {
    const tools=materialsOf(item)
    const first=lanSlots(device.type,item,tools,shown,choice,shown.boxSeen||Date.now())
    const current=lanSlots(device.type,item,tools,link.latest,choice)
    if (JSON.stringify(first)!==JSON.stringify(current)) throw Error('Die Belegung am Drucker hat sich geändert. Bitte erneut öffnen und vergleichen.')
    if (link.latest.nozzleDiameter!=null && link.latest.nozzleDiameter!==profile.nozzle) throw Error('Düsendurchmesser am Gerät und im Profil stimmen nicht überein.')
    return current
  }
  if (device.type!=='creality') return []
  const initial=mappingFor(item,shown,choice,shown.boxSeen||Date.now())
  const latest=mappingFor(item,link.latest,choice)
  if (JSON.stringify(initial)!==JSON.stringify(latest) || !!shown.cfs!==!!link.latest.cfs) throw Error('Die CFS-Belegung hat sich geändert. Bitte neu prüfen.')
  return latest
}

// No automatic retry of any command that can cause motion. A lost
// acknowledgement is intentionally different from a rejected preflight.
async function startStored(ctx,{assertCurrent,progress,key,filename,storage}) {
  const {device,link,item,profile,choice}=ctx
  const k1=device.type==='creality'
  const check=()=>{assertCurrent();return checkPlan(ctx)}
  if (localJob(device.type)||singleJob(device.type)) {
    check()
    progress('checking')
    await link.confirmFile(filename,item,check)
    const mapping=check()
    // Prepare the command completely before recording the irreversible step.
    const dispatch=link.prepareStart({filename,mapping,slots:item.slots,plateMD5:item.plateMD5,calibrate:choice.calibrate===true})
    check()
    progress('starting')
    issued.set(link,{at:Date.now(),filename})
    try {return await dispatch()} catch {return 'uncertain'}
  }
  const target=routes(device.type,filename,storage)
  check()
  progress('checking')
  const path=k1?await k1path(link,filename,check):null
  check()
  let read=target.read
  if(device.type==='prusalink'){
    const info=await request(device,target.start,{},key)
    check()
    // PrusaLink metadata can point to the legacy raw download route.
    // Accept only this host, storage and filename, with no redirects.
    const suggested=info?.refs?.download
    const legacy=target.read.replace('/api/v1/files/','/api/files/')
    if(suggested!=null&&suggested!==target.read&&suggested!==legacy)
      throw Error('Speicherort nicht eindeutig.')
    if(suggested===legacy)read=legacy
  }
  await verifyRemote(device,key,read,item.code)
  check()
  if (!k1) verifyIdle(device,{...await checkHttp(device,key),online:true},profile.model)
  const mapping=check()
  const calibration=choice.calibrate===true?1:0
  if (k1 && mapping.length) {
    link.socket.send(JSON.stringify({method:'set',params:{colorMatch:{path,list:mapping}}}))
    // Frames share the same socket. Give the printer a chance to report
    // an error or changed state before the irreversible step.
    await delay(350)
  }
  check()
  if (k1 && link.socket.readyState!==1) throw Error('Die Druckerverbindung wurde getrennt.')
  progress('starting')
  issued.set(link,{at:Date.now(),filename})
  try {
    if (k1) {
      const params=mapping.length?{multiColorPrint:{gcode:path,enableSelfTest:calibration}}:
        {opGcodeFile:'printprt:'+path,enableSelfTest:calibration}
      link.socket.send(JSON.stringify({method:'set',params}))
    } else {
      const payload=device.type==='moonraker'?{filename}:device.type==='octoprint'?{command:'select',print:true}:null
      const opts={method:'POST',...(payload?{headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{})}
      const ack=await request(device,target.start,opts,key,18000)
      if (device.type==='moonraker' && ack?.result!=='ok') return 'uncertain'
    }
    return 'requested'
  } catch {return 'uncertain'}
}
module.exports={ verifyIdle,checkPlan,pending,materialsOf,mappingFor,locateCreality,routes,startStored,verifyRemote,checkHttp }
