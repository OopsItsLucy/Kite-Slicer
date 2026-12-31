import {materialAt} from './variant.mjs'
// Machine data may also arrive through a portable project. Only typed fields
// can reach the native process. There is deliberately no field for scripts.
import {customBed,bedCheck,planBed} from './bed.mjs'
import {normalizePreset,options} from './options.mjs'
import {readSetup} from './archive.mjs'
const generic=e=>e.v==='Custom'&&e.nozzles.length===1
export const editableArea=e=>e.rectangle&&e.minX===0&&e.minY===0
export const driveOptions=[
 ['zOffset','Z-Versatz',-1,1,'mm','offset'],
 ['retraction_length','Rückzugslänge',0,20,'mm','retraction'],
 ['z_hop','Z-Hub',0,5,'mm','zHop'],
 ['retraction_speed','Rückzugstempo',1,120,'mm/s','retractSpeed'],
 ['deretraction_speed','Vorschub',1,120,'mm/s','returnSpeed']
]
export const operatingLimits=[
 ['maxTemp','Düsentemperatur',140,500,'°C'],
 ['maxBed','Betttemperatur',0,150,'°C'],
 ['printSpeed','Drucktempo',5,1500,'mm/s'],
 ['travelSpeed','Fahrtempo',5,2000,'mm/s'],
 ['acceleration','Beschleunigung',10,100000,'mm/s²'],
 ['flow','Volumenstrom',.1,150,'mm³/s']
]
const num=(n,a,b,label)=>{
 if((typeof n!=='number'&&typeof n!=='string')||String(n).trim()===''||!Number.isFinite(+n)||+n<a||+n>b)throw Error(label+' · zulässig '+a+' bis '+b)
 return Math.round(+n*100000)/100000
}
export function normalizeMachine(e,changes={}){
 if(!changes||typeof changes!=='object'||Array.isArray(changes))throw Error('Maschinenprofil prüfen.')
 const item={}
 for(const [key,label,low,high] of driveOptions)if(changes[key]!=null)item[key]=num(changes[key],low,high,label)
 if(changes.size){
  const c=changes.size
  if(!editableArea(e))throw Error('Für dieses Profil ist der Arbeitsbereich festgelegt.')
  const base=e.v==='Custom'
  const width=num(c.width,20,base?2000:e.W,'Breite')
  const depth=num(c.depth,20,base?2000:e.D,'Tiefe')
  const height=num(c.height,5,base?2000:e.H,'Höhe')
  const kind=c.kind||'rect',origin=c.origin||'corner'
  if(!['rect','circle'].includes(kind)||!['corner','center'].includes(origin)||!base&&(kind!=='rect'||origin!=='corner'))throw Error('Bettform und Ursprung prüfen.')
  if(kind==='circle'&&width!==depth)throw Error('Ein rundes Bett braucht einen einheitlichen Durchmesser.')
  item.size={width,depth,height,kind,origin}
 }
 if(changes.keepOut!=null){
  if(!Array.isArray(changes.keepOut)||changes.keepOut.length>12)throw Error('Bis zu zwölf zusätzliche Sperrflächen sind möglich.')
  const p=customBed(e,item)
  if(changes.keepOut.length)item.keepOut=changes.keepOut.map(z=>{
   const x=num(z.x,p.minX,p.maxX,'Sperrfläche X'),y=num(z.y,p.minY,p.maxY,'Sperrfläche Y')
   const w=num(z.w,.1,p.maxX-x,'Sperrfläche Breite'),d=num(z.d,.1,p.maxY-y,'Sperrfläche Tiefe')
   if(w>=p.W&&d>=p.D)throw Error('Sperrfläche bedeckt die ganze Platte.')
   return {x,y,w,d}
  })
 }
 if(changes.operation){
  const limits={}
  for(const [key,label,low,high] of operatingLimits){
   const value=changes.operation[key]
   if(value!=null)limits[key]=num(value,low,key==='maxTemp'&&e.maxTemp?Math.min(high,e.maxTemp):e.operation?.[key]!=null?Math.min(high,e.operation[key]):high,label)
  }
  if(Object.keys(limits).length)item.operation=limits
 }
 if(changes.feed!=null){
  if(e.v!=='Custom'||![1.75,2.85,3].includes(+changes.feed))throw Error('Filamentdurchmesser prüfen.')
  item.feed=+changes.feed
 }
 if(changes.sequence){
  if(!generic(e)||!sequences(e).some(v=>v[0]===changes.sequence))throw Error('Startvariante gehört nicht zu diesem Drucker.')
  item.sequence=changes.sequence
 }
 return item
}
// Match physical overrides even when two variants share the same template.
// Names, colours and process settings are irrelevant to printer routing.
export function machineKey(e,changes={}){
 const changeset=normalizeMachine(e,changes)
 return Object.keys(changeset).length?JSON.stringify(changeset):''
}
export function fitsDevice(device,id,hardware){
 return !!device&&!!id&&device.profile===id&&typeof hardware==='string'&&(device.hardware||'')===hardware
}
export function sequences(e){
 if(!generic(e))return []
 if(e.firmware==='klipper')return [['original','PRINT_START mit BED und EXTRUDER'],['start_print','START_PRINT mit BED_TEMP und EXTRUDER_TEMP'],['basic','Homing und Heizen ohne Makro']]
 return [['basic','Homing und Heizen ohne feste XY-Fahrten']]
}
export function script(e,item,source){
 if(!generic(e))return null
 const first=item.sequence||sequences(e)[0][0]
 if(first==='original')return null
 if(first==='start_print'){
  return {start:'M140 S0\nM104 S0\nSTART_PRINT EXTRUDER_TEMP=[first_layer_temperature] BED_TEMP=[first_layer_bed_temperature]\n',end:'END_PRINT'}
 }
 // No fixed purge or park coordinates are valid for every build surface.
 // Bed probing, an initial purge and machine-specific parking are separate
 // procedures that the operator must check for their machine.
 const mode=source?.use_relative_e_distances==='0'?'M82':'M83'
 return {start:['G90',mode,'M140 S[first_layer_bed_temperature]','G28','M190 S[first_layer_bed_temperature]','M109 S[first_layer_temperature]','G92 E0',''].join('\n'),end:'M400\nM104 S0\nM140 S0\nM107\nM84\n'}
}
const printFields='outer_wall_speed inner_wall_speed small_perimeter_speed top_surface_speed bottom_surface_speed gap_infill_speed sparse_infill_speed internal_solid_infill_speed skirt_speed initial_layer_speed initial_layer_infill_speed bridge_speed internal_bridge_speed support_speed support_interface_speed ironing_speed overhang_1_4_speed overhang_2_4_speed overhang_3_4_speed overhang_4_4_speed overhang_totally_speed'.split(' ')
const accelFields='default_acceleration outer_wall_acceleration inner_wall_acceleration top_surface_acceleration sparse_infill_acceleration internal_solid_infill_acceleration initial_layer_acceleration bridge_acceleration travel_acceleration'.split(' ')
const first=x=>Array.isArray(x)?x[0]:x
function reduce(obj,key,value){
 const v=first(obj[key])
 if(!v||!value||!Number.isFinite(+v)||+v<=value)return
 obj[key]=Array.isArray(obj[key])?obj[key].map(x=>String(Math.min(+x,value))):String(value)
}
export function applyLimits(obj,e){
 const limits=e.operation
 if(!limits)return
 const {byKey}=options(e.engine)
 function clamp(field,limit){
  const spec=byKey[field]
  if(!spec||!limit)return
  const value=obj[field]??spec.base
  const items=Array.isArray(value)?value:[value]
  const adjusted=items.map(v=>{
   if(String(v).endsWith('%')){
    if(parseFloat(v)<=100)return v
    // Both engines default to 150% of bridge speed for internal bridges.
    // This setting is often absent from a machine's JSON preset.
    if(field==='internal_bridge_speed'){
     const base=+first(obj.bridge_speed??byKey.bridge_speed.base)
     if(base>0)return String(Math.min(base*parseFloat(v)/100,limit))
    }
    return '100%'
   }
   return +v>limit?String(limit):v
  })
  if(adjusted.some((v,i)=>v!==items[i]))obj[field]=spec.vector||Array.isArray(value)?adjusted:adjusted[0]
 }
 for(let field of printFields)clamp(field,limits.printSpeed)
 for(let field of accelFields)clamp(field,limits.acceleration)
 clamp('travel_speed',limits.travelSpeed)
 clamp('initial_layer_travel_speed',limits.travelSpeed)
 if(e.legacyNote){
  // In these profiles travel_speed_z = 0 would inherit the faster XY rate.
  const axisLimit=(limitName,keys,replaceZero)=>{
   const max=+first(obj[limitName])
   if(!(max>0&&Number.isFinite(max)))return
   for(const key of keys){
    if(obj[key]==null)continue
    const adjust=v=>Number.isFinite(+v)&&(+v>max||replaceZero&&+v<=0)?String(max):v
    obj[key]=Array.isArray(obj[key])?obj[key].map(adjust):adjust(obj[key])
   }
  }
  axisLimit('machine_max_speed_z',['travel_speed_z'],true)
  axisLimit('machine_max_speed_e',['retraction_speed','deretraction_speed','filament_retraction_speed','filament_deretraction_speed'],false)
 }
 for(let field of ['machine_max_acceleration_x','machine_max_acceleration_y','machine_max_acceleration_travel','machine_max_acceleration_extruding'])reduce(obj,field,limits.acceleration)
 for(let field of ['machine_max_speed_x','machine_max_speed_y'])reduce(obj,field,limits.travelSpeed)
 if(limits.flow&&Array.isArray(obj.filament_max_volumetric_speed))obj.filament_max_volumetric_speed=obj.filament_max_volumetric_speed.map(v=>String(Math.min(parseFloat(v)||limits.flow,limits.flow)))
}
export function checkTemperature(e,out,bedField){
 let {maxTemp,maxBed}=e.operation||{}
 if(maxTemp&&['nozzle_temperature','nozzle_temperature_initial_layer'].some(k=>+out[k]>maxTemp))throw Error('Filament über dem Düsenlimit von '+maxTemp+' °C. Anderes Materialprofil wählen.')
 if(maxBed!=null&&[bedField+'_temp',bedField+'_temp_initial_layer'].some(k=>+out[k]>maxBed))throw Error('Bettprofil über dem Limit von '+maxBed+' °C. Druckplatte und Material prüfen.')
}
export function checkOutput(e,s){
 const v=e.operation||{}
 if(e.heatedBed===false&&s.maxBed>0)throw Error('Eine Heizbettanforderung passt nicht zum unbeheizten Druckbett.')
 if(v.maxTemp&&s.maxTemp>v.maxTemp||v.maxBed!=null&&s.maxBed>v.maxBed)throw Error('Die erzeugte Datei überschreitet eine Temperaturgrenze.')
 if(v.printSpeed&&s.maxSpeed>v.printSpeed+.05)throw Error('Mindestens eine Druckbahn überschreitet das eingestellte Drucktempo. Werte für Modifikatoren und Sonderbahnen prüfen.')
 if(v.travelSpeed&&s.maxTravel>v.travelSpeed+.05)throw Error('Eine Leerfahrt überschreitet das eingestellte Fahrtempo.')
 if(s.violation)throw Error('Druckbahn außerhalb der freigegebenen Fläche · Schicht '+s.violation.layer+', Zeile '+s.violation.line+'. Ränder, Stützen und Sperrflächen prüfen.')
}
// An off-centre, generated calibration cube is enough to detect a shifted
// origin, incorrect path scaling or a mismatched template without a device.
export function testCube(e,slot=1){
 const w=Math.min(12,e.W*.22,e.D*.22)
 const round=v=>Math.round(v*100000)/100000
 const area=bedCheck(e,1)
 let x=e.cx-e.W*.119,y=e.cy+e.D*.063
 if(!area.bounds({minX:x-w/2-2,maxX:x+w/2+2,minY:y-w/2-2,maxY:y+w/2+2})){
  const b=planBed(e,[{id:1,w,d:w}],{margin:2}).arranged[0]
  if(!b)throw Error('Keine freie Fläche für den Profiltest.')
  x=b.minX+w/2;y=b.minY+w/2
 }
 const verts=[[-1,-1],[1,-1],[1,1],[-1,1]]
 const triangles=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]
 const h=round(Math.min(e.H-1,6))
 const points=triangles.flatMap(i=>[round(x+verts[i%4][0]*w/2),round(y+verts[i%4][1]*w/2),i>=4?h:0])
 return {x,y,w,h,model:{slot,points,name:'Profiltest',role:'part'}}
}
export function checkCube(e,cube,stats){
 const b=stats.wallBounds
 if(!b||!(stats.total>0&&stats.printed>0))throw Error('Keine Wände oder Materialwerte erkannt.')
 const [dx,dy]=e.offsets?.[0]||[0,0]
 const error=Math.max(Math.abs((b[0]+b[3])/2+dx-cube.x),Math.abs((b[1]+b[4])/2+dy-cube.y))
 if(error>.35)throw Error('Die erzeugten Druckbahnen liegen an einer unerwarteten Position. Nullpunkt und Firmware prüfen.')
 if(Math.abs(b[3]-b[0]-cube.w)>Math.max(1.5,e.nozzle*2)||Math.abs(b[4]-b[1]-cube.w)>Math.max(1.5,e.nozzle*2))throw Error('Die erzeugten Wände entsprechen nicht dem Testkörper.')
 return {error:+error.toFixed(3),seconds:stats.seconds,grams:stats.total,layers:stats.layerCount,maxTemp:stats.maxTemp,maxBed:stats.maxBed,maxFlow:stats.maxFlow,maxSpeed:stats.maxSpeed}
}
export function materialOptions(plate,low,high){
 return {
  temp:['nozzle_temperature',low,high],firstTemp:['nozzle_temperature_initial_layer',low,high],
  plate:[plate+'_temp',0,130],firstPlate:[plate+'_temp_initial_layer',0,130],
  flow:['filament_flow_ratio',.7,1.3],volumetric:['filament_max_volumetric_speed',.1,100],
  fanMin:['fan_min_speed',0,100],fanMax:['fan_max_speed',0,100],density:['filament_density',.1,10],price:['filament_cost',0,9999],pressure:['pressure_advance',0,1]
 }
}
function cardTool(e,bed,{material,color,overrides},slot){
 const f=materialAt(e,material,slot)
 if(!f)throw Error('Das Materialprofil gehört nicht zu diesem Drucker.')
 const allowed=materialOptions(e.machineData.bedTypes[bed],f.low||140,f.high||320)
 const values={}
 for(const [k,v] of Object.entries(overrides||{})){
  if(!Object.hasOwn(allowed,k))throw Error('Unbekannte Materialoption im Druckerprofil.')
  const [,low,high]=allowed[k]
  values[k]=num(v,low,high,k)
 }
 return {material,color,overrides:values}
}
export function machineCard(e,name,setup){
 if(e.personal)throw Error('Für ein teilbares Profil zuerst eine öffentliche Druckervorlage wählen.')
 const s=readSetup(setup)
 const allowed=normalizeMachine(e,s.machine)
 const v=normalizePreset(s.settings,e,s.tools.length)
 if(v.ignored.length)throw Error('Prozessoptionen passen nicht zur Druckervorlage.')
 const tools=s.tools.map((t,i)=>cardTool(e,s.bed,t,i+1))
 if(!tools.length||tools.length>e.cap||setup.tools.length>e.cap)throw Error('Die Anzahl der Filamentplätze passt nicht zu diesem Drucker.')
 if(!Object.hasOwn(e.machineData.bedTypes,s.bed)||!e.processes.some(x=>x.name===s.process))throw Error('Druckplatte oder Druckprozess nicht verfügbar.')
 if(setup.matrix?.length&&!s.matrix)throw Error('Ungültige Spülmatrix.')
 return {format:'Slicer machine',version:1,name:String(name).trim().slice(0,90),
  setup:{id:e.id,process:s.process,bed:s.bed,tools,machine:allowed,settings:v.settings,matrix:s.matrix,intent:/^[a-z]{3,18}$/.test(s.intent)?s.intent:null}}
}
export function importCard(e,data){
 if(!data||data.format!=='Slicer machine'||data.version!==1||!data.setup||data.setup.id!==e.id||e.personal||e.block)throw Error('Diese Druckervorlage ist nicht verfügbar.')
 const item=machineCard(e,typeof data.name==='string'?data.name:'',data.setup)
 if(!item.name)throw Error('Bezeichnung des Druckerprofils prüfen.')
 return item
}
