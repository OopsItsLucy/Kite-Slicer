// Read the actual motions generated for a local copy. No temperature, firmware,
// speed command or file is sent to a device. Detailed calculations run in a
// separate worker, so a large model does not block the rest of the interface.
import {STRIDE,attr} from './motion.mjs'
import {supportMap} from './support.mjs'
import {layerContours,crossingCount} from './diagnosis-contours.mjs'
import {diagnosisChoice,diagnosisRoutes} from './diagnosis-cases.mjs'

const fallback={ooze:'travel',dots:'back',patch:'first',late:'brim',already:'first',free:'first',random:'wall',many:'back',
 foot:'elephant',all:'elephant',rim:'brim',uneven:'first',thin:'purge',wrong:'purge'}

export const diagnosisMetrics={
 travel:['Fahrten mit Wandquerung','Abschnitte','Pro Schicht zählen Leerfahrtabschnitte mit mindestens einer eindeutigen Querung einer äußeren Wandlinie in XY. Die Höhe der Düse und Berührungen an Endpunkten sind ausgeklammert.'],
 first:['Wandtempo in Schicht 1','mm/s','Vorgabe je Wandabschnitt der ersten Schicht, nach XY-Weglänge gewichtet. Die innere Bodenfüllung wird separat geplant.'],
 overhang:['Tempo am freien Rand','mm/s','Außenbahnen mit nur teilweiser oder fehlender Auflage im geometrischen Raster sowie als Überhang markierte Bahnen. Die Geschwindigkeiten sind nach Weglänge gewichtet.'],
 bridge:['Brückentempo','mm/s','Nach XY-Weglänge gewichtete Vorgabe auf als äußere Brücken erkannten Bahnen. Innenbrücken bleiben getrennt.'],
 support:['Kontaktbahnen','mm','Als Kontaktfläche ausgewiesene Stützbahnen der gesamten Platte. Die Kennzeichnung kann obere und untere Kontakte umfassen.'],
 brim:['Haftbahnen in Schicht 1','mm','Die Kennzeichnung für Haftlinien enthält je nach Profil Rand und Schürze. Gezählt wird die XY-Länge auf der gesamten ersten Lage.'],
 top:['Vollfüllung','mm','Geplante innere Vollfüllung auf dem gewählten Platz. Sie kann auch unter anderen Flächen liegen. Deck- und Bodenlinien werden separat erkannt.'],
 wall:['Außenwandtempo','mm/s','Nach XY-Weglänge gewichtete Tempovorgabe ab Schicht 2. Der berechnete Volumenstrom beruht auf dem Filamentvorschub und dem erkannten Durchmesser.'],
 aligned:['Y am Wandanfang','mm','Erster Punkt der größten geschlossenen Außenkontur je Lage, in Bettkoordinaten. Ein Ansatz im G-Code belegt keine sichtbare Naht am Druck.'],
 back:['Y am Wandanfang','mm','Erster Punkt der größten geschlossenen Außenkontur je Lage, in Bettkoordinaten. X und Y sind bei Rundteilen gemeinsam zu vergleichen.'],
 hole:['Runde Innenkonturen','Konturen','Erkennbare runde Innenkonturen auf der mittleren Schicht. Geprüft werden die Mittellinien der Bahnen. Eine gedruckte Öffnung kann davon abweichen.'],
 elephant:['Breite der Wandbahn','mm','Abstand der äußeren Bahnen von Mitte zu Mitte. Die Breite des Strangs zählt nicht zum Messwert. Verglichen werden die erste und die mittlere Schicht.'],
 purge:['Werkzeugwechsel','Wechsel','Erkannte Wechsel während der Schichtfolge. Die Farbe der tatsächlich eingelegten Spule und intern ausgeführte Makros sind hier unbekannt.']
}
const sum=(values,key)=>values.reduce((n,x)=>n+(x[key]||0),0)
const speeds=new Set(['first','overhang','bridge','wall'])
const starts=new Set(['back','aligned'])
const span=(c,axis)=>c?.[axis==='Y'?'dy':'dx']??null
const valid=Number.isFinite
const clean=n=>valid(n)?Math.round(n*1e5)/1e5:null
const positive=n=>valid(n)&&n>0?n:null
const tool=t=>Number.isInteger(t)&&t>=0&&t<64
export function diagnosisMetric(kind,answer){
 if(!diagnosisChoice(kind,answer))throw Error('Beobachtung erneut wählen.')
 return diagnosisRoutes[answer][3]||fallback[answer]
}
function readChanges(packet,series){
 const counts=new Map()
 for(const e of packet.stats.events||[]){
  if(e.type!=='tool'||!tool(e.from)||!tool(e.tool)||e.from===e.tool||!Number.isInteger(e.layer)||!series[e.layer-1])continue
  const i=e.from*64+e.tool
  const data=counts.get(i)||{from:e.from+1,to:e.tool+1,count:0,first:e.layer}
  data.count++
  counts.set(i,data)
  series[e.layer-1].value++
 }
 return [...counts.values()].sort((a,b)=>b.count-a.count||a.first-b.first)
}
function movement(metric,index,r,level){
 switch(metric){
  case 'first':return index===0&&(r===1||r===2)
  case 'overhang':return index>0&&(r===3||r===1&&(level===2||level===3||level===4||level===7))
  case 'bridge':return r===8
  case 'support':return r===11
  case 'brim':return index===0&&r===12
  case 'top':return r===5
  case 'wall':return index>0&&r===1
  case 'travel':return r===0
  default:return false
 }
}
function inspectLayer(packet,index,metric,slot,levels,budget){
 const l=packet.layers[index],global=metric==='support'||metric==='brim'
 const row={n:index+1,z:l.z,length:0,count:0,peak:null,flow:null,value:null}
 if(index>0&&(metric==='first'||metric==='brim'))return row
 const walls=[],moves=[]
 let weighted=0,longest=0,limited=false
 const travel=metric==='travel',speed=speeds.has(metric),diameter=packet.stats.diameter?.[slot-1]
 const {chunks,chunkSize}=packet
 for(let i=l.start;i<l.end;i++){
  const j=Math.floor(i/chunkSize),a=chunks[j],k=(i-j*chunkSize)*STRIDE
  const r=a[k+attr.role],x=a[k],y=a[k+1],X=a[k+attr.X],Y=a[k+attr.Y]
  if(travel&&!limited&&(r===1||r===3)){
   if(walls.length>=80000)limited=true
   else walls.push([x,y,X,Y])
  }
  if(!global&&a[k+attr.tool]!==slot-1||!movement(metric,index,r,levels?.[i]))continue
  const length=Math.hypot(X-x,Y-y),v=a[k+attr.speed],f=a[k+attr.flow]
  if(!valid(length)||speed&&length>=.0001&&!positive(v)){row.missing=true;continue}
  if(length<.0001)continue
  row.count++
  row.length+=length
  if(travel&&!limited){
   if(moves.length>=80000)limited=true
   else moves.push([x,y,X,Y])
  }
  if(length>longest)longest=length
  if(speed){
   weighted+=length*v
   if(v>row.peak)row.peak=v
   if(positive(diameter)&&positive(f)&&f>row.flow)row.flow=f
  }
 }
 if(row.missing)row.value=null
 else if(travel){
  row.value=limited?null:crossingCount(walls,moves,budget)
  row.longest=clean(longest)
 }else row.value=speed?row.length?clean(weighted/row.length):null:clean(row.length)
 row.length=clean(row.length);row.peak=clean(row.peak);row.flow=clean(row.flow)
 return row
}
function validatePacket(packet){
 const {layers,stats:s,segments,chunks,chunkSize}=packet||{}
 if(!s?.firstPrint||s.violation||s.badArcs||!layers?.length||!Number.isInteger(segments)||segments<1||
   !Number.isInteger(chunkSize)||chunkSize<1||!chunks?.length)
  throw Error('Die Datei enthält keine eindeutig auswertbaren Druckbahnen. Bauraum und Vorschau prüfen.')
 if(layers.length>50000||layers[0].start!==0||layers.some((l,i)=>!valid(l.z)||!Number.isInteger(l.start)||!Number.isInteger(l.end)||l.start<0||l.end<l.start||
   l.end>segments||i>0&&l.start!==layers[i-1].end)||layers.at(-1).end!==segments)
  throw Error('Die Schichtfolge ist unvollständig oder zu umfangreich.')
 const n=Math.ceil(segments/chunkSize)
 if(chunks.length!==n||chunks.some((c,i)=>!c||c.length!==Math.min(chunkSize,segments-i*chunkSize)*STRIDE))
  throw Error('Unvollständige Bahndaten.')
}
export function scanDiagnosis(input,packet,progress=()=>{}){
 validatePacket(packet)
 const {kind,answer,slot}=input,metric=diagnosisMetric(kind,answer)
 const {layers,stats:s}=packet
 if(!Number.isInteger(slot)||slot<1||slot>64)throw Error('Filamentplatz prüfen.')
 const used=[...(s.used||[])].filter(tool).map(n=>n+1).sort((a,b)=>a-b)
 const global=['brim','support','purge'].includes(metric)
 if(!global&&!used.includes(slot))throw Error('Platz '+slot+' hat auf dieser Platte keine erkannten Druckbahnen. Verwendeten Platz wählen.')
 const middle=Math.floor(layers.length/2)
 const axis=input.axis==='Y'?'Y':'X'
 let partial,changes=null
 if(metric==='overhang'){
  partial=supportMap(packet,f=>progress(f*.75))
  if(partial.report.passes!==1||partial.report.skipped)throw Error('Überhänge benötigen eine durchgehende Schichtfolge.')
 }
 const budget={remaining:20000000}
 const series=layers.map((l,i)=>{
  if(i%32===0)progress((partial ? .75 : 0)+(partial ? .25 : 1)*i/layers.length)
  const row={n:i+1,z:l.z,value:null}
  if(metric==='purge'){row.value=0;return row}
  if(metric==='hole'||metric==='elephant'||starts.has(metric)){
   if(i!==middle&&!starts.has(metric)&&!(metric==='elephant'&&!i))return row
   const c=layerContours(packet,i,slot,metric==='hole')
   row.contour=c
   row.value=metric==='hole'?c?.holes?.length??null:metric==='elephant'?clean(span(c,axis)):clean(c?.y)
   return row
  }
  return inspectLayer(packet,i,metric,slot,partial?.levels,budget)
 })
 if(metric==='purge')changes=readChanges(packet,series)
 const rows=series.filter(r=>valid(r.value)),values=rows.map(r=>r.value)
 const length=clean(sum(rows,'length')),count=sum(rows,'count')
 let value=rows.length?sum(rows,'value'):null
 if(speeds.has(metric))value=length>0?rows.reduce((n,r)=>n+r.value*r.length,0)/length:null
 if(starts.has(metric))value=values.length?value/values.length:null
 if(metric==='elephant')value=series[0].value
 const incomplete=metric==='travel'&&series.some(row=>row.value==null)
 if(incomplete||series.some(row=>row.missing))value=null
 const peak=rows.reduce((n,r)=>Math.max(n,r.peak||0),0)||null
 const flow=rows.reduce((n,r)=>Math.max(n,r.flow||0),0)||null
 const score=r=>speeds.has(metric)?r.length:r.value
 let spot=rows.reduce((best,row)=>!best||score(row)>score(best)?row:best,null)?.n||null
 if(starts.has(metric)&&series[middle].contour)spot=middle+1
 if(metric==='hole')spot=middle+1
 if(metric==='elephant')spot=series[0].contour?1:null
 if(metric==='purge'&&!changes.length)spot=null
 const missingMass=s.estimate&&(used.length!==1||!positive(s.diameter?.[used[0]-1])||!positive(s.density?.[used[0]-1]))
 return {metric,slot,global,series,axis,used,value:clean(value),count,length,peak,flow,incomplete,changes,spot,middle:middle+1,
  layers:layers.length,coarse:!!partial?.report.coarse,estimate:!!s.estimate,grams:missingMass?null:positive(s.total),seconds:positive(s.seconds),
  sparse:clean(s.roleLengths?.[4]),top:clean(s.roleLengths?.[6]),
  retracts:Number.isInteger(s.retracts)?s.retracts:null,controlDiameter:positive(s.diameter?.[slot-1]),
  bounds:s.wallBounds?.map(clean)||null}
}
