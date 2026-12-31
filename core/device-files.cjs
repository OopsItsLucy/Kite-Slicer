'use strict'
// Read-only on-demand catalogues. Only opaque handles cross the IPC boundary.
// Every endpoint below is built from checked segments, never from a remote URL.
const {randomUUID}=require('node:crypto')
const {fetchPrusa}=require('./prusalink.cjs')
const limit=7500, maxBytes=150*1024*1024
const IMAGE=2*1024*1024
const libs=new WeakMap()
const clean=(s,max=200)=>String(s??'').replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,max)
const valid=s=>typeof s==='string'&&s.length>0&&s.length<=360&&s!=='.'&&s!=='..'&&!(/[\/\\\x00-\x1f\x7f?#:%\u202a-\u202e\u2066-\u2069]/.test(s))&&s.isWellFormed()
const esc=encodeURIComponent
const pathParts=s=>typeof s==='string'&&s.length<1536?s.split('/'):[]
const safe=s=>{let a=pathParts(s);return a.length&&a.length<=32&&a.every(valid)?a.map(esc).join('/') : ''}
const number=(s,max=1e12)=>Number.isFinite(+s)&&+s>0&&+s<=max?+s:0
const fields=value=>(Array.isArray(value)?value:clean(value,1024).split(/[;,]/)).slice(0,32).map(x=>clean(x,40))
const rgb=x=>/^#[0-9a-f]{6}$/i.test(x)?x.toUpperCase():null
const first=x=>Array.isArray(x)?x[0]:x
const supported=name=>/\.(gcode|gco|g|3mf)$/i.test(name)
const code=name=>/\.(gcode|gco|g)$/i.test(name)
const slot=(n,l)=>(+n-1)*4+l.charCodeAt(0)-64
function kChannels(item){
 const types=fields(item.material),colors=fields(item.materialColors).map(rgb),mapping=new Map(),ambiguous=new Set()
 for(const m of clean(item.match,640).toUpperCase().matchAll(/(?:^|\s)T([1-8])([A-D])=T([1-8])([A-D])(?=$|\s)/g)){
  const from=slot(m[1],m[2]),to=slot(m[3],m[4])
  if(mapping.has(from)&&mapping.get(from)!==to)ambiguous.add(from)
  mapping.set(from,to)
 }
 const sparse=colors.some(Boolean)||mapping.size>0
 const rows=[]
 for(let i=1;i<=32;i++){
  const color=colors[i-1]||null,old=ambiguous.has(i)?0:mapping.get(i)||0
  if(sparse?!color&&!mapping.has(i):!types[i-1])continue
  rows.push({slot:i,color,old,type:types[i-1]||(types.length===1?types[0]:'')})
 }
 return rows
}
const base=(name,bytes,modified)=>({
 id:randomUUID(),name:clean(name,360),bytes:number(bytes,1e13),at:number(modified,4102444800)*1000,
 area:'',channels:[],mm:0,grams:0,seconds:0,layer:0,heat:0,bed:0
})
function kRows(message){
 if(Array.isArray(message?.retGcodeFileInfo2))return message.retGcodeFileInfo2
 const legacy=message?.retGcodeFileInfo?.fileInfo
 if(typeof legacy!=='string')return null
 return legacy.split(';',limit+1).flatMap(row=>{
  const [path,name,file_size,layer,timeCost,consumables,thumbnail,...extra]=row.split(':')
  if(!name||extra.length)return []
  return [{path,name,file_size,floorHeight:+layer<=2?+layer*100:layer,timeCost,consumables,thumbnail}]
 })
}
function kEntries(items){
 const entries=[]
 for(const file of items.slice(0,limit)){
  if(!valid(file?.name))continue
  const name=file.name
  if(!supported(name))continue
  const entry=base(name,file.file_size,file.create_time)
  Object.assign(entry,{channels:kChannels(file),mm:number(file.consumables),seconds:number(file.timeCost,3e7),
    layer:number(+file.floorHeight/100,4),heat:number(+file.nozzleTemp/100,700),bed:number(+file.bedTemp/100,300)})
  const img=pathParts(file.thumbnail).at(-1)
  const thumb=valid(img)&&/\.(png|jpe?g)$/i.test(img)?'/downloads/humbnail/'+(code(name)?'':esc(name)+'/')+esc(img):''
  entries.push({entry,thumb,url:'/downloads/gcode/'+esc(name)})
 }
 return entries
}
function moonEntries(list){
 const entries=[]
 for(const x of list.slice(0,limit)){
  const name=pathParts(x?.path).at(-1),path=safe(x?.path)
  if(!path||!code(name))continue
  const entry=base(name,x.size,x.modified)
  entry.area=x.path.split('/').slice(0,-1).join('/')
  entries.push({entry,url:'/server/files/gcodes/'+path,meta:'/server/files/metadata?filename='+esc(x.path)})
 }
 return entries
}
function moonDetail(item,data){
 const entry=item.entry
 const {filament_total,filament_weight_total,estimated_time,layer_height,first_layer_extr_temp,first_layer_bed_temp}=data
 const channels=kChannels({material:data.filament_type,materialColors:data.filament_colors||data.extruder_colors})
 Object.assign(entry,{channels,mm:number(filament_total),grams:number(filament_weight_total),seconds:number(estimated_time,3e7),
  layer:number(layer_height,4),heat:number(first_layer_extr_temp,700),bed:number(first_layer_bed_temp,300)})
 if(Array.isArray(data.thumbnails)){
  const thumb=data.thumbnails.filter(x=>x?.size<=IMAGE&&safe(x.relative_path)&&/\.(png|jpe?g)$/i.test(x.relative_path)).sort((a,b)=>Math.min(450,b.width)-Math.min(450,a.width))[0]
  if(thumb)item.thumb='/server/files/gcodes/'+(entry.area?safe(entry.area)+'/':'')+safe(thumb.relative_path)
 }
}
function octoEntries(list){
 const result=[]
 let scanned=0
 function walk(rows,parent='',depth=0){
  if(!Array.isArray(rows)||depth>24)return
  for(const x of rows){
   if(++scanned>limit)return
   if(!valid(x?.name))continue
   const raw=x.path||parent+x.name
   if(!safe(raw))continue
   if(x.type==='folder'){walk(x.children,raw+'/',depth+1);continue}
   if(x.type!=='machinecode'||!code(x.name)||pathParts(raw).at(-1)!==x.name)continue
   const entry=base(x.name,x.size,x.date),a=x.gcodeAnalysis||{}
   entry.area=raw.split('/').slice(0,-1).join('/')
   entry.seconds=number(a.estimatedPrintTime,3e7)
   entry.mm=Object.entries(a.filament||{}).filter(([k])=>/^tool\d+$/.test(k)).reduce((n,[k,v])=>n+number(v?.length),0)||number(a.filament?.length)
   result.push({entry,url:'/downloads/files/local/'+safe(raw)})
  }
 }
 walk(list)
 return result
}
function volumes(storage){
 return storage.filter(x=>x?.available!==false&&/^\/[a-zA-Z0-9_-]{1,32}\/?$/.test(x?.path)).slice(0,8).map(x=>{
  const dir=x.path.replace(/\/$/,'')
  const entry=base(clean(x.name,100)||dir.slice(1))
  entry.folder=true
  entry.free=number(x.free_space,1e15)
  return {entry,dir,area:entry.name}
 })
}
function prusaRef(value,kind){
 if(typeof value!=='string'||value.length>1600||!value.startsWith('/')||value.startsWith('//'))return ''
 let cleanPath
 try{cleanPath=value.slice(1).split('/').map(decodeURIComponent)}catch{return ''}
 if(!cleanPath.every(valid))return ''
 const p='/'+safe(cleanPath.join('/'))
 // Only documented file content and image namespaces on this exact device.
 return (kind==='image'?/^\/api\/thumbnails\/.+\.(?:png|jpe?g)$/i:/^\/api\/(?:v1\/)?files\/.+\.(?:gcode|gco|g)\/raw$/i).test(p)?p:''
}
function prusaEntries(parent,rows){
 if(!Array.isArray(rows)||parent.dir.length>1350)return []
 const result=[]
 for(const item of rows.slice(0,limit)){
  if(!valid(item?.name)||!['PRINT_FILE','FOLDER'].includes(item.type))continue
  const name=valid(item.display_name)?item.display_name:item.name
  const entry=base(name,item.size,item.m_timestamp)
  const p=parent.dir+'/'+esc(item.name)
  if(item.type==='FOLDER'){
   entry.folder=true
   result.push({entry,dir:p,area:parent.area+' / '+name})
   continue
  }
  entry.area=parent.area
  const url=code(name)?prusaRef(item.refs?.download):''
  const thumb=prusaRef(item.refs?.thumbnail,'image')||prusaRef(item.refs?.icon,'image')
  result.push({entry,meta:'/api/v1/files'+p,url,thumb})
 }
 return result
}
function prusaDetail(item,data){
 const entry=item.entry,m=data.meta||{}
 const channels=kChannels({material:m['filament_type per tool']||m.filament_type})
 Object.assign(entry,{channels,grams:number(m['filament used [g]']),mm:number(m['filament used [mm]']),
  layer:number(m.layer_height,4),heat:number(first(m.temperature),700),bed:number(first(m.bed_temperature),300),
  seconds:number(m.estimated_print_time||m.print_time,3e7)})
 item.thumb=prusaRef(data.refs?.thumbnail,'image')||item.thumb||prusaRef(data.refs?.icon,'image')
 if(code(entry.name))item.url=prusaRef(data.refs?.download)||item.url
}

async function limitedBytes(r,cap){
 const refuse=async why=>{await r.body?.cancel().catch(()=>{});throw Error(why)}
 if(!r.ok||!r.body)return refuse('Drucker antwortet mit HTTP '+r.status+'.')
 const n=number(r.headers.get('content-length'),Number.MAX_SAFE_INTEGER)
 if(n>cap)return refuse('Datei ist zu groß für diese Ansicht.')
 let bytes=0
 const chunks=[]
 for await(let b of r.body){
  bytes+=b.length
  if(bytes>cap)throw Error('Datei ist zu groß für diese Ansicht.')
  chunks.push(b)
 }
 return Buffer.concat(chunks,bytes)
}
async function rawFile(d,key,endpoint,image){
 const headers={Accept:image?'image/png, image/jpeg':'application/octet-stream, text/plain, model/3mf, application/zip'}
 if(key&&d.type!=='prusalink')headers['X-Api-Key']=key
 const options={headers,redirect:'error',signal:AbortSignal.timeout(image?6000:115000)}
 const r=d.type==='prusalink'?await fetchPrusa(d,endpoint,options,key):await fetch('http://'+d.ip+':'+d.port+endpoint,options)
 const bytes=await limitedBytes(r,image?IMAGE:maxBytes)
 if(image){
  const png=bytes.length>=24&&bytes.readBigUInt64BE(0)===0x89504e470d0a1a0an&&bytes.readUInt32BE(16)<=4096&&bytes.readUInt32BE(20)<=4096
  const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255
  if(!png&&!jpeg)throw Error('Bildformat nicht erkannt.')
  return 'data:image/'+(png?'png':'jpeg')+';base64,'+bytes.toString('base64')
 }
 return bytes
}
function checkedFile(bytes,entry){
 if(entry.bytes&&entry.bytes!==bytes.length)throw Error('Dateigröße weicht vom Verzeichnis ab. Liste aktualisieren.')
 if(!bytes.length)throw Error('Leere Druckdatei.')
 if(/\.3mf$/i.test(entry.name)){
  if(bytes.length<4||bytes.readUInt32LE(0)!==0x04034b50)throw Error('Keine gültige 3MF-Datei empfangen.')
 }else if(!code(entry.name)||bytes.includes(0)||/^\s*(<|%PDF)/.test(bytes.toString('utf8',0,256)))throw Error('Kein G-Code im Textformat.')
 return {name:entry.name,data:new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength)}
}
const display=item=>({...item.entry,detail:!!item.meta,image:!!item.thumb,canOpen:!!item.url&&item.entry.bytes<=maxBytes,tooLarge:item.entry.bytes>maxBytes})
// The WeakMap key is the live adapter instance. Reconfiguring or disconnecting
// a printer immediately invalidates all identifiers generated for that instance.
async function deviceFiles(link,{op,token},get,key,raw=rawFile){
 if(!link||link.closed||!link.isFresh())throw Error('Keine aktuelle Verbindung zum Drucker.')
 const d=link.config
 const ensure=()=>{if(link.closed)throw Error('Die Verbindung wurde geändert.')}
 let store=libs.get(link)
 const item=store?.entries.get(token)
 if(op==='list'){
  if(token&&!item?.dir)throw Error('Verzeichnis nicht mehr aktuell. Liste neu öffnen.')
  let items=[],count=0,area='',tree=token?store.tree.slice():[]
  if(d.type==='creality'){
   const k=await link.files()
   count=k.length
   items=kEntries(k)
  }else if(d.type==='octoprint'){
   const list=await get('/api/files/local?recursive=true')
   if(!Array.isArray(list?.files))throw Error('Dateiliste nicht verfügbar.')
   items=octoEntries(list.files)
   count=list.files.length
  }else if(d.type==='moonraker'){
   const list=await get('/server/files/list?root=gcodes')
   if(!Array.isArray(list?.result))throw Error('Dateiliste nicht verfügbar.')
   count=list.result.length
   items=moonEntries(list.result)
  }else if(d.type==='prusalink'){
   if(!token){
    let volumesList
    try{volumesList=(await get('/api/v1/storage'))?.storage_list}catch{}
    if(!Array.isArray(volumesList)&&/^\/[a-zA-Z0-9_-]{1,32}\/?$/.test(link.latest?.storage))volumesList=[{path:link.latest.storage}]
    items=volumes(volumesList||[])
    if(!items.length)throw Error('Kein lesbarer Speicher vom Drucker gemeldet.')
   }else{
    const reply=await get('/api/v1/files'+item.dir+'/')
    if(!Array.isArray(reply?.children))throw Error('Ordnerinhalt nicht verfügbar.')
    const ix=tree.indexOf(item)
    if(ix===-1)tree.push(item)
    else tree=tree.slice(0,ix+1)
    if(tree.length>26)throw Error('Zu viele Unterordner.')
    area=item.area
    count=reply.children.length
    items=prusaEntries(item,reply.children)
   }
  }else throw Error('Dateien dieses Geräts werden nicht unterstützt.')
  ensure()
  store={entries:new Map([...tree,...items].map(e=>[e.entry.id,e])),tree}
  libs.set(link,store)
  return {items:items.map(display),area,tree:tree.map(display),truncated:count>limit||items.length>=limit}
 }
 if(!item||item.entry.folder)throw Error('Dateiliste aktualisieren und die Datei erneut wählen.')
 if(op==='detail'){
  if(item.meta){
   const reply=await get(item.meta)
   ensure()
   if(d.type==='moonraker')moonDetail(item,reply?.result||{})
   if(d.type==='prusalink')prusaDetail(item,reply||{})
   item.meta=''
  }
  return display(item)
 }
 if(op==='image'&&item.thumb){
  const value=await raw(d,key(),item.thumb,true)
  ensure()
  return value
 }
 if(op==='open'&&display(item).canOpen){
  const bytes=await raw(d,key(),item.url,false)
  ensure()
  return checkedFile(bytes,item.entry)
 }
 throw Error('Diese Ansicht ist für die Datei nicht verfügbar.')
}
module.exports={deviceFiles,kRows,kChannels,kEntries,moonEntries,moonDetail,prusaEntries,prusaDetail,prusaRef,octoEntries,rawFile,limitedBytes,checkedFile}
