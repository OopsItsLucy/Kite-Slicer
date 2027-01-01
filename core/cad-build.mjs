// All WASM objects from a build are owned by one temporary scope. No
// references to them escape into the saved design or cross the worker boundary.
import {backend,asPoints} from './solid.mjs'
import {cadDocument,copies,bases} from './cad-design.mjs'
import {frames,planeBox,rounded,regular,segmentCount,outline} from './cad-paths.mjs'
import {wheelOutline,wheel,wheelPair,rackOutline} from './cad-gears.mjs'
import {extent} from './inspect.mjs'
import {textArtwork,sizedArtwork} from './artwork.mjs'
const {PI,min,max,cos,sin,abs}=Math
const TAU=2*PI,eps=.03
const valid=(ok,why)=>{if(!ok)throw Error(why)}
const range=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
function scope(m){
 const cache=new Set()
 const keep=value=>{cache.add(value);return value}
 const destroy=()=>{for(const item of cache)item.delete();cache.clear()}
 const section=path=>keep(new m.CrossSection(path))
 const move=(obj,x,y,z)=>x||y||z?keep(obj.translate([x,y,z])):obj
 const rotate=(obj,x,y,z)=>x||y||z?keep(obj.rotate([x,y,z])):obj
 const extrude=(path,h,z=0)=>move(keep(section(path).extrude(h)),0,0,z)
 const box=(x,y,z,w,d,h,r=0)=>move(extrude(rounded(w,d,r),h),x,y,z)
 const cone=(z,r,top,h)=>move(keep(m.Manifold.cylinder(h,r,top,segmentCount(max(r,top)))),0,0,z)
 const cyl=(x,y,z,d,h)=>move(cone(z,d/2,d/2,h),x,y,0)
 const union=items=>items.length===1?items[0]:keep(m.Manifold.union(items))
 const cut=(a,...items)=>items.length?keep(a.subtract(union(items))):a
 const intersect=(a,b)=>keep(a.intersect(b))
 function pad(kind,v,h){
  const step={kind,values:v}
  if(!v.edge||v.edge==='none')return extrude(outline(step),h)
  const r=v.bevel
  valid(2*r<min(h,kind==='rect'?min(v.width,v.depth):v.diameter),'Kantenmaß kleiner als die halbe Bauteilstärke wählen.')
  const pts=[],n=v.edge==='fillet'?8:1
  for(let i=0;i<=n;i++){
   const angle=i/n*PI/2
   const inset=r*(1-cos(angle)),z=r*(1-sin(angle))
   for(const [x,y] of outline(step,inset))pts.push([x,y,z],[x,y,h-z])
  }
  return keep(m.Manifold.hull(pts))
 }
 function bore(body,v,r,h){
  if(v.bore===0)return body
  const d=v.bore,kind=v.shaft
  const outer=kind==='hex'?d/Math.sqrt(3):kind==='key'?Math.hypot(d/2+v.keyDepth,v.keyWidth/2):d/2
  valid(outer<r-.15,'Bohrung zu groß. Mehr Material um die Welle lassen.')
  let hole=cyl(0,0,-eps,d,h+2*eps)
  if(kind==='hex')hole=extrude(regular(outer,6),h+2*eps,-eps)
  if(kind==='flat'){
   valid(v.flat<d,'Abflachung kleiner als die Bohrung wählen.')
   hole=cut(hole,box(d-v.flat,0,-1,d,d+1,h+2))
  }
  if(kind==='key'){
   valid(v.keyWidth<d,'Nutbreite kleiner als die Bohrung wählen.')
   const w=d/2+v.keyDepth
   hole=union([hole,box(w/2,0,-eps,w,v.keyWidth,h+2*eps)])
  }
  return cut(body,hole)
 }
 function cog(v,g,phase,notes){
  const {height:h,hubHeight:hh,windows:n,windowSize:d}=v
  let body=extrude(wheelOutline(g,phase),h)
  if(g.undercut)notes.add('Wenige Zähne. Unterschnitt und Eingriff vor dem Einsatz prüfen.')
  if(g.tipWidth<.4)notes.add('Zahnspitzen unter 0,4 mm. In der Vorschau die Linienbreite prüfen.')
  if(hh){
   valid(v.hub<g.f*2&&v.hub>v.bore+.5,'Nabe muss zwischen Bohrung und Zahnfuß passen.')
   body=union([body,cyl(0,0,h-eps,v.hub,hh+eps)])
  }
  if(n){
   const inner=max(hh?v.hub/2:0,v.bore/2+(v.shaft==='key'?v.keyDepth:0))
   const circle=(inner+g.f)/2
   valid(d+.6<g.f-inner&&(n===1||d+.6<2*circle*sin(PI/n)),'Leichtbaubohrungen verkleinern oder Anzahl verringern.')
   body=cut(body,...range(n,i=>cyl(circle*cos(i*TAU/n),circle*sin(i*TAU/n),-eps,d,h+2*eps)))
  }
  return bore(body,v,hh?v.hub/2:g.f,h+hh)
 }
 function enclosure(v){
  const {width:w,depth:d,radius:r,height:h,wall:t,floor:b,cap,lip,gap:g,posts,post:p,drill,pass,seat,head}=v
  const inside=min(w,d)/2-t-g
  valid(h>b+lip&&inside>t+.1,'Mehr Platz für Innenraum und Deckelrand vorsehen.')
  const shell=(z,off,height)=>box(0,0,z,w-2*off,d-2*off,height,max(0,r-off))
  let body=cut(shell(0,0,h),shell(b,t,h-b+eps))
  const rim=cut(shell(cap-eps,t+g,lip+eps),shell(cap-2*eps,2*t+g,lip+3*eps))
  let lid=union([shell(0,0,cap),rim])
  if(posts){
   const face=max(t+p/2-.35,r*.45+p/2)
   valid(face*2+p+g*2<min(w,d)&&drill+.8<p&&pass<p&&pass>=drill&&(!head||head>pass&&seat<cap&&head<2*face),'Durchmesser, Abstand der Schraubdome und Kopfsenkung prüfen.')
   const bosses=[],drills=[],openings=[],pockets=[]
   for(const i of [-1,1])for(const j of [-1,1]){
    const x=(w/2-face)*i,y=(d/2-face)*j
    bosses.push(cyl(x,y,b-eps,p,h-b+eps))
    drills.push(cyl(x,y,b,drill,h-b+eps))
    pockets.push(cyl(x,y,cap,p+g*2,lip+eps))
    openings.push(cyl(x,y,-eps,pass,cap+lip+2*eps))
    if(head&&seat)openings.push(cyl(x,y,-eps,head,seat+eps))
   }
   body=cut(union([body,...bosses]),...drills)
   lid=cut(lid,...pockets,...openings)
  }
  return [body,lid]
 }
 function bracket(v){
  const {width:w,depth:d,height:h,wall:t,rib:r,hole,top,bottom,pitch}=v
  valid(pitch+hole+2*r<w&&pitch>hole&&min(top,bottom,d-t-bottom,h-t-top)>hole/2,'Lochabstände und Wandstärke am Winkel prüfen.')
  const parts=[box(0,0,0,w,d,t),box(0,d/2-t/2,0,w,t,h)],holes=[]
  if(r){
   const rib=rotate(extrude([[-d/2,t-eps],[d/2-t+eps,t-eps],[d/2-t+eps,h]],r),90,0,90)
   parts.push(move(rib,-w/2,0,0),move(rib,w/2-r,0,0))
  }
  for(const x of [-pitch/2,pitch/2]){
   holes.push(cyl(x,bottom-d/2,-eps,hole,t+2*eps))
   holes.push(move(rotate(cyl(0,0,0,hole,t+2*eps),90,0,0),x,d/2+eps,h-top))
  }
  return [cut(union(parts),...holes)]
 }
 function pipe(v){
  const {lower,upper,taper,wall,diameter,top}=v
  const a=diameter/2,b=top/2,z=lower+taper,h=z+upper
  valid(min(a,b)>wall,'Rohrdurchmesser zu klein für diese Wandstärke.')
  return [keep(section([[a,0],[a,lower],[b,z],[b,h],[b-wall,h],[b-wall,z],[a-wall,lower],[a-wall,0]]).revolve(segmentCount(max(a,b))))]
 }
 function flange(v){
  const {diameter:d,hub,hubHeight:hh,height:h,bore:b,holes:n,pitch:p,hole}=v
  valid(b<hub&&hub+hole<p&&p+hole<d&&hole<p*sin(PI/n),'Bohrungen, Flansch und Stutzen brauchen mehr Abstand.')
  const body=union([cyl(0,0,0,d,h),cyl(0,0,h-eps,hub,hh+eps)])
  return [cut(body,cyl(0,0,-eps,b,h+hh+2*eps),...range(n,i=>cyl(p/2*cos(i*TAU/n),p/2*sin(i*TAU/n),-eps,hole,h+2*eps)))]
 }
 function knob(v){
  const {diameter:d,grips:n,dent:e,height:h,floor:b}=v
  const r=d/2,k=.47*d*sin(PI/n),c=r+k-e
  valid(e<k&&h>b,'Griffmulden oder Deckstärke verringern.')
  let body=cut(cyl(0,0,0,d,h),...range(n,i=>cyl(c*cos(i*TAU/n),c*sin(i*TAU/n),-eps,2*k,h+2*eps)))
  if(!b)return [bore(body,v,r-e,h)]
  // Extend the blind cutter below the base, never into the top skin.
  return [bore(body,v,r-e,h-b-eps)]
 }
 function thread(v,notes){
  const {diameter:d,pitch:p,length,height:h,key,nut,gap:g,left}=v
  const r=d/2,depth=p*Math.sqrt(3)*5/16
  valid(r>depth+.6&&key>d+2*g+.6&&nut>p&&length>p&&g<depth,'Steigung, Spiel, Gewindelänge und Schlüsselweite prüfen.')
  valid(max(length,nut)/p<=55,'Maximal 55 Gewindegänge. Steigung oder Länge anpassen.')
  notes.add('Druckgewinde mit vereinfachtem Profil. Passung zuerst an einem kurzen Probestück testen.')
  // One period around the cylinder. Rotating that profile by 360° per
  // pitch produces a single-start printable thread with truncated flanks.
  function helix(len,extra,z0=0){
   const loop=range(64,i=>{
    const f=abs(i/64-.5)
    const radius=r+extra-depth*min(1,max(0,(f-1/16)*16/5))
    const a=TAU*(i/64+(left?-1:1)*z0/p)
    return [radius*cos(a),radius*sin(a)]
   })
   const turns=len/p
   return keep(section(loop).extrude(len,Math.ceil(turns*40)-1,(left?-360:360)*turns))
  }
  const hex=regular(key/Math.sqrt(3),6)
  const bolt=union([extrude(hex,h),move(helix(length+eps,0,-eps),0,0,h-eps)])
  const nutBody=cut(extrude(hex,nut),move(helix(nut+eps*2,g,-eps),0,0,-eps))
  return [bolt,nutBody]
 }
 function base(doc,notes){
  const {kind,values:v}=doc
  switch(kind){
   case 'blank':return [null]
   case 'plate':return [pad('rect',v,v.height)]
   case 'case':return enclosure(v)
   case 'gear':return [cog(v,wheel(v,v.teeth),0,notes)]
   case 'pair':{
    const pair=wheelPair(v)
    return [cog(v,pair.first,0,notes),cog({...v,bore:v.bore2},pair.second,pair.phase,notes)]
   }
   case 'rack':return [extrude(rackOutline(v),v.height)]
   case 'sleeve':return [bore(pad('circle',v,v.height),v,v.diameter/2-(v.edge==='none'?0:v.bevel),v.height)]
   case 'bracket':return bracket(v)
   case 'pipe':return pipe(v)
   case 'flange':return flange(v)
   case 'knob':return knob(v)
   case 'thread':return thread(v,notes)
  }
  throw Error('Unbekannte CAD-Vorlage.')
 }
 function tool(step,height,font){
  const {kind,values:v}=step
  if(kind==='turn'){
   valid(step.points.every(([x])=>x>=0),'Drehprofil rechts der Achse zeichnen.')
   const radius=max(...step.points.map(p=>p[0]))
   return keep(section(outline(step)).revolve(segmentCount(radius),v.sweep))
  }
  if(kind==='ball')return move(keep(m.Manifold.sphere(v.diameter/2,segmentCount(v.diameter/2))),0,0,v.diameter/2)
  if(kind==='text'){
   const art=textArtwork(font,v.text)
   const {loops}=sizedArtwork(art,v.size*art.box.w/art.box.h)
   return keep(keep(m.CrossSection.nonZero(loops)).extrude(height))
  }
  if(kind==='cone')return cone(0,v.diameter/2,v.tip/2,height)
  if(kind==='hole'){
   const through=cyl(0,0,0,v.diameter,height)
   if(v.style==='plain')return through
   const seat=v.style==='cone'?(v.head-v.diameter)/2:v.seat
   valid(v.head>v.diameter&&seat<height,'Kopf muss größer als der Schaft und die Senkung kürzer als die Bohrung sein.')
   const z=height-seat
   const top=v.style==='cone'?cone(z,v.diameter/2,v.head/2,seat):v.style==='nut'?extrude(regular(v.head/Math.sqrt(3),6),seat,z):cyl(0,0,z,v.head,seat)
   return union([through,top])
  }
  if(v.edge&&v.edge!=='none')return pad(kind,v,height)
  return extrude(outline(step),height)
 }
 function stamp(step,body,font,notes,index){
  const {values:v,kind}=step
  const subtract=v.op==='cut'
  valid(body||v.op==='add','Zuerst einen Körper aufbauen.')
  const {min:lo,max:hi}=planeBox(body?.boundingBox(),v.plane)
  const anchor=v.anchor==='face'?hi[2]:v.anchor==='middle'?(hi[2]+lo[2])/2:0
  const through=subtract&&v.through
  const height=through?hi[2]-lo[2]+eps:v.height
  const obj=tool(step,height,font)
  const bounds=obj.boundingBox()
  const z=through?lo[2]-eps:anchor+v.offset-(subtract?bounds.max[2]:0)
  const volume=union(copies(v).map(({x,y,a,flip})=>{
   const copy=flip===undefined?obj:keep(obj.mirror(flip?[0,1,0]:[1,0,0]))
   return move(rotate(copy,0,0,a),x,y,z)
  }))
  const {tilt,turn}=frames[v.plane]
  const target=rotate(volume,tilt,0,turn)
  const result=!body?target:subtract?cut(body,target):v.op==='common'?intersect(body,target):union([body,target])
  valid(!result.isEmpty(),'Dieser Schritt würde das ganze Bauteil entfernen.')
  valid(result.numTri()<=850000,'Entwurf zu aufwendig. Weniger Wiederholungen verwenden.')
  if(body&&abs(body.volume()-result.volume())<.000001)notes.add('Schritt ohne sichtbare Änderung · '+(index+1))
  return result
 }
 function finish(obj,name,part,notes,project){
  if(!obj)return {name,part,empty:true,loops:[]}
  valid(obj.status()==='NoError'&&obj.volume()>.000001&&!obj.isEmpty(),'Das Ergebnis ist kein geschlossenes Volumen.')
  const points=asPoints(obj),b=extent(points)
  valid(max(b.w,b.h,b.d)<8000&&points.every(Number.isFinite),'Das Bauteil ist zu groß.')
  const components=obj.decompose()
  try{
   if(components.filter(c=>c.volume()>1e-5).length>1)notes.add('Getrennte Körper im selben Bauteil. Verbindung und Auflage prüfen.')
  }finally{for(const piece of components)piece.delete()}
  let loops=[]
  // Projecting a finely pitched thread is disproportionately expensive.
  // The editor falls back to the bounding rectangle for dense parts.
  if(project&&obj.numTri()<=16500){
   const {tilt,turn}=frames[project]
   const aligned=rotate(rotate(obj,0,0,-turn),-tilt,0,0)
   const contour=keep(aligned.project())
   if(contour.numVert()<16000)loops=keep(contour.simplify(.01)).toPolygons()
  }
  return {points,b,volume:obj.volume(),surface:obj.surfaceArea(),name,part,loops}
 }
 return {destroy,base,stamp,finish}
}
export async function buildCad(raw,{plane=false,loadFont}={}){
 const doc=cadDocument(raw)
 const notes=new Set()
 const fonts={}
 for(const s of doc.steps)if(!s.hidden&&s.kind==='text'&&!fonts[s.values.font]){
  valid(loadFont,'Schriftdatei ist nicht verfügbar.')
  fonts[s.values.font]=await loadFont(s.values.font)
 }
 const kernel=scope(await backend())
 try{
  const parts=kernel.base(doc,notes)
  for(const [index,s] of doc.steps.entries()){
   if(s.hidden)continue
   try{parts[s.part]=kernel.stamp(s,parts[s.part],fonts[s.values.font],notes,index)}
   catch(error){throw Error('Schritt '+(index+1)+' · '+(error.message||'Konstruktion prüfen.'))}
  }
  const meta=bases[doc.kind]
  return {items:parts.map((obj,i)=>kernel.finish(obj,meta.parts?.[i]||(doc.kind==='blank'?'Bauteil':meta.label),i,notes,plane&&Object.hasOwn(frames,plane)?plane:false)),notes:[...notes]}
 }finally{kernel.destroy()}
}
