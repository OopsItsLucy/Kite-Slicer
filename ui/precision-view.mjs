import {btn,field,fmt,h,ic,numberInput,opt} from './base.mjs'
import {featureName} from '../core/precision-report.mjs'
import {needsReference} from '../core/precision-align.mjs'
import {fitMessage} from '../core/precision-fit.mjs'
import {distance} from '../core/precision-math.mjs'
import {inks} from './precision-overlay.mjs'

export const modes=[
 ['measure','Abstand','ruler'],['angle','Winkel','triangle-right'],['wall','Wand','layers-2'],['align','Ausrichten','move-3d']
]
export const snaps=[
 ['auto','Auto','magnet','Kanten, Ecken, Mittelpunkte und Flächen automatisch erkennen'],
 ['point','Punkt','crosshair','Den Treffpunkt auf dem Netz verwenden'],
 ['vertex','Ecke','dot','Nächstgelegenen Eckpunkt am Flächenrand fangen'],
 ['edge','Kante','minus','Auf die nächste Kante projizieren'],
 ['mid','Mitte','align-horizontal-justify-center','Mittelpunkt einer geraden Kante'],
 ['face','Fläche','square','Zusammenhängende ebene Fläche am Treffpunkt'],
 ['center','Zentrum','focus','Schwerpunkt einer ebenen Fläche'],
 ['circle','Kreis','circle-dot','Kreisrand oder Kreismitte wählen'],
 ['axis','Achse','cylinder','Vollständige Bohrung oder zylindrischen Mantel wählen']
]
export const operations=[
 ['plane','Flächen zusammenführen'],['axis','Achsen zur Deckung bringen'],['point','Punkt auf Punkt'],
 ['bed','Flach aufs Bett legen'],['world','Auf Raumachse ausrichten'],['rotate','Um Bezug drehen']
]
const cameras=[['angled','Schräg'],['iso','Isometrisch'],['top','Oben'],['bottom','Unten'],['front','Vorne'],['back','Hinten'],['left','Links'],['right','Rechts']]
const directions=[['+X','+X'],['-X','−X'],['+Y','+Y'],['-Y','−Y'],['+Z','+Z'],['-Z','−Z']]
export const digits=(v,d=3)=>fmt(Math.abs(v)<.5*10**(-d)?0:v,d)
export const xyz=(v,d=3)=>v.map((q,i)=>'XYZ'[i]+' '+digits(q,d)).join('  ·  ')
export const value=(n,unit='mm',d=3)=>digits(n,d)+(unit==='°'?'°':unit?' '+unit:'')
export const button=(action,label,icon='',key='',cls='btn small',tip='')=>
 '<button type="button" class="'+cls+'" data-pr="'+h(action)+'" data-key="'+h(key)+'"'+
 (tip?' data-tip="'+h(tip)+'" aria-label="'+h(tip)+'"':'')+'>'+ic(icon,16)+h(label)+'</button>'
const tool=(action,icon,tip,key='')=>button(action,'',icon,key,'ib',tip)
export const choice=(name,label,options,selected)=>'<select name="'+name+'" aria-label="'+h(label)+'">'+
 options.map(([key,text])=>opt(key,text,selected)).join('')+'</select>'
const number=(name,label,n,min,max,unit='mm')=>field(label,numberInput(name,n,min,max,'any',unit,'required'))
const check=(name,label,checked=false)=>'<label class="pr-check"><input name="'+name+'" type="checkbox" '+(checked?'checked':'')+'>'+h(label)+'</label>'
export const badge=i=>'<span class="pr-badge" style="--ink:'+inks[i]+'">'+'ABC'[i]+'</span>'
const cells=(content,cls='')=>'<div class="pr-cells '+cls+'">'+content+'</div>'
export const message=(text,tone='',icon='info')=>text?'<div class="pr-message '+tone+'">'+ic(icon,15)+'<span>'+h(text)+'</span></div>':''

export function precisionBody(items){
 const pick=items.map(({id,m},i)=>[id,(i+1)+' · '+m.name+(m.locked?' (gesperrt)':'')])
 return '<div class="precision-work"><section class="pr-space">'+
 '<div class="pr-tools">'+choice('isolate','Sichtbare Bauteile',[['','Alle Bauteile'],...pick],'')+
 '<span class="grow"></span>'+choice('camera','Blickrichtung',cameras,'angled')+
 tool('fit','maximize-2','Ansicht einpassen · F')+tool('zoom','zoom-in','Vergrößern','1.28')+tool('zoom','zoom-out','Verkleinern','.78125')+
 '<i></i>'+tool('wire','box','Konturen ein- oder ausblenden')+tool('grid','grid-3x3','Bettraster ein- oder ausblenden')+tool('clip','scissors','Schnittansicht')+'</div>'+
 '<div class="pr-clip" hidden>'+choice('clipAxis','Schnittrichtung',[[0,'X'],[1,'Y'],[2,'Z']],2)+
 '<input type="range" name="level" step="any" aria-label="Schnitthöhe">'+
 numberInput('cut',0,0,100,'any','mm','aria-label="Schnittposition"')+tool('reverse','arrow-left-right','Schnitt umkehren')+tool('closeClip','x','Schnitt schließen')+'</div>'+
 '<div class="pr-stage"><div class="pr-world"></div><div class="pr-state" role="status"></div><div class="pr-bookmark"></div><div class="pr-section-info"></div>'+
 '<div class="pr-progress">Geometrie vorbereiten …</div></div>'+
 '<div class="pr-snaps" aria-label="Fangmodus">'+snaps.map(([key,label,icon,tip],i)=>button('snap',label,icon,key,'pr-snap',tip+' · '+(i+1))).join('')+'</div>'+
 '<div class="pr-line"><span class="pr-hover"></span><span class="pr-nav">Ziehen · Drehen &nbsp; / &nbsp; Rechts · Verschieben</span></div></section>'+
 '<aside class="pr-side"><div class="pr-tabs">'+modes.map(([key,label,icon])=>button('mode',label,icon,key,'pr-tab')).join('')+'</div>'+
 '<div class="pr-scroll"><div class="pr-primary"></div><div class="pr-guidebar"><b>Bezüge</b>'+
 button('catalog','Kreise','circle-dot','','btn small','Erkannte Bohrungen, Zylinder und Kreise')+'<span class="grow"></span>'+
 tool('swap','arrow-left-right','A und B tauschen')+tool('clear','rotate-ccw','Messung zurücksetzen')+tool('about','circle-help','Netzdetails und Messgenauigkeit')+'</div>'+
 '<div class="pr-anchors"></div><div class="pr-settings"></div><div class="pr-result" aria-live="polite"></div></div></aside></div>'
}

export function precisionFooter(){
 return button('records','Protokoll','list-ordered','','btn')+
 button('record','Merken','list-plus','','btn','Messung ins Protokoll aufnehmen')+
 choice('digits','Dezimalstellen',[[2,'2 Stellen'],[3,'3 Stellen'],[4,'4 Stellen'],[5,'5 Stellen']],3)+
 '<span class="grow"></span><span class="pr-foot-status"></span>'+
 btn('dismiss','Schließen')+button('apply','Ausrichtung übernehmen','check','','btn primary')
}

const tips={
 measure:'Ersten Bezug wählen. Für einen Abstand einen zweiten hinzufügen.',
 angle:'Drei Punkte wählen. Der Winkel liegt am mittleren Punkt B.',
 wall:'In die Fläche klicken. Gemessen wird senkrecht bis zur nächsten Innen- oder Außenwand.',
 plane:'A wird auf B ausgerichtet. Für einen Spalt den Abstand entlang der Normalen von B eingeben.',
 axis:'Achse, Kreis oder Kante an A und B wählen. Für Stirnflächen die jeweiligen Kreise nutzen.',
 point:'A auf B verschieben. Die Orientierung von A bleibt erhalten.',
 bed:'Eine ebene Außenfläche auswählen, die auf dem Bett liegen soll.',
 world:'Eine Flächennormale, Achse oder Kante auf die gewünschte Raumrichtung drehen.',
 rotate:'Die Achse oder Flächennormale verläuft durch den gewählten Punkt.'
}
export function primaryView(state){
 const {mode,op,method}=state
 const intro=mode==='align'?choice('operation','Ausrichtung',operations,op):
 mode==='measure'?choice('method','Abstandsmethode',[
  ['reference','Kürzester Abstand der Bezüge'],['direct','Gewählte Punkte direkt'],['mesh','Oberflächen der beiden Teile']
 ],method):''
 const text=mode==='measure'&&method==='mesh'?'Je einen Punkt an zwei Teilen wählen. Die Messung berücksichtigt jeweils das ganze Netz.':tips[mode==='align'?op:mode]
 return intro+'<p class="pr-intro">'+h(text)+'</p>'
}

const labels={
 measure:['Ersten Bezug wählen','Zweiten Bezug wählen'],angle:['Ersten Punkt wählen','Scheitelpunkt wählen','Dritten Punkt wählen'],
 wall:['Wand anklicken'],align:['Bewegliches Teil wählen','Festen Bezug wählen']
}
export function anchorCount(mode,op){
 return mode==='angle'?3:mode==='wall'||mode==='align'&&!needsReference(op)?1:2
}
export function featureTitle(f,d=3){
 const extra=f.radius?'Ø '+value(f.radius*2,'mm',d):f.length?value(f.length,'mm',d):f.area?value(f.area,'mm²',d):''
 return featureName(f)+(extra?' · '+extra:'')
}
export function anchorsView(state,byId){
 const {mode,op,anchors,index,digits:d}=state
 return Array.from({length:anchorCount(mode,op)},(_,i)=>{
  const f=anchors[i],part=f&&byId.get(f.id),active=i===index
  const label=f?featureTitle(f,d):labels[mode][i]
  const detail=f?part?part.m.name+(part.m.locked?' · Gesperrt':''):'Aus Schnellmessung':''
  const tips=f?'Ersetzen · '+xyz(f.point,d)+' mm':label
  const slot='<button type="button" class="pr-anchor-main" data-pr="replace" data-key="'+i+'" data-tip="'+h(tips)+'" aria-label="'+h('ABC'[i]+' · '+label)+'">'+badge(i)+
   '<span><b>'+h(label)+'</b>'+(detail?'<small>'+h(detail)+'</small>':'')+'</span></button>'
  const actions=f?tool('focus','focus','Auf diesen Bezug zoomen',i)+tool('remove','x','Bezug entfernen',i):''
  let extra=''
  if(f?.cylinder>=0){
   const c=part.index.cylinders[f.cylinder],options=mode==='align'&&['plane','bed'].includes(op)?[]:[[-1,'Mitte der Achse']]
   for(let j=0;j<2;j++)if(c.rings[j]?.circle!=null)options.push([j,'Stirnkreis '+(j+1)])
   if(options.length>1)extra='<div class="pr-end">'+choice('end'+i,'Bezug am Zylinder '+('ABC'[i]),options,f.end??-1)+'</div>'
  }
  return '<div class="pr-anchor'+(active?' active':'')+(f?' has-value':'')+'" style="--ink:'+inks[i]+'"><div class="pr-top">'+slot+actions+'</div>'+extra+'</div>'
 }).join('')
}

export function settingsView(state){
 const {mode,op,params:p}=state
 if(mode==='measure')return ''
 if(mode==='angle')return check('circumcircle','Umkreis anzeigen',state.circumcircle)
 if(mode==='wall')return cells(number('radius','Prüfradius',state.radius,0,1000)+'<small>0 für einen Punkt. Sonst bis zu acht Proben ringsum.</small>','pr-radius')
 const pair=needsReference(op),point=op==='point',align=op==='plane'||op==='axis',bed=op==='bed'
 const along=op==='plane'?'Spalt':op==='axis'?'Axialer Versatz':op==='rotate'?'Vorschub':'Verschiebung'
 const anchor=align?field('Bezug',choice('anchor','Bezugspunkt',[
  ['center','Mittelpunkte'],['hit','Trefferpunkte'],['preserve',op==='plane'?'Nur normal':'Nur quer']
 ],p.anchor)):''
 const orientation=align?field('Richtung',choice('orientation','Richtung',[
  ['opposed','Entgegengesetzt'],['same','Gleich'],['nearest','Kürzeste Drehung']
 ],p.orientation)):''
 let body=align?cells(anchor+orientation):''
 if(op==='world')body+=field('Zielrichtung',choice('target','Raumachse',directions,p.target))
 if(point)body+=cells(['X','Y','Z'].map(k=>number('d'+k,'Δ'+k,p['d'+k],-10000,10000)).join(''),'triple')
 else body+=cells((bed?check('centerBed','Bettmitte',p.centerBed):number('gap',along,p.gap,-10000,10000))+number('turn','Drehung',p.turn,-3600,3600,'°'))
 if(align)body+='<details class="pr-offsets"'+(p.offsetU||p.offsetV?' open':'')+'><summary>Seitlicher Versatz</summary>'+
 cells(number('offsetU','Entlang U',p.offsetU,-10000,10000)+number('offsetV','Entlang V',p.offsetV,-10000,10000))+
 '<small>U und V liegen quer zur Richtung von B. Damit lassen sich die Bezüge bewusst versetzen.</small></details>'
 if(!bed)body+='<div class="pr-checks">'+check('ground','Auf Bett absetzen',p.ground)+(pair?check('join','Mit B gruppieren',p.join):'')+'</div>'
 return body
}

const line=(name,v)=>'<div class="pr-value"><span>'+h(name)+'</span><b>'+h(v)+'</b></div>'
const head=(name,v)=>'<div class="pr-big"><span>'+h(name)+'</span><strong>'+h(v)+'</strong></div>'
function profilePlot(fit){
 const {hole,shaft,contact,normal}=fit.local
 if(hole.length+shaft.length>10000)return ''
 const [x,y]=contact,[a,b]=normal
 const ratio=49/Math.max(fit.holeRadius,fit.shaftRadius)
 const magnify=39/Math.max(Math.abs(fit.centered),fit.holeRadius*.025)
 const full=([i,j])=>[59+i*ratio,56-j*ratio]
 const detail=([i,j])=>[89+((i-x)*b-(j-y)*a)*magnify,56-((i-x)*a+(j-y)*b-fit.centered*.5)*magnify]
 const path=(p,project)=>'M'+p.map(point=>project(point).map(n=>n.toFixed(2)).join(',')).join('L')+'Z'
 const plot=project=>'<path stroke="#65e0cb" d="'+path(hole,project)+'"/><path stroke="#ffc06d" d="'+path(shaft,project)+'"/>'
 const spot=full(contact),q=detail(contact)
 return '<svg class="pr-profile" viewBox="0 0 300 135" role="img" aria-label="Koaxiale Querschnitte mit vergrößertem Ausschnitt an der engsten Kante">'+
  '<svg x="0" y="0" width="118" height="112" overflow="hidden">'+plot(full)+
  '<circle cx="'+spot[0]+'" cy="'+spot[1]+'" r="7" stroke="#fff" stroke-dasharray="3 2"/></svg>'+
  '<svg x="122" y="0" width="178" height="112" overflow="hidden"><rect width="100%" height="100%" fill="#ffffff0b"/>'+plot(detail)+
  '<path d="M89,'+q[1]+'L89,'+(112-q[1])+'" stroke="white"/></svg>'+
  '<text x="12" y="125" fill="#65e0cb">Bohrung</text><text x="72" y="125" fill="#ffc06d">Zapfen</text>'+
  '<text x="188" y="125" fill="#e1eaf2">Engste Kante</text></svg>'
}
function fitCard(fit,d){
 if(!fit)return ''
 const precise=Math.max(d,4),status=fitMessage(fit)
 const shifted=fit.overlap>.0001&&fit.offset<fit.holeRadius&&fit.offset>.00001
 return '<section class="pr-fit"><h4>Bohrung und Zapfen</h4>'+
  line('Nennspiel pro Seite',value(fit.nominal,'mm',precise))+
  line('Reserve bei gleicher Achse',value(fit.centered,'mm',precise))+
  (shifted?line('Mit Achsversatz',value(fit.shifted,'mm',precise)):'')+
  message(status,'warn','triangle-alert')+
  '<details><summary>Profilvergleich</summary>'+profilePlot(fit)+
  '<p class="pr-caption">Die Stirnpolygone beider Teile werden bei gemeinsamer Achse verglichen. Die kleinste Reserve hängt von der Verdrehung ab. Negative Werte zeigen einen Überstand im Profil. Fertigungstoleranzen kommen hinzu.</p>'+
  line('Achsversatz',value(fit.offset,'mm',d))+line('Axiale Überdeckung',value(fit.overlap,'mm',d))+'</details></section>'
}
function coordinates(label,coords,d){
 return '<div class="pr-vector"><span>'+h(label)+'</span><b>'+h(xyz(coords,d))+'</b></div>'
}
function vector(delta,d){
 return '<div class="pr-delta">'+delta.map((x,i)=>'<div><span>Δ'+'XYZ'[i]+'</span><b>'+h(digits(x,d))+'</b></div>').join('')+'</div>'
}
export function reportView(report,anchors,d){
 if(!report)return ''
 const q=report.main
 let numbers=''
 for(const s of report.details){
  const precise=/Abweichung|Ebenenfehler/.test(s.name)
  const detail=precise&&s.value>1e-10&&s.value<.00001?'< 0,00001 mm':value(s.value,s.unit,precise?Math.max(d,5):d)
  numbers+=line(s.name,detail)
 }
 const coords=anchors.map((f,i)=>f?coordinates('ABC'[i],f.point,d):'').join('')+
  (report.from&&report.to?coordinates('Von',report.from,d)+coordinates('Bis',report.to,d):'')
 return '<div class="pr-card">'+head(q.name,value(q.value,q.unit,d))+(report.delta?vector(report.delta,d):'')+
  numbers+'</div>'+fitCard(report.fit,d)+message(report.warning,'warn','triangle-alert')+
  (report.caption?'<p class="pr-caption">'+h(report.caption)+'</p>':'')+
  '<details class="pr-coords"><summary>Koordinaten in mm</summary>'+coords+'</details>'
}

export function planView(plan,state,clearance){
 if(!plan)return ''
 const {pose,box,warnings,blocks,moving,delta,gap}=plan,d=state.digits
 const turn=state.op==='rotate',pair=needsReference(state.op)
 const available=pair&&state.anchors[0].id!==state.anchors[1].id
 const length=distance(pose.actual,pose.source)
 const check=available?button('clearance','Oberflächenabstand prüfen','ruler'):''
 const separation=clearance?line('Oberflächenabstand',value(clearance.distance,'mm',d)):''
 const precision=pose.u&&pair?coordinates('U',pose.u,3)+coordinates('V',pose.v,3):''
 const details=coordinates('Von',pose.source,d)+coordinates('Nach',pose.actual,d)+precision
 return (check?'<div class="pr-preview-actions">'+check+'</div>':'')+fitCard(plan.fit,d)+'<div class="pr-card">'+
  head(turn?'Gesamtdrehung':'Verschiebung des Bezugs',turn?value(pose.angle,'°',d):value(length,'mm',d))+
  vector(delta,d)+(turn?'':line('Gesamtdrehung',value(pose.angle,'°',d)))+
  (gap!=null&&pair?line(state.op==='axis'?'Axialer Versatz':'Spalt zur Ebene',value(gap,'mm',d)):'')+
  (pose.lift?line('Korrektur zum Bett',value(pose.lift,'mm',d)):'')+
  line('Unterkante · Oberkante',digits(box.minZ,d)+' · '+value(box.maxZ,'mm',d))+separation+
  '</div>'+blocks.map(t=>message(t,'error','triangle-alert')).join('')+warnings.map(t=>message(t,'warn','triangle-alert')).join('')+
  (clearance?.contact?message('A und B berühren oder schneiden sich. Die Eindringtiefe ist unbekannt.','warn','triangle-alert'):'')+
  (pose.lift&&pair?message('Das Absetzen verändert den Bezug zu B. Die Werte zeigen die Endlage.','warn'):'')+
  (moving.length>1?message('Die gesamte Gruppe aus '+moving.length+' Elementen wird gemeinsam bewegt.'):'')+
  '<details class="pr-coords"><summary>Bezug und Richtung</summary>'+details+'</details>'
}
