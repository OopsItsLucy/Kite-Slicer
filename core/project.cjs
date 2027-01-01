'use strict'
const zip=require('../lib/fflate.js'),{config,round,number}=require('./config.cjs')
const {validate,options}=require('./options.mjs')
const {normalizeMachine}=require('./machine.mjs')
const {projectOptions,processInput}=require('./interchange.mjs')
const {MAX_PLATES,MAX_PARTS,MAX_TRIANGLES,MANIFEST,cleanName,gridOrigin,projectBed,processProfile,exchangeSetup,readTower,plateEvents}=require('./plate-exchange.mjs')
const {earFields}=require('./ears-record.mjs')
const {applyEars,writeEars}=require('./ears-native.mjs')
const {thermalSteps}=require('./temperature.mjs')
const {attachProjectPictures}=require('./print-packet.cjs')
const esc=s=>String(s??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
const xml=s=>zip.strToU8('<?xml version="1.0" encoding="UTF-8"?>\n'+s)
const tag=(key,value)=>'<metadata key="'+esc(key)+'" value="'+esc(value)+'"/>'
const settings=x=>Object.entries(x||{}).map(([k,v])=>tag(k,v)).join('')
const roleNames={part:'normal_part',negative:'negative_part',modifier:'modifier_part',enforce:'support_enforcer',block:'support_blocker'}
const {solidPaint,readMask}=require('./annotations.mjs')
function paintAttr(k,n,max,raw){
 if(raw){readMask(raw,max);return ' '+k+'="'+raw.toUpperCase()+'"'}
 if(!n)return ''
 if(!Number.isInteger(n)||n<0||n>max)throw Error('Ungültige Markierung.')
 return ' '+k+'="'+solidPaint(n)+'"'
}
const {within,exclusions,bedCheck}=require('./bed.mjs')
function mesh(model,e,n,ignoreBounds=false,materialId=0){
 const {points:p,name,paint={}}=model
 if(!p?.length||p.length%9||p.length>18000000)throw Error('Dreiecksnetz prüfen · '+name)
 const map=new Map(),vertices=[],triangles=[]
 let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity
 let invalid=0
 const checks=bedCheck(e,n)
 for (let j=0;j<p.length;j+=9){
  if(!ignoreBounds&&checks.zones.length&&checks.triangle(p,j))throw Error('Fläche über einer Sperrzone · '+name)
  let ids=[]
  for(let k=j;k<j+9;k+=3){
   const x=round(p[k]),y=round(p[k+1]),z=round(p[k+2])
   if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(z))throw Error('Ungültige Koordinaten · '+name)
   let key=x+','+y+','+z
   let id=map.get(key)
   if(id==null){
    if(!ignoreBounds){
     const issue=checks.point(x,y,z)
     if(issue)throw Error(issue+' · '+name)
    }
    id=vertices.length
    map.set(key,id)
    vertices.push('<vertex x="'+x+'" y="'+y+'" z="'+z+'"/>')
    minX=Math.min(minX,x);minY=Math.min(minY,y);minZ=Math.min(minZ,z)
    maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);maxZ=Math.max(maxZ,z)
   }
   ids.push(id)
  }
  if(ids[0]===ids[1]||ids[1]===ids[2]||ids[2]===ids[0]){invalid++;continue}
  let idx=j/9
  const mask=paint.detail?.color?.[idx],color=paint.color?.[idx]
  // Core readers can display one material per triangle. Preserve the full
  // subdivision in the native facet annotation alongside this fallback.
  const dominant=materialId&&mask?readMask(mask,n).dominant:color
  const base=materialId&&dominant&&dominant!==(model.slot||1)?' pid="'+materialId+'" p1="'+(dominant-1)+'"':''
  triangles.push('<triangle v1="'+ids[0]+'" v2="'+ids[1]+'" v3="'+ids[2]+'"'+base+paintAttr('paint_color',color,n,mask)+paintAttr('paint_supports',paint.support?.[idx],2,paint.detail?.support?.[idx])+paintAttr('paint_seam',paint.seam?.[idx],2,paint.detail?.seam?.[idx]) + '/>')
 }
 if(!triangles.length)throw Error('Keine gültigen Flächen · '+name)
 return {xml:'<mesh><vertices>'+vertices.join('')+'</vertices><triangles>'+triangles.join('')+'</triangles></mesh>',bounds:{minX,minY,minZ,maxX,maxY,maxZ},invalid}
}
function appendPlate(doc,sheet,index){
 const {ctx,job,name,origin}=sheet
 const {volumes,groups,items,objects,info,ranges,heights,exporting,materialId,geometryOnly}=doc
 const {a,e,n}=ctx
 if(!job.models?.length)throw Error('Leere Platte.')
 if(!geometryOnly&&job.models.some(m=>String(m.settings?.flush_into_objects)==='1')){
  if(n<2||a.enable_prime_tower!=='1'||new Set(ctx.tools.map(t=>t.material)).size>1)throw Error('Spülobjekte erfordern mehrere Filamente mit gleichem Profil und Spülturm.')
 }
 const byGroup=new Map(),instances=[],partsMeta=[]
 for(let [i,m] of job.models.entries()){
  const key=m.group?'group:'+m.group:'__single'+i
  if(!byGroup.has(key))byGroup.set(key,[])
  byGroup.get(key).push(m)
 }
 for(let [key,parts] of byGroup){
  let main=parts.find(m=>!m.role||m.role==='part')
  if(!main)throw Error('Modifikator ohne Bauteil. Bitte einem Objekt zuordnen.')
  let components=[],tags=[],low=Infinity
  const assembly=doc.serial+parts.length
  const idx=groups.length+1
  for(let m of parts){
   const role=m.role||'part',pid=doc.serial++,slot=m.slot||1
   if(!Object.hasOwn(roleNames,role)||!Number.isInteger(slot)||slot<1||slot>n)throw Error('Objektart oder Filamentplatz prüfen.')
   const {xml:s,bounds,invalid}=mesh(m,e,n,geometryOnly||role!=='part',materialId)
   doc.size+=s.length
   if(doc.size>300*1024**2)throw Error('Das 3MF-Netz ist zu groß. Bitte weniger Platten wählen oder die Netze vereinfachen.')
   if(role==='part')low=Math.min(low,bounds.minZ)
   info.push({name:m.name,role,slot,key,bounds,invalid})
   const core=exporting?' name="'+esc(m.name)+'" pid="'+materialId+'" pindex="'+(slot-1)+'"':''
   volumes.push('<object id="'+pid+'" type="model"'+core+'>'+s+'</object>')
   components.push('<component objectid="'+pid+'"/>')
   const volumeSettings=geometryOnly?{}:validate(m.volumeSettings,e,n,'part')
   tags.push('<part id="'+pid+'" subtype="'+roleNames[role]+'">'+tag('name',m.name)+(parts.length>1&&role==='part'?tag('extruder',slot):'')+settings(volumeSettings)+'</part>')
   if(exporting){
    // Facet masks live on the actual emitted triangles. Duplicating them by
    // input index would misalign them after removing degenerate faces.
    const records=geometryOnly?[]:m.ranges?.map(r=>({from:r.from,to:r.to,settings:validate(r.settings,e,n,'range')}))
    partsMeta.push({id:pid,assembly,slot,grouped:!!m.group,...(geometryOnly?{}:{settings:validate(m.settings,e,n,'object'),volumeSettings,ranges:records,...earFields(m)})})
   }
  }
  if(!geometryOnly&&low>.002)throw Error('Objekt schwebt über dem Druckbett · '+main.name)
  const id=doc.serial++
  groups.push('<object id="'+id+'" type="model"'+(exporting?' name="'+esc(main.name)+'"':'')+'><components>'+components.join('')+'</components></object>')
  items.push('<item objectid="'+id+'" transform="1 0 0 0 1 0 0 0 1 '+origin[0]+' '+origin[1]+' 0" printable="1"/>')
  const overrides=geometryOnly?{}:{...sheet.objectOverrides,...validate(main.settings,e,n,'object')}
  if(!geometryOnly)applyEars(doc,parts,idx,overrides,ctx)
  objects.push('<object id="'+id+'">'+tag('name',main.name)+tag('extruder',main.slot||1)+settings(overrides)+tags.join('')+'</object>')
  instances.push('<model_instance>'+tag('object_id',id)+tag('instance_id','0')+tag('identify_id',id)+'</model_instance>')
  if(!geometryOnly&&main.ranges?.length){
   let last=-1
   let r=main.ranges.map(x=>{
    const from=number(x.from,0,e.H,'Von'),to=number(x.to,0,e.H,'Bis')
    if(from>=to||from<last)throw Error('Höhenbereiche überlappen sich.')
    last=to
    // Both native readers require a layer height for every range, including
    // ranges whose only edit is speed or infill. Inherit it explicitly.
    const region=validate({layer_height:main.settings?.layer_height??a.layer_height,...x.settings},e,n,'range')
    return '<range min_z="'+from+'" max_z="'+to+'">'+Object.entries(region).map(([k,v])=>'<option opt_key="'+esc(k)+'">'+esc(v)+'</option>').join('')+'</range>'
   })
   ranges.push('<object id="'+idx+'">'+r.join('')+'</object>')
  }
  if(!geometryOnly&&main.heights?.length){
   let h=main.heights
   if(h.length<4||h.length%2||h.length>40000||h.some((x,i)=>!Number.isFinite(x)||(i%2?(x<e.minLayer||x>e.maxLayer):(x<0||x>e.H||i>0&&x<h[i-2]))))throw Error('Variable Schichthöhen prüfen.')
   heights.push('object_id='+idx+'|'+h.join(';'))
  }
 }
 const plateId=index+1
 const metadata=exporting?tag('plater_name',name)+(geometryOnly?'':tag('bed_type',ctx.bed)+settings(sheet.plateOverrides)):''
 // Native multi-head projects store the mode a second time on each plate.
 // Without this the automatic assignment may silently choose a different feed.
 const manual=!geometryOnly&&ctx.e.engine==='orca'&&ctx.e.nozzles.length>1&&ctx.a.filament_map_mode==='Manual'
 const mapping=manual?tag('filament_map_mode','Manual')+tag('filament_maps',ctx.a.filament_map.join(' ')):''
 doc.plates.push('<plate>'+tag('plater_id',plateId)+metadata+mapping+instances.join('')+'</plate>')
 if(geometryOnly)doc.manifest.push({id:plateId,name,origin,parts:partsMeta})
 else if(exporting)doc.manifest.push({
  id:plateId,name,origin,parts:partsMeta,events:plateEvents(job.events),tower:job.autoTower?null:readTower(job.tower),
  ...(sheet.ownMaterials?{materialProfile:{tools:exchangeSetup({id:ctx.e.id,tools:ctx.tools}).tools,matrix:ctx.matrix}}:{}),
  processProfile:sheet.independent?processProfile({process:ctx.processName,settings:job.settings,intent:job.intent}):null
 })
 if(!geometryOnly&&job.events?.length){
  const steps=thermalSteps(job,ctx)
  let step=0
  let data=job.events.map(ev=>{
   let z=number(ev.z,.01,e.H,'Pause'),tool=number(ev.tool||1,1,n,'Farbwechsel')
   if(ev.type==='temp'){
    const {line,slot}=steps[step++]
    // Only the private input to the embedded engine needs a generated command.
    // In a shared project the typed value is retained in the manifest instead.
    if(exporting)return ''
    return '<layer top_z="'+z+'" type="4" extruder="'+slot+'" color="'+ctx.colors[slot-1]+'" extra="'+esc(line)+'" gcode="'+esc(line)+'"/>'
   }
   if(!Number.isInteger(tool)||!['pause','tool'].includes(ev.type))throw Error('Unbekannte Aktion.')
   if(ev.type==='pause'&&!a.machine_pause_gcode)throw Error('Maschinenprofil ohne Pausenbefehl.')
   const command=ev.type==='tool'?'tool_change':exporting?'':a.machine_pause_gcode
   return '<layer top_z="'+z+'" type="'+(ev.type==='pause'?1:2)+'" extruder="'+tool+'" color="'+ctx.colors[tool-1]+'" extra="" gcode="'+esc(command)+'"/>'
  }).join('')
  if(data)doc.events.push('<plate><plate_info id="'+plateId+'"/>'+data+'<mode value="'+(n>1?'MultiAsSingle':'SingleExtruder')+'"/></plate>')
 }
}
const shareKeys=new Set(('printer_technology printer_model printer_variant printer_settings_id print_settings_id filament_settings_id filament_type filament_colour filament_self_index filament_extruder_variant filament_map filament_map_mode filament_map_2 nozzle_diameter printable_area printable_height bed_exclude_area color_bed_exclude_area min_layer_height max_layer_height curr_bed_type single_extruder_multi_material filament_diameter filament_density filament_flow_ratio filament_max_volumetric_speed nozzle_temperature nozzle_temperature_initial_layer nozzle_temperature_range_low nozzle_temperature_range_high flush_volumes_matrix flush_volumes_vector enable_prime_tower wipe_tower_x wipe_tower_y').split(' '))
function sharedConfig(ctx,sheets){
 const {a,e,n}=ctx
 const {byKey}=options(e.engine)
 // This file may be opened in any viewer. Send only process parameters, stock
 // template names, material information and printable dimensions.
 const result=Object.fromEntries(Object.entries(a).filter(([k])=>shareKeys.has(k)||Object.hasOwn(byKey,k)&&!k.includes('gcode')))
 // Both embedded readers require an extrusion reset for relative E. Never
 // copy a template's layer macro into a shared project.
 result.use_relative_e_distances=a.use_relative_e_distances==='0'?'0':'1'
 if(result.use_relative_e_distances==='1')result.before_layer_change_gcode='G92 E0\n'
 if(n>1)for(let k of ['wipe_tower_x','wipe_tower_y'])result[k]=sheets.map(s=>s.ctx.a[k][0])
 return result
}
function materialGroup(ctx,id,geometryOnly){
 return '<basematerials id="'+id+'">'+ctx.tools.map((tool,i)=>'<base name="'+esc(!geometryOnly&&ctx.a.filament_type?.[i]||'Filament')+' '+(i+1)+'" displaycolor="'+tool.color+'"/>').join('')+'</basematerials>'
}
function buildProject(sheets,current,base,exporting,geometryOnly=false){
 const materialId=exporting?sheets.reduce((sum,s)=>sum+s.job.models.length*2,1):0
 const doc={exporting,geometryOnly,materialId,serial:1,volumes:[],groups:[],objects:[],items:[],ranges:[],heights:[],info:[],plates:[],events:[],manifest:[],size:0}
 const reference=sheets.find(s=>!s.independent)||sheets[0]
 const {ctx}=reference,{a,e,n}=ctx
 const configData=geometryOnly?{filament_colour:ctx.colors,printable_area:a.printable_area}:exporting?sharedConfig(ctx,sheets):a
 const layout=projectBed(a.printable_area)||e
 const stock=sheets.find(s=>!s.ownMaterials)?.ctx||ctx
 let palette=exporting?materialGroup(stock,materialId,geometryOnly):''
 for(let [i,sheet] of sheets.entries()){
  sheet.origin=gridOrigin(i,sheets.length,layout)
  doc.materialId=materialId
  if(exporting&&sheet.ownMaterials&&sheet.ctx!==stock){
   doc.materialId=materialId+i+1
   palette+=materialGroup(sheet.ctx,doc.materialId,geometryOnly)
  }
  if(exporting&&!geometryOnly&&sheets.length>1){
   // Common viewers read only one global preset. Also express differences
   // through the subset of fields that the native readers accept per object.
   const values=projectOptions(sheet.ctx.a)
   const diff=Object.fromEntries(Object.entries(values).filter(([k,v])=>v!==a[k]))
   sheet.plateOverrides={...diff}
   if(sheet.ctx.a.print_sequence!==a.print_sequence&&sheet.ctx.a.print_sequence)sheet.plateOverrides.print_sequence=sheet.ctx.a.print_sequence
   sheet.objectOverrides=processInput(diff,e,n,'object',true).settings
  }
  try{appendPlate(doc,sheet,i)}
  catch(error){if(sheets.length>1)throw Error(sheet.name+' · '+error.message);throw error}
 }
 const app=e.engine==='cp'?'Creality_Print V7.3.0':'OrcaSlicer-2.5.5'
 const files={
 '[Content_Types].xml':xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="application/octet-stream"/><Default Extension="json" ContentType="application/json"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="txt" ContentType="text/plain"/></Types>'),
 '_rels/.rels':xml('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
 '3D/3dmodel.model':xml('<model unit="millimeter" xml:lang="de-DE" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021"><metadata name="Application">'+app+'</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><resources>'+palette+doc.volumes.join('')+doc.groups.join('')+'</resources><build>'+doc.items.join('')+'</build></model>'),
 'Metadata/model_settings.config':xml('<config>'+doc.objects.join('')+doc.plates.join('')+'</config>'),
 'Metadata/project_settings.config':zip.strToU8(JSON.stringify(configData))
 }
 if(doc.ranges.length)files['Metadata/layer_config_ranges.xml']=xml('<objects>'+doc.ranges.join('')+'</objects>')
 writeEars(doc,files)
 if(doc.heights.length)files['Metadata/layer_heights_profile.txt']=zip.strToU8(doc.heights.join('\n')+'\n')
 if(doc.events.length)files['Metadata/custom_gcode_per_layer.xml']=xml('<custom_gcodes_per_layer>'+doc.events.join('')+'</custom_gcodes_per_layer>')
 if(exporting){
  const {job}=reference
  const master=base||{process:ctx.processName,settings:job.settings,intent:job.intent}
  const setup=geometryOnly?null:exchangeSetup({id:e.id,tools:stock.tools,bed:ctx.bed,matrix:stock.matrix,machine:reference.machine,...processProfile(master)})
  files['Metadata/studio.json']=zip.strToU8(JSON.stringify({format:MANIFEST,version:doc.manifest.some(p=>p.materialProfile)?4:3,current,geometryOnly,setup,plates:doc.manifest}))
  attachProjectPictures(files,sheets.map(s=>s.job.pictures),current)
  for(const [name,file] of Object.entries(files))if(/^Metadata\//.test(name)&&file.length>16*1024**2)throw Error('Zu viele 3MF-Projektdaten. Bitte weniger Platten wählen.')
 }
 const data=zip.zipSync(files,{level:exporting?5:1})
 if(exporting&&data.length>214*1024**2)throw Error('Das 3MF wäre größer als 214 MB. Bitte weniger Platten wählen.')
 return {data,ctx,info:doc.info}
}
// All plates share one printer, bed, tool list and purge matrix. The process
// may be linked to the project default or overridden independently on any bed.
function compileProject(catalog,project){
 const {plates,base}=project
 const geometryOnly=project.includeProfile===false
 if(!Array.isArray(plates)||!plates.length||plates.length>MAX_PLATES)throw Error('Bitte 1 bis '+MAX_PLATES+' Platten für das 3MF wählen.')
 const current=Number.isInteger(project.current)&&project.current>=0&&project.current<plates.length?project.current:0
 let parts=0,triangles=0,hardware,sharedStock
 const signature=(name,settings)=>JSON.stringify([name,Object.entries(settings).sort(([a],[b])=>a.localeCompare(b))])
 const sheets=plates.map((job,index)=>{
  const name=cleanName(job?.plateName)||'Druckplatte '+(index+1)
  try{
   if(!Array.isArray(job?.models)||!job.models.length)throw Error('Leere Platte.')
   parts+=job.models.length
   for(let m of job.models)triangles+=m.points?.length/9
   if(parts>MAX_PARTS||!Number.isFinite(triangles)||triangles>MAX_TRIANGLES)throw Error('3MF mit zu vielen Teilen oder Dreiecken. Bitte weniger Platten wählen.')
   const ctx=config(catalog,geometryOnly?{id:job.id,machine:job.machine,models:job.models,tools:job.tools?.map(({material,color})=>({material,color}))}:job)
   const machine=normalizeMachine(catalog.get(job.id).e,job.machine)
   const ownMaterials=job.ownMaterials===true
   const shared=JSON.stringify([ctx.e.id,ctx.bed,machine,ctx.n])
   if(!ownMaterials){
    const stock=JSON.stringify([ctx.tools,ctx.matrix])
    if(sharedStock&&sharedStock!==stock)throw Error('Die Platten benötigen ein gemeinsames Drucker- und Filamentprofil.')
    sharedStock=stock
   }
   if(hardware&&hardware!==shared)throw Error('Die Platten benötigen ein gemeinsames Drucker- und Filamentprofil.')
   hardware=shared
   const process=signature(ctx.processName,geometryOnly?{}:validate(job.settings,ctx.e,ctx.n))
   return {job,ctx,name,machine,process,ownMaterials,independent:job.independent===true}
  }catch(error){if(plates.length>1)throw Error(name+' · '+error.message);throw error}
 })
 let linked=(sheets.find(s=>!s.independent)||sheets[0]).process
 if(base&&!geometryOnly){
  const {e,n}=sheets[0].ctx
  if(!catalog.get(e.id).plist.includes(base.process))throw Error('Grundprofil passt nicht zum Drucker.')
  linked=signature(base.process,validate(base.settings,e,n))
 }
 for(const sheet of sheets)if(sheet.process!==linked)sheet.independent=true
 return buildProject(sheets,current,base,true,geometryOnly)
}
function compile(catalog,job,{exporting=false}={}){
 if(exporting)return compileProject(catalog,Array.isArray(job.plates)?job:{plates:[job]})
 return buildProject([{job,ctx:config(catalog,job)}],0,null,false)
}
module.exports={compile,compileProject,mesh,within,exclusions}
