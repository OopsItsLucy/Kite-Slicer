import {checkFeedUnits} from './feed-units.mjs'
import {prepareVelo,veloIssue} from './velo.mjs'
import {fixedHead,fixedIssue,onlyHead} from './fixed-head.mjs'
import {tandemMode} from './tandem.mjs'
// Apply the selected nozzle diameter to every physical head. A machine may
// carry four source rows per head, even when all installed nozzles are alike.
// Leave definitions intact and collapse only the effective values for slicing.
const at=(values,i)=>Array.isArray(values)?values[i]??values[0]:values
function selectedRows(machine){
 const {nozzle_diameter:diameters,nozzle_variant_extruder_ids:ids,nozzle_variant_diameters:sizes,nozzle_variant_indices:indices}=machine
 if(!Array.isArray(sizes)||!Array.isArray(ids)||!Array.isArray(indices)||!Array.isArray(diameters)||sizes.length<=diameters.length)return null
 if(ids.length!==sizes.length||indices.length!==ids.length)throw Error('Unvollständige Zuordnung der Düsendurchmesser.')
 return diameters.map((d,i)=>{
  const idx=ids.findIndex((head,k)=>+head===i+1&&Math.abs(+sizes[k]-Number(d))<.0001)
  if(idx<0)throw Error('Für Düse '+(i+1)+' fehlt eine zum Durchmesser passende Variante.')
  return {head:i+1,index:+indices[idx],diameter:+d}
 })
}
function compact(profile,rows,prefix){
 const heads=profile[prefix+'_extruder_id']
 const versions=profile[prefix+'_nozzle_variant']
 if(!rows||!Array.isArray(heads)||!Array.isArray(versions)||heads.length!==versions.length||heads.length<=rows.length)return profile
 const order=rows.map(({head,index})=>heads.findIndex((n,i)=>+n===head&&+versions[i]===index))
 if(order.some(i=>i<0))throw Error('Die Düsenvariante passt nicht zum Druckprozess.')
 const out={...profile}
 for(const [k,v] of Object.entries(profile)){
  // Profile vectors, bed geometry and nozzle tables have different indexing.
  if(!Array.isArray(v)||v.length!==heads.length||/^(print(er)?_(?:extruder_|nozzle_)|nozzle_variant_|printable_area|(?:color_)?bed_exclude_area|compatible_|flush_volumes_)/.test(k))continue
  out[k]=order.map(i=>v[i])
 }
 if(prefix==='print')out.process_variant_source_indices=order.map(String)
 return out
}
export function normalizeHeads(machine){
 const rows=selectedRows(machine)
 let m=compact(machine,rows,'printer')
 // These stock presets list two filament inputs. Neither has a second hotend.
 const single=machine.printer_model==='Elegoo Neptune 2D'||machine.printer_model==='Flashforge Adventurer 3 Series'
 if(single){
  m={...m}
  for(const key of ['nozzle_diameter','extruder_offset','extruder_type','nozzle_volume_type','default_nozzle_volume_type'])
   if(Array.isArray(m[key])&&m[key].length>1)m[key]=[m[key][0]]
 }
 if(machine.printer_model==='Elegoo Neptune 2D'){
  // Two feeders meet in one nozzle. Let the native wipe tower handle ramming,
  // unload and reload. The stock manual path would merely emit a comment.
  m.manual_filament_change='0'
  m.change_filament_gcode=''
  m.machine_start_gcode=String(m.machine_start_gcode||'').replace(/^(G1 E90 [^\r\n]*\r?\n)(M109 [^\r\n]*\r?\n)/m,'$2$1')
 }
 return {machine:m,process:q=>compact(q,rows,'print')}
}

export function headDefaults(e,m){
 const side=fixedHead(e.machine)
 if(side!=null){
  const opts={cap:1,system:side?'Rechte Düse':'Linke Düse',fixedHead:side}
  if(e.nozzles.length!==2||e.nozzles.some(d=>d!==.4)||!onlyHead(m.machine_start_gcode||'',side))opts.block='Einzelkopfprofil ohne eindeutige Düsenzuordnung.'
  return opts
 }
 const tandem=tandemMode(e.machine,m.machine_start_gcode)
 if(tandem)return {cap:1,system:'IDEX',tandem}
 if(e.model==='Elegoo Neptune 2D')return {cap:2,system:'2 in 1',sharedNozzle:true,requiresTower:true}
 if(e.model==='Flashforge Adventurer 3 Series')return {cap:1,system:''}
 if(e.nozzles.length>1&&at(m.use_relative_e_distances,0)==='0')return {towerUnsupported:true}
 return {}
}
export function headSettings(e,a,n){
 prepareVelo(e.machine,a,n)
 if(e.fixedHead!=null&&n!==1)throw Error('Das Einzelkopfprofil unterstützt genau ein Filament. Für beide Düsen das Dual-Profil wählen.')
 if(n<2){a.enable_prime_tower='0';return}
 if(e.towerUnsupported&&a.enable_prime_tower==='1')throw Error('Der Spülturm passt nicht zur absoluten Extrusion dieses Druckerprofils. Spülturm deaktivieren.')
 if(e.requiresTower&&a.enable_prime_tower==='1'){
  a.enable_filament_ramming='1'
  a.manual_filament_change='0'
  a.change_filament_gcode=''
  for(const key of ['filament_unloading_speed','filament_unloading_speed_start','filament_loading_speed']){
   const values=Array.from({length:n},(_,i)=>String(Math.min(20,parseFloat(at(a[key],i))||20)))
   a[key]=values
  }
 }
}
function header(code,key){
 return code.match(new RegExp('^; '+key+' = (.+)','m'))?.[1].trim()
}
export function verifyHeads(code,ctx){
 const {a,e,n}=ctx
 const issue=checkFeedUnits(code,e.machine,n)||fixedIssue(code,e.machine,n)||veloIssue(code,e.machine,n,a.nozzle_temperature_initial_layer)
 if(issue)throw Error(issue)
 if(e.tandem&&(n!==1||tandemMode(e.machine,code)!==e.tandem||/^T[1-9]\d*\b/m.test(code)))
  throw Error('Die Aufteilung für den Kopier- oder Spiegelmodus passt nicht zur Druckdatei.')
 if(n>1&&e.engine==='orca'){
  const cols=header(code,'filament_self_index')
  if(!cols||cols!==a.filament_self_index.join(','))throw Error('Die Materialwerte lassen sich nicht eindeutig den Filamentplätzen zuordnen.')
  if(e.nozzles.length>1&&(header(code,'filament_map_mode')!=='Manual'||header(code,'filament_map')!==a.filament_map.join(',')))
   throw Error('Die verwendete Düse passt nicht zur Werkzeugzuordnung. Druckprofil prüfen.')
 }
 if(!e.sharedNozzle)return
 const load=code.search(/^G1 E90\b/m),heat=code.search(/^M109 S(?:1[5-9]\d|2\d\d)\b/m)
 if(heat<0||load<0||heat>load)throw Error('Die Aufheizphase der gemeinsamen Düse ist nicht eindeutig.')
 const tools=[...code.matchAll(/^T([01])\b/gm)].map(x=>+x[1])
 const changes=tools.filter((t,i)=>i>0&&tools[i-1]!==t).length
 const unload=code.match(/^; CP TOOLCHANGE UNLOAD/gm)?.length||0
 const reload=code.match(/^; CP TOOLCHANGE LOAD/gm)?.length||0
 if(!tools.length||/^; MANUAL_TOOL_CHANGE\b/m.test(code)||changes&&(unload<changes||reload<changes||a.enable_prime_tower!=='1'))
  throw Error('Für die gemeinsame Düse sind die Entlade- und Ladewege am Spülturm erforderlich.')
}
