'use strict'
const zip=require('../lib/fflate.js'),{config,round,number}=require('./config.cjs')
const {validate}=require('./options.mjs')
const {thermalSteps}=require('./temperature.mjs')
const {attachPictures}=require('./print-packet.cjs')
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
function mesh(model,e,n,ignoreBounds=false){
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
  triangles.push('<triangle v1="'+ids[0]+'" v2="'+ids[1]+'" v3="'+ids[2]+'"'+paintAttr('paint_color',paint.color?.[idx],n,paint.detail?.color?.[idx])+paintAttr('paint_supports',paint.support?.[idx],2,paint.detail?.support?.[idx])+paintAttr('paint_seam',paint.seam?.[idx],2,paint.detail?.seam?.[idx]) + '/>')
 }
 if(!triangles.length)throw Error('Keine gültigen Flächen · '+name)
 return {xml:'<mesh><vertices>'+vertices.join('')+'</vertices><triangles>'+triangles.join('')+'</triangles></mesh>',bounds:{minX,minY,minZ,maxX,maxY,maxZ},invalid}
}
function compile(catalog,job,{exporting=false}={}){
 const ctx=config(catalog,job)
 const {a,e,n}=ctx
 if(!job.models?.length)throw Error('Leere Platte.')
 if(job.models.some(m=>String(m.settings?.flush_into_objects)==='1')){
  if(n<2||a.enable_prime_tower!=='1'||new Set(ctx.tools.map(t=>t.material)).size>1)throw Error('Spülobjekte erfordern mehrere Filamente mit gleichem Profil und Spülturm.')
 }
 let byGroup=new Map(),serial=1,volumes=[],groups=[],objects=[],instances=[],items=[],ranges=[],heights=[],info=[]
 for(let [i,m] of job.models.entries()){
  let key=m.group||'__single'+i
  if(!byGroup.has(key))byGroup.set(key,[])
  byGroup.get(key).push(m)
 }
 for(let [key,parts] of byGroup){
  let main=parts.find(m=>!m.role||m.role==='part')
  if(!main)throw Error('Modifikator ohne Bauteil. Bitte einem Objekt zuordnen.')
  let components=[],tags=[],low=Infinity
  const idx=groups.length+1
  for(let m of parts){
   const role=m.role||'part',pid=serial++,slot=m.slot||1
   if(!Object.hasOwn(roleNames,role)||!Number.isInteger(slot)||slot<1||slot>n)throw Error('Objektart oder Filamentplatz prüfen.')
   const {xml:s,bounds,invalid}=mesh(m,e,n,role!=='part')
   if(role==='part')low=Math.min(low,bounds.minZ)
   info.push({name:m.name,role,slot,key,bounds,invalid})
   volumes.push('<object id="'+pid+'" type="model">'+s+'</object>')
   components.push('<component objectid="'+pid+'"/>')
   tags.push('<part id="'+pid+'" subtype="'+roleNames[role]+'">'+tag('name',m.name)+(parts.length>1&&role==='part'?tag('extruder',slot):'')+settings(validate(m.volumeSettings,e,n,'part'))+'</part>')
  }
  if(low>.002)throw Error('Objekt schwebt über dem Druckbett · '+main.name)
  const id=serial++
  groups.push('<object id="'+id+'" type="model"><components>'+components.join('')+'</components></object>')
  items.push('<item objectid="'+id+'" transform="1 0 0 0 1 0 0 0 1 0 0 0" printable="1"/>')
  objects.push('<object id="'+id+'">'+tag('name',main.name)+tag('extruder',main.slot||1)+settings(validate(main.settings,e,n,'object'))+tags.join('')+'</object>')
  instances.push('<model_instance>'+tag('object_id',id)+tag('instance_id','0')+tag('identify_id',id)+'</model_instance>')
  if(main.ranges?.length){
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
  if(main.heights?.length){
   let h=main.heights
   if(h.length<4||h.length%2||h.length>40000||h.some((x,i)=>!Number.isFinite(x)||(i%2?(x<e.minLayer||x>e.maxLayer):(x<0||x>e.H||i>0&&x<h[i-2]))))throw Error('Variable Schichthöhen prüfen.')
   heights.push('object_id='+idx+'|'+h.join(';'))
  }
 }
 const app=e.engine==='cp'?'Creality_Print V7.3.0':'OrcaSlicer-2.5.5'
 const files={
 '[Content_Types].xml':xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="application/octet-stream"/><Default Extension="json" ContentType="application/json"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="txt" ContentType="text/plain"/></Types>'),
 '_rels/.rels':xml('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
 '3D/3dmodel.model':xml('<model unit="millimeter" xml:lang="de-DE" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021"><metadata name="Application">'+app+'</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><resources>'+volumes.join('')+groups.join('')+'</resources><build>'+items.join('')+'</build></model>'),
 'Metadata/model_settings.config':xml('<config>'+objects.join('')+'<plate>'+tag('plater_id','1')+instances.join('')+'</plate></config>'),
 'Metadata/project_settings.config':zip.strToU8(JSON.stringify(a))
 }
 if(ranges.length)files['Metadata/layer_config_ranges.xml']=xml('<objects>'+ranges.join('')+'</objects>')
 if(heights.length)files['Metadata/layer_heights_profile.txt']=zip.strToU8(heights.join('\n')+'\n')
 if(job.events?.length){
  const steps=thermalSteps(job,ctx)
  let step=0
  let data=job.events.map(ev=>{
   let z=number(ev.z,.01,e.H,'Pause'),tool=number(ev.tool||1,1,n,'Farbwechsel')
   if(ev.type==='temp'){
    const {line,slot}=steps[step++]
    return '<layer top_z="'+z+'" type="4" extruder="'+slot+'" color="'+ctx.colors[slot-1]+'" extra="'+esc(line)+'" gcode="'+esc(line)+'"/>'
   }
   if(!Number.isInteger(tool)||!['pause','tool'].includes(ev.type))throw Error('Unbekannte Aktion.')
   if(ev.type==='pause'&&!a.machine_pause_gcode)throw Error('Maschinenprofil ohne Pausenbefehl.')
   return '<layer top_z="'+z+'" type="'+(ev.type==='pause'?1:2)+'" extruder="'+tool+'" color="'+ctx.colors[tool-1]+'" extra="" gcode="'+esc(ev.type==='pause'?a.machine_pause_gcode:'tool_change')+'"/>'
  })
  files['Metadata/custom_gcode_per_layer.xml']=xml('<custom_gcodes_per_layer><plate><plate_info id="1"/>'+data.join('')+'<mode value="'+(n>1?'MultiAsSingle':'SingleExtruder')+'"/></plate></custom_gcodes_per_layer>')
 }
 if(exporting){
  const {pictures,packet,autoTower,...values}=job
  if(autoTower)values.tower=null
  attachPictures(files,pictures)
  files['Metadata/studio.json']=zip.strToU8(JSON.stringify({...values,id:e.id,version:2,material:ctx.tools[0].material,tools:ctx.tools,process:ctx.processName,bed:ctx.bed,settings:job.settings||{},models:[...byGroup.values()].flat().map(({points,...rest})=>rest)}))
 }
 return {data:zip.zipSync(files,{level:exporting?5:1}),ctx,info}
}
module.exports={compile,mesh,within,exclusions}
