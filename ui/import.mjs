import {lx} from './language.mjs'
import {otherOrcaPreset,orcaFile} from '../core/orca-files.mjs'
import {materialAt} from '../core/variant.mjs'
import {normalizePreset} from '../core/options.mjs'
import {planPalette,applyTargets,translateCollection} from './palette.mjs'
import {choosePacket,importProcess,scaleLocal} from './interchange.mjs'
import {importPlates} from './plate-exchange.mjs'
import {MAX_PLATES} from '../core/plate-exchange.mjs'
import {filterObject} from '../core/interchange.mjs'
import * as T from 'three'
import {STLLoader} from '../lib/STLLoader.js'
import {OBJLoader} from '../lib/OBJLoader.js'
import {PLYLoader} from '../lib/loaders/PLYLoader.js'
import {AMFLoader} from '../lib/loaders/AMFLoader.js'
import {GLTFLoader} from '../lib/loaders/GLTFLoader.js'
import {SVGLoader} from '../lib/loaders/SVGLoader.js'
import {unpack} from '../core/archive.mjs'
import {extent} from '../core/inspect.mjs'
import {readMask,remapSlots} from '../core/annotations.mjs'
import {S,h,api,$,uid,clamp,clone,toast,err,call,run,emit,ask,modal,field,numberInput,confirmFoot,opt,ic,cleanName} from './base.mjs'
import {working,task,progress} from './tasks.mjs'
import {plateLabel} from './sidebar.mjs'
import {normalizeMachine,materialOptions} from '../core/machine.mjs'
import {customBed} from '../core/bed.mjs'
import {bed,makeModel,newPlate,fit,ground,center,shift,combined,grouped,world,allPoints,select,appendModels,edit,changed,record,putSetup,defaultSetup,meta,transformed,shownSlots} from './document.mjs'
const decode=bytes=>new TextDecoder().decode(bytes)
const binary=b=>b.buffer.byteLength===b.byteLength?b.buffer:b.slice().buffer
export function geometryPoints(g,matrix=null){
 if(!g?.attributes.position||g.attributes.position.count<3)throw Error(lx('Das Objekt hat keine Dreiecke.'))
 const p=g.index?g.toNonIndexed():g,attr=p.getAttribute('position')
 if(attr.count>6000000)throw Error(lx('Höchstens zwei Millionen Dreiecke je Modell.'))
 let a=attr.array
 if(attr.isInterleavedBufferAttribute||attr.itemSize!==3){
  a=new Float32Array(attr.count*3)
  for(let i=0;i<attr.count;i++){a[i*3]=attr.getX(i);a[i*3+1]=attr.getY(i);a[i*3+2]=attr.getZ(i)}
 }
 if(a.length%9)throw Error(lx('Diese Datei enthält keine Dreiecksflächen.'))
 return matrix?transformed(a,matrix):new Float32Array(a)
}
function sceneParts(root,scale){
 const list=[]
 root.updateMatrixWorld(true)
 root.traverse(obj=>{
  if(!obj.isMesh)return
  let m=obj.matrixWorld.clone()
  if(scale)m.premultiply(scale)
  const data=geometryPoints(obj.geometry,m)
  const material=Array.isArray(obj.material)?obj.material[0]:obj.material
  let color=material?.color&&material.color.getHex()!==0xffffff?'#'+material.color.getHexString().toUpperCase():null
  list.push({name:obj.name,points:data,color})
  obj.geometry?.dispose();material?.dispose()
 })
 return list
}
function parseOFF(text){
 const lines=text.split(/\r?\n/).map(x=>x.replace(/#.*/,'').trim()).filter(Boolean)
 if(!/^OFF\b/.test(lines[0]))throw Error(lx('Ungültiger OFF-Kopf.'))
 const start=lines[0]==='OFF'?1:0
 const [nv,nf]=lines[start].replace(/^OFF\s*/,'').split(/\s+/).map(Number)
 if(!(nv>0&&nf>0&&nf<2000000&&nv<6000000))throw Error(lx('OFF-Größe prüfen.'))
 const v=lines.slice(start+1,start+1+nv).map(x=>x.split(/\s+/).slice(0,3).map(Number))
 const p=[]
 for(let line of lines.slice(start+1+nv,start+1+nv+nf)){
  let [n,a,...r]=line.split(/\s+/).map(Number)
  for(let j=0;j<n-2;j++){
   if(!v[a]||!v[r[j]]||!v[r[j+1]]||p.length>=18000000)throw Error(lx('Ungültige OFF-Fläche.'))
   p.push(...v[a],...v[r[j]],...v[r[j+1]])
  }
 }
 return new Float32Array(p)
}
export function vectorModel(text,thickness=2){
 if(/<!DOCTYPE|<!ENTITY|<script|<foreignObject|<image|(?:xlink:)?href\s*=\s*['"](?!#)/i.test(text.replace(/<!DOCTYPE\s+svg\s+PUBLIC[^>]*>/i,'')))throw Error(lx('Nur eigenständige SVG-Pfade ohne Einbettungen sind möglich.'))
 const loader=new SVGLoader()
 loader.defaultDPI=96;loader.defaultUnit='px'
 const {paths,xml}=loader.parse(text)
 const view=xml?.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number)
 function length(s){if(!s||s.includes('%'))return 0;return parseFloat(s)*(s.includes('mm')?1:s.includes('cm')?10:s.includes('in')?25.4:25.4/96)}
 const sx=view?.[2]&&length(xml.getAttribute('width'))?length(xml.getAttribute('width'))/view[2]:25.4/96
 const sy=view?.[3]&&length(xml.getAttribute('height'))?length(xml.getAttribute('height'))/view[3]:sx
 let rows=[]
 for(let p of paths){
  const shapes=SVGLoader.createShapes(p)
  if(!shapes.length)continue
  let g=new T.ExtrudeGeometry(shapes,{depth:thickness,bevelEnabled:false,curveSegments:12})
  rows.push({points:geometryPoints(g,new T.Matrix4().makeScale(sx,-sy,1)),color:'#'+p.color.getHexString()})
  g.dispose()
 }
 return rows
}
export function reliefPixels(pixels,w,h,{width=100,min=.8,max=3.2,invert=false}={}){
 const dx=width/(w-1),value=i=>{
  const c=.2126*pixels[i*4]+.7152*pixels[i*4+1]+.0722*pixels[i*4+2]
  return min+(invert?c:255-c)/255*(max-min)
 }
 const out=new Float32Array(((w-1)*(h-1)*2+6*(w-1)+6*(h-1))*9)
 let t=0
 const point=(x,y,bottom=false)=>[x*dx,y*dx,bottom?0:value((h-1-y)*w+x)]
 const tri=(a,b,c)=>{out.set(a,t);out.set(b,t+3);out.set(c,t+6);t+=9}
 const quad=(a,b,c,d)=>{tri(a,b,c);tri(a,c,d)}
 for(let j=0;j<h-1;j++)for(let i=0;i<w-1;i++)quad(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1))
 const wall=(i,j,x,y)=>{
  quad(point(i,j,true),point(x,y,true),point(x,y),point(i,j))
  tri([width/2,(h-1)*dx/2,0],point(x,y,true),point(i,j,true))
 }
 for(let i=0;i<w-1;i++){wall(i,0,i+1,0);wall(i+1,h-1,i,h-1)}
 for(let j=0;j<h-1;j++){wall(w-1,j,w-1,j+1);wall(0,j+1,0,j)}

 return out
}
async function relief(bytes){
 let bitmap=await createImageBitmap(new Blob([bytes]))
 const a=await new Promise(resolve=>{
  let values=null
  modal({title:lx('Bild als Relief'),subtitle:lx('Dunkle Bildbereiche werden dicker. Gut für eine hinterleuchtete Lithophanie.'),icon:'image',width:490,body:
   field(lx('Breite'),numberInput('width',100,5,500,'any','mm','required'))+'<div class="grid2 mt">'+field(lx('Dünnste Stelle'),numberInput('min',.8,.2,20,.05,'mm','required'))+field(lx('Dickste Stelle'),numberInput('max',3.2,.3,100,.05,'mm','required'))+'</div><div class="grid2 mt">'+field(lx('Auflösung'),'<select name="steps"><option>160</option><option selected>280</option><option>420</option><option>600</option></select>')+('<label class="row"><input type="checkbox" name="invert">'+lx('Invertieren')+'</label></div>'),
   foot:confirmFoot(lx('Relief erzeugen')),submit:f=>{
    if(+f.get('min')>=+f.get('max'))throw Error(lx('Die dickste Stelle muss größer sein als die dünnste.'))
    values={width:+f.get('width'),min:+f.get('min'),max:+f.get('max'),steps:+f.get('steps'),invert:f.has('invert')}
   },onClose:()=>resolve(values)})
 })
 if(!a){bitmap.close();throw Error(lx('Abgebrochen'))}
 const scale=a.steps/Math.max(bitmap.width,bitmap.height)
 let w=Math.max(2,Math.round(bitmap.width*scale)),h=Math.max(2,Math.round(bitmap.height*scale)),canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 const c=canvas.getContext('2d',{willReadFrequently:true})
 c.fillStyle='#fff';c.fillRect(0,0,w,h);c.drawImage(bitmap,0,0,w,h);bitmap.close()
 return reliefPixels(c.getImageData(0,0,w,h).data,w,h,a)
}
export async function decodeFile(file){
 const bytes=file.data instanceof Uint8Array?file.data:new Uint8Array(file.data)
 const name=file.name.replace(/\.[^.]+$/,'')
 const ext=file.name.split('.').pop().toLowerCase()
 let parts=[]
 if(ext==='slicer')return {project:await task('unpack',bytes)}
 if(['gcode','gco','g'].includes(ext))return {external:decode(bytes),name:file.name}
 if(ext==='3mf'){
  const packet=await choosePacket(bytes,file.name)
  if(packet)return packet
  return {...await task('mf',bytes),name:name.replace(/\.gcode$/i,'')}
 }
 if(ext==='stl')parts=[{points:geometryPoints(new STLLoader().parse(binary(bytes)))}]
 else if(ext==='obj')parts=sceneParts(new OBJLoader().parse(decode(bytes)))
 else if(ext==='ply')parts=[{points:geometryPoints(new PLYLoader().parse(binary(bytes)))}]
 else if(ext==='off')parts=[{points:parseOFF(decode(bytes))}]
 else if(ext==='amf'){
  const files=bytes[0]===0x50&&bytes[1]===0x4b?unpack(bytes,n=>n.toLowerCase().endsWith('.amf')):null
  const body=files?Object.values(files)[0]:bytes
  if(!body)throw Error(lx('Keine AMF-Datei im Archiv.'))
  parts=sceneParts(new AMFLoader().parse(binary(body)))
 }
 else if(ext==='glb'){
  const manager=new T.LoadingManager()
  manager.setURLModifier(u=>{if(!/^(?:blob:|data:)/.test(u))throw Error(lx('Externe GLB-Inhalte können nicht geladen werden.'));return u})
  const gltf=await new GLTFLoader(manager).parseAsync(binary(bytes),'')
  parts=sceneParts(gltf.scene,new T.Matrix4().makeRotationX(Math.PI/2).multiply(new T.Matrix4().makeScale(1000,1000,1000)))
 }
 else if(ext==='svg')parts=vectorModel(decode(bytes))
 else if(['step','stp','igs','iges','brep','brp'].includes(ext)){
  parts=await task('cad',{ext,bytes,quality:S.config.tolerance??.08})
  for(let m of parts)if(m.color)m.color='#'+new T.Color(...m.color).getHexString()
 }
 else if(['jpg','jpeg','png','bmp','webp'].includes(ext))parts=[{points:await relief(bytes)}]
 else throw Error(lx('Unbekanntes Format .')+ext)
 if(!parts?.length)throw Error(lx('Die Datei enthält keine druckbaren Flächen.'))
 const colors=[],group=parts.length>1?uid():null
 for(let [i,m] of parts.entries()){
  m.group=group
  m.name=m.name||name+(parts.length>1?' '+(i+1):'')
  if(m.color){
   if(!colors.includes(m.color))colors.push(m.color)
   m.slot=colors.indexOf(m.color)+1
  }
 }
 return {name,parts,colors}
}
function setupAllowed(e,s){
 const message=[]
 if(!e.processes.some(x=>x.name===s.process))message.push(lx('Druckprofil'))
 if(!s.tools.length||s.tools.length>e.cap||s.tools.some(x=>!e.filaments.includes(x.material)))message.push('Filament')
 if(s.machine)s.machine=normalizeMachine(e,s.machine)
 return message
}
function convertSlots(models){
 let lost=false
 const safe=x=>{if(x&&x<=S.setup.tools.length)return x;lost=true;return 1}
 for(let m of models){
  m.slot=safe(m.slot)
  if(m.paint)remapSlots(m.paint,safe)
 }
 return lost
}
function giveIds(models){
 const map=new Map()
 for(let m of models){
  m.id=uid()
  if(m.group){if(!map.has(m.group))map.set(m.group,uid());m.group=map.get(m.group)}
 }
 return models
}
export async function restoreDoc(doc,{recovered=false,exchange=false}={}){
 let id=doc.setup.id
 const present=S.boot.catalog.find(x=>x.id===id&&!x.block)
 if(!present){
  if(!await ask(lx('Druckerprofil fehlt'),lx('Mit dem aktiven Profil „')+S.meta.machine+lx('“ öffnen? Prüfe danach Position, Farben und Prozesse.'),lx('Mit aktuellem Profil öffnen')))return false
  id=S.meta.id
 }
 const e=await meta(id)
 let issues=present?setupAllowed(e,doc.setup):[lx('Druckerprofil')]
 const optional=doc.plates.filter(p=>p.materialProfile)
 const rejected=optional.filter(p=>!present||p.materialProfile.tools.length!==doc.setup.tools.length||
  p.materialProfile.tools.length>e.cap||p.materialProfile.tools.some((t,i)=>!materialAt(e,t.material,i+1)))
 if(rejected.length){
  if(!await ask(lx('Materialprofile fehlen'),rejected.map(p=>p.name).join(', ')+' · '+lx('Die Plattenbelegung passt nicht zum Drucker. Projektmaterial verwenden und vor dem Slicen prüfen?'),lx('Projektmaterial verwenden')))return false
  for(const p of rejected)delete p.materialProfile
  issues.push(lx('Filamentwerte'))
 }
 const sources=doc.plates.map(p=>p.materialProfile).filter(Boolean)
 if(exchange||sources.length){
  for(const source of [doc.setup,...sources])for(const [i,tool] of source.tools.entries()){
   const material=materialAt(e,tool.material,i+1)
   const limits=materialOptions(e.machineData.bedTypes[doc.setup.bed],material?.low||140,material?.high||320)
   for(const [key,value] of Object.entries(tool.overrides||{})){
    const rule=Object.hasOwn(limits,key)&&limits[key]
    if(!material||!rule||typeof value==='boolean'||String(value).trim()===''||!Number.isFinite(+value)||+value<rule[1]||+value>rule[2]){
     delete tool.overrides[key];issues.push(lx('Filamentwerte'))
    }
   }
  }
 }
 if(present&&!recovered&&(doc.setup.machine?.size||doc.setup.machine?.sequence||doc.setup.machine?.keepOut?.length)){
  const custom=customBed(e,doc.setup.machine)
  if(!await ask(lx('Maschinendaten prüfen'),e.machine+' · '+custom.W+' × '+custom.D+' × '+custom.H+(' '+lx('mm, Ursprung')+' ')+(custom.cx===0&&custom.cy===0?lx('in der Mitte'):lx('laut Vorlage'))+'. Das Projekt enthält eigene Maschineneinstellungen. Vor dem Drucken mit der Hardware abgleichen.',lx('Projekt öffnen')))return false
 }
 if(doc.setup.machine?.zOffset!=null&&doc.setup.machine.zOffset!==e.offset&&!await ask(lx('Z-Versatz aus dem Projekt?'),(lx('Das Projekt enthält')+' ')+fmtNumber(doc.setup.machine.zOffset)+(' '+lx('mm. Mit „Zurück“ wird der Wert der aktuellen Druckervorlage verwendet.')),lx('Projektwert verwenden')))delete doc.setup.machine.zOffset
 const ignored=putSetup(e,present?doc.setup:{})
 const plates=doc.plates.map(p=>({...p,id:uid(),models:giveIds(p.models)}))
 for(let p of plates)if(p.processProfile){
  if(!e.processes.some(x=>x.name===p.processProfile.process)){p.processProfile.process=e.proc;issues.push(lx('Plattenprofil'))}
  const {settings,ignored:unset}=normalizePreset(p.processProfile.settings,e,S.setup.tools.length)
  p.processProfile.settings=settings;ignored.push(...unset)
 }
 const lost=convertSlots(plates.flatMap(p=>p.models))
 if(exchange)for(const p of plates){
  for(const m of p.models)if(filterObject(m,e,S.setup.tools.length,true,false))issues.push(lx('Objektwerte'))
  const valid=p.events.filter(ev=>ev.z<=bed().H&&(ev.type!=='tool'||ev.tool<=S.setup.tools.length))
  if(valid.length!==p.events.length)issues.push(lx('Schichtaktionen'))
  p.events=valid
 }
 S.plates=plates;S.name=doc.name;S.current=doc.current;S.tool='select';S.showcase=false;S.serial++
 S.analysis=false;S.tree=false;select([],false);S.previews.clear()
 S.renderer.measure([]);S.renderer.cutPlane(null)
 await call('navigate','prepare')
 call('prepare')
 S.renderer.view('home',true)
 if(ignored.length||issues.length||lost)toast(lx('Nicht passende Profilwerte wurden zurückgesetzt. Bitte vor dem Slicen prüfen.'),'warn',7000)
 S.dirty=!!recovered||!!ignored.length||!!issues.length||lost||!present
 return true
}
function fmtNumber(n){return Number(n).toLocaleString('de-DE',{maximumFractionDigits:4})}
async function resolveParts(data){
 const incoming=data.parts,plates=new Map(),assignments=new Map()
 if(!incoming.length)return []
 for(let m of incoming){
  const {points,name,group,plate=0,...rest}=m
  const key=plate+':'+group
  if(group&&!assignments.has(key))assignments.set(key,uid())
  const obj=makeModel(points,name||data.name,{...rest,placed:true,group:group?assignments.get(key):null,slot:m.slot||S.slot})
  if(!plates.has(plate))plates.set(plate,[])
  plates.get(plate).push(obj)
 }
 return [...plates.entries()].sort(([a],[b])=>a-b).map(([index,models])=>({name:data.plateNames?.[index]||data.name,models,index}))
}
export async function incoming(list,skipPrompt=false){
 let files=list?.files||list
 if(list?.error)throw Error(list.error)
 if(list?.recent)S.boot.recent=list.recent
 if(!files?.length)return
 if(S.working)throw Error(lx('Eine Berechnung läuft.'))
 if(files.every(f=>orcaFile(f.name))&&(files.length>1||otherOrcaPreset(files[0])))return call('importOrca',files)
 if(files.length>1&&files.some(f=>/\.(slicer|kitecad|gcode|gco|g|json|csv|ini|curaprofile|orca_printer|orca_bundle|orca_filament|zip)$/i.test(f.name)))throw Error(lx('Projekte und Druckdateien bitte einzeln öffnen.'))
 if(files.length===1&&/\.kitecad$/i.test(files[0].name))return call('openCad',files[0])
 if(files.length===1&&/\.(json|ini|curaprofile)$/i.test(files[0].name))return call('importSettings',files[0])
 const decoded=await working(lx('Dateien lesen'),async check=>{
  const result=[]
  for(let f of files){check();progress(f.name);result.push(await decodeFile(f))}
  return result
 })
 const first=decoded[0]
 const saved=files.length===1&&list.recent?.[0]?.name===files[0].name?list.recent[0]:null
 const fresh=S.plates.length===1&&!S.models.length
 if(decoded.length>1&&decoded.some(d=>d.external))throw Error(lx('Druckpakete für die Vorschau einzeln öffnen.'))
 if(first.external)return call('externalCode',first.external,first.name)
 if(first.project){
  if(!skipPrompt&&S.dirty&&!await call('confirmReplace'))return
  const ok=await restoreDoc(first.project)
  if(ok){call('resetHistory');emit('loaded',true);call('recentPreview',saved);toast((lx('Projekt geöffnet ·')+' ')+S.name)}
  return
 }
 const native=decoded.length===1&&first.setup
 const canRestore=native&&S.boot.catalog.some(e=>e.id===native.id&&!e.block)
 const separate=decoded.some(d=>d.sheets?.length>1||d.sheets?.some(s=>s.events.length))||!!native
 let replace=false
 const collections=[]
 for(let data of decoded){
  if(data.recommended?.length&&!await ask(lx('Empfohlene 3MF-Erweiterung fehlt'),'„'+data.name+(lx('“ empfiehlt')+' ')+data.recommended.join(', ')+'. Zusätzliche Eigenschaften können verloren gehen. Möchtest du die unterstützten Inhalte öffnen?',lx('Unterstützte Inhalte öffnen')))return
  const plates=await resolveParts(data)
  if(!plates.length)continue
  if(separate&&data.sheets){
   const choice=await importPlates(data,plates,canRestore)
   if(!choice)return
   replace=choice.replace
   collections.push({data,...choice,newPlates:!replace})
  }else collections.push({data,plates,newPlates:separate})
 }
 if(!collections.length)throw Error(lx('Keine Modelle gefunden.'))
 await call('navigate','prepare')
 if(replace){
  if(!skipPrompt&&S.dirty&&!await call('confirmReplace'))return
  const {plates,current}=collections[0]
  const doc={setup:native,plates:plates.map(({index,...p})=>p),name:first.name,current}
  const ok=await restoreDoc(doc,{exchange:true})
  if(ok){
   call('resetHistory');emit('loaded',true);call('recentPreview',saved);toast((lx('3MF-Projekt geladen ·')+' ')+plates.length+(plates.length===1?(' '+lx('Platte')):(' '+lx('Platten'))))
   for(const warning of first.warnings)toast(warning,'warn')
  }
  return
 }
 const all=collections.flatMap(c=>c.plates.flatMap(p=>p.models))
 const plan=await planPalette(collections)
 if(!plan)return
 for(let c of collections)translateCollection(c)
 if(!await importProcess(collections,plan))return
 let asGroup=false
 if(!separate&&files.length>1)asGroup=await ask(lx('Gemeinsame Baugruppe?'),lx('Bei einer Baugruppe bleiben die relativen Positionen aller Dateien erhalten. „Zurück“ ordnet sie als einzelne Objekte an.'),lx('Als Baugruppe'))
 const oversized=collections.some(({plates})=>plates.some(p=>{const b=combined(p.models),e=bed();return b.w>e.W||b.d>e.D||b.h>e.H}))
 const scale=oversized&&await ask(lx('Modell größer als Bauraum'),lx('Proportional verkleinern, damit es auf das Bett passt? „Zurück“ lässt die Originalmaße unverändert.'),lx('Einpassen'))
 edit(lx('Dateien öffnen'),()=>{
  applyTargets(plan)
  convertSlots(all)
  if(separate){
   const blank=S.plates.length===1&&(S.showcase||!S.models.length&&!S.plate.events?.length&&!S.plate.processProfile&&!S.plate.tower&&!S.plate.note)
   if(blank){S.plates=[];S.name=first.name.slice(0,170)}
   const firstIndex=S.plates.length
   for(const entry of collections)for(const p of entry.plates){
    if(S.plates.length>=MAX_PLATES)throw Error((lx('Dieses Projekt hätte mehr als')+' ')+MAX_PLATES+(' '+lx('Platten.')))
    let ratio=1
    if(scale){ratio=fit(p.models,bed(),4);scaleLocal(p.models,ratio)}
    else if(!entry.exact)center(p.models)
    const events=(p.events||[]).map(ev=>({...ev,z:ev.z*ratio})).filter(ev=>ev.z>=.01&&ev.z<=bed().H&&(ev.type!=='tool'||S.tools.length>1&&ev.tool<=S.setup.tools.length))
    if(events.length<(p.events?.length||0))entry.data.warnings.push(lx('Unpassende Schichtaktionen wurden ausgelassen.'))
    S.plates.push({...newPlate(p.name),models:p.models,events,processProfile:p.processProfile||null})
   }
   S.current=firstIndex+(collections[0].current||0)
   S.tool='select';S.showcase=false;select(S.models,false)
   return
  }
  let current=[]
  for(let [index,entry] of collections.entries()){
   for(let [i,v] of entry.plates.entries()){
    if(!asGroup||i>0){if(scale)scaleLocal(v.models,fit(v.models,bed(),4));else center(v.models)}
    if(i===0){
     current.push(...v.models)
     if(v.processProfile)S.plate.processProfile=v.processProfile
     if((S.showcase||!S.models.length)&&entry.data.plateNames?.[v.index])S.plate.name=v.name
    }else S.plates.push({...newPlate(v.name),models:v.models,processProfile:v.processProfile})
   }
  }
  if(asGroup){
   const key=uid()
   for(let m of current)m.group=key
   if(scale)scaleLocal(current,fit(current,bed(),4));else center(current)
  }
  const sample=S.showcase
  const unnamed=!S.models.length&&S.plates.length===1&&!S.dirty&&S.name===lx('Unbenannt')
  if(sample){S.plate.models=[];S.plate.events=[];S.plate.tower=null}
  appendModels(current,{replaceSample:false,keep:(!S.models.length&&collections.length===1)||asGroup})
  if((sample||unnamed)&&first.name)S.name=first.name.slice(0,170)
  S.tool='select'
 },'all')
 if(fresh)call('recentPreview',saved)
 for(let item of collections)for(let w of item.data.warnings||[])toast(w,'warn')
 if(scale)toast(lx('Proportional eingepasst. Maße vor dem Slicen prüfen.'),'info')
 if(all.length===1&&Math.max(...Object.values(extent(all[0].points)).map(Math.abs))<2)toast(lx('Sehr kleines Bauteil. Die Einheit dieser Datei könnte Zoll sein.'),'warn')
 S.renderer.view('home')
}
export function stl(models){
 const p=allPoints(models)
 if(!p.length)throw Error(lx('Keine Geometrie für STL ausgewählt.'))
 const buf=new ArrayBuffer(84+p.length/9*50),data=new DataView(buf),bytes=new Uint8Array(buf)
 bytes.set(new TextEncoder().encode('Kite Slicer · Binary STL · millimetres'))
 data.setUint32(80,p.length/9,true)
 let o=84
 for(let i=0;i<p.length;i+=9){
  const ax=p[i+3]-p[i],ay=p[i+4]-p[i+1],az=p[i+5]-p[i+2]
  const bx=p[i+6]-p[i],by=p[i+7]-p[i+1],bz=p[i+8]-p[i+2]
  const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx
  const l=Math.hypot(nx,ny,nz)||1
  for(let n of [nx/l,ny/l,nz/l]){data.setFloat32(o,n,true);o+=4}
  for(let j=i;j<i+9;j++){data.setFloat32(o,p[j],true);o+=4}
  o+=2
 }
 return bytes
}
