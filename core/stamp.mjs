// Make a closed solid or a pair of exactly complementary solids. Inlays
// share the intersection boundary with the body in the source coordinate frame.
import {backend,create,asPoints} from './solid.mjs'
import {textArtwork,qrArtwork,readFont,planarBounds,sizedArtwork,cleanLoop} from './artwork.mjs'
import {localFrame,aroundZ,warpSurface,basis} from './surface.mjs'
import {extent} from './inspect.mjs'
const rad=Math.PI/180
const ensure=(value,message)=>{if(!value)throw Error(message)}
const positive=x=>Number.isFinite(x)&&x>0
const within=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b
function oval(x,y,r,n=48){
 return Array.from({length:n},(_,i)=>[x+r*Math.cos(i*Math.PI*2/n),y+r*Math.sin(i*Math.PI*2/n)]).reverse()
}
function plate(m,keep,p,art,depth,raised){
 const {w,h,t,r,holes,dia}=p
 ensure(within(w,8,640)&&within(h,8,640)&&within(t,.6,80),'Abmessungen der Grundplatte prüfen.')
 ensure(within(r,0,Math.min(w,h)/2),'Eckradius ist größer als die halbe Plattenseite.')
 ensure(raised||depth<=t-.35,'Die Grundplatte muss unter dem Motiv mindestens 0,35 mm Material behalten.')
 const shell=[]
 for(let j=0;j<4;j++){
  const ox=(j===0||j===3?1:-1)*(w/2-r),oy=(j<2?1:-1)*(h/2-r)
  for(let i=0;i<=(r>0?16:0);i++){
   const a=j*Math.PI/2+i*Math.PI/32
   shell.push([ox+r*Math.cos(a),oy+r*Math.sin(a)])
  }
 }
 const contours=[cleanLoop(shell)]
 let shift=0
 const edge=Math.max(.65,Math.min(3,Math.min(w,h)*.07))
 if(holes&&holes!=='none'){
  ensure(within(dia,1,25)&&dia+2*edge<=h,'Bohrung und Plattenhöhe passen nicht zusammen.')
  const inset=Math.max(dia/2+edge,r-Math.sqrt(Math.max(0,(r-dia/2-edge)**2-(h/2-r)**2)))
  const dx=w/2-inset
  ensure(dx>dia/2+edge,'Grundplatte ist zu schmal für die Bohrung.')
  contours.push(oval(-dx,0,dia/2))
  if(holes==='pair')contours.push(oval(dx,0,dia/2))
  else shift=(inset+dia/2)/2
 }
 const shape=keep(new m.CrossSection(contours))
 ensure(!shape.isEmpty(),'Grundplatte ist leer.')
 const body=keep(shape.extrude(t))
 return {body,frame:basis([shift,0,t],[0,0,1]),outline:shape}
}
export async function designArt(design){
 if(design.kind==='qr')return qrArtwork(design.message,design.level)
 if(design.kind==='svg')return {kind:'svg',loops:design.loops,box:planarBounds(design.loops)}
 const font=design.custom?await readFont(design.custom):design.font
 if(!font)throw Error('Schrift nicht geladen.')
 return textArtwork(font,design.message,design)
}
export async function markSolid({source,art,place,opts,base}){
 const m=await backend(),all=[]
 const keep=object=>{all.push(object);return object}
 try{
  const {mode='raise',shape='flat',width=30,stretch=1,mirror=false,dx=0,dy=0,angle=0,depth=.6,weight=0,separate=false,accuracy=.75,nozzle=.4,skin=.2}=opts
  const raised=mode==='raise'
  ensure(['raise','inlay','engrave'].includes(mode)&&['flat','skin','cylinder'].includes(shape),'Verfahren prüfen.')
  ensure(within(dx,-900,900)&&within(dy,-900,900)&&within(angle,-360,360)&&within(weight,-6,6)&&within(depth,.08,40),'Maße oder Lage des Motivs prüfen.')
  const sized=sizedArtwork(art,width,stretch,mirror)
  const c=Math.cos(angle*rad),s=Math.sin(angle*rad)
  const transform=([x,y])=>[x*c-y*s+dx,x*s+y*c+dy]
  const xy=sized.loops.map(loop=>loop.map(transform))
  let mask=keep(new m.CrossSection(xy))
  if(weight&&art.kind!=='qr')mask=keep(mask.offset(weight,'Round',2,16))
  mask=keep(mask.simplify(.0008))
  ensure(!mask.isEmpty()&&mask.area()>.003,'Das Motiv ist leer. Strichstärke und Breite prüfen.')
  const box=planarBounds(mask.toPolygons())
  const warnings=[]
  let frame,body,points
  if(base){
   const made=plate(m,keep,base,sized,depth,raised)
   body=made.body;frame=made.frame
   const footprint=keep(mask.translate([frame.origin[0],frame.origin[1]]))
   const beyond=keep(footprint.subtract(made.outline))
   ensure(beyond.area()<1e-5,'Das Motiv liegt über einer Bohrung oder außerhalb der Platte.')
   if(sized.pitch){
    const q=sized.quiet||{x:0,y:0,size:width}
    const x=q.size/2
    const safe=keep(new m.CrossSection([[[-x,-x],[x,-x],[x,x],[-x,x]].map(([u,v])=>transform([u+q.x,v+q.y]))]))
    const margin=keep(safe.translate([frame.origin[0],frame.origin[1]]))
    ensure(keep(margin.subtract(made.outline)).area()<1e-5,'Freien Rand von vier QR-Modulen einhalten. Code verkleinern.')
   }
  }else{
   ensure(source?.length>=36&&source.length%9===0&&source.length<=18000000,'Ein geschlossenes Bauteil auswählen.')
   body=keep(create(m,source))
   points=asPoints(body)
   frame=localFrame(points,place.face,place.hit)
   if(shape==='cylinder')frame=aroundZ(points,frame,opts.radius||0)
  }
  const area=mask.area(),line=within(nozzle,.1,3)?nozzle:.4
  if(sized.pitch&&sized.pitch<line*1.65)warnings.push('QR-Module sind schmal. Vergrößere den Code für mindestens zwei Bahnen je Modul.')
  if(!sized.pitch){
   const stroke=keep(mask.offset(-line*.42,'Round',2,12))
   const rest=keep(stroke.offset(line*.42,'Round',2,12)).area()
   if(rest<area*.96)warnings.push('Feine Linien könnten beim Slicen verschwinden. Motiv vergrößern oder Strichstärke erhöhen.')
  }
  if(depth<skin*1.6)warnings.push('Die Tiefe entspricht weniger als zwei Schichten. In der Vorschau prüfen.')
  if(art.kind==='qr'&&shape!=='flat')warnings.push('Starke Krümmung kann das Lesen eines QR-Codes erschweren.')
  if(art.kind==='qr'&&mirror)warnings.push('Ein gespiegelter QR-Code ist von vorn schwer lesbar.')
  const insert=raised?Math.min(.38,Math.max(.18,depth*.3)):depth
  const excess=raised?depth:Math.max(.35,Math.min(1,depth*.44))
  const solid=keep(mask.extrude(insert+excess))
  const tool=keep(solid.translate([0,0,-insert]))
  const {result:stamp,low,high}=warpSurface(keep,tool,points,frame,box,base?'flat':shape,accuracy)
  const touch=keep(body.intersect(stamp))
  const shared=touch.volume()
  const ideal=area*insert*(frame.radius?1-insert/(2*frame.radius):1)
  ensure(positive(ideal)&&shared>.0001,'Kein Kontakt. Fläche, Versatz und Tiefe prüfen.')
  const ratio=shared/ideal
  ensure(ratio>.9&&ratio<1.16,'Das Motiv liegt nur teilweise auf oder durchdringt die Wand. Breite und Tiefe verringern oder Oberfläche anpassen.')
  if(ratio<.975||ratio>1.045)warnings.push('Die Auflage ist ungleichmäßig. Verbindungsstellen und Wandstärke in der Vorschau überprüfen.')
  // Each island (including dots on letters) needs a bond. This also catches
  // a complete loose glyph that would be hidden by an area-weighted average.
  if(raised&&!base){
   const islands=stamp.decompose().map(keep)
   if(islands.length>750)throw Error('Zu viele getrennte Konturen. Motiv aufteilen.')
   if(islands.length>1){
    const bonds=touch.decompose().map(keep)
    ensure(bonds.length>=islands.length,'Mindestens ein Teil des Motivs hat keinen Kontakt mit der Oberfläche.')
    if(islands.length<110)for(const component of islands)ensure(keep(component.intersect(body)).volume()>Math.max(1e-7,component.volume()*.02*insert/(insert+excess)),'Ein einzelner Teil des Motivs schwebt. Position anpassen.')
   }
  }
  const bodyVolume=body.volume(),carved=keep(body.subtract(stamp))
  let main=carved,mark=null
  if(raised){
   if(separate)mark=stamp
   else main=keep(body.add(stamp))
  }else if(mode==='inlay')mark=touch
  ensure(main.volume()>1e-6&&(!mark||mark.volume()>1e-6),'Leeres Ergebnis. Abmessungen prüfen.')
  const solids=mark?[main,mark]:[main]
  let output=solids.map(asPoints)
  ensure(output.every(p=>p?.length&&p.length<=18000000&&p.every(Number.isFinite)),'Ergebnis ist zu komplex oder unvollständig.')
  const expected=bodyVolume+(raised?stamp.volume()-shared:mode==='inlay'?0:-shared)
  ensure(Math.abs(solids.reduce((sum,o)=>sum+o.volume(),0)-expected)<Math.max(.003,bodyVolume*.0002),'Das Ergebnis passt nicht zum Ausgangsvolumen.')
  return {parts:output,frame,warnings,detail:{width:sized.width,height:sized.height,pitch:sized.pitch,box,relief:high-low,ratio,bodyVolume,shared,area,volume:expected,partBounds:output.map(extent)}}
 }finally{
  for(const item of new Set(all))try{item.delete()}catch{}
 }
}
