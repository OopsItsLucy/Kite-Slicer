// A Kite CAD document contains only typed dimensions, 2D vertices and an
// ordered feature list. No expressions, external files or executable macros.
const mm=(label,value,min=.05,max=2000,step=.1)=>({label,value,min,max,step,unit:'mm'})
const degree=(label,value,min=-360,max=360)=>({label,value,min,max,step:1,unit:'°'})
const count=(label,value,min=1,max=64)=>({label,value,min,max,step:1,unit:'',integer:true})
const choice=(label,value,options)=>({label,value,options})
const toggle=(label,value)=>({label,value,check:true})
const when=(field,condition)=>({...field,when:condition})
const h=(value=6)=>mm('Höhe',value)
const rect=(w=30,d=20,r=2)=>({width:mm('Breite',w),depth:mm('Tiefe',d),radius:mm('Eckenradius',r,0)})
const edge=()=>({edge:choice('Kanten','none',{none:'Gerade',chamfer:'Fase',fillet:'Rundung'}),bevel:when(mm('Kantenmaß',.8,.05,100),p=>p.edge!=='none')})
const shaft=(bore=6)=>({
 bore:mm('Bohrung Ø',bore,0),shaft:when(choice('Welle','round',{round:'Rund',flat:'D-Welle',key:'Passfedernut',hex:'Sechskant · Schlüsselweite'}),v=>v.bore>0),
 flat:when(mm('Abflachung',.5),v=>v.bore&&v.shaft==='flat'),keyWidth:when(mm('Nutbreite',2),v=>v.bore&&v.shaft==='key'),
 keyDepth:when(mm('Nuttiefe',1),v=>v.bore&&v.shaft==='key')
})
const toothing={module:mm('Modul',1.5,.25,12,.05),pressure:degree('Eingriffswinkel',20,14,30),backlash:mm('Zahnspiel im Paar',.18,0,6,.01)}
const cog={
 teeth:count('Zähne',24,8,240),...toothing,height:mm('Zahnbreite',8),...shaft(6),
 hubHeight:mm('Nabenhöhe',0,0),hub:when(mm('Nabe Ø',14),v=>v.hubHeight>0),
 windows:count('Leichtbaubohrungen',0,0,32),windowSize:when(mm('Loch Ø',4),v=>v.windows>0)
}
const plate={...rect(82,52,4),height:h(5),...edge()}
const holeDiameter=(value=3.4)=>mm('Loch Ø',value)
export const bases={
 blank:{label:'Leere Skizze',fields:{}},
 plate:{label:'Grundplatte',fields:plate},
 gear:{label:'Stirnrad',fields:cog},
 pair:{label:'Zahnradpaar',parts:['Antrieb','Abtrieb'],fields:{
  teeth:count('Zähne · Antrieb',20,8,240),mate:count('Zähne · Abtrieb',40,8,240),...toothing,height:mm('Zahnbreite',8),
  bore:mm('Bohrung A Ø',5,0),bore2:mm('Bohrung B Ø',8,0),hubHeight:cog.hubHeight,hub:cog.hub,windows:cog.windows,windowSize:cog.windowSize
 }},
 rack:{label:'Zahnstange',fields:{teeth:count('Zähne',20,8,240),...toothing,base:mm('Rückenstärke',5),height:mm('Zahnbreite',8)}},
 case:{label:'Gehäuse mit Deckel',parts:['Gehäuse','Deckel'],fields:{
  ...rect(80,54,5),height:h(28),wall:mm('Wandstärke',2),floor:mm('Bodenstärke',2),cap:mm('Deckelstärke',2.4),
  lip:mm('Stecktiefe',3),gap:mm('Spiel je Seite',.25,0,5,.05),posts:toggle('Schraubdome',true),
  post:when(mm('Dom Ø',8),v=>v.posts),drill:when(mm('Kernloch Ø',2.6),v=>v.posts),pass:when(mm('Deckelbohrung Ø',3.4),v=>v.posts),
  head:when(mm('Kopf Ø',6.4,0),v=>v.posts),seat:when(mm('Kopfsenkung',1,0),v=>v.posts&&v.head>0)
 }},
 bracket:{label:'Montagewinkel',fields:{width:mm('Breite',50),depth:mm('Fußlänge',36),height:h(42),wall:mm('Stärke',4),
  hole:holeDiameter(4.5),pitch:mm('Lochabstand',32),bottom:mm('Lochabstand zur Vorderkante',14),top:mm('Lochabstand zur Oberkante',15),rib:mm('Versteifung',3,0)}},
 sleeve:{label:'Abstandshalter',fields:{diameter:mm('Außen Ø',12),height:h(16),...shaft(4.4),...edge()}},
 pipe:{label:'Rohradapter',fields:{diameter:mm('Außen Ø unten',40),top:mm('Außen Ø oben',30),wall:mm('Wandstärke',2),lower:mm('Stutzen unten',14),upper:mm('Stutzen oben',14),taper:mm('Übergangshöhe',18)}},
 flange:{label:'Flansch',fields:{diameter:mm('Flansch Ø',60),height:mm('Flanschdicke',5),hub:mm('Stutzen Ø',28),hubHeight:mm('Stutzenhöhe',15),bore:mm('Durchlass Ø',24),
  holes:count('Lochzahl',4,2,48),pitch:mm('Lochkreis Ø',46),hole:holeDiameter(4.5)}},
 knob:{label:'Drehknopf',fields:{diameter:mm('Außen Ø',36),height:h(18),grips:count('Griffmulden',8,4,36),dent:mm('Muldentiefe',2),
  ...shaft(6.2),floor:mm('Geschlossene Oberseite',2,0)}},
 thread:{label:'Schraube mit Mutter',parts:['Schraube','Mutter'],fields:{diameter:mm('Nennmaß Ø',12,3,100),pitch:mm('Steigung',2,.4,10,.05),
  length:mm('Gewindelänge',26,2,300),key:mm('Schlüsselweite',19),height:mm('Kopfhöhe',7),nut:mm('Mutterhöhe',10),
  gap:mm('Radiales Spiel',.25,.02,3,.01),left:toggle('Linksgewinde',false)}}
}
export const planeNames={top:'Oben · XY',front:'Vorne · XZ',right:'Rechts · YZ',bottom:'Unten · XY',back:'Hinten · XZ',left:'Links · YZ'}
export const operationNames={add:'Aufbauen',cut:'Ausschneiden',common:'Schnittmenge'}
const twoD={
 rect:{label:'Rechteck',fields:{...rect(),...edge()}},
 circle:{label:'Kreis',fields:{diameter:mm('Durchmesser',16),...edge()}},
 polygon:{label:'Vieleck',fields:{sides:count('Seiten',6,3,96),diameter:mm('Umkreis Ø',18)}},
 slot:{label:'Langloch',fields:{width:mm('Gesamtlänge',22),depth:mm('Breite',5)}},
 sketch:{label:'Freie Kontur',fields:{}},
 text:{label:'Schriftzug',fields:{text:{label:'Text',value:'KITE',string:true},size:mm('Schrifthöhe',7,.5,200),
  font:choice('Schrift','inter_semibold',{inter_regular:'Inter Regular',inter_semibold:'Inter Semibold',inter_extrabold:'Inter ExtraBold',inter_italic:'Inter Italic'})}},
 hole:{label:'Bohrung',fields:{diameter:holeDiameter(),style:choice('Senkung','plain',{plain:'Ohne',cylinder:'Zylindersenkung',cone:'Kegelsenkung 90°',nut:'Sechskant für Mutter'}),
  head:when(mm('Kopf Ø oder Schlüsselweite',6.4),v=>v.style!=='plain'),seat:when(mm('Senktiefe',2.5),v=>['cylinder','nut'].includes(v.style))}}
}
export const features={
 ...twoD,cone:{label:'Kegelstumpf',fields:{diameter:mm('Unten Ø',20),tip:mm('Oben Ø',10,0)}},
 ball:{label:'Kugel',fields:{diameter:mm('Durchmesser',16)}},
 turn:{label:'Drehprofil',fields:{sweep:degree('Drehwinkel',360,1,360)}}
}

export function featureFields(kind){
 if(!Object.hasOwn(features,kind))throw Error('Unbekannter Konstruktionsschritt.')
 const basic=!['ball','turn'].includes(kind),hole=kind==='hole',is3d=!Object.hasOwn(twoD,kind)
 return {
  op:choice('Aktion',hole||kind==='slot'?'cut':'add',hole?{cut:'Ausschneiden'}:operationNames),
  plane:choice('Zeichenebene','top',planeNames),
  anchor:when(choice('Bezug','face',{face:'Außenfläche',zero:'Nullpunkt',middle:'Mittelebene'}),v=>!v.through||v.op!=='cut'),
  x:mm('Position X',0,-4000,4000),y:mm('Position Y',0,-4000,4000),offset:when(mm('Versatz zur Ebene',0,-4000,4000),v=>!v.through||v.op!=='cut'),
  angle:degree('Drehung',0),...features[kind].fields,
  ...(basic?{
   ...(!is3d?{through:when(toggle('Durch alles',kind==='slot'||hole),v=>v.op==='cut')}:{}),
   height:when(mm('Extrusion',kind==='text'?1:kind==='sketch'?5:8),v=>!v.through||v.op!=='cut')
  }:{}),
  pattern:choice('Muster','none',{none:'Einzeln',grid:'Raster',ring:'Kreis',mirrorX:'An X = 0 spiegeln',mirrorY:'An Y = 0 spiegeln'}),
  nx:when(count('Spalten',2,1,32),v=>v.pattern==='grid'),ny:when(count('Zeilen',2,1,32),v=>v.pattern==='grid'),
  dx:when(mm('Abstand X',24),v=>v.pattern==='grid'&&v.nx>1),dy:when(mm('Abstand Y',20),v=>v.pattern==='grid'&&v.ny>1),
  n:when(count('Anzahl',6,2,96),v=>v.pattern==='ring'),pitch:when(mm('Lochkreis Ø',32),v=>v.pattern==='ring'),
  start:when(degree('Startwinkel',0),v=>v.pattern==='ring'),rotate:when(toggle('Mitdrehen',true),v=>v.pattern==='ring')
 }
}
export function dimensionValues(fields,source={}){
 const out={}
 for(const [key,f] of Object.entries(fields)){
  let val=Object.hasOwn(source,key)?source[key]:f.value
  if(f.string){
   if(typeof val!=='string'||val.length>60||!val.trim()||/[\x00-\x1f]/.test(val))throw Error('Bitte einen kurzen Schriftzug eingeben.')
  }else if(f.check){
   if(typeof val!=='boolean')throw Error('Schalter im Entwurf prüfen.')
  }else if(f.options){
   if(typeof val!=='string'||!Object.hasOwn(f.options,val))throw Error('Ungültige Auswahl im Entwurf.')
  }else if(!Number.isFinite(val)||val<f.min||val>f.max||(f.integer&&!Number.isInteger(val))){
   throw Error('Maß außerhalb des Bereichs · '+f.label+' · '+f.min+' – '+f.max+' '+f.unit)
  }
  out[key]=val
 }
 return out
}
export function newCad(kind='blank',values={}){
 if(!Object.hasOwn(bases,kind))throw Error('Unbekannte CAD-Vorlage.')
 return {version:1,kind,values:dimensionValues(bases[kind].fields,values),steps:[]}
}
export function newStep(kind,part=0,source={},points){
 const step={kind,part,values:dimensionValues(featureFields(kind),source)}
 if(['sketch','turn'].includes(kind)){
  const poly=points??(kind==='turn'?[[0,0],[14,0],[14,3],[8,3],[7,15],[0,15]]:[[-16,-10],[16,-10],[16,2],[5,11],[-16,11]])
  if(!Array.isArray(poly)||poly.length<3||poly.length>256||poly.some(p=>!Array.isArray(p)||p.length!==2||p.some(x=>!Number.isFinite(x)||Math.abs(x)>4000)))throw Error('Eine Skizze braucht 3 bis 256 Punkte.')
  step.points=poly.map(p=>[...p])
 }
 return step
}
export function copies(v){
 // Also called with an in-progress numeric input, before the next worker build.
 if(v.pattern==='grid'&&(!Number.isInteger(v.nx)||!Number.isInteger(v.ny)||v.nx>32||v.ny>32)||
   v.pattern==='ring'&&(!Number.isInteger(v.n)||v.n>96))return []
 const out=[]
 if(v.pattern==='ring'){
  for(let i=0;i<v.n;i++){
   const angle=v.start+360*i/v.n,t=angle*Math.PI/180
   out.push({x:v.x+v.pitch/2*Math.cos(t),y:v.y+v.pitch/2*Math.sin(t),a:v.angle+(v.rotate?angle:0)})
  }
 }else if(v.pattern==='grid'){
  for(let i=0;i<v.nx;i++)for(let j=0;j<v.ny;j++)
   out.push({x:v.x+(i-(v.nx-1)/2)*v.dx,y:v.y+(j-(v.ny-1)/2)*v.dy,a:v.angle})
 }else{
  out.push({x:v.x,y:v.y,a:v.angle})
  if(v.pattern==='mirrorX')out.push({x:-v.x,y:v.y,a:-v.angle,flip:0})
  if(v.pattern==='mirrorY')out.push({x:v.x,y:-v.y,a:-v.angle,flip:1})
 }
 return out
}
export function cadDocument(input){
 if(!input||input.version!==1||typeof input.kind!=='string'||!Array.isArray(input.steps)||input.steps.length>100)throw Error('Kite-CAD-Entwurf prüfen. Maximal 100 Schritte.')
 const doc=newCad(input.kind,input.values)
 const parts=bases[doc.kind].parts?.length||1
 let budget=0,units=0
 for(const raw of input.steps){
  if(typeof raw?.kind!=='string'||!Number.isInteger(raw.part)||raw.part<0||raw.part>=parts)throw Error('Unbekanntes Bauteil im Entwurf.')
  const step=newStep(raw.kind,raw.part,raw.values,raw.points)
  if(raw.hidden===true)step.hidden=true
  if(typeof raw.label==='string'&&raw.label.trim())step.label=raw.label.replace(/[\x00-\x1f]/g,' ').slice(0,60)
  const n=copies(step.values).length
  if(n>128)throw Error('Ein Muster darf maximal 128 Elemente enthalten.')
  units+=n
  budget+=n*({turn:step.points?.length*128,text:step.values.text?.length*100,ball:420,sketch:step.points?.length}[step.kind]||60)
  doc.steps.push(step)
 }
 if(units>512||budget>100000)throw Error('Entwurf zu aufwendig. Weniger Wiederholungen verwenden.')
 return doc
}
export function cadRecipe(input){
 try{
  const doc=cadDocument(input.doc),part=input.part
  if(!Number.isInteger(part)||part<0||part>=(bases[doc.kind].parts?.length||1))return null
  return {v:1,name:'cad',part,doc}
 }catch{return null}
}
export function cadFile(doc){
 return JSON.stringify({format:'Kite CAD',unit:'mm',design:cadDocument(doc)},null,2)
}
export function readCadFile(text){
 if(typeof text!=='string'||text.length>2e6)throw Error('CAD-Datei zu groß.')
 let obj
 try{obj=JSON.parse(text.replace(/^\uFEFF/,''))}catch{}
 if(obj?.format!=='Kite CAD'||obj.unit!=='mm')throw Error('Bitte eine Kite-CAD-Datei auswählen.')
 return cadDocument(obj.design)
}
