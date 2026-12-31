// A study is a recipe, not a document snapshot. Never store user meshes, printer
// programs, connection data or generated G-code in a measurement.
import {check,effective,options,validate} from './options.mjs'
import {defaultMatrix} from './channels.mjs'
import {materialIssue} from './material-guard.mjs'
import {materialAt} from './variant.mjs'
import {machineKey} from './machine.mjs'

export const labKinds={
 flow:{title:'Flussfaktor',unit:'×',key:'print_flow_ratio',counts:[3,5,7],steps:[.5,1,2,3],step:2,count:5},
 bridge:{title:'Brückenfluss',unit:'×',key:'bridge_flow',counts:[3,5],steps:[2,4,6,8],step:6,count:3},
 purge:{title:'Spülmenge',unit:'mm³',counts:[3,5],steps:[5,10,15,20],step:15,count:3}
}

export const labRound=(x,d=5)=>Math.round(x*10**d)/10**d
const numeric=v=>v!=null&&v!==''&&Number.isFinite(+v)?+v:null
const number=(n,message)=>{if(!Number.isFinite(n)||n<=0)throw Error(message);return n}
const match=(a,b)=>a&&b&&a.toUpperCase()===b.toUpperCase()
const keys=(source,names)=>Object.fromEntries(names.filter(k=>source[k]!==undefined).map(k=>[k,source[k]]))
const compare=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const sorted=o=>Object.fromEntries(Object.keys(o).sort().map(k=>[k,o[k]]))

// The live config compiler uses the machine's four-channel matrix when a saved
// setup has no explicit matrix, otherwise a colour-based default.
export function labMatrix(meta,setup){
 const n=setup.tools.length
 let m=setup.matrix
 if(!m)m=meta.multi&&n===4?meta.flush:defaultMatrix(setup.tools.map(t=>t.color))
 if(!Array.isArray(m)||m.length!==n*n)throw Error('Spülmatrix und Anzahl der Plätze stimmen nicht überein.')
 return m.map((v,i)=>{
  if(i%(n+1)===0)return 0
  if(numeric(v)===null||+v<0||+v>1800)throw Error('Spülmatrix prüfen. Erlaubt sind 0 bis 1.800 mm³.')
  return +v
 })
}

function materialCard(meta,setup,t,slot,spools,area){
 const m=materialAt(meta,t.material,slot)
 const issue=materialIssue(area,m,setup.bed,t.overrides||{},setup.tools.length)
 const s=spools.find(p=>p.id===t.spool)
 const v=t.overrides||{},b=m?.bedTemps?.[setup.bed]||[]
 const nozzle=numeric(meta.nozzles?.[slot-1]??meta.nozzle)
 const card={
  nozzle,variant:m!==materialAt(meta,t.material,1)||nozzle!==numeric(meta.nozzles?.[0]??meta.nozzle),
  slot,material:String(t.material||''),type:m?.type||'',vendor:m?.vendor||'',color:String(t.color||'').toUpperCase(),
  profile:t.profile||null,spool:t.spool||null,spoolName:s?.name||'',brand:s?.brand||'',lot:s?.lot||'',code:s?.code||'',
  price:numeric(s?.price??v.price),priceSource:s?.price!=null?'Spule':v.price!=null?'Filamentplatz':null,
  diameter:numeric(setup.machine?.feed??m?.diameter),density:numeric(v.density??m?.density),
  flow:numeric(v.flow??m?.flow),volumetric:numeric(v.volumetric??m?.volumetric),pressure:numeric(v.pressure),
  temp:numeric(v.temp??m?.temp),firstTemp:numeric(v.firstTemp??m?.initial),low:numeric(m?.low),high:numeric(m?.high),
  plate:numeric(v.plate??b[0]),firstPlate:numeric(v.firstPlate??b[1]),
  fanMin:numeric(v.fanMin??m?.fanMin),fanMax:numeric(v.fanMax??m?.fanMax)
 }
 let spoolIssue=''
 if(t.spool&&!s)spoolIssue='Die verknüpfte Spule ist nicht mehr im Lager. Zuordnung prüfen.'
 else if(s?.archived)spoolIssue='Die verknüpfte Spule ist archiviert. Zuordnung prüfen.'
 else if(s&&(!match(s.type,card.type)||!match(s.color,card.color)||s.diameter&&Math.abs(+s.diameter-card.diameter)>.01))
  spoolIssue='Spule und Profil unterscheiden sich in Farbe, Materialart oder Durchmesser. Zuordnung prüfen.'
 return {card,issue,spoolIssue}
}

// All channels go through the same temperature/feed guard as the normal editor.
// A spool is optional. Its identity is never guessed from a similar colour.
export function labContext({meta,setup,source=setup,printer,plateId=null,spools=[],area=meta,slot=1}){
 const materials=setup.tools.map((t,i)=>materialCard(meta,setup,t,i+1,spools,area))
 const current=effective(meta,source.process,source.settings)
 const device={id:meta.id,printer:printer||meta.machine,hardware:machineKey(meta,setup.machine),engine:meta.engine,
  nozzle:materials[slot-1]?.card.nozzle??numeric(meta.nozzle),system:meta.system||'',bed:setup.bed,process:source.process,plateId}
 return {meta,setup,device,current,materials,source,blocked:area.block||meta.block||''}
}

function tool(ctx,n){
 const t=ctx.materials[n-1]
 if(!Number.isInteger(n)||!t)throw Error('Einen belegten Filamentplatz auswählen.')
 if(t.spoolIssue)throw Error('Platz '+n+' · '+t.spoolIssue)
 if(!/^#[a-f\d]{6}$/i.test(t.card.color))throw Error('Farbe auf Platz '+n+' prüfen.')
 number(t.card.diameter,'Filamentdurchmesser auf Platz '+n+' prüfen.')
 number(t.card.flow,'Flussfaktor auf Platz '+n+' prüfen.')
 return t.card
}

function pair(ctx,a,b){
 if(ctx.meta.nozzles?.length!==1)throw Error('Die Spülreihe setzt eine gemeinsame Düse voraus.')
 if(ctx.materials.length<2||ctx.meta.cap<2)throw Error('Zwei Farben desselben Materialtyps auf einer gemeinsamen Düse einrichten.')
 if(!b||a.slot===b.slot)throw Error('Für den Farbwechsel einen anderen Zielplatz wählen.')
 if(!a.type||!match(a.type,b.type)||a.diameter!==b.diameter)throw Error('Zwei Farben desselben Materialtyps und Durchmessers wählen.')
 if(a.temp!==b.temp||a.firstTemp!==b.firstTemp)throw Error('Für diese Vergleichsreihe müssen beide Düsentemperaturen je Phase übereinstimmen.')
 if(match(a.color,b.color)||a.spool&&a.spool===b.spool)throw Error('Zwei unterschiedliche Farben und Spulen wählen.')
}

export function labDefaults(ctx,kind,slot){
 const target=ctx.materials.find(({card:b})=>{
  try{pair(ctx,tool(ctx,slot),tool(ctx,b.slot));return true}catch{return false}
 })?.card.slot||ctx.materials.find(x=>x.card.slot!==slot)?.card.slot
 const cfg=labKinds[kind]
 return {kind,slot,target:kind==='purge'?target:null,step:cfg.step,count:cfg.count,span:kind==='bridge'?18:null}
}

const common={
 enable_support:0,make_overhang_printable:0,spiral_mode:0,brim_type:'no_brim',print_sequence:'by layer',
 ironing_type:'no ironing',fuzzy_skin:'none',raft_layers:0,skirt_loops:0,wall_loops:2,top_shell_layers:4,bottom_shell_layers:3,
 top_shell_thickness:0,bottom_shell_thickness:0,sparse_infill_density:'30%',top_surface_pattern:'monotonicline',
 xy_contour_compensation:0,xy_hole_compensation:0,flush_into_support:0,flush_into_infill:0
}

function labSettings(ctx,kind){
 const {meta,current,materials,source}=ctx
 const n=materials.length
 const settings={...source.settings,...common,enable_prime_tower:kind==='purge'?1:0}
 for(const o of options(meta.engine).all){
  if(o.slot)settings[o.key]=0
 }
 if(kind==='flow'){
  // Individual objects replace the print multiplier, so the baseline value is
  // carried by each specimen. Keep any selected top-surface multiplier intact.
  settings.print_flow_ratio=1
  if('top_surface_density' in current)settings.top_surface_density='100%'
 }
 if(kind==='bridge')settings.bridge_angle=0
 if(kind==='purge')settings.flush_multiplier=current.flush_multiplier
 return sorted(validate(settings,meta,n))
}

const conditionKeys=['layer_height','initial_layer_print_height','print_flow_ratio','top_solid_infill_flow_ratio',
 'top_surface_speed','top_surface_line_width','bridge_flow','bridge_speed','bridge_density','thick_bridges','line_width',
 'top_surface_acceleration','bridge_acceleration','first_layer_flow_ratio','flush_multiplier']

export function planLab(ctx,input){
 if(ctx.blocked)throw Error('Profil deaktiviert · '+ctx.blocked)
 const {kind,slot,count,step}=input
 if(!Object.hasOwn(labKinds,kind))throw Error('Unbekannte Versuchsreihe.')
 const cfg=labKinds[kind]
 if(!cfg.steps.includes(step)||!cfg.counts.includes(count))throw Error('Anzahl und Schrittweite der Versuchsreihe prüfen.')
 const {meta,current,materials}=ctx
 const device={...ctx.device,nozzle:materials[slot-1]?.card.nozzle??ctx.device.nozzle}
 if(!meta.processes.some(x=>x.name===device.process))throw Error('Aktives Prozessprofil prüfen.')
 if(!materials.length||materials.length>meta.cap)throw Error('Anzahl der Filamentplätze prüfen.')
 for(const {card,issue} of materials)if(issue)throw Error('Platz '+card.slot+' · '+issue)
 number(device.nozzle,'Düsendurchmesser prüfen.')
 number(+current.layer_height,'Schichthöhe prüfen.')
 number(+current.initial_layer_print_height,'Höhe der ersten Schicht prüfen.')
 const from=tool(ctx,slot)
 const span=kind==='bridge'?input.span:null
 if(kind==='bridge'&&![12,18,24,30,36].includes(span))throw Error('Spannweite von 12 bis 36 mm wählen.')
 const target=kind==='purge'?input.target:null
 let to=null,base,scale=1
 if(kind==='purge'){
  if(materials.length<2)throw Error('Für die Spülreihe zwei verschiedene Farben einrichten.')
  to=tool(ctx,target)
  pair(ctx,from,to)
  base=labMatrix(meta,ctx.setup)[(slot-1)*materials.length+target-1]
  scale=+current.flush_multiplier
  check('flush_multiplier',scale,meta,materials.length)
  if(base<=0)throw Error('Der Matrixwert ist 0 mm³. Zuerst ein geprüftes Ausgangsvolumen für diese Richtung einstellen.')
 }else if(kind==='flow'){
  base=from.flow
  scale=number(+current.print_flow_ratio,'Prozessfluss prüfen.')
 }else base=number(+current.bridge_flow,'Brückenfluss prüfen.')
 const rows=Array.from({length:count},(_,i)=>{
  const change=labRound((i-(count-1)/2)*step,2)
  const factor=1+change/100
  const value=change?labRound(base*factor,kind==='purge'?2:5):base
  let setting
  if(kind==='flow'){
   if(value<.7||value>1.3)throw Error('Der Flussfaktor läge außerhalb von 0,7 bis 1,3. Weniger Stufen oder einen kleineren Schritt wählen.')
   setting=labRound(scale*value/base,6)
  }else if(kind==='bridge')setting=value
  else{
   if(value<1||value>1800||value*scale<1)throw Error('Die Spülmenge liegt außerhalb des Prüfbereichs. Kleineren Schritt oder andere Ausgangsmenge wählen.')
   setting=labRound(value*scale,3)
  }
  if(cfg.key)check(cfg.key,setting,meta,materials.length,'object')
  return {n:i+1,value,change,setting}
 })
 if(rows.some((r,i)=>i>0&&r.setting<=rows[i-1].setting))throw Error('Die gewählten Stufen sind nicht unterscheidbar.')
 const conditions=keys(current,conditionKeys)
 const settings=labSettings(ctx,kind)
 return {version:1,kind,slot,target,count,step,span,base,scale,device:{...device},conditions,settings,
  from:{...from},to:to?{...to}:null,rows}
}

// Recompute every printable value and compare with the stored test conditions.
// Names may be edited in the inventory. Slot, spool, lot, profile, colour and
// physical settings, however, must still match. No persisted value becomes G-code.
function physical(card){
 if(!card)return null
 const {spoolName,brand,code,price,priceSource,...identity}=card
 return identity
}
export function replayLab(ctx,plan){
 if(!plan||plan.version!==1)throw Error('Diese Versuchsreihe ist nur lesbar.')
 const {id,hardware,engine,nozzle,bed,process,plateId}=plan.device
 const d=ctx.device
 if(id!==d.id||hardware!==d.hardware||engine!==d.engine||nozzle!==ctx.materials[plan.slot-1]?.card.nozzle)throw Error('Druckerprofil, Hardware oder Düse weichen vom Versuch ab.')
 if(bed!==d.bed||process!==d.process||plateId!==d.plateId)throw Error('Die ursprüngliche Druckplatte und den ursprünglichen Prozess wieder wählen.')
 const next=planLab(ctx,plan)
 if(!compare(physical(plan.from),physical(next.from))||!compare(physical(plan.to),physical(next.to)))
  throw Error('Belegung, Charge, Farbe oder Materialwerte haben sich geändert. Ursprünglichen Stand wählen oder neu prüfen.')
 if(!compare(plan.conditions,next.conditions)||!compare(plan.settings,next.settings)||!compare(plan.rows,next.rows)||plan.base!==next.base||plan.scale!==next.scale)
  throw Error('Prozess oder Ausgangswert hat sich geändert. Für den neuen Stand eine weitere Reihe prüfen.')
 return next
}

export function labMatrixAt(ctx,plan,index){
 if(plan.kind!=='purge'||!plan.rows[index])throw Error('Unbekannte Spülstufe.')
 const m=labMatrix(ctx.meta,ctx.setup)
 m[(plan.slot-1)*ctx.materials.length+plan.target-1]=plan.rows[index].value
 return m
}
