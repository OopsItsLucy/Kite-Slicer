import {fields} from './fields.mjs'
import {nativeTypes} from './types.mjs'

const names={
 none:'Aus',disabled:'Aus',enabled:'Ein',default:'Standard',auto:'Automatisch',everywhere:'Überall',topbottom:'Oben und unten',nowhere:'Nirgends',
 'by layer':'Schichtweise','by object':'Objektweise',as_obj_list:'Wie Objektliste',limited:'Begrenzt',nofilter:'Ohne Filter',ensure_critical_only:'Nur kritische Stellen',ensure_moderate:'Moderat',ensure_all:'Überall',
 concentric:'Konzentrisch','zig-zag':'Zickzack',zigzag:'Zickzack',monotonic:'Monoton',monotonicline:'Monotone Linien',alignedrectilinear:'Gleichgerichtete Linien',hilbertcurve:'Hilbert-Kurve',archimedeanchords:'Archimedische Spirale',octagramspiral:'Achtsternspirale',
 'inner wall/outer wall':'Innen → außen','outer wall/inner wall':'Außen → innen','inner-outer-inner wall':'Innen → außen → innen','adaptive outer wall/inner wall':'Adaptiv außen → innen',ccw:'Gegen den Uhrzeigersinn',cw:'Im Uhrzeigersinn',gradualdir_x:'X-Achse',gradualdir_y:'Y-Achse',gradualdir_z:'Z-Achse',
 grid:'Gitter',line:'Linien',cubic:'Kubisch',triangles:'Dreiecke','tri-hexagon':'Trihexagonal',gyroid:'Gyroid',honeycomb:'Waben',adaptivecubic:'Adaptiv kubisch','3dhoneycomb':'3D-Waben',supportcubic:'Stützkubisch',lightning:'Blitz',crosshatch:'Kreuzschraffur',cross:'Kreuz',cross3d:'3D-Kreuz',quarter_cubic:'Viertelkubisch',tetrahedral:'Tetraeder',
 tpmsd:'Schwarz D',tpms_gradual_g:'Gyroid mit Verlauf',tpms_gradual_d:'Schwarz D mit Verlauf',tpms_gradual_fk:'Fischer-Koch mit Verlauf',tpmsfk:'Fischer-Koch','zig-zag2':'Zickzack II','cross-zag':'Kreuz-Zickzack','locked-zag':'Verzahntes Zickzack','lateral-honeycomb':'Seitliche Waben','lateral-lattice':'Seitliches Gitter',field:'Feld',
 external:'Außen',all:'Alle Konturen',allwalls:'Alle Wände',displacement:'Versatz',extrusion:'Extrusion',combined:'Kombiniert',classic:'Klassisch',perlin:'Perlin',billow:'Wolken',ridgedmulti:'Grate',voronoi:'Voronoi','no ironing':'Aus',top:'Alle Oberseiten',topmost:'Nur oberste Fläche',solid:'Alle geschlossenen Flächen',nearest:'Nächster Punkt',aligned:'Ausgerichtet',aligned_back:'Hinten ausgerichtet',back:'Hinten',random:'Zufällig',assemble_zgap:'Montagespalt',
 perobject:'Pro Objekt',regular:'Normal',even_odd:'Gerade / ungerade',close_holes:'Löcher schließen','normal(auto)':'Normal · automatisch','tree(auto)':'Baum · automatisch','normal(manual)':'Normal · manuell','tree(manual)':'Baum · manuell',xy_overrides_z:'XY vor Z',z_overrides_xy:'Z vor XY',rectilinear:'Geradlinig','rectilinear-grid':'Rechteckgitter',hollow:'Hohl',rectilinear_interlaced:'Verschränkte Linien',snug:'Eng anliegend',tree_slim:'Schlank',tree_strong:'Kräftig',tree_hybrid:'Hybrid',organic:'Organisch',arachne:'Arachne',
 best_of:'Optimiert',snake:'Schlangenlinien',external_bridge_only:'Nur außen',internal_bridge_only:'Nur innen',apply_to_all:'Alle Brücken',spiralinset:'Spirale nach innen',outward:'Nach außen',inward:'Nach innen',distance_warp:'Nach Abstand',smooth_blend:'Weicher Verlauf',stepped_shells:'Gestufte Schalen',lobes:'Lappen',normal_z:'Z-Normale',normal_y:'Y-Normale',normal_x:'X-Normale',linear:'Linear',quadratic:'Quadratisch',exponential:'Exponentiell',crosszag:'Kreuz-Zickzack',lockedzag:'Verzahntes Zickzack',quartercubic:'Viertelkubisch',hole:'Bohrungen',disabled_fuzzy:'Profil deaktiviert',ripple:'Wellen',sparse_infill:'Nur Füllung',
 auto_brim:'Automatisch',brim_ears:'Haftohren',outer_only:'Nur außen',inner_only:'Nur innen',outer_and_inner:'Außen und innen',no_brim:'Kein Rand',partiallybridge:'Teilbrücke',sacrificiallayer:'Opferschicht'
}
export function localName(value,key){
 if(key==='skirt_type'&&value==='combined')return 'Gemeinsam'
 return Object.hasOwn(names,value)?names[value]:value
}
export const groups=[],specs=[]
let section,sub
for(let line of fields.trim().split(/\r?\n/)){
 if(line.startsWith('[')){
  const [id,label,icon]=line.slice(1,-1).split('|')
  section={id,label,icon};groups.push(section);continue
 }
 if(line.startsWith('#')){sub=line.slice(2);continue}
 const [key,label,raw,desc]=line.replace(/^\*/,'').split('|')
 if(!key)continue
 const [range,unit='']=raw.split(' '),[low,high]=range.split('~').map(Number)
 specs.push({key,label,desc,section:section.id,sub,expert:line.startsWith('*'),low,high,unit,slot:range==='@'})
}
const allowedObject=new Set(('layer_height print_flow_ratio wall_loops wall_sequence wall_generator sparse_infill_pattern sparse_infill_density top_shell_layers bottom_shell_layers top_shell_thickness bottom_shell_thickness top_surface_pattern bottom_surface_pattern infill_direction infill_wall_overlap thin_walls enable_support support_type support_style support_threshold_angle support_on_build_plate_only brim_type brim_width seam_position ironing_type ironing_speed ironing_flow ironing_spacing fuzzy_skin fuzzy_skin_thickness fuzzy_skin_point_distance detect_thin_wall only_one_wall_top extra_perimeters_on_overhangs make_overhang_printable make_overhang_printable_angle outer_wall_speed inner_wall_speed sparse_infill_speed top_surface_speed bridge_speed bridge_flow bridge_angle').split(' '))
const allowedVolume=new Set(('wall_loops sparse_infill_pattern sparse_infill_density top_shell_layers bottom_shell_layers top_shell_thickness bottom_shell_thickness top_surface_pattern bottom_surface_pattern infill_direction infill_wall_overlap ironing_type ironing_speed ironing_flow ironing_spacing fuzzy_skin fuzzy_skin_thickness fuzzy_skin_point_distance detect_thin_wall only_one_wall_top outer_wall_speed inner_wall_speed sparse_infill_speed top_surface_speed bridge_speed bridge_flow bridge_angle').split(' '))
export function supportsScope(key,scope='process'){
 if(key==='flush_into_objects')return scope==='object'
 return scope==='process'||scope==='object'&&allowedObject.has(key)||scope==='part'&&allowedVolume.has(key)||scope==='range'&&(key==='layer_height'||allowedVolume.has(key))
}
const cache={}
export function options(engine){
 if(!Object.hasOwn(nativeTypes,engine))throw Error('Profilformat unbekannt.')
 if(cache[engine])return cache[engine]
 const table=nativeTypes[engine]
 const all=specs.filter(o=>Object.hasOwn(table,o.key)).map(o=>{
  const t=table[o.key]
  const choices=t.e?.map(value=>({value,label:localName(value,o.key)}))
  return {...o,kind:o.slot?'slot':t.t?'bool':t.e?'enum':'number',vector:!!t.v,integer:!!t.i,relative:!!t.r,percent:!!t.p,base:t.b,choices,low:t.min??o.low,high:t.max??o.high}
 })
 const objectOnly=[{key:'flush_into_objects',label:'Als Spülobjekt verwenden',desc:'Die Farben dieses Objekts können sich mischen. Nur bei gleichartigen Filamenten mit Spülturm.',kind:'bool',base:'0',expert:true}]
 return cache[engine]={all,objectOnly,byKey:Object.fromEntries([...all,...objectOnly].map(o=>[o.key,o]))}
}
export const scalar=(v)=>Array.isArray(v)?v[0]:v
export function effective(meta,processName,overrides={}){
 const q=meta.processes.find(p=>p.name===processName)||{}
 return Object.fromEntries(options(meta.engine).all.map(o=>{
  let v=String(scalar(overrides[o.key]??q[o.key])??'').trim()
  if(v===''||v==='nil')v=o.base
  if(o.percent&&!v.endsWith('%'))v+='%'
  if(o.key==='tree_support_wall_count'&&meta.engine==='cp'&&v==='-1')v='0'
  if(meta.engine==='orca'){
   if(o.key==='enable_arc_fitting'&&['1','0'].includes(v))v=v==='1'?'enabled':'disabled'
   if(o.key.endsWith('_pattern')&&v==='zig-zag')v='rectilinear'
   if(o.key.endsWith('_pattern')&&v==='quarter_cubic')v='quartercubic'
  }
  return [o.key,v]
 }))
}
export function bounds(o,meta,n=1,percentage=false){
 if(o.slot)return [0,n]
 if(o.key==='layer_height')return [meta.minLayer,meta.maxLayer]
 if(o.key==='initial_layer_print_height')return [Math.max(.02,meta.minLayer*.75),Math.min(meta.nozzle*.95,1.5)]
 if(o.key==='tree_support_wall_count'&&meta.engine==='orca')return [-1,12]
 if(o.relative&&percentage)return [Math.max(0,o.low),o.unit==='%'?o.high:o.key.includes('line_width')?250:1000]
 if(o.relative&&o.unit==='%')return [0,o.key.includes('spiral')?5:o.key.includes('top_surface')?12:Math.max(meta.nozzle*2,1)]
 if(o.key.endsWith('line_width'))return [0,Math.min(o.high,meta.nozzle*2.5)]
 return [o.low,o.high]
}
export function check(key,value,meta,n=1,scope='process'){
 const {byKey}=options(meta.engine)
 if(!Object.hasOwn(byKey,key)||!supportsScope(key,scope))throw Error('Unbekannte oder nicht erlaubte Option · '+key)
 let o=byKey[key]
 if(typeof value==='boolean')value=value?'1':'0'
 if(!['number','string'].includes(typeof value)||String(value).length>80)throw Error('Ungültiger Wert · '+o.label)
 const v=String(value).trim()
 if(o.kind==='bool'&&(v==='1'||v==='0'))return v
 if(o.kind==='enum'&&o.choices.some(c=>c.value===v))return v
 if(o.kind==='slot'||o.kind==='number'){
  const relative=o.percent||o.relative&&v.endsWith('%')
  const val=(relative?v.replace(/%$/,''):v).replace(',','.')
  const [lo,hi]=bounds(o,meta,n,relative)
  if(/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(val)&&Number.isFinite(+val)&&+val>=lo-1e-8&&+val<=hi+1e-8&&(!o.integer||Number.isInteger(+val)))return String(+val)+(relative?'%':'')
  throw Error(o.label+' · zulässig sind '+lo+' bis '+hi+(relative?' %':o.unit?' '+o.unit:''))
 }
 throw Error('Auswahl prüfen · '+o.label)
}
export function validate(data,meta,n=1,scope='process',old=null){
 if(!data)return {}
 if(typeof data!=='object'||Array.isArray(data))throw Error('Einstellungen haben ein falsches Format.')
 let out={}
 const {byKey}=options(meta.engine)
 for(let [k,v] of Object.entries(data)){
  const value=check(k,v,meta,n,scope)
  if(old&&byKey[k].vector){
   let count=Array.isArray(old[k])?old[k].length:1
   out[k]=Array(Math.max(1,count)).fill(value)
  }else out[k]=value
 }
 return out
}
export function normalizePreset(settings,meta,toolCount) {
 const result={},ignored=[]
 for(let [key,value] of Object.entries(settings||{})){
  try{result[key]=check(key,value,meta,toolCount)}catch{ignored.push(key)}
 }
 return {settings:result,ignored}
}
export const intents=[
 {id:'standard',label:'Ausgewogen',icon:'scale',hint:'Dein Standardprofil für den Alltag.'},
 {id:'speed',label:'Schnell',icon:'zap',hint:'Höhere Schichten und wenig Füllung für erste Entwürfe.'},
 {id:'detail',label:'Fein',icon:'gem',hint:'Feine Schichten und langsame Außenwände für Details.'},
 {id:'strong',label:'Stabil',icon:'shield',hint:'Mehr Wandlinien und durchgehende Gyroid-Füllung.'},
 {id:'finish',label:'Glatt',icon:'sparkles',hint:'Feine Konturen und gebügelte Oberseiten.'},
 {id:'overhang',label:'Wenig Stützen',icon:'scan-triangle',hint:'Zusätzliche Konturen, langsame Überhänge und freie Brücken. Die Form bleibt erhalten.'}
]
export function intent(meta,id){
 const p=meta.processes.filter(x=>+scalar(x.layer_height)>=meta.minLayer&&+scalar(x.layer_height)<=meta.maxLayer)
 const h=meta.nozzle*(id==='speed'?.7:id==='detail'?.25:id==='finish'?.35:.5)
 const target=p.slice().sort((x,y)=>Math.abs(+scalar(x.layer_height)-h)-Math.abs(+scalar(y.layer_height)-h))[0]
 const process=['speed','detail','finish'].includes(id)&&target?target.name:meta.proc
 const base=effective(meta,process),s={}
 const cap=(key,max)=>String(Math.min(parseFloat(base[key])||max,max))
 if(id==='speed')Object.assign(s,{sparse_infill_density:'10%',wall_loops:'2',sparse_infill_pattern:'adaptivecubic',ironing_type:'no ironing'})
 if(id==='detail')Object.assign(s,{wall_generator:'arachne',outer_wall_speed:cap('outer_wall_speed',60),top_surface_speed:cap('top_surface_speed',50),top_surface_pattern:'monotonicline',precise_outer_wall:'1'})
 if(id==='strong')Object.assign(s,{wall_loops:'4',top_shell_layers:'6',bottom_shell_layers:'5',sparse_infill_density:'32%',sparse_infill_pattern:'gyroid',alternate_extra_wall:'1'})
 if(id==='finish')Object.assign(s,{outer_wall_speed:cap('outer_wall_speed',60),top_surface_speed:cap('top_surface_speed',45),ironing_type:'top',top_surface_pattern:'monotonicline',seam_position:'back'})
 if(id==='overhang')Object.assign(s,{detect_overhang_wall:'1',enable_overhang_speed:'1',extra_perimeters_on_overhangs:'1',overhang_reverse:'1',bridge_no_support:'1',bridge_speed:cap('bridge_speed',35),overhang_3_4_speed:cap('overhang_3_4_speed',25),overhang_4_4_speed:cap('overhang_4_4_speed',15),make_overhang_printable:'0',enable_support:'1',support_type:'tree(auto)',support_critical_regions_only:'1',support_on_build_plate_only:'1'})
 return {process,settings:validate(s,meta),intent:id}
}
export function paired(key,value,meta,current={}){
 const out={[key]:value}
 if(key==='spiral_mode'&&value==='1'){
  Object.assign(out,{wall_loops:'1',top_shell_layers:'0',sparse_infill_density:'0%',enable_support:'0',enforce_support_layers:'0',enable_prime_tower:'0',alternate_extra_wall:'0',ironing_type:'no ironing',fuzzy_skin:meta.engine==='orca'?'disabled_fuzzy':'none'})
 }
 if(key==='support_type')out.support_style='default'
 if(key==='sparse_infill_density'&&parseFloat(value)===100)out.sparse_infill_pattern=meta.engine==='cp'?'zig-zag':'rectilinear'
 if(key==='detect_thin_wall'&&value==='1')out.wall_generator='classic'
 if(key==='wall_generator'&&value==='arachne')out.detect_thin_wall='0'
 if(key==='tree_support_tip_diameter'&&+value>+current.tree_support_branch_diameter)out.tree_support_branch_diameter=value
 if(key==='tree_support_branch_diameter'&&+value<+current.tree_support_tip_diameter)out.tree_support_tip_diameter=value
 return out
}
