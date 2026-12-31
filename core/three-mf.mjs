import {strFromU8} from '../lib/fflate.js'
import {unpack,readSetup,readToolEvents,readProperties} from './archive.mjs'
import {readMask,flipPaint} from './annotations.mjs'
import {readIni,projectOptions} from './interchange.mjs'

const decode=s=>s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[\da-f]+);/gi,(_,i)=>i[0]==='#'?String.fromCodePoint(Math.min(0x10ffff,i[1].toLowerCase()==='x'?parseInt(i.slice(2),16):+i.slice(1))):({lt:'<',gt:'>',amp:'&',quot:'"',apos:"'"})[i.toLowerCase()])
function attrs(s){
 const props=Object.create(null)
 for(let m of s.matchAll(/([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))props[m[1].split(':').pop()]=decode(m[2]??m[3])
 return props
}
const ident=[1,0,0,0,1,0,0,0,1,0,0,0]
function matrix(value){
 const v=value?value.trim().split(/\s+/).map(Number):ident
 if(v.length!==12||!v.every(Number.isFinite))throw Error('Ungültige 3MF-Transformation.')
 return v
}
const reflected=M=>M[0]*(M[4]*M[8]-M[5]*M[7])-M[1]*(M[3]*M[8]-M[5]*M[6])+M[2]*(M[3]*M[7]-M[4]*M[6])<0
function transform(p,M,unit=1){
 const dest=new Float32Array(p.length)
 for(let i=0;i<p.length;i+=3){
  for(let k=0;k<3;k++)dest[i+k]=(M[k]*p[i]+M[k+3]*p[i+1]+M[k+6]*p[i+2]+M[k+9])*unit
 }
 if(reflected(M))for(let i=0;i<p.length;i+=9)for(let j=3;j<6;j++){const v=dest[i+j];dest[i+j]=dest[i+j+3];dest[i+j+3]=v}
 return dest
}
function metadata(body){
 let result=Object.create(null)
 for(let m of body.matchAll(/<metadata\b([^>]*?)\/?>/gi)){const a=attrs(m[1]);if(a.key)result[a.key]=a.value}
 return result
}
function infoXML(text){
 const objects=new Map(),plates=[]
 for(let m of text.matchAll(/<object\b([^>]*)>([\s\S]*?)<\/object>/gi)){
  const a=attrs(m[1]),values=metadata(m[2].split(/<(?:part|volume)\b/i)[0])
  const o={name:values.name,slot:+values.extruder||null,settings:projectOptions(values),parts:[],index:objects.size+1}
  for(let match of m[2].matchAll(/<(part|volume)\b([^>]*)>([\s\S]*?)<\/\1>/gi)){
   const attr=attrs(match[2]),data=metadata(match[3])
   const kind=attr.subtype||data.volume_type||(data.modifier==='1'?'modifier':'normal_part')
   const role=({modifier_part:'modifier',modifier:'modifier',parameter_modifier:'modifier',negative_volume:'negative',negative_part:'negative',support_blocker:'block',support_enforcer:'enforce'})[kind]||'part'
   o.parts.push({id:attr.id,name:data.name,slot:+data.extruder||null,role,volumeSettings:projectOptions(data),first:+attr.firstid,last:+attr.lastid})
   if(match[1].toLowerCase()==='volume')o.divided=true
  }
  objects.set(a.id,o)
 }
 for(let m of text.matchAll(/<plate\b[^>]*>([\s\S]*?)<\/plate>/gi)){
  const d=metadata(m[1].split('<model_instance')[0])
  const index=plates.length+1,instances=[]
  for(let a of m[1].matchAll(/<model_instance\b[^>]*>([\s\S]*?)<\/model_instance>/gi)){
   const data=metadata(a[1]);instances.push(data.object_id+':'+(data.instance_id??'0'))
  }
  plates.push({name:String(d.plate_name||'Druckplatte '+index).slice(0,120),instances,settings:projectOptions(d)})
 }
 return {objects,plates}
}
function normalize(name,base=''){
 if(!name)return base
 const raw=decodeURIComponent(name).replaceAll('\\','/')
 const pieces=raw.startsWith('/')?[]:base.split('/').slice(0,-1)
 for(let s of raw.split('/')){
  if(!s||s==='.')continue
  if(s==='..'){if(!pieces.length)throw Error('Ungültiger 3MF-Pfad.');pieces.pop()}
  else pieces.push(s)
 }
 return pieces.join('/')
}
function shapeXML(text){
 const maps=new Map(),units={micron:.001,millimeter:1,centimeter:10,meter:1000,inch:25.4,foot:304.8}
 const unit=units[attrs(text.match(/<model\b([^>]*)>/i)?.[1]||'').unit]||1
 for(let g of text.matchAll(/<(?:\w+:)?(basematerials|colorgroup)\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?\1>/gi)){
  const list=[]
  for(let m of g[3].matchAll(/<(?:\w+:)?(?:base|color)\b([^>]+)>/gi)){
   const item=attrs(m[1]);list.push((item.displaycolor||item.color||'').slice(0,7))
  }
  maps.set(attrs(g[2]).id,list)
 }
 const objects=new Map()
 for(let m of text.matchAll(/<object\b([^>]*)>([\s\S]*?)<\/object>/gi)){
  const a=attrs(m[1]),parts=[...m[2].matchAll(/<component\b([^>]*)>/gi)].map(x=>attrs(x[1]))
  objects.set(a.id,{a,parts,mesh:m[2],maps})
 }
 const build=text.match(/<build\b[^>]*>([\s\S]*?)<\/build>/i)?.[1]||''
 const instances=[...build.matchAll(/<item\b([^>]*)>/gi)].map(x=>attrs(x[1]))
 return {objects,unit,instances}
}
function parseMesh({a,mesh,maps},colors,warnings){
 let verts=[]
 const colorIndex=c=>{
  if(!/^#[a-f\d]{6}$/i.test(c||''))return 0
  let value=c.toUpperCase(),i=colors.indexOf(value)
  if(i<0){if(colors.length>=32)return 0;colors.push(value);i=colors.length-1}
  return i+1
 }
 const defSlot=colorIndex(maps.get(a.pid)?.[+a.pindex||0])
 for(let v of mesh.matchAll(/<vertex\b([^>]+)>/gi)){
  const m=attrs(v[1])
  if(verts.length>=9000000)throw Error('Zu viele 3MF-Eckpunkte.')
  verts.push(+m.x,+m.y,+m.z)
 }
 if(!verts.length||!verts.every(Number.isFinite))throw Error('3MF enthält ungültige Eckpunkte.')
 const paint={color:{},support:{},seam:{}}
 const n=[...mesh.matchAll(/<triangle\b/gi)].length
 if(n>2000000||!n)throw Error('3MF-Teil ohne Dreiecke oder größer als zwei Millionen Flächen.')
 const points=new Float32Array(n*9)
 let t=0
 for(let match of mesh.matchAll(/<triangle\b([^>]+)>/gi)){
  const m=attrs(match[1])
  let start=t*9
  for(let i of [+m.v1,+m.v2,+m.v3]){
   if(!Number.isInteger(i)||i<0||i*3>=verts.length)throw Error('3MF enthält einen ungültigen Dreiecksindex.')
   points[start++]=verts[3*i];points[start++]=verts[3*i+1];points[start++]=verts[3*i+2]
  }
  const override=colorIndex(maps.get(m.pid??a.pid)?.[+m.p1])
  if(override&&override!==defSlot)paint.color[t]=override
  const masks={color:m.paint_color||m.mmu_segmentation,support:m.paint_supports||m.custom_supports,seam:m.paint_seam||m.custom_seam}
  for(let k in masks)if(masks[k]){
   try{
    const value=readMask(masks[k],k==='color'?32:2)
    if(value.dominant)paint[k][t]=value.dominant
    if(typeof value.root==='object'){
     paint.detail??={color:{},support:{},seam:{}}
     paint.detail[k][t]=masks[k].toUpperCase()
    }
   }catch{warnings.add('Einzelne unbekannte Flächenmarkierungen wurden ausgelassen.')}
  }
  t++
 }
 if(t!==n)throw Error('Beschädigte Dreiecksliste.')
 return {points,paint,slot:defSlot}
}
function profileSections(text){
 const result=new Map()
 for(let m of text.matchAll(/<object\b([^>]*)>([\s\S]*?)<\/object>/gi)){
  const items=[]
  for(let r of m[2].matchAll(/<range\b([^>]*)>([\s\S]*?)<\/range>/gi)){
   const a=attrs(r[1]),values=Object.create(null)
   for(let tag of r[2].matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/gi)){
    const k=attrs(tag[1]).opt_key
    if(k)values[k]=decode(tag[2]).trim()
   }
   items.push({from:+a.min_z,to:+a.max_z,settings:projectOptions(values)})
   if(items.length>=512)break
  }
  result.set(+attrs(m[1]).id,items)
 }
 return result
}
function heightCurves(text){
 const result=new Map()
 for(let row of text.trim().split(/\r?\n/)){
  const match=/^object_id=(\d+)\|([\d.;eE+\- \t]+)$/.exec(row)
  if(!match||match[2].length>520000)continue
  const values=match[2].trim().replace(/;$/,'').split(';').map(Number)
  if(values.length>=4&&values.length<=40000&&values.length%2===0&&values.every(Number.isFinite))result.set(+match[1],values)
 }
 return result
}
function slicePaint(paint,first,last){
 const subset=source=>{
  const result={color:{},support:{},seam:{}}
  for(let key of Object.keys(result))for(let [f,v] of Object.entries(source?.[key]||{}))if(+f>=first&&+f<=last)result[key][+f-first]=v
  return result
 }
 const result=subset(paint)
 if(paint.detail)result.detail=subset(paint.detail)
 return result
}
function projectConfig(text){
 const json=text('Metadata/project_settings.config'),ini=text('Metadata/Slic3r_PE.config')
 let data={}
 if(json)try{data=JSON.parse(json.replace(/^\uFEFF/,''))||{}}catch{}
 else if(ini)data=readIni(ini)
 const series=(x,limit=32)=>((Array.isArray(x)?x:String(x??'').split(/[;,]/)).slice(0,limit)).map(s=>typeof s==='string'?s.trim().slice(0,120):'')
 const colors=series(data.filament_colour||data.filament_color).map(c=>/^#[a-f0-9]{6}/i.test(c)?c.slice(0,7).toUpperCase():null)
 if(!colors.some(Boolean))colors.length=0
 const materials=series(data.filament_type).map(s=>s.slice(0,30))
 const label=s=>typeof s==='string'?s.replace(/[\x00-\x1f]/g,' ').slice(0,160):''
 const settings=projectOptions(data)
 const scheme={settings,materials,printer:label(data.printer_model||data.printer_settings_id),process:label(data.print_settings_id)}
 return {colors,scheme}
}
const gcodePath=/^Metadata\/plate_(\d{1,4})\.gcode$/i
// Inspect the central directory first. Opening a toolpath should never need to
// parse millions of triangles, and a geometry import need not load the G-code.
export function packetIndex(data){
 const pages=[],screens=[],known=new Set()
 let model=false
 const files=unpack(data,(name,length)=>{
  const m=gcodePath.exec(name)
  if(m&&length>0){
   if(known.has(+m[1])||pages.length>=200)throw Error('Das Druckpaket enthält doppelte oder zu viele Platten.')
   pages.push({name,plate:+m[1],length});known.add(+m[1])
  }
  if(/\.model$/i.test(name))model=true
  if(/^Metadata\/plate_\d+_small\.png$/i.test(name)&&length<160000&&screens.length<24){
   screens.push(name);return true
  }
  return /^Metadata\/model_settings\.config$/i.test(name)&&length<1024*1024
 })
 if(!pages.length)return null
 const config=Object.keys(files).find(k=>/model_settings\.config$/i.test(k))
 const plates=config?infoXML(strFromU8(files[config])).plates:[]
 for(let p of pages){
  p.label=plates[p.plate-1]?.name||'Druckplatte '+p.plate
  const pic=screens.find(k=>k.toLowerCase()==='metadata/plate_'+p.plate+'_small.png')
  if(pic){
   const b=files[pic],v=new DataView(b.buffer,b.byteOffset,b.byteLength)
   if(b.length>24&&v.getUint32(0)===0x89504e47&&v.getUint32(4)===0x0d0a1a0a&&v.getUint32(16)<=512&&v.getUint32(20)<=512)p.image=b
  }
 }
 return {model,pages:pages.sort((a,b)=>a.plate-b.plate)}
}
export function readProgram(data,name){
 if(!gcodePath.test(name))throw Error('Unbekannter Platteneintrag.')
 const file=unpack(data,n=>n===name)[name]
 if(!file?.length)throw Error('Die gewählte Platte enthält keine Druckdatei.')
 return strFromU8(file)
}
export function read3MF(data){
 const files=unpack(data,name=>/\.model$|^_rels\/\.rels$|^Metadata\/(?:model_settings\.config|project_settings\.config|studio\.json|Slic3r_PE(?:_model)?\.config|(?:Slic3r_PE_)?layer_heights_profile\.txt|(?:Prusa_Slicer_)?layer_config_ranges\.xml)$/i.test(name))
 const names=new Map(Object.keys(files).map(k=>[k.toLocaleLowerCase(),k]))
 const exists=name=>names.get(name.toLocaleLowerCase())
 const text=name=>files[exists(name)]?strFromU8(files[exists(name)]):''
 const rel=[...text('_rels/.rels').matchAll(/<Relationship\b([^>]*)>/ig)].map(m=>attrs(m[1])).find(x=>x.Type?.endsWith('/3dmodel'))
 const path=exists(normalize(rel?.Target||'3D/3dmodel.model'))||[...names.values()].find(x=>x.endsWith('.model'))
 if(!path)throw Error('Das 3MF enthält keine Modelle.')
 const cache=new Map(),warnings=new Set()
 const {scheme,colors}=projectConfig(text)
 let native
 const studio=text('Metadata/studio.json')
 if(studio)try{const s=JSON.parse(studio);if(s.version===2&&Array.isArray(s.models))native=s}catch{}
 const info=infoXML(text('Metadata/model_settings.config')||text('Metadata/Slic3r_PE_model.config'))
 const curves=heightCurves(text('Metadata/layer_heights_profile.txt')||text('Metadata/Slic3r_PE_layer_heights_profile.txt'))
 const sections=profileSections(text('Metadata/layer_config_ranges.xml')||text('Metadata/Prusa_Slicer_layer_config_ranges.xml'))
 function get(file){
  if(cache.has(file))return cache.get(file)
  let src=text(file)
  if(!src)throw Error('3MF-Komponente fehlt.')
  src=src.replace(/<!--[\s\S]*?-->/g,'').replace(/<(\/?)[\w-]+:(?=model\b|object\b|components?\b|build\b|item\b|vertex\b|triangle\b)/g,'<$1')
  const obj=shapeXML(src)
  cache.set(file,obj)
  return obj
 }
 const root=get(path)
 const parts=[],counts=new Map()
 let total=0
 for(let [index,it] of root.instances.entries()){
  let idx=counts.get(it.objectid)||0
  counts.set(it.objectid,idx+1)
  const plate=Math.max(0,info.plates.findIndex(x=>x.instances.includes(it.objectid+':'+idx)))
  const objInfo=info.objects.get(it.objectid)||{}
  let partNo=0,hasBody=false
  const ordinal=objInfo.index||index+1
  const group='assembly-'+index
  function walk(file,id,matrices,stack){
   const key=file+'#'+id
   if(stack.includes(key)||stack.length>28||parts.length>2000)throw Error('Ungültige Bauteilstruktur in der 3MF-Datei.')
   const obj=get(file).objects.get(id)
   if(!obj)throw Error('Fehlendes 3MF-Objekt.')
   if(obj.parts.length){
    for(let sub of obj.parts)walk(normalize(sub.path,file),sub.objectid,[matrix(sub.transform),...matrices],[...stack,key])
    return
   }
   const data=obj.data??=parseMesh(obj,colors,warnings)
   total+=data.points.length/9
   if(total>8500000)throw Error('Zu viele 3MF-Dreiecke.')
   let p=data.points
   for(let i=0;i<matrices.length;i++)p=transform(p,matrices[i],i===matrices.length-1?root.unit:1)
   const flip=matrices.filter(reflected).length%2===1
   function add(points,paint,part={}){
    const props=native?.models[parts.length]
    const body=!hasBody&&(!part.role||part.role==='part')
    if(body)hasBody=true
    const m=readProperties(props||{
     name:part.name||obj.a.name||objInfo.name||'Teil '+(parts.length+1),role:part.role,slot:part.slot||objInfo.slot||data.slot||1,
     group,paint,printable:it.printable!=='0',volumeSettings:part.volumeSettings,
     settings:body?objInfo.settings:null,ranges:body?sections.get(ordinal):null,heights:body?curves.get(ordinal):null
    },points.length/9)
    if(flip&&m.paint.detail)flipPaint(m.paint)
    parts.push({...m,plate,points})
   }
   if(objInfo.divided&&objInfo.parts?.length){
    let start=0
    for(let sub of objInfo.parts){
     if(sub.first!==start||!Number.isInteger(sub.last)||sub.last<start||sub.last>=p.length/9||parts.length>=2000)throw Error('Ungültiger Dreiecksbereich in der 3MF-Datei.')
     add(p.slice(start*9,(sub.last+1)*9),slicePaint(data.paint,start,sub.last),sub)
     start=sub.last+1
    }
    if(start!==p.length/9)throw Error('Die Bauteile des 3MF sind unvollständig.')
   }else{
    const part=objInfo.parts?.find(x=>x.id===id)||objInfo.parts?.[partNo]
    partNo++
    add(p,data.paint,part)
   }
  }
  walk(normalize(it.path,path),it.objectid,[matrix(it.transform)],[])
 }
 if(!parts.length)throw Error('Keine Bauteile in der 3MF-Datei gefunden.')
 return {parts,plateNames:info.plates.map(p=>p.name),plateSettings:info.plates.map(p=>p.settings),scheme,colors,setup:native?readSetup(native):null,events:readToolEvents(native?.events),tower:native?.tower,warnings:[...warnings]}
}
