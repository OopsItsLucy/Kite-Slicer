// Parameterised, closed test pieces, in millimetres. No machine commands here.
import {Shape,Path,ExtrudeGeometry,CylinderGeometry} from '../lib/three.js'
import {thermalLimits} from './temperature.mjs'
import {normalizePreset,effective} from './options.mjs'

const round=v=>Math.round(v*1000)/1000
const bound=(v,a,b)=>Math.max(a,Math.min(v,b))
const sequence=(n,v,f)=>Array.from({length:n},(_,i)=>round(v+i*f))
const outline=(w,h,x=0,y=0)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]
const circle=(x,y,r,n=96)=>sequence(n,0,1).map(i=>[x+r*Math.cos(i*2*Math.PI/n),y+r*Math.sin(i*2*Math.PI/n)])
function path(Type,loop){
 const p=new Type()
 p.moveTo(...loop[0])
 for(let v of loop.slice(1))p.lineTo(...v)
 p.closePath()
 return p
}
function extrusion(loop,depth,holes=[],side='xy'){
 const shape=path(Shape,loop)
 shape.holes=holes.map(x=>path(Path,x))
 const g=new ExtrudeGeometry(shape,{depth,bevelEnabled:false,steps:1})
 if(side==='xz')g.rotateX(Math.PI/2)
 if(side==='yz'){g.rotateX(Math.PI/2);g.rotateZ(Math.PI/2)}
 return g
}
function placed(g,x=0,y=0,z=0){
 g.center()
 g.computeBoundingBox()
 g.translate(x,y,z-g.boundingBox.min.z)
 const a=(g.index?g.toNonIndexed():g).getAttribute('position').array
 g.dispose()
 return a
}
const box=(x,y,w,d,h)=>placed(extrusion(outline(w,d),h),x,y)
const pillar=(x,y,foot,tip,h)=>placed(new CylinderGeometry(tip,foot,h,80).rotateX(Math.PI/2),x,y)
export const trials=[
 {id:'bed',title:'Erste Schicht',group:'Grundlagen',info:'Fünf Felder für Haftung und gleichmäßige Linien.',read:'Gegen Licht prüfen. Zwischen den Linien sollten keine Lücken oder hochgedrückten Grate zu sehen sein. Den Abstand an jeder Position vergleichen. Vor Änderungen zuerst die kalte Platte nach Herstellerangabe reinigen.'},
 {id:'scale',title:'Maßhaltigkeit',group:'Grundlagen',info:'Referenzwürfel für X, Y und Z.',read:'Nach dem Abkühlen auf halber Höhe messen, fern von Ecken, Naht und verdickter Unterkante. Die Kerbe zeigt zur Vorderseite. Maßabweichungen pro Achse festhalten. Schrumpfung und mechanisches Spiel getrennt prüfen.'},
 {id:'fit',title:'Passung',group:'Grundlagen',info:'Messleiste mit sechs Bohrungen und Prüfstift.',read:'Stift und Messleiste abkühlen lassen. Den losen Stift nacheinander vorsichtig in die Löcher führen. Notiere das kleinste radial gemessene Spiel, bei dem er ohne Kraft gleitet. Für die Durchmesserdifferenz den Wert verdoppeln.'},
 {id:'flow',title:'Materialfluss',group:'Material',info:'Einzelwand messen und Flussfaktor berechnen.',read:'Den Mittelbereich aller vier Wände jeweils an mehreren Stellen messen. Ecken und Naht auslassen. Den Mittelwert jeder Wand eintragen. Das Ergebnis ist ein Näherungswert, der an einer geschlossenen Deckfläche überprüft werden sollte.'},
 {id:'temp',title:'Temperaturturm',group:'Material',info:'Düse in Stufen regeln und Brücken vergleichen.',read:'Die Solltemperaturen gelten von unten nach oben. Der Wechsel erfolgt ab der nächsten passenden Schicht ohne Wartezeit. Vergleiche Fäden, Brückenunterseite, Oberfläche und nach dem Abkühlen den Schichtverbund. Grenzen von Filament, Düse und Drucker beachten.'},
 {id:'retract',title:'Fadenziehen',group:'Material',info:'Vier konische Spitzen für Leerfahrten.',read:'Fäden zwischen den Spitzen vergleichen. Zuerst Materialzustand und Temperatur prüfen. Für einen zweiten Durchgang jeweils nur einen Parameter wie die Rückzugslänge innerhalb der Herstellerangaben ändern.'},
 {id:'slope',title:'Überhänge',group:'Geometrie',info:'Die Grenze ohne Stützen in acht Winkeln finden.',read:'Unterseiten von links nach rechts ansehen. Der Winkel zählt ab der Vertikalen. Notiere den letzten Winkel, der ohne lose Linien und starke Aufwölbung sauber bleibt. Werte gelten für dieses Material, diese Schichthöhe und Kühlung.'},
 {id:'bridge',title:'Brücken',group:'Geometrie',info:'Fünf freie Spannweiten ohne Stützen messen.',read:'Die Unterseite der Querstreben vergleichen. Lege eine gerade Kante an und beobachte den Durchhang. Die längste zufriedenstellende Strecke ist der Messwert für dieses Profil. Änderungen an Brückenfluss und Lüfter einzeln prüfen.'},
 {id:'speed',title:'Wandtempo',group:'Geometrie',info:'Fünf Geschwindigkeiten über die Höhe vergleichen.',read:'An den längsten Wänden und Ecken auf Glanzwechsel, Wellen und Lücken achten. Das sind Sollgeschwindigkeiten. In der Vorschau die tatsächlich geplanten Bahnen prüfen. Beschleunigung, Kühlung und Durchsatz begrenzen das Tempo.'},
 {id:'iron',title:'Glätten',group:'Oberfläche',info:'Sechs Deckflächen mit gestaffeltem Bügelfluss.',read:'Unter seitlichem Licht die glatteste Fläche ohne aufgeworfene Ränder auswählen. Der Wert betrifft nur den Glättdurchgang. Für den nächsten Druck lässt er sich in die Glätteinstellungen übernehmen.'},
 {id:'seam',title:'Naht',group:'Oberfläche',info:'Vier Rundkörper für unterschiedliche Nahtlagen.',read:'Nahtposition in der Vorschau prüfen. Drucke denselben Satz nach Änderungen an Nahtlücke, Wischen oder Rückzug erneut und vergleiche die sichtbaren Ansätze.'},
 {id:'colors',title:'Farbwechsel',group:'Oberfläche',info:'Farbproben für alle gewählten Plätze.',read:'Farbzuordnung an Drucker und Vorschau abgleichen. Helle Bereiche auf Reste zuvor verwendeter dunkler Farben kontrollieren. Zum Ändern der Spülvolumina die tatsächlich ausgeführte Reihenfolge in den Schichtaktionen prüfen.'}
]
export function suggestedTrial(id,ctx){
 const {meta,material,tool}=ctx,{low,high}=thermalLimits(meta,material)
 if(id==='temp'){
  const step=Math.max(1,Math.min(5,Math.floor((high-low)/4)))
  return {start:bound(Math.round((tool.overrides?.temp||material.temp)+2*step),low+4*step,high),step,count:5}
 }
 if(id==='speed'){
  const max=Math.min(220,meta.machineData?.maxXY||180)
  return {start:Math.min(40,Math.floor(max/5)),step:Math.min(30,Math.floor(max/5))}
 }
 if(id==='fit')return {start:.05,step:.05}
 if(id==='flow')return {width:round(meta.nozzle*1.05)}
 if(id==='scale')return {size:20}
 if(id==='iron')return {start:7,step:3}
 if(id==='slope')return {start:35,step:5}
 if(id==='bridge')return {start:5,step:10}
 return {}
}
// UI text may be localised. Profiles, test settings, event data and vertices
// always use the same units and machine identifiers.
export function generateTrial(id,ctx,values={}, {translate=(s)=>s, decimal=','}={}){
 const mm=x=>String(round(x)).replace('.',decimal)
 function assertRange(n,min,max,integral=false){
  if(!Number.isFinite(n)||n<min||n>max||integral&&!Number.isInteger(n))throw Error(translate('Einen gültigen Wert von ')+mm(min)+translate(' bis ')+mm(max)+translate(' eingeben.'))
 }
 const item=trials.find(x=>x.id===id)
 if(!item)throw Error(translate('Unbekannter Test.'))
 const {meta,material,tool,slot=1,tools,printer=meta,process=meta.proc}=ctx
 const countTools=tools.length
 const {start,step,count,width,size}=Object.assign(suggestedTrial(id,ctx),values)
 const q=effective(meta,process)
 const settings={enable_support:0,make_overhang_printable:0,spiral_mode:0,brim_type:'no_brim',print_sequence:'by layer',ironing_type:'no ironing',fuzzy_skin:'none',raft_layers:0,skirt_loops:0}
 const parts=[],events=[]
 let legend='',marks=[]
 const add=(name,points,extras={})=>{parts.push({name,points,slot,...extras})}
 if(id==='bed'){
  const h=Number(q.initial_layer_print_height)||Number(q.layer_height)||.2
  const side=Math.min(27,Math.floor(Math.min(printer.W,printer.D)*.18))
  const v=printer.circle ? .24 : .325
  const d=printer.circle?Math.min(printer.W,printer.D):null
  add(translate('Mitte'),box(0,0,side,side,h))
  for(let x of [-1,1])for(let y of [-1,1])add((y<0?translate('Vorne'):translate('Hinten'))+(x<0?translate(' links'):translate(' rechts')),box(x*(d||printer.W)*v,y*(d||printer.D)*v,side,side,h))
  legend=translate('Fünf Quadrate mit ')+mm(side)+translate(' mm Kantenlänge bei ')+mm(h)+translate(' mm erster Schicht.')
 }else if(id==='scale'){
  assertRange(size,10,75)
  const w=size,d=w*.075
  add(translate('Referenz ')+mm(w)+' mm',placed(extrusion([[0,0],[w*.5-d,0],[w*.5,d],[w*.5+d,0],[w,0],[w,w],[0,w]],w)))
  legend=translate('X, Y und Z je ')+mm(size)+translate(' mm. Die Kerbe sitzt vorne in der Mitte.')
 }else if(id==='fit'){
  assertRange(start,0,1);assertRange(step,.01,.3)
  marks=sequence(6,start,step)
  const holes=marks.map((v,i)=>circle(7+i*13,8,2.5+v))
  add(translate('Passleiste'),placed(extrusion([[0,0],[79,0],[79,16],[3,16],[0,13]],5,holes)))
  add(translate('Prüfstift Ø 5 mm'),pillar(0,-16,2.5,2.5,16))
  legend=translate('Radiales Spiel von links nach rechts in mm · ')+marks.map(mm).join(' / ')+translate('. Der Prüfstift hat 5 mm Durchmesser.')
 }else if(id==='flow'){
  assertRange(width,meta.nozzle*.9,meta.nozzle*1.3)
  add(translate('Einzelwand ')+mm(width)+' mm',box(0,0,38,38,18))
  Object.assign(settings,{wall_generator:'classic',wall_loops:1,top_shell_layers:0,top_shell_thickness:0,bottom_shell_layers:3,sparse_infill_density:'0%',outer_wall_line_width:width,line_width:width,print_flow_ratio:1,detect_thin_wall:0})
  legend=translate('Sollwand ')+mm(width)+translate(' mm. Faktor ')+mm(tool.overrides?.flow??material.flow??1)+translate('. Die Oberseite bleibt offen. Vor dem Druck die einzelne Wandlinie in der Vorschau prüfen.')
  marks=[width,tool.overrides?.flow??material.flow??1]
 }else if(id==='temp'){
  const {ok,low,high}=thermalLimits(meta,material)
  if(!ok)throw Error(translate('Für dieses Profil ist kein geprüfter Temperaturbereich für ein einzelnes Hotend verfügbar.'))
  assertRange(step,1,10,true);assertRange(count,2,9,true);assertRange(start,low,high,true)
  marks=sequence(count,start,-step)
  if(marks.at(-1)<low)throw Error(translate('Letzte Stufe liegt unter ')+low+translate(' °C. Stufenzahl oder Schritt verringern.'))
  const base=2,H=11,w=41,cutouts=[],side=[[0,0],[w,0]]
  for(let [i,temp] of marks.entries()){
   const z=base+H*i
   cutouts.push([[8,z],[w-8,z],[w-8,z+8],[w-12,z+8],[w-15,z+6],[w-17,z+8],[8,z+8]])
   if(!i)side.push([w,z])
   side.push([w+3.5,z+5.5],[w+3.5,z+H],[w,z+H])
   events.push({type:'temp',z,temp})
  }
  side.push([0,base+H*count])
  add(translate('Temperatur ')+start+'–'+marks.at(-1)+' °C',placed(extrusion(side,12,cutouts,'xz')))
  legend=translate('Ab Z 2 mm in Abschnitten von 11 mm, unten nach oben in °C · ')+marks.join(' / ')+translate('. Der Sockel nutzt die normale Starttemperatur.')
 }else if(id==='retract'){
  const xy=[[-23,-10],[2,-16],[23,1],[-12,14]]
  for(let [i,[x,y]] of xy.entries())add(translate('Spitze ')+(i+1),pillar(x,y,5,Math.max(.75,meta.nozzle),32))
  legend=translate('Vier freistehende Spitzen, 32 mm hoch. In der Vorschau Leerfahrten und Rückzüge einblenden.')
 }else if(id==='slope'){
  assertRange(start,10,65);assertRange(step,1,8)
  marks=sequence(8,start,step)
  if(marks.at(-1)>78)throw Error(translate('Der steilste Überhang darf höchstens 78° von der Vertikalen abweichen.'))
  const pitch=bound((printer.W-24)/7,12,18)
  for(let [i,a] of marks.entries()){
   const reach=11*Math.tan(a*Math.PI/180)
   const profile=[[0,0],[10,0],[10,21],[-reach,21],[-reach,17],[0,6]]
   // Positive X on the bed runs from the gentlest to the most demanding angle.
   add(mm(a)+'°',placed(extrusion(profile,10,[],'yz'),(i-3.5)*pitch,-reach/2))
  }
  legend=translate('Winkel ab der Vertikalen von links nach rechts · ')+marks.map(v=>mm(v)+'°').join(' / ')+translate('. Die Überhänge zeigen nach vorn.')
 }else if(id==='bridge'){
  assertRange(start,2,20);assertRange(step,1,20)
  marks=sequence(5,start,step)
  for(let [i,a] of marks.entries()){
   const w=a+12,profile=[[0,0],[6,0],[6,11],[w-6,11],[w-6,0],[w,0],[w,14],[0,14]]
   add(translate('Spannweite ')+mm(a)+' mm',placed(extrusion(profile,9,[],'xz'),0,(i-2)*13))
  }
  legend=translate('Freie Spannweite von vorn nach hinten in mm · ')+marks.map(mm).join(' / ')+'.'
 }else if(id==='speed'){
  assertRange(start,5,100);assertRange(step,1,60)
  marks=sequence(5,start,step)
  if(marks.at(-1)>Math.min(meta.machineData?.maxXY||250,300))throw Error(translate('Die höchste Stufe überschreitet das hinterlegte Tempolimit.'))
  const pts=[[0,0],[66,0]]
  const ranges=marks.map((v,i)=>{
   const from=i*7,to=from+7
   pts.push([66,to-1.6],[65.4,to-.8],[66,to])
   return {from,to,settings:{outer_wall_speed:String(v)}}
  })
  pts.push([0,35])
  add(translate('Wandtempo'),placed(extrusion(pts,18,[],'xz')),{ranges})
  legend=translate('Außenwand von unten nach oben, alle 7 mm in mm/s · ')+marks.map(mm).join(' / ')+'.'
 }else if(id==='iron'){
  assertRange(start,3,20,true);assertRange(step,1,6,true)
  marks=sequence(6,start,step)
  for(let [i,flow] of marks.entries())add(translate('Glätten ')+flow+' %',box((i%3-1)*26,i<3?-13:13,23,23,2),{settings:{ironing_type:'top',ironing_flow:flow+'%'}})
  legend=translate('Von links nach rechts, zuerst die vordere Reihe. Bügelfluss in Prozent · ')+marks.join(' / ')+'.'
 }else if(id==='seam'){
  for(let [i,value] of ['aligned','back','nearest','random'].entries())add([translate('Ausgerichtet'),translate('Hinten'),translate('Nächste'),translate('Zufällig')][i],pillar((i-1.5)*24,10,10,10,21),{settings:{seam_position:value}})
  legend=translate('Von links nach rechts · ausgerichtet, hinten, nächste Position und zufällig.')
 }else if(id==='colors'){
  if(countTools<2)throw Error(translate('Zuerst mindestens zwei Filamentplätze einrichten.'))
  const cols=Math.min(8,countTools),rows=Math.ceil(countTools/cols)
  for(let i=0;i<countTools;i++)add(translate('Farbmuster · ')+(i+1),box((i%cols-(cols-1)/2)*17,(Math.floor(i/cols)-(rows-1)/2)*22,14,19,1.2),{slot:i+1})
  settings.enable_prime_tower='1'
  legend=translate('Plätze 1 bis ')+countTools+translate(' von links nach rechts, beginnend in der vorderen Reihe. Turmposition und Spülmenge in der Vorschau prüfen.')
 }
 const normalized=normalizePreset(settings,meta,countTools)
 const required=['wall_generator','outer_wall_line_width','wall_loops','top_shell_layers','sparse_infill_density','enable_support','make_overhang_printable']
 if(normalized.ignored.some(k=>required.includes(k)))throw Error(translate('Der Test benötigt Einstellungen, die das Druckprofil nicht unterstützt.'))
 return {id,title:translate(item.title),legend,parts,events,marks,process,settings:normalized.settings}
}
export function flowResult(target,previous,measurements){
 if(measurements.length!==4||[target,previous,...measurements].some(v=>!Number.isFinite(v)||v<=0))throw Error('Sollbreite, bisherigen Faktor und vier Messwerte prüfen.')
 const avg=measurements.reduce((a,b)=>a+b)/4
 const suggested=previous*target/avg,spread=Math.max(...measurements)-Math.min(...measurements)
 return {avg:round(avg),suggested:round(suggested),spread:round(spread),usable:spread<target*.15&&suggested>=.7&&suggested<=1.3&&Math.abs(suggested/previous-1)<=.12}
}
