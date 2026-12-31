// Production settings are a read-only input. A diagnosis may propose exactly
// one process key for a separate, local slice. No printer or filament changes.
import {labContext,labRound,labMatrix} from './lab-plan.mjs'
import {check,options,validate} from './options.mjs'
import {diagnosisChoice,diagnosisRoutes} from './diagnosis-cases.mjs'

const number=(raw,label)=>{
 const value=String(raw??'').trim().replace(',','.')
 if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)||!(+value>0&&+value<=2000))
  throw Error(label+' in Millimetern angeben.')
 return +value
}
const requireCondition=(ok,message)=>{if(!ok)throw Error(message)}
const own=(o,k)=>o&&Object.hasOwn(o,k)
const fromPart=m=>m.printable!==false&&m.role==='part'
const twentyLess=v=>{
 requireCondition(Number.isFinite(+v)&&+v>5,'Dieses Tempo ist sehr gering oder wird relativ festgelegt. Kein weiterer automatischer Schritt.')
 return Math.max(5,labRound(.8* +v,1))
}

export function diagnosisProject(input){
 const {meta,setup,plate,slot=1,area=meta}=input
 requireCondition(Number.isInteger(slot)&&!!setup.tools[slot-1],'Einen verfügbaren Platz auswählen.')
 const source=plate.processProfile||setup
 const ctx=labContext({...input,source,plateId:plate.processProfile?plate.id:null})
 const parts=plate.models.filter(fromPart)
 return {...ctx,area,slot,plate,parts,card:ctx.materials[slot-1].card}
}

export function diagnosisGuard(ctx){
 if(ctx.external)return 'Geöffnete Druckdatei · Zum Variieren ist ein bearbeitbares Modell erforderlich.'
 if(ctx.blocked)return String(ctx.blocked)
 if(!ctx.parts?.length)return 'Ein druckbares Bauteil auf die Platte legen.'
 if(ctx.plate.calibration)return 'Eine Prüfplatte hat eigene Vergleichswerte. Für eine Variante die ursprüngliche Modellplatte wählen.'
 for(const {card,issue,spoolIssue} of ctx.materials)if(issue||spoolIssue)return 'Platz '+card.slot+' · '+(issue||spoolIssue)
 if(ctx.current.spiral_mode==='1')return 'Für eine Vergleichsplatte ein Modell ohne Vasenmodus wählen.'
 if(ctx.current.print_sequence==='by object')return 'Für den Schichtvergleich eine gemeinsam gedruckte Platte wählen.'
 if(!ctx.meta.processes.some(x=>x.name===ctx.device.process))return 'Das gewählte Prozessprofil ist nicht verfügbar.'
 return ''
}

// Metrology assistance for round upright bores and an even first-layer lip.
// The bounds below are intentionally conservative *study* limits. They are
// not tolerances for a machine, its calibration or any printed part.
export function diagnosisMeasurement(ctx,metric,values){
 const {nozzle}=ctx.device
 requireCondition(Number.isFinite(nozzle)&&nozzle>0,'Düsengröße prüfen.')
 const target=number(values?.target,metric==='hole'?'Soll-Durchmesser':'Breite auf halber Höhe')
 const x=number(values?.x,metric==='hole'?'Durchmesser in X':'Breite ganz unten')
 const hole=metric==='hole'
 requireCondition(hole||metric==='elephant','Unbekannte Messung.')
 const y=hole?number(values?.y,'Durchmesser in Y'):null
 const axis=hole?null:values?.axis
 if(!hole)requireCondition(['X','Y'].includes(axis),'Messrichtung X oder Y wählen.')
 const measured=hole?(x+y)*.5:x
 const deviation=hole?target-measured:measured-target
 if(hole){
  requireCondition(target>=Math.max(2,4*nozzle),'Für die Messreihe eine größere, runde Bohrung wählen.')
  requireCondition(x<target&&y<target,'Nur gleichmäßig zu kleine Bohrungen mit dieser Korrektur testen.')
  requireCondition(Math.abs(x-y)<=Math.max(.05,deviation*.25)+1e-8,'Die Messrichtungen weichen deutlich voneinander ab. Achsen und Rundheit getrennt prüfen.')
 }
 requireCondition(deviation>=.04-1e-8,'Der Überstand oder die Abweichung ist kleiner als 0,04 mm. Messung und Streuung prüfen.')
 const offset=labRound(deviation/2,3)
 requireCondition(offset<=Math.min(.2,nozzle/2)+1e-8,'Die Messung erfordert eine zu große Korrektur für diesen Vergleich. Kontur und Maßstab separat prüfen.')
 const setting=hole?'xy_hole_compensation':'elefant_foot_compensation'
 const base=+ctx.current[setting]
 requireCondition(Number.isFinite(base)&&Math.abs(base+offset)<=Math.min(.5,nozzle)+1e-8,'Die vorhandene Korrektur und die Messung ergeben zusammen einen zu großen Eingriff. Maße und Profil prüfen.')
 return {target,x,y,axis,offset,measured:labRound(measured),deviation:labRound(deviation),setting,value:labRound(base+offset,4)}
}

const trials={
 travel:['Wände meiden','Die Bahnplanung sucht alternative Leerfahrten. Vergleiche die Querungen in der Draufsicht. Umwege können die Druckdauer verlängern.'],
 overhang:['Tempo am Überhang','Ein langsamerer Versuch ändert eine Geschwindigkeitsstufe. Nur Bahnen im passenden Bereich können reagieren.'],
 bridge:['Brückentempo','Der Versuch reduziert nur das Tempo für äußere Brücken. Prüfe, wie sich die Geraden zwischen den Auflagen ändern.'],
 support:['Kontaktlagen oben','Eine zusätzliche dichte Kontaktlage kann die Unterseite anders abstützen. Vergleiche die Kontaktbahnen und den Materialbedarf.'],
 first:['Erste Schicht','Der Versuch senkt das vorgesehene Anfangstempo. Die Füllung hat eine eigene Vorgabe. Vergleiche die Wandlinien der ersten Lage.'],
 brim:['Äußerer Haftrand','Ein äußerer Rand benötigt zusätzlichen Platz und Material. Prüfe alle Abstände und den späteren Aufwand zum Ablösen.'],
 top:['Deckschichten','Eine weitere massive Lage ist nur dort wirksam, wo die Mindestdicke und die Geometrie Raum lassen. Vergleiche Füllung und Vollfüllung.'],
 wall:['Außenwandtempo','Vergleiche das für Außenwände geplante Tempo und ihren Volumenstrom. Der tatsächliche Materialfluss am Gerät bleibt unbekannt.'],
 back:['Nahtposition','Eine rückwärtige Naht ändert den Startpunkt, wenn die Geometrie und die Objektvorgaben es zulassen.'],
 aligned:['Nahtposition','Ausgerichtete Ansätze können sich über mehrere Schichten bündeln. Prüfe die räumliche Verteilung.'],
 hole:['Bohrungen korrigieren','Die Korrektur betrifft geschlossene Innenkonturen der ganzen Platte. Prüfe jede Öffnung und angrenzende dünne Wände. Sie verändert das gedruckte Maß.'],
 elephant:['Elefantenfuß ausgleichen','Die untere Kontur wird weiter zurückgenommen. Das verändert das Maß der Auflage. Schmale Stege und die Haftfläche können kleiner werden.']
}

function settingConflict(ctx,key){
 return ctx.plate.models.some(m=>m.printable!==false&&(own(m.settings,key)||own(m.volumeSettings,key)||
  m.ranges?.some(r=>own(r.settings,key))||key==='seam_position'&&
   (Object.keys(m.paint?.seam||{}).length||Object.keys(m.paint?.detail?.seam||{}).length)))
}

// Each line starts with a tool change actually seen in the file. The volume
// columns are settings from the active shared-nozzle project, never measured
// purge or a forecast of the inventory. No defaults for external G-code.
export function diagnosisDirections(ctx,changes){
 let matrix=null
 if(!ctx.external&&ctx.meta.nozzles?.length===1)try{matrix=labMatrix(ctx.meta,ctx.setup)}catch{}
 const count=ctx.materials?.length||0
 const slot=i=>Number.isInteger(i)&&i>=1&&i<=count
 const raw=ctx.current?.flush_multiplier
 const factor=raw==null||raw===''?NaN:Number(raw)
 return changes.map(({from,to,count:events,first})=>{
  const volume=matrix&&slot(from)&&slot(to)&&from!==to?matrix[(from-1)*count+to-1]:null
  const target=volume!=null&&factor>=0&&Number.isFinite(factor)?labRound(volume*factor,3):null
  return {from,to,count:events,first,volume,target}
 })
}

export function diagnosisPlan(ctx,kind,answer,values={}){
 const choice=diagnosisChoice(kind,answer)
 requireCondition(choice,'Zuerst eine passende Beobachtung wählen.')
 const metric=diagnosisRoutes[answer][3]
 requireCondition(own(trials,metric),'Für diese Beobachtung zunächst eine getrennte Messung vornehmen.')
 const problem=diagnosisGuard(ctx)
 if(problem)throw Error(problem)
 const q=ctx.current
 let key,desired,measure
 switch(metric){
  case 'travel':
   key='reduce_crossing_wall'
   requireCondition(q[key]==='0','„Wände meiden“ ist bereits aktiv. Auch damit können Fahrten zwischen getrennten Teilen nötig sein.')
   desired=1
   break
  case 'overhang':{
   requireCondition(q.detect_overhang_wall==='1','Die Erkennung von Überhangwänden ist deaktiviert. Zuerst die Geometrie prüfen.')
   if(q.enable_overhang_speed==='0'){key='enable_overhang_speed';desired=1;break}
   const levels=['overhang_4_4_speed','overhang_3_4_speed','overhang_2_4_speed','overhang_1_4_speed']
   key=values.level||levels.find(k=>+q[k]>5)
   requireCondition(levels.includes(key),'Eine verfügbare Geschwindigkeitsstufe wählen.')
   desired=twentyLess(q[key])
   break
  }
  case 'first':
   requireCondition(+q.raft_layers===0,'Beim Druck auf Raft ist die erste Lage keine Bauteilwand.')
   key='initial_layer_speed';desired=twentyLess(q[key]);break
  case 'bridge':
   key='bridge_speed';desired=twentyLess(q[key]);break
  case 'wall':
   key='outer_wall_speed';desired=twentyLess(q[key]);break
  case 'support':
   key='support_interface_top_layers'
   requireCondition(q.enable_support==='1','Automatische Stützen sind ausgeschaltet. Zuerst tatsächliche Stützbahnen prüfen.')
   requireCondition(+q[key]>=0&&+q[key]<8,'Die Zahl der Kontaktlagen liegt außerhalb des Vergleichsbereichs.')
   desired=+q[key]+1
   break
  case 'brim':
   requireCondition(+q.raft_layers===0,'Ein Raft verändert die Auflage. Für diesen Vergleich eine Platte ohne Raft wählen.')
   requireCondition(+q.brim_width>0&&+q.brim_width<=10,'Für den Randvergleich ist eine eingestellte Breite über 0 bis 10 mm nötig.')
   if(q.brim_type==='outer_only'){
    key='brim_width';desired=+q[key]+1
    requireCondition(desired<=10,'Der äußere Haftrand hat bereits die maximale Breite dieses Vergleichs.')
   }else{
    requireCondition(['auto_brim','no_brim'].includes(q.brim_type),'Eigene Randformen oder Haftohren bleiben erhalten. Prüfe ihre Bahnen in Schicht 1.')
    key='brim_type';desired='outer_only'
   }
   break
  case 'top':
   key='top_shell_layers'
   requireCondition(+q[key]>0&&+q[key]<10,'Für den Vergleich eine geschlossene Oberseite mit 1 bis 9 Deckschichten verwenden.')
   desired=+q[key]+1
   break
  case 'aligned':case 'back':
   key='seam_position';desired=metric
   requireCondition(q[key]!==metric,'Diese Nahtposition ist schon eingestellt. Prüfe direkt die Ansätze in der Vorschau.')
   break
  case 'hole':case 'elephant':
   requireCondition(ctx.parts.length===1&&ctx.materials.length===1,'Maßkorrekturen nur an einem einzelnen, einfarbigen Bauteil prüfen.')
   requireCondition(+q.raft_layers===0,'Die Auflage auf einem Raft ist hier nicht vergleichbar.')
   requireCondition(q.make_overhang_printable!=='1','Die automatische Konturanpassung ist aktiv. Mit der ursprünglichen Geometrie messen.')
   requireCondition(!q.fuzzy_skin||['none','disabled_fuzzy'].includes(q.fuzzy_skin),'Für den Maßvergleich eine glatte Oberfläche ohne künstliche Textur wählen.')
   if(metric==='elephant')requireCondition(q.elefant_foot_compensation_layers==null||+q.elefant_foot_compensation_layers===1,
     'Für diesen Vergleich muss die Korrektur auf eine Lage begrenzt sein.')
   measure=diagnosisMeasurement(ctx,metric,values);key=measure.setting;desired=measure.value
   break
 }
 const {meta,source,setup,slot,plate,device}=ctx
 const spec=options(meta.engine).byKey[key]
 requireCondition(spec&&q[key]!=null,'Das aktuelle Profil stellt diese Einstellung nicht bereit.')
 const relevant=metric==='brim'?['brim_type','brim_width']:measure?[key,'fuzzy_skin','make_overhang_printable']:[key]
 requireCondition(!relevant.some(k=>settingConflict(ctx,k)),'Eine eigene Einstellung am Modell, in einem Höhenbereich oder eine Markierung würde den Vergleich überlagern.')
 const n=setup.tools.length
 const before=check(key,q[key],meta,n),after=check(key,desired,meta,n)
 requireCondition(before!==after,'Der Vergleich würde keine Einstellung ändern.')
 const settings={...source.settings,[key]:after}
 validate(settings,meta,n)
 const [title,reason]=trials[metric]
 return {kind,answer,metric,key,title,reason,unit:spec.unit||'',before,after,settings,measure:measure||null,
  slot,plateId:plate.id,process:device.process,hardware:device.hardware,machine:device.id,nozzle:ctx.card.nozzle}
}
