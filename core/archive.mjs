import {zipSync,unzipSync,strToU8,strFromU8} from '../lib/fflate.js'
import {earFields} from './ears-record.mjs'
import {restoreBraces} from './braces-record.mjs'
import {recipe} from './recipe.mjs'
import {readMask} from './annotations.mjs'

const MAX_ARCHIVE=640*1024**2
export function unpack(bytes,admit=()=>true){
 if(!bytes||bytes.length<12)throw Error('Das Projekt ist leer oder unvollständig.')
 const known=new Set()
 let total=0
 const files=unzipSync(bytes,{filter:f=>{
  if(f.name.length>640||f.name.includes('\0')||/(?:^|[\\/])\.\.(?:[\\/]|$)/.test(f.name)||f.name.startsWith('/')||f.name.includes('\\')||f.name.includes(':')||f.name.split('/').some(s=>['prototype','__proto__','constructor'].includes(s)))throw Error('Unzulässiger Archiveintrag.')
  if(!admit(f.name,f.originalSize))return false
  if(known.has(f.name))throw Error('Doppelter Archiveintrag.')
  known.add(f.name)
  total+=f.originalSize
  if(known.size>3000||f.originalSize>310*1024**2||total>MAX_ARCHIVE)throw Error('Projekt ist zu groß. In kleinere Platten aufteilen.')
  return true
 }})
 return files
}
const parseJSON=bytes=>JSON.parse(strFromU8(bytes),(key,value)=>['__proto__','constructor','prototype'].includes(key)?undefined:value)
const str=(v,limit=220)=>typeof v==='string'?v.replace(/[\x00-\x1f]/g,' ').slice(0,limit):''
function vector(a,scale=false){
 if(!Array.isArray(a)||a.length!==3||!a.every(x=>Number.isFinite(x)&&Math.abs(x)<1000000&&(!scale||Math.abs(x)>1e-8)))throw Error('Eine Transformation ist ungültig.')
 return a.slice()
}
const numberOrNull=a=>Number.isFinite(a)?a:null
export function safeFields(o={}){
 const x={}
 for(let [k,v] of Object.entries(o||{})){
  if(!/^[a-zA-Z][a-zA-Z_0-9]{0,62}$/.test(k)||['prototype','constructor'].includes(k)||/gcode|post_process|token|key|password|host|secret/i.test(k))continue
  if(typeof v==='number'&&Number.isFinite(v)||typeof v==='boolean'||typeof v==='string'&&v.length<100)x[k]=v
 }
 return x
}
export function readSetup(s){
 if(!s||typeof s.id!=='string')throw Error('Druckerprofil fehlt.')
 let tools=(s.tools||[]).slice(0,32).map(t=>({material:str(t.material),color:/^#[0-9a-f]{6}$/i.test(t.color)?t.color:'#769afb',overrides:safeFields(t.overrides),profile:str(t.profile),spool:str(t.spool),...(t.twinSpool?{twinSpool:str(t.twinSpool)}:{})}))
 const m=safeFields(s.machine)
 if(s.machine?.size)m.size=safeFields(s.machine.size)
 if(s.machine?.operation)m.operation=safeFields(s.machine.operation)
 if(Array.isArray(s.machine?.keepOut))m.keepOut=s.machine.keepOut.slice(0,13).map(z=>safeFields(z))
 return {id:str(s.id,300),process:str(s.process,300),bed:str(s.bed),tools,settings:safeFields(s.settings),machine:m,
  matrix:Array.isArray(s.matrix)&&s.matrix.length===tools.length**2&&s.matrix.every(x=>Number.isFinite(x)&&x>=0&&x<=1800)?s.matrix:null,
  preset:str(s.preset),intent:str(s.intent,32),processUid:str(s.processUid)}
}
export function readToolEvents(data){
 if(!Array.isArray(data))return []
 return data.filter(x=>(['pause','tool'].includes(x?.type)||x?.type==='temp'&&Number.isInteger(x.temp))&&Number.isFinite(x.z)&&x.z>0&&x.z<10000).slice(0,1000).map(x=>x.type==='temp'?{type:x.type,z:x.z,temp:x.temp}:{type:x.type,z:x.z,tool:Number.isInteger(x.tool)&&x.tool>0&&x.tool<=32?x.tool:1})
}
function extras(plate,setup){
 const v=plate.processProfile
 const local=plate.materialProfile
 let materialProfile
 if(local!=null){
  if(!Array.isArray(local.tools)||local.tools.length!==setup.tools.length||!local.tools.length||
    local.tools.some(t=>!t||typeof t.material!=='string'||!t.material.trim()))
   throw Error('Filamentbelegung der Platte ist unvollständig.')
  const {tools,matrix}=readSetup({id:setup.id,tools:local.tools,matrix:local.matrix})
  if(local.matrix!=null&&!matrix)throw Error('Spülmatrix der Platte prüfen.')
  materialProfile={tools,matrix}
 }
 const processProfile=v&&typeof v.process==='string'?{process:str(v.process,300),settings:safeFields(v.settings),intent:str(v.intent,32),processUid:str(v.processUid)}:null
 const braces=restoreBraces(plate.braces)
 return {...(braces?{braces}:{}),...(materialProfile?{materialProfile}:{}),processProfile,note:str(plate.note,2400),calibration:str(plate.calibration,36)}
}
export function readPaint(p,count){
 const paint={color:{},support:{},seam:{}}
 for(let k of ['color','support','seam']){
  const max=k==='color'?32:2
  for(let [key,v] of Object.entries(p?.[k]||{}))if(Number.isInteger(+key)&&+key>=0&&+key<count&&Number.isInteger(v)&&v>0&&v<=max)paint[k][+key]=v
  for(let [key,v] of Object.entries(p?.detail?.[k]||{}))if(Number.isInteger(+key)&&+key>=0&&+key<count){
   readMask(v,max)
   paint.detail??={color:{},support:{},seam:{}};paint.detail[k][+key]=v
  }
 }
 return paint
}
export function readProperties(m,count){
 const ranges=Array.isArray(m.ranges)?m.ranges.slice(0,512).map(x=>({from:numberOrNull(x.from),to:numberOrNull(x.to),settings:safeFields(x.settings)})).filter(x=>x.from>=0&&x.from!=null&&x.to>x.from):[]
 const heights=Array.isArray(m.heights)&&m.heights.length<=40000&&m.heights.every(Number.isFinite)?m.heights:[]
 return {name:str(m.name)||'Modell',role:['part','negative','modifier','enforce','block'].includes(m.role)?m.role:'part',slot:Number.isInteger(m.slot)&&m.slot>0&&m.slot<=32?m.slot:1,group:str(m.group,80)||null,
  ...earFields(m),...(m.recipe?{recipe:recipe(m.recipe)}:{}),paint:readPaint(m.paint,count),settings:safeFields(m.settings),volumeSettings:safeFields(m.volumeSettings),ranges,heights,
  hidden:!!m.hidden,locked:!!m.locked,printable:m.printable!==false,smooth:!!m.smooth}
}
export function packProject(doc,level=3){
 const files={},refs=new Map()
 // Older releases must not silently print a plate using a different material.
 const version=doc.plates.some(p=>p.materialProfile)?3:2
 const meta={format:'Slicer',version,name:str(doc.name),setup:readSetup(doc.setup),current:doc.current,plates:[]}
 for(let plate of doc.plates){
  const models=[]
  for(let m of plate.models){
   if(!(m.points instanceof Float32Array))throw Error('Ungültiges Mesh-Format.')
   if(!refs.has(m.points)){
    const ref='mesh/'+(refs.size+1)+'.f32'
    refs.set(m.points,ref)
    files[ref]=new Uint8Array(m.points.buffer,m.points.byteOffset,m.points.byteLength)
   }
   models.push({...readProperties(m,m.points.length/9),mesh:refs.get(m.points),position:vector(m.position),rotation:vector(m.rotation),scale:vector(m.scale,true)})
  }
  meta.plates.push({name:str(plate.name),events:readToolEvents(plate.events),tower:plate.tower,models,...extras(plate,meta.setup)})
 }
 files['project.json']=strToU8(JSON.stringify(meta))
 return zipSync(files,{level})
}
export function unpackProject(bytes){
 const files=unpack(bytes,name=>name==='project.json'||/^mesh\/\d+\.f32$/.test(name))
 if(!files['project.json'])throw Error('Kein Kite-Projekt.')
 const meta=parseJSON(files['project.json'])
 if(meta.format!=='Slicer'||![2,3].includes(meta.version)||!Array.isArray(meta.plates)||!meta.plates.length||meta.plates.length>200)throw Error('Projektversion nicht unterstützt.')
 const doc={name:str(meta.name)||'Projekt',setup:readSetup(meta.setup),current:Math.min(Math.max(0,meta.current|0),meta.plates.length-1),plates:[]}
 const cached=new Map()
 let total=0
 for(let plate of meta.plates){
  const models=[]
  if(!Array.isArray(plate.models)||plate.models.length>2000)throw Error('Ungültige Objektliste.')
  for(let m of plate.models){
   if(!cached.has(m.mesh)){
    const bytes=files[m.mesh]
    if(!/^mesh\/\d+\.f32$/.test(m.mesh)||!bytes?.length||bytes.byteLength%36||bytes.byteLength>72000000)throw Error('Dreiecksnetz fehlt oder ist zu groß.')
    const p=new Float32Array(bytes.slice().buffer)
    if(!p.every(Number.isFinite))throw Error('Beschädigte Geometrie.')
    cached.set(m.mesh,p)
   }
   const points=cached.get(m.mesh)
   total+=points.length/9
   if(total>12000000)throw Error('Projekt übersteigt 12 Millionen Dreiecke.')
   models.push({...readProperties(m,points.length/9),points,position:vector(m.position),rotation:vector(m.rotation),scale:vector(m.scale,true)})
  }
  doc.plates.push({name:str(plate.name)||'Druckplatte',events:readToolEvents(plate.events),tower:Number.isFinite(plate.tower?.x)&&Number.isFinite(plate.tower?.y)?{x:plate.tower.x,y:plate.tower.y}:null,models,...extras(plate,doc.setup)})
 }
 return doc
}
