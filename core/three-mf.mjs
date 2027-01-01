import {strFromU8} from '../lib/fflate.js'
import {readProperties} from './archive.mjs'
import {unpack3MF as unpack,modelExtensions} from './three-mf-integrity.mjs'
import {MAX_PLATES,MAX_PARTS,MAX_TRIANGLES,gridOrigin,gridApplies,projectBed,cleanName,readTower,readStudio} from './plate-exchange.mjs'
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
  for(let k=0;k<3;k++){
   dest[i+k]=(M[k]*p[i]+M[k+3]*p[i+1]+M[k+6]*p[i+2]+M[k+9])*unit
   if(!Number.isFinite(dest[i+k])||Math.abs(dest[i+k])>1e8)throw Error('Ungültige Koordinaten nach 3MF-Transformation.')
  }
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
 const objects=new Map(),plates=[],plateIds=new Set()
 for(let m of text.matchAll(/<object\b([^>]*)>([\s\S]*?)<\/object>/gi)){
  const a=attrs(m[1]),values=metadata(m[2].split(/<(?:part|volume)\b/i)[0])
  const o={name:values.name,slot:+values.extruder||null,settings:projectOptions(values),parts:[],index:objects.size+1}
  for(let match of m[2].matchAll(/<(part|volume)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/gi)){
   const attr=attrs(match[2]),data=metadata(match[3]||'')
   const kind=attr.subtype||data.volume_type||(data.modifier==='1'?'modifier':'normal_part')
   const role=({modifier_part:'modifier',modifier:'modifier',parameter_modifier:'modifier',negative_volume:'negative',negative_part:'negative',support_blocker:'block',support_enforcer:'enforce',__proto__:null})[kind]||'part'
   o.parts.push({id:attr.id,name:data.name,slot:+data.extruder||null,role,volumeSettings:projectOptions(data),first:+attr.firstid,last:+attr.lastid})
   if(match[1].toLowerCase()==='volume')o.divided=true
  }
  if(objects.has(a.id)||objects.size>=MAX_PARTS)throw Error('Doppelte oder zu viele 3MF-Objektprofile.')
  objects.set(a.id,o)
 }
 for(let m of text.matchAll(/<plate\b[^>]*?(?:\/>|>([\s\S]*?)<\/plate>)/gi)){
  const body=m[1]||'',d=metadata(body.split(/<model_instance\b/i)[0])
  const id=+(d.plater_id??d.plate_id??plates.length+1),instances=[]
  if(!Number.isInteger(id)||id<1||id>9999||plateIds.has(id)||plates.length>=MAX_PLATES)throw Error('Doppelte oder ungültige 3MF-Plattennummer.')
  plateIds.add(id)
  for(let a of body.matchAll(/<model_instance\b[^>]*>([\s\S]*?)<\/model_instance>/gi)){
   const data=metadata(a[1])
   if(!data.object_id)continue
   if(instances.length>=MAX_PARTS)throw Error('Zu viele 3MF-Instanzen.')
   instances.push(data.object_id+':'+(data.instance_id??'0'))
  }
  plates.push({id,name:cleanName(d.plater_name||d.plate_name)||'Druckplatte '+id,instances,settings:projectOptions(d)})
 }
 plates.sort((a,b)=>a.id-b.id)
 const placement=new Map()
 for(const [index,plate] of plates.entries())for(const key of plate.instances){
  if(placement.has(key)&&placement.get(key)!==index)throw Error('Eine 3MF-Instanz ist mehreren Platten zugeordnet.')
  placement.set(key,index)
 }
 return {objects,plates,placement}
}
function normalize(name,base=''){
 if(!name)return base
 let raw
 try{raw=decodeURIComponent(name).replaceAll('\\','/')}catch{throw Error('Ungültiger 3MF-Pfad.')}
 if(/[:\x00-\x1f]/.test(raw)||raw.startsWith('//'))throw Error('Externe 3MF-Verweise sind nicht erlaubt.')
 const pieces=raw.startsWith('/')?[]:base.split('/').slice(0,-1)
 for(let s of raw.split('/')){
  if(!s||s==='.')continue
  if(s==='..'){if(!pieces.length)throw Error('Ungültiger 3MF-Pfad.');pieces.pop()}
  else pieces.push(s)
 }
 return pieces.join('/')
}
function shapeXML(text,requiredColors){
 const maps=new Map(),units={micron:.001,millimeter:1,centimeter:10,meter:1000,inch:25.4,foot:304.8}
 const unitName=attrs(text.match(/<model\b([^>]*)>/i)?.[1]||'').unit||'millimeter'
 if(!Object.hasOwn(units,unitName))throw Error('Unbekannte 3MF-Maßeinheit.')
 const unit=units[unitName]
 for(let g of text.matchAll(/<(?:\w+:)?(basematerials|colorgroup)\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?\1>/gi)){
  const list=[]
  for(let m of g[3].matchAll(/<(?:\w+:)?(?:base|color)\b([^>]+)>/gi)){
   const item=attrs(m[1]);list.push((item.displaycolor||item.color||'').slice(0,7))
  }
  const id=attrs(g[2]).id
  if(maps.has(id))throw Error('Doppelte 3MF-Materialnummer.')
  maps.set(id,list)
 }
 const objects=new Map()
 for(let m of text.matchAll(/<object\b([^>]*)>([\s\S]*?)<\/object>/gi)){
  const a=attrs(m[1]),parts=[...m[2].matchAll(/<component\b([^>]*)>/gi)].map(x=>attrs(x[1]))
  if(!a.id||objects.has(a.id))throw Error('Doppelte oder fehlende 3MF-Objektnummer.')
  objects.set(a.id,{a,parts,mesh:m[2],maps,requiredColors})
 }
 const build=text.match(/<build\b[^>]*>([\s\S]*?)<\/build>/i)?.[1]||''
 const instances=[...build.matchAll(/<item\b([^>]*)>/gi)].map(x=>attrs(x[1]))
 return {objects,unit,instances}
}
function parseMesh({a,mesh,maps,requiredColors},colors,warnings){
 let verts=[]
 const colorIndex=(c,index)=>{
  if(!/^#[a-f\d]{6}$/i.test(c||''))return 0
  let value=c.toUpperCase(),i=colors.indexOf(value)
  if(Number.isInteger(index)&&colors[index]===value)return index+1
  if(i<0){
   if(colors.length>=32){
    if(requiredColors)throw Error('Die erforderliche 3MF-Farbpalette hat mehr als 32 Farben.')
    warnings.add('Einzelne Farben überschreiten die Grenze von 32 Filamentplätzen.')
    return 0
   }
   colors.push(value);i=colors.length-1
  }
  return i+1
 }
 const defSlot=colorIndex(maps.get(a.pid)?.[+a.pindex||0],+a.pindex||0)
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
  const override=colorIndex(maps.get(m.pid??a.pid)?.[+m.p1],+m.p1)
  if(m.p2!=null&&m.p2!==m.p1||m.p3!=null&&m.p3!==m.p1){
   if(requiredColors)throw Error('Erforderliche 3MF-Farbverläufe lassen sich keinem Filamentplatz zuordnen.')
   warnings.add('Bei Farbverläufen gilt die erste Eckfarbe je Dreieck.')
  }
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
 const vector=x=>Array.isArray(x)?x.slice(0,MAX_PLATES):typeof x==='string'?x.split(/[;,|]/).slice(0,MAX_PLATES):[]
 const tx=vector(data.wipe_tower_x),ty=vector(data.wipe_tower_y)
 const towerAt=index=>tx[index]!=null&&ty[index]!=null?readTower({x:+tx[index],y:+ty[index]}):null
 return {colors,scheme,bed:projectBed(data.printable_area||data.bed_shape),towerAt}
}
// Imported custom commands are opaque. Read only the typed pause or tool
// change and its numerical coordinates. Never return gcode/extra attributes.
function plateActions(text,warnings){
 const result=new Map()
 if(!text)return result
 const blocks=[...text.matchAll(/<plate\b[^>]*>([\s\S]*?)<\/plate>/gi)]
 if(blocks.length>MAX_PLATES)throw Error('Zu viele 3MF-Aktionslisten.')
 if(!blocks.length)blocks.push([null,text])
 let ignored=0
 for(const [index,[,body]] of blocks.entries()){
  const id=+(attrs(body.match(/<plate_info\b([^>]*)>/i)?.[1]||'').id??index+1)
  if(!Number.isInteger(id)||id<1||id>9999||result.has(id))throw Error('Ungültige 3MF-Schichtzuordnung.')
  const events=[]
  for(let tag of body.matchAll(/<layer\b([^>]*)>/gi)){
   const attr=attrs(tag[1]),z=+attr.top_z,tool=+attr.extruder
   if(events.length>=1000)throw Error('Zu viele Schichtaktionen in der 3MF-Datei.')
   if(!Number.isFinite(z)||z<.01||z>=10000){ignored++;continue}
   if(attr.type==='1')events.push({type:'pause',z,tool:1})
   else if(attr.type==='2'&&Number.isInteger(tool)&&tool>=1&&tool<=32)events.push({type:'tool',z,tool})
   else ignored++
  }
  result.set(id,events.sort((a,b)=>a.z-b.z))
 }
 if(ignored)warnings.add('Eigene Befehle und unbekannte Schichtaktionen wurden ausgelassen.')
 return result
}
function preview(bytes){
 if(!bytes||bytes.length<32||bytes.length>512*1024)return
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 if(v.getUint32(0)!==0x89504e47||v.getUint32(4)!==0x0d0a1a0a||v.getUint32(8)!==13||v.getUint32(12)!==0x49484452)return
 if(v.getUint32(16)>0&&v.getUint32(16)<=512&&v.getUint32(20)>0&&v.getUint32(20)<=512)return bytes
}
function matchesStudio(native,info,root){
 if(native.version===2)return info.plates.length<=1
 if(native.plates.length!==info.plates.length||info.plates.some((p,i)=>p.id!==i+1))return false
 const visited=new Set()
 for(const item of root.instances){
  const assembly=root.objects.get(item.objectid)
  if(!assembly?.parts.length||item.path)return false
  for(const part of assembly.parts){
   const metadata=native.parts.get(part.objectid)
   if(!metadata||part.path||visited.has(part.objectid)||metadata.assembly!==item.objectid||metadata.plate!==info.placement.get(item.objectid+':0'))return false
   visited.add(part.objectid)
  }
 }
 return visited.size===native.parts.size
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
  p.label=plates.find(v=>v.id===p.plate)?.name||'Druckplatte '+p.plate
  const pic=screens.find(k=>k.toLowerCase()==='metadata/plate_'+p.plate+'_small.png')
  if(pic)p.image=preview(files[pic])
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
 let small=0,covers=0
 const files=unpack(data,(name,length)=>{
  if(/\.model$/i.test(name))return true
  if(/^Metadata\/plate_\d{1,4}_small\.png$/i.test(name))return length<=160000&&(small+=length)<=20*1024**2
  if(/^Metadata\/(?:plate_\d{1,4}|thumbnail)\.png$/i.test(name))return length<=512*1024&&(covers+=length)<=5*1024**2
  if(!/^_rels\/\.rels$|^Metadata\/(?:model_settings\.config|project_settings\.config|studio\.json|Slic3r_PE(?:_model)?\.config|(?:Slic3r_PE_)?layer_heights_profile\.txt|(?:Prusa_Slicer_)?layer_config_ranges\.xml|(?:Prusa_Slicer_|Slic3r_PE_)?custom_gcode_per_(?:layer|print_z)\.xml)$/i.test(name))return false
  if(length>16*1024**2)throw Error('Die 3MF-Projektangaben sind zu groß.')
  return true
 })
 const names=new Map(Object.keys(files).map(k=>[k.toLowerCase(),k]))
 if(names.size!==Object.keys(files).length)throw Error('Mehrdeutige Dateinamen im 3MF-Archiv.')
 const exists=name=>names.get(name.toLowerCase())
 const bytes=name=>files[exists(name)]
 const text=name=>{
  const b=bytes(name)
  if(!b)return ''
  const value=strFromU8(b)
  if(/(?:\.json|project_settings\.config|Slic3r_PE\.config|\.txt)$/i.test(name))return value
  if(/<!DOCTYPE\b|<!ENTITY\b/i.test(value))throw Error('Das 3MF enthält nicht unterstützte XML-Deklarationen.')
  return value.replace(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>/g,'')
 }
 const rel=[...text('_rels/.rels').matchAll(/<Relationship\b([^>]*)>/ig)].map(m=>attrs(m[1])).find(x=>x.Type?.endsWith('/3dmodel'))
 if(rel?.TargetMode?.toLowerCase()==='external')throw Error('Externe 3MF-Verweise sind nicht erlaubt.')
 const path=exists(normalize(rel?.Target||'3D/3dmodel.model'))||[...names.values()].find(x=>/\.model$/i.test(x))
 if(!path)throw Error('Das 3MF enthält keine Modelle.')
 const cache=new Map(),warnings=new Set(),recommended=new Set()
 const {scheme,colors,bed,towerAt}=projectConfig(text)
 let native=readStudio(text('Metadata/studio.json'),warnings)
 const info=infoXML(text('Metadata/model_settings.config')||text('Metadata/Slic3r_PE_model.config'))
 const curves=heightCurves(text('Metadata/layer_heights_profile.txt')||text('Metadata/Slic3r_PE_layer_heights_profile.txt'))
 const sections=profileSections(text('Metadata/layer_config_ranges.xml')||text('Metadata/Prusa_Slicer_layer_config_ranges.xml'))
 function get(file){
  if(cache.has(file))return cache.get(file)
  let src=text(file)
  if(!src)throw Error('3MF-Komponente fehlt.')
  const model=modelExtensions(src,attrs,recommended)
  const obj=shapeXML(model.text,model.requiredColors)
  cache.set(file,obj)
  return obj
 }
 const root=get(path)
 if(native&&!matchesStudio(native,info,root)){
  warnings.add('Das eingebettete Profil passt nicht mehr zur Geometrie und wurde ausgelassen.')
  native=null
 }
 const actionPath=[...names.values()].find(k=>/custom_gcode_per_(?:layer|print_z)\.xml$/i.test(k))
 const actions=plateActions(!native&&actionPath?text(actionPath):'',warnings)
 const sheets=(info.plates.length?info.plates:[{id:1,name:'Druckplatte 1',settings:{}}]).map((plate,index)=>{
  const meta=native?.plates[index],id=plate.id
  const image=preview(bytes('Metadata/plate_'+id+'_small.png'))||preview(bytes('Metadata/plate_'+id+'.png'))||(!index?preview(bytes('Metadata/thumbnail.png')):null)
  return {id,name:meta?.name||plate.name,settings:plate.settings,origin:meta?.origin||[0,0],processProfile:meta?.processProfile||null,...(meta?.materialProfile?{materialProfile:meta.materialProfile}:{}),
   events:meta?.events||actions.get(id)||[],tower:meta?meta.tower:towerAt(id-1),image}
 })
 const parts=[],counts=new Map()
 const onPlate=sheets.map(()=>[])
 let total=0
 for(let [index,it] of root.instances.entries()){
  let idx=counts.get(it.objectid)||0
  counts.set(it.objectid,idx+1)
  const assignment=info.placement.get(it.objectid+':'+idx)
  const plate=assignment??0
  if(assignment==null&&sheets.length>1)warnings.add('Objekte ohne eindeutige Plattenzuordnung liegen auf der ersten Platte. Positionen prüfen.')
  const objInfo=info.objects.get(it.objectid)||{}
  let partNo=0,hasBody=false
  const ordinal=objInfo.index||index+1
  const group='assembly-'+index
  function walk(file,id,matrices,stack){
   const key=file+'#'+id
   if(stack.includes(key)||stack.length>28||parts.length>=MAX_PARTS)throw Error('Ungültige Bauteilstruktur in der 3MF-Datei.')
   const obj=get(file).objects.get(id)
   if(!obj)throw Error('Fehlendes 3MF-Objekt.')
   if(obj.parts.length){
    for(let sub of obj.parts)walk(normalize(sub.path,file),sub.objectid,[matrix(sub.transform),...matrices],[...stack,key])
    return
   }
   const data=obj.data??=parseMesh(obj,colors,warnings)
   total+=data.points.length/9
   if(total>MAX_TRIANGLES)throw Error('Zu viele 3MF-Dreiecke.')
   let p=data.points
   for(let i=0;i<matrices.length;i++)p=transform(p,matrices[i],i===matrices.length-1?root.unit:1)
   const flip=matrices.filter(reflected).length%2===1
   function add(points,paint,part={}){
    const legacy=native?.models?.[parts.length]
    const props=native?.parts?.get(id)
    const body=!hasBody&&(!part.role||part.role==='part')
    if(body)hasBody=true
    const m=readProperties(legacy||{
     name:part.name||obj.a.name||objInfo.name||'Teil '+(parts.length+1),role:part.role,slot:props?.slot||part.slot||objInfo.slot||data.slot||1,
     group:props&&!props.grouped?null:group,paint,printable:!['0','false'].includes(it.printable),volumeSettings:props?.volumeSettings??part.volumeSettings,
     ears:props?.ears,settings:props?.settings??(body?objInfo.settings:null),ranges:props?.ranges??(body?sections.get(ordinal):null),heights:body?curves.get(ordinal):null
    },points.length/9)
    if(flip&&m.paint.detail)flipPaint(m.paint)
    const model={...m,plate,points}
    parts.push(model)
    onPlate[plate].push(model)
   }
   if(objInfo.divided&&objInfo.parts?.length){
    let start=0
    for(let sub of objInfo.parts){
     if(sub.first!==start||!Number.isInteger(sub.last)||sub.last<start||sub.last>=p.length/9||parts.length>=MAX_PARTS)throw Error('Ungültiger Dreiecksbereich in der 3MF-Datei.')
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
  const build=matrix(it.transform).slice()
  build[9]-=sheets[plate].origin[0]/root.unit
  build[10]-=sheets[plate].origin[1]/root.unit
  walk(normalize(it.path,path),it.objectid,[build],[])
 }
 if(!parts.length)throw Error('Keine Bauteile in der 3MF-Datei gefunden.')
 if(!native&&sheets.length>1){
  if(!bed)warnings.add('Die Datei enthält keine Bettmaße. Die ursprünglichen Koordinaten bleiben erhalten. Positionen prüfen.')
  const count=sheets.at(-1).id
  for(let [index,sheet] of sheets.entries()){
   const origin=gridOrigin(sheet.id-1,count,bed)
   if(!gridApplies(onPlate[index],bed,origin))continue
   sheet.origin=origin
   for(const {points:p} of onPlate[index])for(let i=0;i<p.length;i+=3){p[i]-=origin[0];p[i+1]-=origin[1]}
  }
 }
 return {parts,sheets,current:native?.current||0,plateNames:info.plates.map((p,i)=>sheets[i].name),plateSettings:sheets.map(p=>p.settings),scheme,colors,
  setup:native?.setup||null,events:sheets[0].events,tower:sheets[0].tower,warnings:[...warnings],recommended:[...recommended],knownBed:!!bed}
}
