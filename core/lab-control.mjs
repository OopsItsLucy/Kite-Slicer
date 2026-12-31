// Independent control calculations. Never infer that a changed value in the
// profile header has reached the extrusions of the intended filament channel.
import {labKinds,labRound} from './lab-plan.mjs'
import {verifySeries,checkRepeat} from './lab-proof.mjs'

const baseline=p=>p.rows.findIndex(row=>row.change===0)
const stage=(p,chosen)=>chosen==null?baseline(p):chosen
const controls=(p,i)=>Number.isInteger(i)&&i>=0&&i<p.count

// The reference isolates the selected filament on one channel when it uses
// the same drive/nozzle variant. Otherwise keep its real slot. The adoption
// control keeps the actual channel mapping, removes every specimen modifier,
// and applies the chosen material or process setting to a temporary job only.
// A directional purge already has a separate plate. Its matrix was set by the
// caller on the private job copy, so it only needs a repeatability check.
export function labControl(plan,job,chosen=null){
 const index=stage(plan,chosen)
 if(!controls(plan,index))throw Error('Unbekannte Kontrollstufe.')
 if(plan.kind==='purge'){
  if(chosen==null)throw Error('Spülmengen werden pro Farbwechsel kontrolliert.')
  const at=(plan.slot-1)*job.tools.length+plan.target-1
  if(job.matrix?.[at]!==plan.rows[index].value)throw Error('Die Kontrollmatrix enthält einen anderen Wert.')
  return {plan,job}
 }
 const slot=plan.slot-1,original=job.tools[slot]
 if(!original||original.material!==plan.from.material||original.color.toUpperCase()!==plan.from.color)
  throw Error('Materialplatz für den Kontrollschnitt stimmt nicht mit der Reihe überein.')
 const single=chosen==null&&!plan.from.variant
 const from={...original,overrides:{...original.overrides}}
 const settings={...job.settings}
 if(plan.kind==='flow'){
  settings.print_flow_ratio=String(plan.scale)
  if(chosen!=null)from.overrides.flow=plan.rows[index].value
 }else settings.bridge_flow=String(plan.rows[index].value)
 const tools=single?[from]:job.tools.map((t,i)=>i===slot?from:t)
 const models=job.models.map(m=>{
  if(m.slot!==plan.slot)throw Error('Unerwartetes Filament im Kontrollkörper.')
  const inner={...m.settings}
  delete inner[labKinds[plan.kind].key]
  return {...m,settings:inner,slot:single?1:plan.slot}
 })
 const copy={...job,tools,models,settings}
 if(single){delete copy.matrix;delete copy.tower}
 return {plan:single?{...plan,slot:1,from:{...plan.from,slot:1}}:plan,job:copy}
}

export function verifyControl(plan,pages,control,chosen=null){
 const report=verifySeries(plan,pages)
 const index=stage(plan,chosen)
 if(!controls(plan,index))throw Error('Unbekannte Kontrollstufe.')
 if(plan.kind==='purge'){
  if(control.index!==index||chosen==null)throw Error('Falsche Spülstufe im Kontrollschnitt.')
  const repeat=checkRepeat(plan,pages,control)
  return {key:repeat.key,n:index+1,expected:report.values[index],actual:repeat.values[index]}
 }
 const expected=report.values[index],reading=control?.readings?.[index],actual=reading?.value
 const first=pages[0].readings[index]
 if(!Number.isFinite(actual)||actual<=0||reading.n!==index+1||control.layers!==pages[0].layers||
   !Number.isFinite(reading.length)||Math.abs(reading.length-first.length)>Math.max(.5,first.length*.03))
  throw Error('Die Kontrollplatte hat andere Schichten oder Bahnen. Die Reihe erneut prüfen.')
 // At the finest 0.5 % increment the equivalence tolerance is 0.15 %. The
 // selected value must also move away from the reference in the same direction.
 const ref=report.values[baseline(plan)],delta=expected/ref-1
 const tolerance=chosen==null?.002:Math.min(.003,Math.abs(delta)*.3)
 if(Math.abs(actual/expected-1)>tolerance||chosen!=null&&delta*(actual/ref-1)<=0){
  if(chosen==null&&plan.from.variant)throw Error('Die Kontrollbahnen am gewählten Einzug unterscheiden sich von der Referenz. Düse und Materialvariante prüfen.')
  if(chosen==null)throw Error('Die Referenz auf Platz '+plan.slot+' weicht vom Einzelmaterial ab. Das Profil behandelt die Plätze unterschiedlich. Das Filament einzeln einrichten und erneut prüfen.')
  throw Error('Der Kontrollschnitt setzt den gewählten Faktor auf Platz '+plan.slot+' nicht wie die Probe um. Bei mehreren Farben das Filament einzeln einrichten und die Reihe wiederholen. Die Projektwerte bleiben erhalten.')
 }
 return {key:report.key,n:index+1,expected,actual,deviation:labRound(100*(actual/expected-1),5)}
}
