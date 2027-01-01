'use strict'
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib')
const root=path.dirname(__dirname)
const {imageSpecs}=require('./thumbnail.mjs')
const {isPellet}=require('./feed-units.mjs')
const {normalizeHeads,headDefaults}=require('./heads.mjs')
const {feedFeatures}=require('./feeds.mjs')
const {pausePolicy}=require('./print-pause.mjs')
const {filamentVariant,filamentValues}=require('./variant.mjs')
const anycubic=require('./anycubic.cjs')
const location=process.env.SLICER_DATA||path.join(root,'local')
const read=(f,otherwise)=>fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')):otherwise
const packed=process.env.PROFILE_PACK||path.join(root,'profiles.gz')
const first=x=>Array.isArray(x)?x[0]:x
const list=x=>x==null?[]:Array.isArray(x)?x:[x]
const val=(x,fallback=0)=>Number.isFinite(+first(x))?+first(x):fallback
const asPoints=x=>String(x||'').split(',').filter(Boolean).map(a=>a.split(/x/i).map(Number)).filter(a=>a.length===2&&a.every(Number.isFinite))
const series=s=>String(s||'').replace(/\s*(?:-\s*)?\(?\d+(?:\.\d+)?(?:\s*\+\s*\d+(?:\.\d+)?)*\s*(mm)?\s+nozzle\)?/i,'').trim()
const bedTypes={
 "Textured PEI Plate":"textured_plate", "High Temp Plate":"hot_plate", "Cool Plate":"cool_plate","Engineering Plate":"eng_plate", "Supertack Plate":"supertack_plate","Textured Cool Plate":"textured_cool_plate"
}
function beds(m,f,model){
 if(model?.heatedBed===false)return ['Cool Plate']
 const arr=Object.entries(bedTypes).filter(([id,k])=>f[k+'_temp']!=null&&val(f[k+'_temp_initial_layer']??f[k+'_temp'])>0)
 const prefer=model?.default_bed_type||(m.support_multi_bed_types==='1'?'Textured PEI Plate':'High Temp Plate')
 arr.sort((a,b)=>Number(b[0]===prefer)-Number(a[0]===prefer))
 return arr.length?arr.map(a=>a[0]):['High Temp Plate']
}
function profileBounds(area){
 const xs=area.map(p=>p[0]),ys=area.map(p=>p[1]),minX=Math.min(...xs),minY=Math.min(...ys),maxX=Math.max(...xs),maxY=Math.max(...ys)
 const W=maxX-minX,D=maxY-minY
 const rectangle=area.length===4&&area.every(([x,y])=>[minX,maxX].includes(x)&&[minY,maxY].includes(y))
 const cx=(minX+maxX)/2,cy=(minY+maxY)/2
 const circle=area.length>=24&&Math.abs(W-D)<.2&&area.every(([x,y])=>Math.abs(Math.hypot(x-cx,y-cy)-W/2)<.3)
 return {minX,minY,maxX,maxY,W,D,cx,cy,rectangle,circle,area}
}
function normalize(name){return name.toLowerCase().replace(/[\s()_-]/g,'')}
function resolve(db,library){
 const cache=new Map()
 return function preset(t,n,depth=0){
  if(depth>20||!db[t]||!Object.hasOwn(db[t],n))throw Error('Profil fehlt: '+n)
  let key=t+'\0'+n
  // A directly selected global material inherits from its own library.
  // Local presets still resolve vendor-specific cooling, feeding and
  // temperature overrides. Look before the vendor inheritance cache.
  if(!depth&&t==='filament'&&library&&db[t][n]===library.raw[n])return library.preset(t,n)
  if(cache.has(key))return cache.get(key)
  const raw=db[t][n]
  let out={...(raw.inherits?preset(t,raw.inherits,depth+1):{})}
  for(let base of list(raw.include))Object.assign(out,preset(t,base,depth+1))
  Object.assign(out,raw)
  cache.set(key,out)
  return out
 }
}
function globalLinks(db,t,preset) {
 const index=new Map()
 for(let n of Object.keys(db[t])){
  if(db[t][n].instantiation==='false')continue
  let a
  try{a=preset(t,n)}catch{continue}
  for(let target of list(a.compatible_printers)){
   let links=index.get(target)
   if(!links)index.set(target,links=[])
   links.push(n)
  }
 }
 return index
}
function importLocal(db,base){
 function visit(dir){
  if(!fs.existsSync(dir))return
  for(let entry of fs.readdirSync(dir,{withFileTypes:true})){
   const f=path.join(dir,entry.name),t=path.basename(dir)
   if(entry.isDirectory())visit(f)
   else if(entry.isFile()&&entry.name.endsWith('.json')&&['machine','process','filament'].includes(t)){
    try{let a=read(f);if(!a?.name||!a.inherits||!Object.hasOwn(db[t],a.inherits)||Object.hasOwn(db[t],a.name))continue
     // Local deltas must never swap the machine macros or install post-processing.
     for(let k of Object.keys(a))if(/gcode|post_process|mac|password|token|key|include|url/i.test(k))delete a[k]
     db[t][a.name]={...a,type:t,from:'User',instantiation:'true'}
    }catch{}
   }
  }
 }
 visit(path.join(base,'user'))
}
function init({pack=packed,base=location,profileHome}={}){
 const local=require('./user-presets.cjs').savedPresets(profileHome)
 const data=JSON.parse(zlib.gunzipSync(fs.readFileSync(pack)).toString())
 if(data.version!==2)throw Error('Profilpaket 2 fehlt.')
 const device=read(path.join(base,'device.json'),{saved:[],ip:''})
 const tests=read(path.join(root,'compatibility.json'),{})
 const profiles=new Map(),ignored=[],keys=new Map()
 const stock=data.orca.OrcaFilamentLibrary
 const library=stock?.filament?{raw:stock.filament,preset:resolve(stock)}:null
 function vendor(key,db,source){
  if(key==='OrcaFilamentLibrary')return
  if(source==='orca')db.filament={...data.orca.OrcaFilamentLibrary?.filament,...db.filament}
  if(source==='cp'&&key==='Creality'){
   if(local)importLocal(db,local.dir)
   importLocal(db,base)
  }
  if(source==='orca'&&key==='Anycubic')anycubic.addProfiles(db)
  // Only these stock families collide on cross-section. Keep the existing
  // device-specific overrides for all other printer families.
  const isolated=source==='orca'&&(key==='Ginger Additive'||key==='iQ')
  const preset=resolve(db,isolated?library:null),procs=globalLinks(db,'process',preset),mats=globalLinks(db,'filament',preset)
  for(let [name,raw] of Object.entries(db.machine)){
   if(raw.instantiation!=='true')continue
   const id=key+'/'+name,match=key+'/'+normalize(name)
   if(profiles.has(id)||keys.has(match))continue
   try{
    const prepared=normalizeHeads(preset('machine',name))
    const m=prepared.machine,model=db.machine_model[m.printer_model],area=asPoints(m.printable_area),H=val(m.printable_height),nozzles=list(m.nozzle_diameter).map(Number)
    if(!m.machine_start_gcode||!m.machine_end_gcode||!area.length||!H||!nozzles.every(d=>Number.isFinite(d)&&d>0)||!nozzles.length)throw Error('Unvollständige Maschine')
    const bounds=profileBounds(area)
    if(!(bounds.W>0&&bounds.D>0)||area.length<3)throw Error('Keine gültige Druckfläche')
    const personal=raw.from==='User',parent=personal?raw.inherits:name
    const saved=local?.saved.find(x=>x.machine===name)||(device.saved||[]).find(x=>x.machine===name)
    const nozzle=nozzles[0],procDefault=first(m.default_print_profile),filDefault=first(m.default_filament_profile)
    function choices(kind,suggested,index){
     const result=new Set([...(index.get(parent)||[]),...(index.get(name)||[])])
     for(let n of suggested.filter(Boolean)){
      try{
       let a=preset(kind,n)
       if(a.instantiation!=='false'&&(!list(a.compatible_printers).length||[name,parent].some(x=>list(a.compatible_printers).includes(x))))result.add(n)
      }catch{}
     }
     return [...result].filter(n=>{
      const a=preset(kind,n)
      return kind==='process'?val(a.layer_height)>0||n===procDefault:val(a.nozzle_temperature)>0||val(a.nozzle_temperature_initial_layer)>0
     })
    }
    const plist=choices('process',[procDefault,saved?.process],procs)
    const flist=choices('filament',[filDefault,saved?.filament,...String(model?.default_materials||'').split(';')],mats)
    if(!plist.length||!flist.length)throw Error(!plist.length?'Keine passenden Prozesse':'Kein passendes Material')
    function rankFil(n){
     const f=preset('filament',n)
     return (n===saved?.filament?-500:0)+(String(first(f.filament_type)).toUpperCase()==='PLA'?0:40)+(/CF|GF|wood|support|glow|carbon|marble|silk|metal/i.test(n)?60:0)+(n===filDefault?-10:0)+(/Generic PLA\b/i.test(n)?-6:0)
    }
    flist.sort((a,b)=>rankFil(a)-rankFil(b)||a.localeCompare(b))
    plist.sort((a,b)=>val(preset('process',a).layer_height)-val(preset('process',b).layer_height)||a.localeCompare(b))
    let proc=[saved?.process,procDefault].find(n=>plist.includes(n))||plist.reduce((x,y)=>Math.abs(val(preset('process',x).layer_height)-nozzle*.5)<Math.abs(val(preset('process',y).layer_height)-nozzle*.5)?x:y)
    if(key==='LONGER'&&nozzle===.2)proc=plist.find(n=>n.startsWith('0.12'))||proc
    const filament=flist[0],f=preset('filament',filament)
    const multiK1=m.printer_model==='Creality K1'&&saved?.filament_colors?.split(',')?.length===4&&saved.flush_volumes_matrix?.split('|')?.length===16
    let system=nozzles.length>1?'Toolchanger':key==='BBL'?'AMS':/MMU/.test(name)?'MMU':key==='Creality'&&(/CFS|K1\b|K1[CSE]?\s|K2|Hi\s|SPARKX/i.test(name)&&m.change_filament_gcode||multiK1)?'CFS':/Kobra 3|Kobra S1|U1 0\./i.test(name)&&m.change_filament_gcode?'Multi':''
    let cap=nozzles.length>1?nozzles.length:system==='MMU'?5:system?4:1
    if(system==='AMS'&&/^Bambu Lab (?:X1|P1|H2S|P2S)/.test(name))cap=16
    if(system==='CFS'&&/^Creality (?:Hi |K2 (?:Plus |Pro |0\.))/.test(name))cap=16
    const colors=multiK1?saved.filament_colors.split(','):['#7768EB']
    const machineModel=m.printer_model||series(name)
    let e={id,v:key,machine:name,model:machineModel,series:series(name),source,engine:source==='cp'&&key==='Creality'?'cp':'orca',nozzle,nozzles,H,...bounds,cap,system,personal,legacy:source==='cp'&&key!=='Creality',offset:val(m.z_offset),multi:!!multiK1,
     k1:machineModel==='Creality K1',purgeToTower:m.purge_in_prime_tower==null?undefined:String(m.purge_in_prime_tower)==='1',colors,proc,fil:filament,bed:multiK1?'Textured PEI Plate':beds(m,f,model)[0],
     minLayer:val(m.min_layer_height,nozzle*.2)||nozzle*.2,maxLayer:Math.min(nozzle*.9,val(m.max_layer_height,nozzle*.75)||nozzle*.75),
     exclusion:asPoints(m.bed_exclude_area),multiExclusion:asPoints(m.color_bed_exclude_area),
     firmware:m.gcode_flavor||'marlin',maxTemp:val(m.max_nozzle_temperature,0),thumbnails:imageSpecs(m),
     optionCount:plist.length,materialCount:flist.length}
    const unsupported=m.belt_printer==='1'||bounds.D>3000||/CR-30\b|Belt Printer|INFI-20/.test(name)?'Förderbandkinematik':nozzle>1.8?'Spezialextrusion':new Set(nozzles).size>1?'Unterschiedliche Düsen':null
    if(key==='Anycubic'){
     const info=anycubic.features(machineModel)
     if(info){
      if(info.cap>1&&!m.change_filament_gcode?.includes('T[next_extruder]')){info.cap=1;info.system=''}
      Object.assign(e,info)
     }
    }
    if(isPellet(e.machine)){e.pellet=true;e.system='Granulat'}
    Object.assign(e,headDefaults(e,m))
    Object.assign(e,feedFeatures(e,m))
    e.pause=pausePolicy(e,m)
    e.offsets=asPoints(m.extruder_offset)
    if(unsupported)e.block=unsupported
    else if(m.extruder_offset&&asPoints(m.extruder_offset).length!==String(m.extruder_offset).split(',').length)e.block='Düsenversatz ist kein Koordinatenpaar.'
    const machinePreset=(type,id)=>{
     const values=preset(type,id)
     return type==='process'?prepared.process(values):values
    }
    profiles.set(id,{e,m,model,plist,flist,preset:machinePreset,saved})
    keys.set(match,id)
   }catch(error){ignored.push({id,reason:error.message})}
  }
 }
 if(data.cp?.Creality)vendor('Creality',data.cp.Creality,'cp')
 for(let [v,db] of Object.entries(data.orca))vendor(v,db,'orca')
 for(let [v,db] of Object.entries(data.cp||{}))if(v!=='Creality')vendor(v,db,'cp')
 const catalog=[]
 for(let {e} of profiles.values()){
  const {id,v,machine,model,series,source,nozzle,nozzles,W,D,H,cap,system,personal,offset,multi,k1,circle,rectangle,minX,minY,maxX,maxY,maxTemp,firmware,block}=e
  let status=tests[id]
  catalog.push({id,v,machine,model,series,source,nozzle,nozzles,W,D,H,cap,system,personal,offset,multi,k1,circle,rectangle,minX,minY,maxX,maxY,maxTemp,firmware,block,fixedHead:e.fixedHead,pellet:e.pellet,feeder:e.feeder,passed:typeof status==='boolean'?status:status?.pass})
 }
 catalog.sort((a,b)=>Number(b.personal)-Number(a.personal)||a.v.localeCompare(b.v)||a.machine.localeCompare(b.machine,undefined,{numeric:true}))
 const def=(catalog.find(x=>x.multi&&x.personal)||catalog.find(x=>x.multi)||catalog.find(x=>x.k1&&x.nozzle===.4&&!x.personal)||catalog[0])?.id
 function get(id=def){if(!profiles.has(id))throw Error('Das Druckerprofil ist nicht verfügbar.');return profiles.get(id)}
 function meta(id=def){
  const {e,m,model,plist,flist,preset,saved}=get(id)
  const processes=plist.map(n=>{
   let q=preset('process',n),safe={name:n}
   for(let [k,v] of Object.entries(q))if(!/gcode|password|post_process|token|printer_select_mac|inherits|compatible_printers|setting_id/.test(k))safe[k]=v
   if(e.cap>1)safe.enable_prime_tower=e.towerUnsupported?'0':'1'
   return safe
  })
  function materialRecord(name,f){
   return {name,type:first(f.filament_type)||'Generic',vendor:first(f.filament_vendor)||'',density:val(f.filament_density,1.24),diameter:val(f.filament_diameter,1.75),temp:val(f.nozzle_temperature),initial:val(f.nozzle_temperature_initial_layer),low:val(f.nozzle_temperature_range_low),high:val(f.nozzle_temperature_range_high),
    flow:val(f.filament_flow_ratio,1),price:val(f.filament_cost),volumetric:val(f.filament_max_volumetric_speed),fanMin:val(f.fan_min_speed),fanMax:val(f.fan_max_speed),beds:beds(m,f,model),bedTemps:Object.fromEntries(Object.entries(bedTypes).map(([k,field])=>[k,[val(f[field+'_temp']),val(f[field+'_temp_initial_layer'])]]))}
  }
  const materials=flist.map(name=>{
   const f=preset('filament',name)
   function record(column){
    return {...materialRecord(name,filamentValues(f,column.pick)),variant:column.name}
   }
   const first=filamentVariant(m,f,e.fixedHead??0),base=record(first)
   if(e.fixedHead!=null)return base
   for(let i=1;i<e.nozzles.length;i++){
    const current=filamentVariant(m,f,i)
    if(current.name!==first.name)(base.byNozzle??=[])[i]=record(current)
   }
   return base
  })
  return {...e,processes,materials,filaments:flist,flush:e.multi?saved.flush_volumes_matrix.split('|').map(Number):[],machineData:{clearanceRadius:Math.max(val(m.extruder_clearance_radius),val(m.extruder_clearance_max_radius)),clearanceRod:val(m.extruder_clearance_height_to_rod),clearanceLid:val(m.extruder_clearance_height_to_lid),retraction:val(m.retraction_length),retractSpeed:val(m.retraction_speed),returnSpeed:val(m.deretraction_speed),zHop:val(m.z_hop),maxXY:val(m.machine_max_speed_x),maxAccel:val(m.machine_max_acceleration_extruding),start:m.machine_start_gcode,end:m.machine_end_gcode,notes:m.printer_notes||'',nozzleType:m.nozzle_type||'',bedTypes}}
 }
 return {get,meta,def,catalog,ignored,device,profiles}
}
module.exports={init,asPoints,val,list,first,bedTypes,profileBounds,location,root}
