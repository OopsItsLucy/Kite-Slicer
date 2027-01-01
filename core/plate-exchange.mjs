// Shared by the browser reader and the native project writer. A 3MF build has
// one coordinate system. Orca and Bambu place beds on a grid in this space.
// Keep the exact translation in the editable manifest as well, so reading our
// own files never depends on which printer happens to be selected.
import {earFields} from './ears-record.mjs'
import {readSetup,readToolEvents,safeFields} from './archive.mjs'
import {options} from './options.mjs'

export const MAX_PLATES=200
export const MAX_PARTS=2000
export const MAX_TRIANGLES=8500000
export const MANIFEST='Slicer 3MF'
export const cleanName=(value,limit=120)=>typeof value==='string'?value.replace(/[\x00-\x1f]/g,' ').trim().slice(0,limit):''
export function projectBed(value){
 const pairs=Array.isArray(value)?value:typeof value==='string'?value.split(/[,;|]/):[]
 if(pairs.length<3||pairs.length>4096)return null
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity
 for(let item of pairs){
  const pair=typeof item==='string'?item.toLowerCase().split('x'):item
  if(!Array.isArray(pair)||pair.length!==2||pair.some(v=>!['number','string'].includes(typeof v)||v===''||!Number.isFinite(+v)||Math.abs(v)>100000))return null
  minX=Math.min(minX,+pair[0]);minY=Math.min(minY,+pair[1])
  maxX=Math.max(maxX,+pair[0]);maxY=Math.max(maxY,+pair[1])
 }
 const W=maxX-minX,D=maxY-minY
 return W>=1&&D>=1?{minX,minY,maxX,maxY,W,D}:null
}
export function gridOrigin(index,count,bed){
 if(!index||!bed)return [0,0]
 const cols=Math.ceil(Math.sqrt(count))
 const delta=(i,size)=>Math.round(i*size*1.2*1e5)/1e5||0
 return [delta(index%cols,bed.W),delta(-Math.floor(index/cols),bed.D)]
}
export function readOrigin(value){
 if(Array.isArray(value)&&value.length===2&&value.every(n=>Number.isFinite(n)&&Math.abs(n)<1000000))return value.slice()
 return null
}
export function readTower(value){
 const xy=readOrigin([value?.x,value?.y])
 return xy?{x:xy[0],y:xy[1]}:null
}
// Some third-party projects already use local coordinates. Translate all
// objects together only when their original bounds fit the shifted bed better.
export function gridApplies(parts,bed,origin){
 if(!bed||!parts.length||!origin.some(Boolean))return false
 let outside=0,shifted=0
 const [x,y]=origin
 const distance=(a,b)=>Math.max(0,bed.minX-a,a-bed.maxX)+Math.max(0,bed.minY-b,b-bed.maxY)
 for(let m of parts){
  if(m.role!=='part')continue
  const p=m.points
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity
  for(let i=0;i<p.length;i+=3){
   minX=Math.min(minX,p[i]);maxX=Math.max(maxX,p[i])
   minY=Math.min(minY,p[i+1]);maxY=Math.max(maxY,p[i+1])
  }
  for(const [a,b] of [[minX,minY],[maxX,maxY]]){
   outside+=distance(a,b)
   shifted+=distance(a-x,b-y)
  }
 }
 return shifted+.01<outside
}

const processKeys=new Set(['cp','orca'].flatMap(engine=>Object.keys(options(engine).byKey)))
const processValues=value=>Object.fromEntries(Object.entries(safeFields(value)).filter(([k])=>processKeys.has(k)))
const cleanIntent=value=>['standard','speed','detail','strong','finish','overhang'].includes(value)?value:null
export function processProfile(value){
 const process=cleanName(value?.process,300)
 return process?{process,settings:processValues(value.settings),intent:cleanIntent(value.intent)}:null
}
export function plateEvents(input,warnings){
 const accepted=Array.isArray(input)?input.filter(x=>x?.type!=='tool'||Number.isInteger(x.tool)&&x.tool>=1&&x.tool<=32):[]
 const read=readToolEvents(accepted).filter(x=>x.type!=='temp'||x.temp>=150&&x.temp<=260)
 if(input?.length!==undefined&&input.length!==read.length)warnings?.add('Ungültige Schichtaktionen wurden ausgelassen.')
 return read
}
const materialKeys=new Set('temp firstTemp plate firstPlate flow volumetric fanMin fanMax density pressure'.split(' '))
// Project files can be posted publicly. Never carry local identifiers, spool
// bindings, prices, endpoints, template scripts or arbitrary profile fields.
export function exchangeSetup(value){
 const clean=readSetup(value)
 if(!clean.id||!clean.tools.length)throw Error('Das 3MF-Druckprofil ist unvollständig.')
 const {id,bed,matrix}=clean
 const tools=clean.tools.map(({material,color,overrides})=>({
  material,color,overrides:Object.fromEntries(Object.entries(overrides).filter(([k,v])=>materialKeys.has(k)&&Number.isFinite(+v)))
 }))
 const machine={}
 for(let k of ['zOffset','retraction_length','z_hop','retraction_speed','deretraction_speed','feed','sequence'])if(Object.hasOwn(clean.machine,k))machine[k]=clean.machine[k]
 const keep=(source,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(source,k)).map(k=>[k,source[k]]))
 if(clean.machine.size)machine.size=keep(clean.machine.size,['width','depth','height','kind','origin'])
 if(clean.machine.keepOut)machine.keepOut=clean.machine.keepOut.map(z=>keep(z,['x','y','w','d']))
 if(clean.machine.operation)machine.operation=keep(clean.machine.operation,['maxTemp','maxBed','printSpeed','travelSpeed','acceleration','flow'])
 return {id,bed,matrix,tools,machine,...processProfile(clean)}
}
export function readStudio(raw,warnings){
 if(!raw)return null
 try{
  const s=JSON.parse(raw.replace(/^\uFEFF/,''))
  if(s.version===2&&Array.isArray(s.models)&&s.models.length<=MAX_PARTS){
   return {version:2,setup:exchangeSetup(s),current:0,models:s.models,plates:[{events:plateEvents(s.events,warnings),tower:readTower(s.tower)}]}
  }
  if(s.format!==MANIFEST||![3,4].includes(s.version)||!Array.isArray(s.plates)||!s.plates.length||s.plates.length>MAX_PLATES)throw Error()
  const geometryOnly=s.geometryOnly===true
  const setup=geometryOnly?null:exchangeSetup(s.setup)
  const parts=new Map(),plates=s.plates.map((p,index)=>{
   const origin=readOrigin(p.origin)
   if(p.id!==index+1||!origin||!Array.isArray(p.parts)||!p.parts.length)throw Error()
   for(let m of p.parts){
    if(!Number.isSafeInteger(m?.id)||m.id<=0||!Number.isSafeInteger(m.assembly)||m.assembly<=0||parts.has(String(m.id))||parts.size>=MAX_PARTS)throw Error()
    parts.set(String(m.id),{...(!geometryOnly?earFields(m):{}),assembly:String(m.assembly),plate:index,slot:m.slot,grouped:!!m.grouped,settings:geometryOnly?{}:processValues(m.settings),volumeSettings:geometryOnly?{}:processValues(m.volumeSettings),ranges:!geometryOnly&&Array.isArray(m.ranges)?m.ranges.slice(0,512).map(r=>({from:r.from,to:r.to,settings:processValues(r.settings)})):[]})
   }
   if(geometryOnly)return {name:cleanName(p.name),origin,events:[],tower:null,processProfile:null}
   let profile
   if(s.version===4&&p.materialProfile){
    const local=p.materialProfile
    if(!Array.isArray(local.tools)||local.tools.length!==setup.tools.length)throw Error()
    const {tools,matrix}=exchangeSetup({id:setup.id,tools:local.tools,matrix:local.matrix})
    if(local.matrix!=null&&!matrix||tools.some(t=>!t.material))throw Error()
    profile={tools,matrix}
   }
   return {name:cleanName(p.name),...(profile?{materialProfile:profile}:{}),events:plateEvents(p.events,warnings),tower:readTower(p.tower),origin,processProfile:processProfile(p.processProfile)}
  })
  const current=Number.isInteger(s.current)&&s.current>=0&&s.current<plates.length?s.current:0
  return {version:s.version,setup,plates,parts,current}
 }catch{
  warnings.add('Das eingebettete Projektprofil ist unvollständig. Die 3MF-Geometrie wird separat eingelesen.')
  return null
 }
}
