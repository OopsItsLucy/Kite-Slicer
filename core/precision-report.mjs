import {csv} from './table.mjs'
import {fitMessage} from './precision-fit.mjs'

export function featureName(f){
 if(!f)return ''
 if(f.kind==='free')return Math.abs(f.point[2])<.0001?'Bettpunkt':'Freier Punkt'
 if(f.kind==='axis')return f.inner?'Bohrungsachse':'Zylinderachse'
 if(f.kind==='face')return f.centroid?'Flächenschwerpunkt':'Fläche'
 return ({circle:'Kreismitte',edge:'Kante',mid:'Kantenmitte',vertex:'Eckpunkt',point:'Oberflächenpunkt'})[f.kind]||''
}

function quantity(name,value,unit='mm'){
 return {name,value,unit}
}

// The readout, the table and the plate note all use the same raw results.
// Display precision only changes the UI and never rounds a saved coordinate.
export function describeMeasurement(mode,anchors,result,{method='reference',radius=0}={}){
 const [a,b]=anchors
 let main,caption='',warning=''
 const details=[]
 const add=(name,value,unit)=>{if(Number.isFinite(value))details.push(quantity(name,value,unit))}
 if(mode==='measure'&&a&&!b){
  if(a.radius){
   main=quantity(a.inner?'Bohrung · Durchmesser':a.inner===false?'Zylinder · Durchmesser':'Kreis · Durchmesser',2*a.radius)
   add('Radius',a.radius)
   add('Zylinderlänge',a.length)
   add('Innenkreis des Polygons · Ø',2*a.minRadius)
   add('Größte radiale Abweichung',a.maxError)
   add('Segmente',a.segments,'')
   caption='Kreis aus den Netzecken. Das Polygon zwischen den Ecken liegt weiter innen.'
   if(a.perpendicularEnds===false)caption+=' Schräge Stirnseite. Die Länge gilt auf der Achse.'
  }else if(a.kind==='face'){
   main=quantity('Flächeninhalt',a.area,'mm²')
   add('Dreiecke',a.count,'')
   add('Größter Ebenenfehler',a.error)
   caption=a.centroid?'Flächenschwerpunkt mit Aussparungen. Er kann außerhalb des Bauteils liegen.':'Zusammenhängende ebene Dreiecke am gewählten Punkt.'
  }else if(a.length){
   main=quantity('Kantenlänge',a.length)
   caption='Gerade Teilstücke entlang des Flächenrands sind zusammengefasst.'
  }else{
   main=quantity('Höhe über dem Bett',a.point[2])
   add('X',a.point[0]);add('Y',a.point[1])
  }
 }else if(!result)return null
 else if(mode==='measure'){
  if(method==='mesh'){
   main=quantity('Oberflächenabstand',result.distance)
   caption='Kleinster Abstand aller Dreiecke von A und B. Gruppen, Aussparungen und Schnittansicht ändern die Messung der beiden Netze nicht.'
   if(result.contact)warning='Die Netze berühren oder schneiden sich. Die Eindringtiefe ist unbekannt.'
  }else{
   main=quantity(result.reference?'Kürzester Bezugsabstand':'Punktabstand',result.distance)
   if(result.reference)add('Punktabstand',result.direct)
   add('Winkel',result.angle,'°')
   if(result.oriented>90.00001)add('Richtungswinkel',result.oriented,'°')
   add('Achsenabstand',result.axisDistance)
   add('Axialer Versatz',result.axial)
   add('Differenz der Durchmesser',result.diameterDifference)
   if(result.edgeGap>=0)add('Zwischenraum der Kreisprofile',result.edgeGap)
   if(result.unbounded)caption='Ebenen und Achsen sind unbegrenzt. Sich schneidende Bezüge haben Abstand null.'
   else if(result.reference)caption='Kanten werden bis zu ihren Endpunkten gemessen.'
   if([a,b].some(f=>f.kind==='circle'))caption+=(caption?' ':'')+'Kreise verwenden ihren Mittelpunkt.'
  }
 }else if(mode==='angle'){
  main=quantity('Winkel bei B',result.angle,'°')
  add('Strecke AB',result.ab);add('Strecke BC',result.bc);add('Strecke AC',result.ac)
  add('Dreiecksfläche',result.area,'mm²')
  if(result.radius){
   add('Umkreis · Ø',2*result.radius)
   caption='Der Umkreis verläuft durch die drei gewählten Punkte. Bei flachen Winkeln reagiert er empfindlich auf kleine Abweichungen.'
  }else caption='Die Punkte liegen nahezu auf einer Geraden. Kein eindeutiger Umkreis.'
 }else if(mode==='wall'){
  main=quantity('Lokale Wandstärke',result.distance)
  if(radius>0){
   add('Prüfradius',radius)
   add('Gültige Messpunkte',result.samples.length,'von 9')
   add('Kleinster Messwert',result.minimum)
   add('Größter Messwert',result.maximum)
  }
  caption='Vom Klickpunkt senkrecht bis zum ersten Austritt im selben Netz. Eine lokale Stichprobe.'
  if(result.unreliable)warning='Offene, beschädigte oder umgekehrte Flächen im Netz. Wandstärke am Modell nachprüfen.'
  else if(radius>0&&result.samples.length<9)warning='Einige Proben liegen außerhalb derselben Ebene oder haben keinen eindeutigen Austritt.'
 }else return null
 return {main,details,caption,warning,delta:result?.delta,from:result?.from,to:result?.to,samples:result?.samples}
}

const clean=s=>String(s??'').replace(/[\x00-\x1f]+/g,' ').trim()
const number=n=>Number.isFinite(n)?Number(n.toFixed(7)):null
export function recordMeasurement(report,anchors,names){
 if(!report?.main||!Number.isFinite(report.main.value))throw Error('Zuerst eine Messung abschließen.')
 const fit=report.fit
 const extras=fit?[quantity('Nennspiel pro Seite',fit.nominal),quantity('Profilreserve bei gleicher Achse',fit.centered),
  quantity('Achsversatz',fit.offset),quantity('Axiale Überdeckung',fit.overlap),
  quantity('Profilreserve mit Versatz',fit.shifted)]:[]
 const values=[report.main,...report.details,...extras].map(({name,value,unit})=>({name,value:number(value),unit}))
 const points=anchors.map((f,i)=>f?{part:clean(names[i]),feature:featureName(f),point:f.point.map(number)}:null)
 return {values,points,from:report.from?.map(number),to:report.to?.map(number),
  warning:[report.warning,fitMessage(fit)].filter(Boolean).join(' '),samples:report.samples?.map(({distance,from,to})=>({distance:number(distance),from:from.map(number),to:to.map(number)}))}
}

export function precisionCsv(records){
 const axes=['X','Y','Z']
 const fields=['Messung','Größe','Wert','Einheit',
  ...['A','B','C'].flatMap(label=>['Teil '+label,'Bezug '+label,...axes.map(k=>label+' '+k+' [mm]')]),
  ...['Von','Bis'].flatMap(label=>axes.map(k=>label+' '+k+' [mm]')),'Hinweis']
 const rows=[fields]
 for(const [i,record] of records.entries()){
  const points=[0,1,2].flatMap(k=>{
   const f=record.points[k]
   return f?[f.part,f.feature,...f.point]:Array(5).fill(null)
  })
  const push=({name,value,unit},from,to)=>rows.push([i+1,name,value,unit,...points,...from||[null,null,null],...to||[null,null,null],record.warning])
  for(const entry of record.values)push(entry,record.from,record.to)
  for(const [k,s] of record.samples?.entries()||[])if(k)push(quantity('Randprobe '+k,s.distance),s.from,s.to)
 }
 return csv(rows)
}

export function appendPrecisionNote(previous,records,decimals=3){
 if(!records.length)throw Error('Noch keine Messung im Protokoll.')
 const lines=records.map(r=>{
  const [q]=r.values
  const label=r.points.filter(Boolean).map(f=>f.part+' ('+f.feature+')').join(' → ')
  const value=q.value.toLocaleString('de-DE',{maximumFractionDigits:decimals})
  return label+' · '+q.name+' '+value+' '+q.unit+(r.warning?' · '+r.warning:'')
 })
 const note=[previous,'Messprotokoll · Modellstand bei der Messung',...lines].filter(Boolean).join('\n')
 if(note.length>2400)throw Error('Zu lang für die Plattennotiz. Weniger Messungen auswählen oder das Protokoll als CSV speichern.')
 return note
}
