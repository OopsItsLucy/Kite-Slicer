// Add capabilities to known, shipped profiles without replacing manufacturer
// G-code. Additional channels are opt-in. The stock setup remains one tool.
const models=new Map([
 // model, supplier in the catalog, mechanism, temp / bed caps, maximum slots
 ['Flashforge AD5X',           ['Flashforge','ifs',   300,110,4]],
 ['Elegoo Centauri 2',         ['Elegoo',    'canvas',350,110,4]],
 ['Elegoo Centauri Carbon',    ['Elegoo',    'canvas',320,110,4]],
 ['Elegoo Centauri Carbon 2',  ['Elegoo',    'canvas',350,110,4]],
 ['Creality Ender-3 V3 Neo',   ['Creality',  'nano',  300,100,4]],
 ['Creality Ender-3 V3 Mega',  ['Creality',  'nano',  300,100,4]],
 ['Qidi Q2',                   ['Qidi',      'qidi',  370,120,16]],
 ['Qidi Q2C',                  ['Qidi',      'qidi',  370,120,16]],
 ['Qidi X-Max 4',              ['Qidi',      'qidi',  370,120,16]],
 ['Qidi X-Plus 4',             ['Qidi',      'qidi',  370,120,16]],
 ['Qidi X-Plus 5',             ['Qidi',      'qidi',  370,120,16]],
 ['Qidi X-Smart 5',            ['Qidi',      'qidi',  300, 80,4]],
])
const names={ifs:'IFS',canvas:'CANVAS',nano:'CFS nano',qidi:'QIDI BOX'}
const sizes={ifs:[.25,.4,.6,.8],canvas:[.2,.4,.6,.8],nano:[.4,.6,.8],qidi:[.2,.4,.6,.8]}
function note(kind,model,slots){
 if(kind==='ifs')return 'IFS am AD5X ermöglicht vier Farben. Bei G-Code ist die Reihenfolge fest. Filamentplatz 1 bis 4 entspricht IFS-Eingang 1 bis 4. Weiches TPU einzeln zuführen.'
 if(kind==='canvas'){
  const kit=model==='Elegoo Centauri Carbon'?'CANVAS für den ursprünglichen Centauri Carbon':'CANVAS für die Centauri-2-Serie'
  return kit+' ermöglicht vier Farben. Nur bei eingebautem, passend eingerichtetem Set mehrere Plätze verwenden. Für TPU den separaten Materialweg prüfen.'
 }
 if(kind==='nano')return 'Mit passendem CFS nano sind bis zu vier Farben möglich. Ohne Ausbau einen Platz verwenden. Weiches TPU über die externe Zuführung drucken.'
 if(slots===4)return 'MakeBuddy Smart5 mit optionaler QIDI BOX. Dieses Profil unterstützt eine Box mit vier Plätzen. Bei externer Rolle nur einen Platz verwenden. Bettgrenze 80 °C.'
 return 'Eine QIDI BOX hat vier Plätze. Für bis zu 16 Farben sind vier Boxen, passende Verteiler, Nachrüstsatz und kompatible Firmware nötig. Flexible und abrasive Sorten vorab prüfen.'
}
function match(kind,e,m){
 if(e.personal||e.block||e.nozzles?.length!==1||!sizes[kind].includes(e.nozzle))return false
 const source=kind==='nano'?'cp':'orca'
 if(e.source!==source||e.engine!==source||m.printer_model!==e.model||m.name!==e.machine)return false
 if(e.machine.toLowerCase()!==(e.model+' '+e.nozzle+' nozzle').toLowerCase())return false
 if(m.gcode_flavor!=='klipper'||String(m.single_extruder_multi_material)!=='1'||String(m.manual_filament_change)==='1')return false
 const change=String(m.change_filament_gcode||'')
 // In the AD5X profile the native emitter selects T0..T3 without a custom
 // tool-change script. Do not extend this exception to the 5M and 5M Pro.
 if(kind==='ifs')return !change.trim()&&String(m.manual_filament_change)==='0'&&String(m.purge_in_prime_tower)==='0'
 if(!change.includes('T[next_extruder]'))return false
 if(kind==='canvas')return String(m.support_multi_filament)==='1'&&/\bM6211\s/.test(change)
 if(kind==='nano')return String(m.multicolor_method)===(e.model.endsWith('Mega')?'1':'0')&&change.includes('M8200 L I[next_extruder]')
 return change.includes('TOOL_CHANGE_START')&&change.includes('TOOL_CHANGE_END')&&change.includes('UNLOAD_T[current_extruder]')
}
export function feedFeatures(e,m){
 const row=models.get(e?.model)
 if(!row||row[0]!==e.v||!m||!match(row[1],e,m))return null
 const [,kind,maxTemp,maxBed,cap]=row
 const feeder={kind,slots:cap,unit:4,note:note(kind,e.model,cap)}
 if(kind==='nano')feeder.paired=String(m.multicolor_method)==='1'
 return {cap,system:names[kind],maxTemp,maxBed,operation:{maxTemp,maxBed},feeder}
}
export function feedConfirmation(e,n){
 if(!e?.feeder||!(n>1))return ''
 const {kind,unit}=e.feeder
 const units=Math.ceil(n/unit)
 let target=e.system
 if(kind==='qidi')target=units===1?'eine passende QIDI BOX':units+' QIDI-Boxen mit passendem Erweiterungssatz'
 if(kind==='canvas')target=e.model==='Elegoo Centauri Carbon'?'CANVAS für den ursprünglichen Centauri Carbon':'CANVAS für die Centauri-2-Serie'
 const item=kind==='ifs'?'Die Reihenfolge der IFS-Eingänge ist im G-Code fest. ':''
 return e.model+' · '+n+' Filamentplätze. '+item+'Dieser Auftrag benötigt '+target+'. Ich habe Ausstattung, Firmware, Materialeignung und die Belegung der Plätze 1 bis '+n+' am Drucker geprüft.'
}
const numeric=v=>(typeof v==='number'||typeof v==='string'&&v.trim())?Number(v):NaN
function usesUpperLimit(e,count){
 const {kind,paired}=e.feeder
 // Some stock scripts use a material's upper limit for loading or flushing,
 // even if the user has selected a lower ordinary and first-layer setpoint.
 if(kind==='qidi')return count>1||/^Qidi X-(?:Max 4|Plus 5|Smart 5)$/.test(e.model)
 return kind==='canvas'&&count>1||kind==='nano'&&paired
}
function flexibleIssue(label,kind){
 if(/\b(?:TPE|TPS|PEBA)(?=\b|\d)/.test(label))return true
 if(!/\bTPU(?=\b|\d)/.test(label))return false
 const grade=label.match(/\bTPU[-\s]?(\d{2})\s*D\b/)?.[1]
 if(!grade||!['ifs','qidi'].includes(kind))return true
 if(kind==='ifs'?(+grade<64||+grade>75):grade!=='64')return true
 // Never let one matching grade mask a conflicting 95A/other Shore label.
 for(const m of label.matchAll(/(\d{2,3})\s*([AD])\b/g))if(m[1]!==grade||m[2]!=='D')return true
 return false
}
export function feedIssue(e,m,bed,overrides={},count=1){
 if(!e?.feeder)return ''
 if(!m)return 'Ein Materialprofil für diese Maschine auswählen.'
 const {kind,slots}=e.feeder
 if(!Number.isInteger(count)||count<1||count>slots)return e.system+' unterstützt hier höchstens '+slots+' Filamentplätze.'
 const maxTemp=Math.min(e.maxTemp,e.operation?.maxTemp??e.maxTemp)
 const maxBed=Math.min(e.maxBed,e.operation?.maxBed??e.maxBed)
 const t=[overrides.temp??m.temp,overrides.firstTemp??m.initial].map(numeric)
 const surface=m.bedTemps?.[bed]
 const b=[overrides.plate??surface?.[0],overrides.firstPlate??surface?.[1]].map(numeric)
 if(t.some(x=>!Number.isFinite(x)||x<140))return 'Düsentemperatur für den Druck und die erste Schicht angeben.'
 if(t.some(x=>x>maxTemp))return 'Die Düse ist auf '+maxTemp+' °C begrenzt. Das Filament verlangt bis zu '+Math.max(...t)+' °C.'
 if(usesUpperLimit(e,count)&&+m.high>maxTemp)return 'Die Lade- oder Spülsequenz verwendet die Materialobergrenze von '+m.high+' °C. Sie überschreitet die Düsengrenze von '+maxTemp+' °C. Ein anderes Materialprofil wählen.'
 if(+m.low>=140&&+m.high>=+m.low&&t.some(x=>x<m.low||x>m.high))return 'Düsentemperaturen für beide Phasen im Materialbereich von '+m.low+' bis '+m.high+' °C wählen.'
 if(b.some(x=>!Number.isFinite(x)||x<=0))return 'Für diese Druckplatte fehlen gültige Betttemperaturen. Platte wechseln oder beide Temperaturen prüfen.'
 if(b.some(x=>x>maxBed))return 'Das Bett ist auf '+maxBed+' °C begrenzt. Für die gewählte Druckplatte sind bis zu '+Math.max(...b)+' °C hinterlegt.'
 if(count===1)return ''
 const label=(m.type+' '+m.name).toUpperCase()
 if(flexibleIssue(label,kind)){
  return 'Für dieses flexible Filament einen einzelnen Platz und die externe Zuführung verwenden. Die gewählte Sorte ist für '+e.system+' hier nicht freigegeben.'
 }
 if(kind==='qidi'&&(/\bQIDI\s+PAHT[-\s]?CF\b/.test(label)||/\bGLOW\b/.test(label)))return 'Diese Sorte ist für die QIDI BOX ungeeignet. Externe Rolle und einen Platz verwenden.'
 return ''
}
export function checkFeed(e,tools,filaments,bedField){
 if(!e?.feeder)return
 const n=tools?.length
 if(!n||filaments?.length!==n)throw Error('Die Filamentprofile passen nicht zur Anzahl der Plätze.')
 for(let i=0;i<n;i++){
  const out=filaments[i].out
  const material={name:tools[i].material,type:out.filament_type,temp:out.nozzle_temperature,initial:out.nozzle_temperature_initial_layer,
   low:out.nozzle_temperature_range_low,high:out.nozzle_temperature_range_high,
   bedTemps:{selected:[out[bedField+'_temp'],out[bedField+'_temp_initial_layer']]}}
  const issue=feedIssue(e,material,'selected',{},n)
  if(issue)throw Error('Filamentplatz '+(i+1)+' · '+issue)
 }
}
