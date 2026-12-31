// Compare the particular motion property the candidate is meant to change.
// A change in comments, duration, nominal settings or total mass is not proof.
import {diagnosisMetric} from './diagnosis-motion.mjs'

const good=Number.isFinite
const same=(a,b,tol)=>good(a)&&good(b)&&Math.abs(a-b)<=tol
const failure=reason=>({proven:false,reason,spot:null})
const success=(reason,spot,data=null)=>({proven:true,reason,spot,data})
const corresponding=(a,b,tol=.08)=>a&&b&&['dx','dy','cx','cy'].every(k=>same(a[k],b[k],tol))
function largestDelta(a,b){
 let delta=0,spot=null
 const direction=['brim','support','top'].includes(a.metric)?1:-1
 for(let i=0;i<a.series.length;i++){
  const l=a.series[i],r=b.series[i]
  if(!good(l.value)||!good(r.value))continue
  const d=direction*(r.value-l.value)
  if(d>delta){spot=l.n;delta=d}
 }
 return spot
}

function seam(a,b){
 let comparable=0,moved=0,longest=0,spot=null
 for(let i=0;i<a.series.length;i++){
  const l=a.series[i].contour,r=b.series[i].contour
  if(!corresponding(l,r)||!same(l.L,r.L,Math.max(.15,l.L*.005)))continue
  const delta=Math.hypot(l.x-r.x,l.y-r.y)
  if(!good(delta))continue
  comparable++
  if(delta>.2)moved++
  if(delta>longest){longest=delta;spot=i+1}
 }
 if(comparable<3||moved<Math.max(3,comparable*.1))
  return failure('Zu wenige übereinstimmende Konturen mit verschobenem Startpunkt. Prüfe Lage, Form und Nahtmarkierungen.')
 return success('Die Ansätze der Außenwand liegen an anderen Stellen. Wähle die Sichtseite anhand der tatsächlichen Lage des Modells.',spot,{moved,comparable,longest})
}
function bore(plan,a,b){
 const ma=a.series[a.middle-1]?.contour,mb=b.series[b.middle-1]?.contour
 if(!corresponding(ma,mb)||!ma.holes?.length||ma.holes.length!==mb.holes?.length)
  return failure('Auf der mittleren Schicht fehlen vergleichbare runde Innenkonturen innerhalb einer geschlossenen Wand.')
 const {target,offset}=plan.measure
 // Approximate free diameter at source. This only locates a matching contour.
 // The actual proof compares the circumference of its two centre lines.
 const desired=target+2*Number(plan.before)
 const distance=v=>Math.abs(v.diameter-v.width-desired)
 const origin=[...ma.holes].sort((a,b)=>distance(a)-distance(b))[0]
 if(!good(distance(origin))||distance(origin)>Math.max(.12,.45*plan.nozzle))
  return failure('Keine runde Innenkontur nahe dem eingegebenen Sollmaß gefunden. Modell und Soll-Durchmesser prüfen.')
 const matches=mb.holes.filter(t=>same(t.cx,origin.cx,.09)&&same(t.cy,origin.cy,.09))
 if(matches.length!==1)return failure('Die Öffnung ist nicht eindeutig derselben Stelle der Vergleichsplatte zuzuordnen.')
 const next=matches[0]
 if(!same(next.diameter-origin.diameter,2*offset,Math.max(.015,.2*offset))||!same(next.width,origin.width,.015))
  return failure('Die Bahn an der Öffnung reagiert nicht wie erwartet. Prüfe variable Linienbreite, Kontur und vorhandene Korrekturen.')
 return success('Eine passende runde Innenkontur wurde größer. Prüfe alle weiteren Öffnungen auf dieser Platte und miss die gedruckte Probe nach dem Abkühlen.',a.middle,
  {before:origin.diameter,after:next.diameter,count:ma.holes.length,x:origin.cx,y:origin.cy})
}
function foot(plan,a,b){
 const first=a.series[0]?.contour,last=b.series[0]?.contour
 const ma=a.series[a.middle-1]?.contour,mb=b.series[b.middle-1]?.contour
 if(!corresponding(ma,mb,.04)||!first||!last||a.axis!==plan.measure.axis||b.axis!==a.axis||a.layers<3)
  return failure('Für diese Messrichtung fehlen vergleichbare geschlossene Außenkonturen unten und in der Mitte.')
 const axis=a.axis==='Y'?'dy':'dx',start=first[axis],end=last[axis]
 const expected=2*plan.measure.offset
 const center=axis==='dy'?'cy':'cx',tolerance=Math.max(plan.nozzle,plan.measure.target*.01)
 if(!same(ma[axis]+ma.width,plan.measure.target,tolerance)||
    !same(start+first.width+2*Number(plan.before),plan.measure.target,tolerance)||!same(first[center],ma[center],tolerance/2))
  return failure('Die Außenbreiten unten und auf halber Höhe passen nicht zur Messung. Prüfe Modell, Messrichtung und Ausrichtung.')
 if(!same(start-end,expected,Math.max(.015,.15*expected))||!same(first.width,last.width,.015))
  return failure('Die untere Kontur verkleinert sich nicht wie erwartet. Prüfe Auflage, dünne Wände und weitere Maßkorrekturen.')
 return success('Die Kontur unten wurde kleiner. Die vergleichbare Außenwand auf halber Höhe bleibt gleich. Kontrolliere die echte Auflagefläche nach dem Druck.',1,
  {before:start,after:end,reference:ma[axis]})
}

function compatible(plan,a,b){
 const metric=diagnosisMetric(plan.kind,plan.answer)
 if((metric==='elephant'||metric==='hole')&&!(plan.measure?.offset>0&&good(plan.measure.target)&&good(plan.nozzle)))return 'Vollständige Messung erforderlich.'
 if(!a||!b||plan.metric!==metric||![a,b].every(v=>v.metric===metric&&v.slot===plan.slot&&v.global===['support','brim','purge'].includes(metric)&&Array.isArray(v.series)&&
    v.series.length===v.layers&&v.series.length>0&&Array.isArray(v.used)&&v.used.length>0&&v.series.every((l,i)=>l?.n===i+1&&good(l.z))))
  return 'Die Messungen sind unvollständig oder gehören zu einer anderen Beobachtung.'
 if(a.layers!==b.layers||a.series.some((l,i)=>!same(l.z,b.series[i].z,.001)))
  return 'Die Schichtfolge hat sich geändert. Für einen direkten Vergleich sind gleiche Höhen erforderlich.'
 if(a.used.join(',')!==b.used.join(',')||!a.global&&!a.used.includes(plan.slot))
  return 'Die verwendeten Filamentplätze unterscheiden sich.'
 if(!Array.isArray(a.bounds)||!Array.isArray(b.bounds)||a.bounds.length!==6||b.bounds.length!==6||
   a.bounds.some((v,i)=>!same(v,b.bounds[i],plan.metric==='elephant' ? .5 : .09)))
  return 'Die Außenmaße der Wandbahnen weichen zu stark voneinander ab. Prüfe die Geometrie.'
 if(a.incomplete||b.incomplete||a.coarse||b.coarse)
  return 'Die Platte ist für diese Detailprüfung zu komplex. Eine kleinere Auswahl oder eine einzelne Probe verwenden.'
 if(!good(a.value)||!good(b.value))return 'Zu wenige erkennbare Bahnen der gewählten Art. Prüfe Filamentplatz, Ausrichtung oder eine passende Probe.'
 return ''
}
export function compareDiagnosis(plan,a,b){
 const problem=compatible(plan,a,b)
 if(problem)return failure(problem)
 if(plan.metric==='aligned'||plan.metric==='back')return seam(a,b)
 if(plan.metric==='hole')return bore(plan,a,b)
 if(plan.metric==='elephant')return foot(plan,a,b)
 const spot=largestDelta(a,b)
 if(!spot)return failure('Die Einstellung hat die untersuchten Bahnen nicht messbar verändert. Die ursprüngliche Platte bleibt erhalten.')
 switch(plan.metric){
  case 'travel':
   if(a.value>b.value&&a.value>0)return success('Weniger Leerfahrtabschnitte kreuzen die Außenkonturen in der Draufsicht. Vergleiche zusätzlich die Weglänge und anschließend die Fäden an derselben Stelle.',spot)
   return failure('Es wurden keine eindeutig selteneren Querungen festgestellt. Getrennte Flächen können weiterhin eine freie Fahrt erfordern.')
  case 'brim':
   if(b.value>a.value+1)return success('Auf der ersten Lage gibt es zusätzliche Haftbahnen. Vergleiche die Ecken und freie Abstände zu den übrigen Teilen.',1)
   return failure('Der ausgewählte Rand erzeugt keine zusätzlichen Haftbahnen. Eine automatische Vorgabe kann bereits denselben Rand planen.')
  case 'support':
   if(b.value>a.value+1)return success('Die neue Platte enthält mehr Kontaktbahnen. Kontrolliere Materialwechsel und Ablösbarkeit an der betroffenen Unterseite.',spot)
   return failure('Keine zusätzlichen Kontaktbahnen erkennbar. Prüfe Stütztyp und Kontaktfläche.')
  case 'top':
   if(b.value>a.value+1&&good(a.sparse)&&good(b.sparse)&&a.sparse>b.sparse&&a.top>0&&b.top>0)
    return success('Mehr innere Vollfüllung und weniger lockere Füllung sind im G-Code erkennbar. Vergleiche die Deckfläche an derselben Stelle.',spot)
   return failure('Keine eindeutige Zunahme von Vollfüllung auf Kosten lockerer Füllung. Mindestdicke und Bauteilhöhe können bereits Begrenzungen setzen.')
  case 'first':case 'bridge':case 'overhang':case 'wall':{
   if(!good(a.length)||!good(b.length)||Math.min(a.length,b.length)<3||!same(a.length,b.length,Math.max(.3,.015*a.length)))
    return failure('Die verglichenen Bahnlängen unterscheiden sich oder die Strecke ist für einen Tempovergleich zu kurz.')
   if(!(a.value>b.value+.01))return failure('Die mittlere Geschwindigkeitsvorgabe sinkt nicht eindeutig. Weitere Grenzen wie Kühlung, Durchsatz oder Objektwerte können das Tempo schon begrenzen.')
   if(plan.metric==='wall'&&(!good(a.flow)||!good(b.flow)||!(a.flow>b.flow+.01)||!same(a.controlDiameter,b.controlDiameter,.001)))
    return failure('Eine niedrigere Spitze beim geplanten Materialdurchsatz lässt sich nicht belegen. Prüfe Filamentdurchmesser und weitere Tempogrenzen.')
   return success(plan.metric==='wall'?'Die Außenwand wird langsamer geplant und der höchste berechnete Durchsatz sinkt. Die tatsächliche Förderung bleibt am Druck zu prüfen.':
    'Die vergleichbaren Bahnen haben eine niedrigere mittlere Geschwindigkeitsvorgabe. Beurteile denselben Bereich anschließend am gedruckten Teil.',spot)
  }
  default:return failure('Diese Beobachtung benötigt eine separate Messung.')
 }
}
