'use strict'
const {app,BrowserWindow,dialog,Menu,protocol,ipcMain,session,shell,safeStorage,nativeTheme}=require('electron')
const {Worker}=require('node:worker_threads')
const {randomUUID,createHash}=require('node:crypto')
const fs=require('node:fs'),path=require('node:path')
const {readJSON,writeJSON,replace,createStore}=require('./core/storage.cjs')
const {isDuet,allowsDuet}=require('./core/duet-profile.mjs')
const {allowsElegoo}=require('./core/elegoo-lan-profile.mjs')
const {DeviceHub,allowed}=require('./core/devices.cjs')
const {review}=require('./core/review-window.cjs')
const {deliverJob,reviewSettings}=require('./core/deliver-job.cjs')
const {machineKey,fitsDevice}=require('./core/machine.mjs')
const {MediaCopy}=require('./core/media.cjs')
const {equipment,reviewQueued}=require('./core/output-review.cjs')
const {PlateStore}=require('./core/plates.cjs')
const {ReelStore}=require('./core/reels.cjs')
const {Library}=require('./core/library.cjs')
const {Desk}=require('./core/desk.cjs')
const base=__dirname,mac=process.platform==='darwin',scheme='slicer',origin=scheme+'://studio'
let covers=process.env.SLICER_COVERS||path.join(base,'covers')
let inSetup=false
const fileTypes={
 webm:['Zeitraffer','webm'],jpg:['Kamerabild','jpg'],
 packet:['Druckpaket mit Werkzeugwegen','3mf'],
 zip:['Druckdateien','zip'],
 kitecad:['Kite CAD','kitecad'],slicer:['Kite-Projekt','slicer'],stl:['STL-Netz','stl'],obj:['Wavefront-Modell','obj'],'3mf':['3D Manufacturing Format','3mf'],
 gcode:['Druckdatei','gcode'],json:['Daten','json'],csv:['Tabelle','csv'],png:['Bild','png'],svg:['Vektorgrafik','svg'],html:['Druckbericht','html'],txt:['Text','txt']
}
const orcaInput=['orca_printer','orca_bundle','orca_filament','zip']
const allowedInput=['slicer','kitecad',...orcaInput,'3mf','stl','obj','step','stp','iges','igs','brep','brp','svg','ply','amf','off','glb','gcode','gco','g','json','png','jpg','jpeg','bmp','webp','csv','ini','curaprofile']
const allowedOutput=new Set(Object.keys(fileTypes))
const bookPages=new Set(require('./core/handbook.mjs').chapters.map(c=>'docs/'+c.id+'.md'))
const valueTypes={'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2','.wasm':'application/wasm','.typeface':'application/json','.ttf':'font/ttf','.otf':'font/otf','.glb':'model/gltf-binary','.jpg':'image/jpeg','.md':'text/plain'}
const acSetup=new (require('./core/ac-setup.cjs').AcSetup)()
let main,hub,store,engine,bootData,allowClose=false,rendererReady=false,bootstrap,recents=[],closing=false
let pendingFiles=[]
const {PrintClock}=require('./core/print-clock.mjs')
const clock=new PrintClock()
function withEstimate(d){
 return {...d,status:{...d.status,forecast:clock.current(d.id,d.status)}}
}
const visibleDevices=()=>hub?.list().map(withEstimate)||[]
let slices,queueToken
app.setName('Kite Slicer')
if(process.platform==='win32')app.setAppUserModelId('org.kiteslicer.desktop')
// Retain the v2 workspace, device bindings, backups and .slicer associations
// for upgrades from the previews released under the working title.
if(process.env.SLICER_TEST_DIR)app.setPath('userData',path.resolve(process.env.SLICER_TEST_DIR))
else if(!app.commandLine.hasSwitch('user-data-dir'))app.setPath('userData',path.join(app.getPath('appData'),'SlicerDesktop'))
const home=app.getPath('userData')
const reels=new ReelStore(home)
const library=new Library(home)
let desk
const hiddenTest=Boolean(process.env.SLICER_TEST_DIR&&process.env.SLICER_HEADLESS==='1')
const recentFile=path.join(home,'recent.json')
protocol.registerSchemesAsPrivileged([{scheme,privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true,codeCache:true}}])
const post=(channel,data)=>{if(main&&!main.isDestroyed())main.webContents.send('desktop:'+channel,data)}
const expose=(name,fn)=>ipcMain.handle('desktop:'+name,async(evt,arg)=>{
 if(evt.sender!==main?.webContents||evt.senderFrame!==evt.sender.mainFrame||!evt.senderFrame.url.startsWith(origin+'/'))throw Error('Keine lokale App-Anfrage.')
 try{return await fn(arg)}catch(error){
  if(['slice','estimate','study'].includes(name)&&/^Abgebrochen\.?$/i.test(error?.message||''))return {kiteUserCancelled:true}
  throw error
 }
})
function workerClient(){
 const worker=new Worker(path.join(base,'core','engine-worker.cjs'),{workerData:{profileHome:home}})
 const pending=new Map()
 const fail=e=>{for(let p of pending.values())p.reject(e);pending.clear()}
 worker.on('error',fail)
 worker.on('exit',code=>fail(Error('Berechnung beendet ('+code+').')))
 worker.on('message',({id,result,error,progress})=>{
  const p=pending.get(id);if(!p)return
  if(progress){post('progress',progress);return}
  pending.delete(id)
  if(error)p.reject(Error(error))
  else p.resolve(result)
 })
 return {
  call(method,data){return new Promise((resolve,reject)=>{
   let id=randomUUID();pending.set(id,{resolve,reject})
   try{worker.postMessage({id,method,data})}catch(e){pending.delete(id);reject(e)}
  })},
  async stop(){try{await this.call('abort')}catch{};await worker.terminate()}
 }
}
const safeName=(s='Projekt')=>String(s).replace(/[<>:"|?*\\/\x00-\x1f]/g,'-').trim().slice(0,120).replace(/[. ]+$/,'')||'Projekt'
const extension=name=>path.extname(name).slice(1).toLowerCase()
const recentThumbnail=value=>typeof value==='string'&&value.length<=48000&&/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(value)?value:undefined
const sendRecent=()=>recents.map(({id,name,when,thumb})=>({id,name,when,thumb:recentThumbnail(thumb)}))
function remember(file){
 if(!['slicer','3mf','gcode','stl','obj','step','stp','glb','svg'].includes(extension(file)))return
 const item={id:randomUUID(),path:file,name:path.basename(file),when:Date.now()}
 recents=[item,...recents.filter(x=>x.path!==file)].slice(0,12)
 writeJSON(recentFile,recents,760000,false)
}
async function loadFiles(filePaths){
 const out=[]
 let sum=0
 for(let f of filePaths.slice(0,90)){
  if(typeof f!=='string'||!allowedInput.includes(extension(f)))continue
  let stat=await fs.promises.stat(f)
  if(!stat.isFile())continue
  if(extension(f)==='kitecad'&&stat.size>2e6)throw Error('CAD-Datei zu groß.')
  if(['curaprofile','ini'].includes(extension(f))&&stat.size>4*1024**2)throw Error('Bitte eine Profildatei mit bis zu 4 MB öffnen.')
  sum+=stat.size
  if(sum>214*1024**2)throw Error('Bitte höchstens 214 MB auf einmal öffnen.')
  const data=await fs.promises.readFile(f)
  out.push({name:path.basename(f),data:new Uint8Array(data.buffer,data.byteOffset,data.byteLength)})
  remember(f)
 }
 return {files:out,recent:sendRecent()}
}
function eventFiles(args){
 let valid=args.filter(x=>typeof x==='string'&&!x.startsWith('-')&&path.isAbsolute(x)&&allowedInput.includes(extension(x))&&fs.existsSync(x))
 if(!valid.length)return
 if(rendererReady)loadFiles(valid).then(data=>post('opening',data)).catch(e=>post('opening',{error:e.message}))
 else pendingFiles.push(...valid)
}
async function choose(kind){
 if(kind==='font'||kind==='vector'){
  const font=kind==='font',extensions=font?['ttf','otf']:['svg']
  const title=font?'Schriftdatei öffnen':'SVG-Motiv öffnen'
  const r=await dialog.showOpenDialog(main,{title,properties:['openFile'],filters:[{name:font?'Vektorschrift':'SVG-Grafik',extensions}]})
  if(r.canceled||!r.filePaths?.[0])return null
  const file=r.filePaths[0],stat=await fs.promises.stat(file)
  if(!stat.isFile()||!extensions.includes(extension(file))||stat.size>(font?12:2)*1024**2)throw Error('Dateityp oder Größe prüfen.')
  return {name:path.basename(file),data:await fs.promises.readFile(file)}
 }
 const filters=kind==='orca'?[{name:'OrcaSlicer',extensions:[...orcaInput,'json']}]:kind==='cad'?[{name:'Kite CAD',extensions:['kitecad']}]:kind==='preset'?[{name:'Druckprofile',extensions:['json','ini','curaprofile']}]:kind==='backup'?[{name:'Sicherungen und Profile',extensions:['json','ini','csv']}]:kind==='image'?[{name:'Bild',extensions:['png','jpg','jpeg','bmp','webp']}]:[
 {name:'Modelle, Projekte und Druckdateien',extensions:allowedInput.filter(x=>!['csv','json','ini','curaprofile','zip'].includes(x))},
 {name:'3D-Modelle',extensions:['stl','obj','3mf','step','stp','iges','igs','brep','ply','amf','off','glb','svg']},
 {name:'OrcaSlicer',extensions:[...orcaInput,'json']},{name:'Projekte',extensions:['slicer','kitecad','3mf']},{name:'Druckdateien',extensions:['gcode','gco','g']}]
 const r=await dialog.showOpenDialog(main,{title:'Öffnen',properties:['openFile',...(kind==='backup'||kind==='image'||kind==='cad'||kind==='preset'?[]:['multiSelections'])],filters})
 return r.canceled?null:loadFiles(r.filePaths)
}
async function save(name,format,content,owner=main){
 if(!allowedOutput.has(format))throw Error('Unbekanntes Ausgabeformat.')
 const [label,ext]=fileTypes[format]
 const title=safeName(name),full=title.toLowerCase().endsWith('.'+ext)?title:title+'.'+ext
 const r=await dialog.showSaveDialog(owner,{title:label+' speichern',defaultPath:full,filters:[{name:label,extensions:[ext]}],properties:['showOverwriteConfirmation','createDirectory']})
 if(r.canceled||!r.filePath)return null
 if(extension(r.filePath)!==ext)throw Error('Dateiendung .'+ext+' erforderlich.')
 const bytes=typeof content==='function'?await content():content
 if(!(typeof bytes==='string'||bytes instanceof Uint8Array)||!bytes.length)throw Error('Keine Daten zum Speichern.')
 replace(r.filePath,bytes)
 if(format==='slicer')remember(r.filePath)
 return {name:path.basename(r.filePath),size:bytes.length,recent:sendRecent()}
}
function registerContent(){
 const html=fs.readFileSync(path.join(base,'index.html'),'utf8')
 const map=html.match(/<script type="importmap">([\s\S]*?)<\/script>/)?.[1]||''
 const mapHash=createHash('sha256').update(map.replaceAll('\r\n','\n')).digest('base64')
 const policy="default-src 'none'; script-src 'self' 'wasm-unsafe-eval' 'sha256-"+mapHash+"'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' blob: data:; worker-src 'self' blob:; connect-src 'self' blob: data:; media-src 'self' blob:; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src 'none'; frame-ancestors 'none'"
 protocol.handle(scheme,async req=>{
  const missing=()=>new Response('Nicht gefunden',{status:404})
  try{
   const url=new URL(req.url)
   if(url.host!=='studio'||req.method!=='GET')return missing()
   const p=decodeURIComponent(url.pathname).replace(/^\/+/,'')||'index.html'
   if(p.includes('\0')||p.includes('\\')||p.includes(':')||p.split('/').some(s=>s==='.'||s==='..'||s===''))return missing()
   if(/^video\/[a-f0-9-]{36}$/.test(p)&&hub)return await hub.camera(p.slice(6),req.signal)
   let file
   if(/^covers\/\d+\.png$/.test(p))file=path.join(covers,path.basename(p))
   else if(p==='license.md')file=path.join(base,'LICENSE')
   else if(bookPages.has(p))file=path.join(base,p)
   else if(/^(?:app\.js|index\.html|style\.css|(?:lib|ui|assets)\/.+|core\/[a-z-]+\.mjs)$/.test(p))file=path.join(base,p)
   if(!file)return missing()
   const type=valueTypes[path.extname(p).toLowerCase()]
   if(!type)return missing()
   const data=p==='index.html'?html:await fs.promises.readFile(file)
   // The isolated OpenCascade worker constructs embind wrappers for the packaged
   // binary at runtime. It has no preload bridge, DOM or external network access.
   const activePolicy=p==='ui/cad-worker.js'?"default-src 'none'; script-src 'self' 'unsafe-eval'; connect-src 'self'; worker-src 'none'":policy
   return new Response(data,{headers:{'Content-Type':type+(/^(?:text|application\/json)/.test(type)?'; charset=utf-8':''),'Content-Security-Policy':activePolicy,'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Cache-Control':p.startsWith('lib/')?'private, max-age=3600':'no-store'}})
  }catch{return missing()}
 })
 session.defaultSession.setPermissionRequestHandler((wc,p,done)=>done(false))
 session.defaultSession.setPermissionCheckHandler(()=>false)
 session.defaultSession.on('will-download',e=>e.preventDefault())
}
async function prepare(){
 const {defaultDevice,...backend}=await engine.call('boot')
 hub=new DeviceHub(home,defaultDevice,({id,status})=>{
  const forecast=clock.update(hub?.get(id)||{id},status)
  post('printer',{id,status:{...status,forecast}})
 },safeStorage)
 const thumbnails=readJSON(path.join(covers,'index.json'),{})
 for(let e of backend.catalog){
  e.cover=thumbnails[e.v+'/'+e.model+(e.multi?'_CFS-C':'')]||thumbnails[e.v+'/'+e.model]||thumbnails[e.v+'/'+e.series]||null
 }
 return backend
}
function approval(model,handle,refresh){
 return review(main,model,handle,{hidden:hiddenTest,refresh})
}
function currentReviewSettings(){
 const config=store.read().config
 return reviewSettings({...config,theme:desk?.theme||config?.theme})
}
async function confirmAction(question,detail,action){
 return approval({...currentReviewSettings(),kind:'confirm',question,detail,action},input=>input?.approve===true)
}
async function checkEquipment(rows){
 const detail=equipment(rows,bootData.catalog)
 return !detail||confirmAction('Ist der passende Filamentwechsler eingerichtet?',detail,'Geprüft und weiter')
}
async function savePlates({name,items,kind}){
 slices.plan(items,kind)
 if(!await checkEquipment(items.map(x=>slices.get(x.token))))return null
 const r=await dialog.showSaveDialog(main,{title:'Druckplatten und Übersicht speichern',defaultPath:safeName(name)+'.zip',filters:[{name:'Druckdateien',extensions:['zip']}],properties:['showOverwriteConfirmation','createDirectory']})
 if(r.canceled||!r.filePath)return null
 if(extension(r.filePath)!=='zip')throw Error('Dateiendung .zip erforderlich.')
 const size=await slices.archive(r.filePath,items,kind,progress=>post('progress',progress))
 return {name:path.basename(r.filePath),size}
}
function registerIPC(updates){
 const finder=require('./core/printer-discovery.cjs').printerFinder()
 app.once('before-quit',()=>finder.cancel())
 expose('findPrinters',()=>hiddenTest?{state:'ok',printers:[]}:finder.find())
 expose('cancelPrinterSearch',()=>finder.cancel())
 let transfers=0,installing=false
 const cloud=require('./core/anycubic-portal.cjs').cloudPortal({electron:require('electron'),hidden:hiddenTest,saveCopy:save})
 expose('anycubicCloud',request=>{
  if(installing||!bootData)throw Error('Kite Slicer ist beschäftigt.')
  return cloud.open({parent:main,catalog:bootData.catalog,slices,settings:currentReviewSettings()},request)
 })
 expose('updateCheck',mode=>{
  const automatic=mode==='startup'?'startup':mode===true
  return automatic&&hiddenTest?{state:'skip'}:updates.check(automatic)
 })
 expose('updateLater',()=>updates.later())
 expose('updateDownload',()=>updates.fetchPackage())
 expose('updateCancel',()=>updates.cancel())
 expose('updateReveal',()=>updates.handoff(true))
 const media=new MediaCopy({
  store:slices,
  confirm:checkEquipment,
  progress:data=>post('media',data),
  choose:async(kind,filename)=>{
   const opts=kind==='folder'?{title:'Zielordner auf dem Datenträger wählen',buttonLabel:'Ordner wählen',properties:['openDirectory']}:
    {title:'Druckdatei zum Vergleichen wählen',buttonLabel:'Datei prüfen',properties:['openFile'],filters:[{name:'Druckdatei · '+filename,extensions:[filename.toLowerCase().endsWith('.3mf')?'3mf':'gcode']}]}
   const r=await dialog.showOpenDialog(main,opts)
   return r.canceled?null:r.filePaths[0]
  }
 })
 expose('media',input=>media.request(input))
 expose('deskOpen',opts=>desk.open(opts))
 expose('deskTheme',value=>desk.setTheme(value))
 expose('deskFrame',frame=>desk.setFrame(frame))
 expose('deskNotice',opts=>desk.showNotice(opts))
 expose('deskClose',()=>desk.close())
 expose('reelList',()=>reels.list())
 expose('reelStart',({device,image,title,mode,interval,details})=>{
  const d=hub.get(device)
  if(!d.enabled||!d.cameraPath||!hub.readyForRecording(device))throw Error('Kamera oder Drucker ist nicht mehr erreichbar.')
  const r=reels.start({device,name:d.name,title,mode,interval},image,details)
  main.webContents.setBackgroundThrottling(false)
  return r
 })
 expose('reelAdd',({id,image,details})=>{
  if(!reels.live||!hub.readyForRecording(reels.live.device))throw Error('Kamera oder Drucker hat keine aktuellen Daten gesendet.')
  return reels.add(id,image,details)
 })
 expose('reelStop',({id,reason})=>{
  const result=reels.stop(id,reason)
  if(!reels.live&&!desk.camera)main.webContents.setBackgroundThrottling(!hiddenTest)
  return result
 })
 expose('reelFrame',({id,index})=>reels.frame(id,index))
 expose('reelDelete',id=>reels.remove(id))
 expose('reelZip',async({id,from,to,name})=>{
  const r=await dialog.showSaveDialog(main,{title:'Zeitrafferbilder speichern',defaultPath:safeName(name)+'.zip',filters:[{name:'Bildfolge',extensions:['zip']}],properties:['showOverwriteConfirmation','createDirectory']})
  if(r.canceled||!r.filePath)return null
  if(extension(r.filePath)!=='zip')throw Error('Dateiendung .zip erforderlich.')
  return reels.archive(id,from,to,r.filePath)
 })
 expose('boot',async()=>{
  bootData=await bootstrap
  const opening=pendingFiles.length?await loadFiles(pendingFiles.splice(0)):null
  rendererReady=true
  return {...bootData,version:app.getVersion(),host:{os:process.platform,arch:process.arch},workspace:store.read(),recent:sendRecent(),devices:visibleDevices(),opening,recovery:store.recoveryInfo(),dark:nativeTheme.shouldUseDarkColors}
 })
 expose('meta',id=>engine.call('meta',id))
 expose('slice',async job=>{
  const result=await slices.stage(await engine.call('slice',job),{direct:true})
  if(job.compact)delete result.code
  return result
 })
 expose('plateCode',token=>slices.read(token))
 expose('releasePlates',tokens=>slices.release(tokens))
 expose('archivePlates',savePlates)
 expose('study',job=>engine.call('study',job))
 expose('estimate',job=>engine.call('estimate',job))
 expose('packet',async({name,token})=>{
  if(!await checkEquipment([slices.get(token)]))return null
  if(!slices.get(token).packet)throw Error('Kein Druckpaket vorhanden. Platte neu berechnen.')
  return save(name+'.gcode','packet',()=>slices.read(token,'packet'))
 })
 expose('cancel',()=>{slices.cancel();return engine.call('abort')})
 expose('export3MF',({name,job})=>save(name,'3mf',()=>engine.call('project',job)))
 expose('chooseFiles',choose)
 expose('openRecent',id=>{
  const item=recents.find(x=>x.id===id)
  if(!item||!fs.existsSync(item.path))throw Error('Diese Datei ist nicht mehr am bisherigen Speicherort.')
  return loadFiles([item.path])
 })
 expose('recentPreview',({id,png})=>{
  const item=recents.find(x=>x.id===id),thumb=recentThumbnail(png)
  if(!item||!thumb)return false
  item.thumb=thumb
  writeJSON(recentFile,recents,760000,false)
  return true
 })
 expose('forgetRecent',id=>{
  recents=recents.filter(x=>x.id!==id)
  writeJSON(recentFile,recents,760000,false)
  return sendRecent()
 })
 expose('saveFile',({name,format,data})=>save(name,format,data))
 expose('saveCode',async({name,token})=>await checkEquipment([slices.get(token)])?save(name,'gcode',()=>slices.read(token)):null)
 expose('snapshot',async name=>save(name,'png',async()=>(await main.webContents.capturePage()).toPNG()))
 expose('saveState',a=>{
  const saved=store.save(a)
  clock.configure(a.config.logJobs===false?{}:a.inventory)
  return saved
 })
 expose('checkpoint',data=>store.checkpoint(data))
 expose('recover',()=>store.recover())
 expose('enqueue',async token=>{
  const id=randomUUID(),value=slices.get(token);store.enqueue(id,await slices.read(token),value)
  return id
 })
 expose('dequeue',id=>store.forget(id))
 expose('openQueue',async id=>{
  const code=store.readCode(id),meta=store.queueMeta(id,code)
  const checked=reviewQueued(code,meta&&bootData.catalog.find(x=>x.id===meta.id))
  if(checked.issue)return {code,issue:checked.issue}
  const row=await slices.stage({code,...meta,...checked})
  if(queueToken)slices.release([queueToken])
  queueToken=row.token
  return row
 })
 expose('hub',visibleDevices)
 expose('renamePrinter',({id,name})=>hub.rename(id,name))
 expose('bridgeList',input=>acSetup.list(input,{hub,parent:main,catalog:bootData.catalog,secrets:safeStorage,hidden:hiddenTest}))
 expose('bridgeAttach',input=>acSetup.attach(input,hub))
 expose('bridgeCancel',ticket=>acSetup.cancel(ticket))
 expose('setDevice',async d=>{
  if(d.type==='acbridge'||d.id&&hub.get(d.id).type==='acbridge')throw Error('Über Home Assistant erneut verbinden.')
  const e=bootData.catalog.find(x=>x.id===d.profile&&!x.block)
  if(!e)throw Error('Das zugeordnete Druckerprofil fehlt.')
  if(isDuet(d.type)&&(!allowsDuet(e)||d.hardware||d.variant))throw Error('Für Duet eine unveränderte RepRapFirmware-Vorlage wählen.')
  if(d.type==='elegoo'&&(!allowsElegoo(e)||d.hardware||d.variant))throw Error('Diese Verbindung erfordert die unveränderte Vorlage des ursprünglichen Elegoo Centauri Carbon.')
  if(d.type==='storage'&&Number(d.places)>e.cap)throw Error('Dieses Profil unterstützt höchstens '+e.cap+' Filamentplätze.')
  const hardware=machineKey(e,d.hardware?JSON.parse(d.hardware):{})
  if(d.type==='bambu'||d.type==='anycubic'){
   const prior=d.id?hub.get(d.id):undefined
   const adapter=d.type==='bambu'?require('./core/bambu-device.cjs'):require('./core/kobra-transport.cjs')
   const value=await adapter.pair({...d,hardware},prior,confirmAction,currentReviewSettings().language)
   if(prior&&hub.get(d.id)!==prior)throw Error('Geräteverbindung geändert.')
   return hub.save(value)
  }
  return hub.save({...d,hardware})
 })
 expose('unlink',id=>hub.remove(id))
 expose('history',id=>hub.history(id))
 expose('library',payload=>library.request(payload,{dialog,window:main}))
 expose('deviceFiles',args=>hub.files(args))
 expose('action',async({id,cmd})=>{
  const link=hub.link(id),d=hub.get(id)
  if(isDuet(d.type))throw Error('Den Druck direkt am Duet steuern.')
  if(d.type==='elegoo')throw Error('Den Centauri Carbon direkt am Gerät bedienen.')
  if(!link.isFresh())throw Error('Druckerstatus veraltet.')
  const execute=['bambu','anycubic','acbridge'].includes(d.type)?link.prepareCommand(cmd):null
  allowed(cmd,link.latest)
  const label={pause:'Druck pausieren',resume:'Druck fortsetzen',cancel:'Druck abbrechen',lightOn:'Licht einschalten',lightOff:'Licht ausschalten'}[cmd]
  const target=link.latest.jobId
  if(!await confirmAction(label+'?',d.name+' · '+d.ip+'\n'+(link.latest.file||'')+(cmd==='cancel'?'\nDer aktuelle Auftrag wird beendet.':''),label))return false
  if(link!==hub.link(id)||link.latest.jobId!==target)throw Error('Der aktive Auftrag hat gewechselt.')
  return execute?execute():link.command(cmd)
 })
 expose('upload',async request=>{
  if(installing)throw Error('Kite Slicer startet das Update.')
  transfers++
  try{return await deliverJob({hub,slices,catalog:bootData.catalog,review:approval,settings:currentReviewSettings()},request)}
  finally{transfers--}
 })
 expose('close',async({discard=false,update=false}={})=>{
  if(installing)throw Error('Kite Slicer startet das Update.')
  if(cloud.busy)throw Error('Bitte zuerst das Anycubic-Fenster schließen.')
  if(media.busy)throw Error('Datenträger wird noch geprüft. Bitte die Prüfung abschließen oder abbrechen.')
  if(update===true){
   const en=store.read().config.language==='en'
   if(transfers||reels.live||updates.busy||visibleDevices().some(d=>d.status?.active)){
    throw Error(en?'Finish the active print, recording or transfer before updating.':'Bitte den laufenden Druck, die Aufnahme oder Übertragung vor dem Update beenden.')
   }
   installing=true
   try{await updates.handoff()}
   catch(e){
    installing=false
    if(e.message==='integrity')throw Error(en?'The package has changed. Download it again.':'Die Datei hat sich geändert. Bitte erneut herunterladen.')
    throw Error(en?'Could not open the update. Check your system settings.':'Das Betriebssystem konnte das Update nicht öffnen.')
   }
  }else updates.cancel()
  if(discard)store.checkpoint(null)
  allowClose=true
  setImmediate(()=>{if(main&&!main.isDestroyed())main.close()})
  return true
 })
}
function setMenu(){
 if(!mac){Menu.setApplicationMenu(null);return}
 const cmd=(label,accelerator,action)=>({label,accelerator,click:()=>post('command',action)})
 Menu.setApplicationMenu(Menu.buildFromTemplate([
  {label:'Kite Slicer',submenu:[{role:'about'},cmd(store.read().config.language==='en'?'Check for updates…':'Nach Updates suchen …',undefined,'updates'),{type:'separator'},{role:'hide'},{role:'quit'}]},
  {label:'Ablage',submenu:[cmd('Neues Projekt','Cmd+N','new'),cmd('Öffnen …','Cmd+O','open'),cmd('Speichern …','Cmd+S','save'),cmd('Druckdatei …','Cmd+E','export'),{role:'close'}]},
  {label:'Bearbeiten',submenu:[{role:'undo'},{role:'redo'},{type:'separator'},{role:'cut'},{role:'copy'},{role:'paste'},{role:'selectAll'}]},
  {label:'Fenster',submenu:[{role:'minimize'},{role:'togglefullscreen'}]}
 ]))
}
async function start(){
 fs.mkdirSync(home,{recursive:true})
 let downloader,setupProgress
 const updates=require('./core/updates.cjs').createUpdates({
  current:app.getVersion(),home,progress:info=>setupProgress?setupProgress(info):post('updateProgress',info),
  download:(...args)=>{
   downloader??=require('./core/update-download.cjs').downloader(session)
   return downloader(...args)
  },
  open:file=>shell.openPath(file),reveal:file=>shell.showItemInFolder(file)
 })
 if(fs.existsSync(path.join(base,'runtime.json'))){
  inSetup=true
  const installed=await require('./setup/host.cjs').ensureRuntime({
   home,hidden:hiddenTest,updates,reportUpdates:listener=>{setupProgress=listener}
  })
  setupProgress=null
  if(!installed){allowClose=true;app.quit();return}
  covers=installed.covers
  process.env.SLICER_RUNTIME=installed.runtime
  delete process.env.SLICER_ENGINE
  delete process.env.SLICER_ORCA
 }
 recents=readJSON(recentFile,[])
 store=createStore(home)
 const workspace=store.read()
 clock.configure(workspace.config.logJobs===false?{}:workspace.inventory)
 slices=new PlateStore(home)
 engine=workerClient()
 bootstrap=prepare()
 bootstrap.catch(()=>{})
 registerContent();registerIPC(updates);setMenu()
 main=new BrowserWindow({title:'Kite Slicer',width:1550,height:975,minWidth:1020,minHeight:690,show:false,backgroundColor:'#101318',icon:path.join(base,'assets','icon.png'),autoHideMenuBar:true,
 webPreferences:{preload:path.join(base,'preload.cjs'),sandbox:true,contextIsolation:true,webSecurity:true,nodeIntegration:false,webviewTag:false,allowRunningInsecureContent:false,backgroundThrottling:!hiddenTest,spellcheck:false}})
 inSetup=false
 const wc=main.webContents
 const cameraWindow=require('./core/camera-window.cjs').attachCameraWindow(main,()=>post('cameraExit'))
 expose('cameraDisplay',id=>{
  if(id==null)return cameraWindow(false)
  const d=hub.get(id)
  if(!d.enabled||!d.cameraPath)throw Error('Keine Kamera eingerichtet.')
  return cameraWindow(true)
 })
 desk=new Desk({home:main,origin,devices:visibleDevices,post,hidden:hiddenTest,
  restoreThrottle:active=>wc.setBackgroundThrottling(!hiddenTest&&!active&&!reels.live)})
 wc.setWindowOpenHandler(()=>({action:'deny'}))
 wc.on('will-navigate',e=>e.preventDefault())
 wc.on('will-attach-webview',e=>e.preventDefault())
 wc.on('render-process-gone',(_,details)=>{
  desk.close()
  if(reels.live)try{reels.stop(reels.live.id,'interrupted');wc.setBackgroundThrottling(!hiddenTest)}catch{}
  if(allowClose)return
  dialog.showErrorBox('Arbeitsfläche beendet','Das Fenster wird neu geladen. Die letzte automatische Sicherung bleibt erhalten.\n'+details.reason)
  wc.reload()
 })
 main.on('close',event=>{
  if(!allowClose&&rendererReady&&!wc.isDestroyed()&&!wc.isCrashed()){
   event.preventDefault()
   if(closing)return
   closing=true;post('closing',true);setTimeout(()=>{closing=false},700)
  }
 })
 if(!hiddenTest)main.once('ready-to-show',()=>main.show())
 await main.loadURL(origin+'/')
}
if(!app.requestSingleInstanceLock()){app.quit()}
else{
 app.on('second-instance',(_,args)=>{main?.restore();main?.focus();eventFiles(args)})
 app.on('open-file',(e,f)=>{e.preventDefault();eventFiles([f])})
 eventFiles(process.argv.slice(app.isPackaged?1:2))
 app.whenReady().then(start).catch(e=>{dialog.showErrorBox('Kite Slicer konnte nicht starten',e.message);allowClose=true;app.quit()})
 app.on('window-all-closed',()=>{if(inSetup)return;acSetup.cancel().catch(()=>{});hub?.close();slices?.close();engine?.stop().finally(()=>app.quit())||app.quit()})
}
