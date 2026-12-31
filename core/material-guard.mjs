// Check the selected values, including the first layer, before asking a native
// engine to fill missing settings. This module has no printer connection.
// Returning a human-readable issue lets the catalog, dialog and job validator
// give the same answer on an older project as on a new one.
import {feedIssue} from './feeds.mjs'
export function materialIssue(e,m,bed,overrides={},count=1){
 if(!m)return 'Kein Materialprofil für diese Maschine gefunden.'
 const strict=e.v==='Anycubic'&&!!e.operation
 const a=e.operation||{}
 const nozzle=a.maxTemp||0,plate=a.maxBed
 const base=m.bedTemps?.[bed]||[]
 const t=[overrides.temp??m.temp,overrides.firstTemp??m.initial].map(Number)
 const b=[overrides.plate??base[0],overrides.firstPlate??base[1]].map(Number)
 if(nozzle&&t.some(v=>v>nozzle))return 'Die Düse ist auf '+nozzle+' °C begrenzt. Das Material verlangt bis zu '+Math.max(...t)+' °C.'
 if(plate!=null&&b.some(v=>v>plate))return 'Das Druckbett ist auf '+plate+' °C begrenzt. Das Material verlangt bis zu '+Math.max(...b)+' °C.'
 if(e.feeder)return feedIssue(e,m,bed,overrides,count)
 if(!strict)return ''
 if(t.some(v=>!Number.isFinite(v)||v<140))return 'Düsentemperatur für den Druck und die erste Schicht angeben.'
 if(+m.low>=140&&+m.high>=+m.low&&t.some(v=>v<m.low||v>m.high)){
  return 'Die gewählten Düsentemperaturen ('+t.join(' / ')+' °C) passen nicht zum Materialbereich von '+m.low+' bis '+m.high+' °C. Filamentdaten prüfen.'
 }
 if(e.heatedBed===false&&plate===0){
  if(b.some(v=>!Number.isFinite(v)||v!==0))return 'Diese Maschine hat kein Heizbett. Beide Betttemperaturen müssen auf 0 °C stehen.'
 }else if(b.some(v=>!Number.isFinite(v)||v<=0)){
  return 'Für diese Druckplatte fehlen gültige Betttemperaturen. Platte wechseln oder geprüfte Werte für beide Phasen eintragen.'
 }
 // Soft TPU has to use the external feed. Some rigid grades carry a specific
 // ACE designation. The distinction cannot be inferred from the colour.
 if(count>1&&/\bTPU\b/i.test(m.type+' '+m.name)&&!/\bfor ACE\b|\b68\s*D\b/i.test(m.name)){
  return 'Für den Mehrfarbdruck ist dieses TPU nicht als ACE-tauglich angegeben. Eine geeignete Sorte wählen oder einfarbig über den externen Halter drucken.'
 }
 return ''
}
export function checkAnycubicFeed(e,name,out,bedField,count){
 if(e.v!=='Anycubic'||!e.operation)return
 const problem=materialIssue(e,{
  type:out.filament_type,name,low:+out.nozzle_temperature_range_low,high:+out.nozzle_temperature_range_high,
  temp:+out.nozzle_temperature,initial:+out.nozzle_temperature_initial_layer,
  bedTemps:{selected:[+out[bedField+'_temp'],+out[bedField+'_temp_initial_layer']]}
 },'selected',{},count)
 if(problem)throw Error(problem)
}
import {tandemNotice} from './tandem.mjs'
export function profileNote(e){
 if(e.feeder?.note)return e.feeder.note
 if(e.tandem)return tandemNotice(e.tandem)
 const name=e.model||''
 if(e.v==='Anycubic'){
  if(e.legacyNote)return e.legacyNote
  if(name==='Anycubic Kobra 2 Pro')return 'Ein Filament über den externen Halter. Die Reinigung fährt auf Y 222 außerhalb der Modellfläche. Vor einem Farbwechsel über Pause die Unterstützung von M600 in der Gerätefirmware prüfen.'
  if(name==='Anycubic Kobra Go')return 'Eigenes Basisprofil für die 0,4-mm-Düse. Zwei Konturen um das Modell füllen die Düse vor dem Druck. Vor dem ersten Versuch die gespeicherte Bettnivellierung prüfen.'
  const kit=name==='Anycubic Kobra X'?'Vier Eingänge am Drucker. Für 19 Farben sind vier ACE 2 Pro mit passenden Verteilern nötig.':
    name==='Anycubic Kobra S1'?'Mit dem ursprünglichen ACE Pro sind bis zu acht Farben vorgesehen. 16 Farben erfordern den passenden Ausbau mit ACE 2 Pro.':
    e.cap>1?'Die mögliche Farbzahl hängt von Materialeinheiten, Verteilern und Firmware ab. Nur die vorhandenen Plätze einrichten. Die Firmware bestimmt die zusätzliche Spüldauer.':
    'Ein Filamentplatz. Vor dem Drucken Düse, Heizbett und Startbefehle mit der verbauten Ausstattung abgleichen.'
  const macro=['Anycubic Kobra S1 Max','Anycubic Kobra X','Anycubic Kobra 4'].includes(name)
  return kit+(macro?' Die Startsequenz enthält G9111 aus der aktuellen Profilvorgabe. Unterstützung mit der Firmware abgleichen.':'')
 }
 if(e.sharedNozzle)return 'Zwei Filamente teilen sich eine Düse. Ladeposition am Y-Verteiler und den Rückzugsweg von 90 mm prüfen. Farbwechsel erfordern den Spülturm und Filamente mit verträglichen Drucktemperaturen.'
 if(e.towerUnsupported)return 'Der Drucker hat getrennte Druckköpfe. Diese Vorlage verarbeitet absolute Extrusion ohne Spülturm.'
 if(e.nozzles?.length>1)return 'Jeder Platz gehört fest zum gleich nummerierten Druckkopf. Achte beim Einlegen auf die Reihenfolge der Werkzeuge und die Düsengröße.'
 if(e.cap>1)return 'Die Anzahl der nutzbaren Plätze hängt von der installierten Hardware ab. Prüfe die Reihenfolge der Werkzeuge und die Spülmenge.'
 return 'Prüfe Düse, Druckfläche und die Startsequenz vor dem ersten Druck mit deiner Hardware.'
}
