// Proof comes from native extrusion moves. Printed mass in a file header alone
// is not evidence that a modifier or a purge volume reached the machine path.
import {STRIDE,attr} from './motion.mjs'
import {labRound as round} from './lab-plan.mjs'

const positive=n=>Number.isFinite(n)&&n>0
const sum=arr=>arr.reduce((s,n)=>s+n,0)
const total=arr=>arr.every(positive)?round(sum(arr),3):null
const estimate=v=>positive(v)?round(v,5):null
function bounds(model){
 const p=model.points
 if(!p?.length||p.length%9)throw Error('Messkörper ist unvollständig.')
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
 for(let i=0;i<p.length;i++){
  const t=i%3
  lo[t]=Math.min(lo[t],p[i]);hi[t]=Math.max(hi[t],p[i])
 }
 return {minX:lo[0],maxX:hi[0],minY:lo[1],maxY:hi[1],z:hi[2]}
}

// Weighted median resists short transitions and imperfectly rounded path ends.
// A path with twice the length has twice the weight in the comparison.
function median(lines,key,weight){
 const ordered=[...lines].sort((a,b)=>a[key]-b[key])
 let w=0
 for(const x of ordered){w+=x.length;if(w>=weight/2)return x[key]}
}
function readings(plan,{models,stats,chunks}){
 if(models.length!==plan.count||!chunks?.length)throw Error('Werkzeugwege für die Versuchsreihe fehlen.')
 const inside=(b,x,y)=>x>=b.minX-.3&&x<=b.maxX+.3&&y>=b.minY-.3&&y<=b.maxY+.3
 const boxes=models.map(bounds)
 const groups=plan.rows.map(()=>[])
 const top=plan.kind==='flow',role=top?6:8
 const id=plan.slot-1
 const diameter=stats.diameter?.[id]||1.75
 if(stats.diameter?.[id]&&Math.abs(diameter-plan.from.diameter)>.01)throw Error('Durchmesser in der Druckdatei weicht von der Filamentwahl ab.')
 const correction=(plan.from.diameter/diameter)**2
 for(const a of chunks)for(let k=0;k<a.length;k+=STRIDE){
  if(a[k+attr.role]!==role||a[k+attr.tool]!==id)continue
  const x=a[k],y=a[k+1],X=a[k+attr.X],Y=a[k+attr.Y],z=a[k+attr.Z]
  const length=Math.hypot(X-x,Y-y),speed=a[k+attr.speed]
  if(top?length<6:Math.abs(X-x)<plan.span*.65)continue
  const idx=boxes.findIndex(b=>inside(b,x,y)&&inside(b,X,Y))
  if(idx<0)continue
  // Only horizontal lines in the final top layer count. On the upside-down U
  // count recognisable external bridge strokes crossing the unsupported gap.
  if(top&&Math.abs(z-boxes[idx].z)>+plan.conditions.layer_height*.6+.005)continue
  if(Math.abs(z-a[k+attr.z])>.01)continue
  const value=a[k+attr.flow]/speed*correction
  if(!positive(value)||!positive(length)||!positive(speed))continue
  groups[idx].push({length,value,speed})
 }
 return groups.map((lines,i)=>{
  const length=sum(lines.map(l=>l.length))
  if(lines.length<6||length<45)throw Error('Probe '+(i+1)+' · Zu wenige eindeutige '+(top?'Deckbahnen.':'freie Brückenbahnen.')+' Profil oder Schichthöhe prüfen.')
  return {n:i+1,value:round(median(lines,'value',length),8),speed:round(median(lines,'speed',length),2),lines:lines.length,length:round(length,3)}
 })
}

function transition(plan,s){
 const tools=s.events.filter(t=>t.type==='tool'),e=tools[0],a=plan.slot-1,b=plan.target-1
 if(tools.length!==1||e.from!==a||e.tool!==b||e.layer<2)
  throw Error('Kein eindeutiger Wechsel von Platz '+plan.slot+' zu '+plan.target+'. Die Reihenfolge im Profil prüfen.')
 const part=t=>sum((s.materialMM[t]||[]).filter((_,r)=>![0,10,11,12,13,16,17,18].includes(r)))
 const substrate=part(a),cap=part(b)
 if(!positive(substrate)||!positive(cap))throw Error('Auf der Farbprobe fehlen Bahnen mit einer der beiden Farben.')
 // A file can communicate a change only through a macro or adjust a comment.
 // Keep explicit positive E in marked flushing blocks separate from the
 // incoming channel's classified positive E on the physical wipe tower.
 return {from:plan.slot,to:plan.target,layer:e.layer,substrate:round(substrate),cap:round(cap),
  flush:round(s.flush||0),tower:round(s.materialMM[b]?.[13]||0)}
}

export function labProbe(plan,packet,index=0){
 const {stats:s,layers,models,warnings=[]}=packet
 if(!s?.firstPrint||s.violation||s.badArcs||!models?.length)throw Error('Keine eindeutig prüfbaren Druckbahnen. Druckerprofil und Bauraum prüfen.')
 const purge=plan.kind==='purge'
 const expected=purge?[plan.slot-1,plan.target-1]:[plan.slot-1]
 if(s.used.length!==expected.length||expected.some(x=>!s.used.includes(x)))throw Error('Die geschnittenen Filamentplätze stimmen nicht mit der Reihe überein.')
 if(!purge&&s.events.some(e=>e.type==='tool'))throw Error('Unerwarteter Filamentwechsel in der einfarbigen Reihe.')
 if([10,11,14].some(r=>s.roleLengths?.[r]>0))throw Error('Stützmaterial oder Glätten würden die Reihe verfälschen.')
 const page={index,layers:layers?.length||s.layerCount,grams:estimate(s.total),seconds:estimate(s.seconds),
  warnings:[...new Set(warnings.filter(w=>typeof w==='string').map(w=>w.slice(0,320)))].slice(0,20)}
 // Never split a plate total between two filaments by assumption. In
 // particular, a path-only fallback can omit stationary purge extrusions.
 const masses=purge?expected.map(i=>s.grams?.[i]):[page.grams]
 if(purge&&s.estimate)page.grams=null
 if(page.grams!=null&&masses.every(positive)&&Math.abs(sum(masses)-page.grams)<.03)
  page.usage=expected.map((i,k)=>({slot:i+1,grams:round(masses[k])}))
 if(purge)page.transition=transition(plan,s)
 else page.readings=readings(plan,packet)
 return page
}

function increased(values,minStep){
 return values.every((v,i)=>Number.isFinite(v)&&v>=0&&(!i||v-values[i-1]>minStep))
}
function purgeSignal(plan,pages){
 const tests=pages.map(x=>x.transition)
 const equal=(a,b)=>positive(a)&&positive(b)&&Math.abs(a-b)<=Math.max(.5,b*.01)
 for(const t of tests){
  if(!t||t.from!==plan.slot||t.to!==plan.target||t.layer!==tests[0].layer||
   !equal(t.substrate,tests[0].substrate)||!equal(t.cap,tests[0].cap))
   throw Error('Die Farbprobe oder die Wechselreihenfolge ist zwischen den Stufen nicht vergleichbar.')
 }
 for(const key of ['flush','tower']){
  const values=tests.map(t=>t[key])
  if(increased(values,.05))return {key,values}
 }
 throw Error('Die Spülstufen ändern weder die erkennbare Spülextrusion noch die Bahnen der Zielfarbe am Turm eindeutig. Dieses Profil kann die Menge intern regeln. Eintrag und Übernahme bleiben gesperrt.')
}
function lineSignal(plan,page){
 const group=page.readings
 if(!Array.isArray(group)||group.length!==plan.count||group.some((r,i)=>!r||r.n!==i+1||!positive(r.value)||!Number.isInteger(r.lines)||r.lines<6||!positive(r.length)||r.length<45))
  throw Error('Die Reihe ist unvollständig. Alle Stufen erneut prüfen.')
 const values=group.map(r=>r.value)
 const ref=(plan.count-1)/2
 const expected=plan.rows.map(r=>r.setting/plan.rows[ref].setting)
 const ratio=values.map(v=>v/values[ref])
 // Bridge spacing, anchor points and strand counts can change with the
 // modifier, especially on thick bridges. A strictly rising signal remains
 // mandatory even when a wider tolerance around the requested ratio is needed.
 const tolerance=plan.kind==='flow'?.003:.075
 if(!increased(ratio,plan.step/100*(plan.kind==='flow'?.65:.12))||ratio.some((r,i)=>Math.abs(r-expected[i])>tolerance))
  throw Error('Die gemessenen Bahnen bestätigen die Faktorstufen nicht eindeutig. Größere Schrittweite oder anderes Prozessprofil wählen.')
 return {key:plan.kind,values}
}
export function verifySeries(plan,pages){
 const purge=plan.kind==='purge'
 if(!Array.isArray(pages)||pages.length!==(purge?plan.count:1)||pages.some((p,i)=>!p||p.index!==i||!positive(p.layers)))
  throw Error('Die Versuchsreihe benötigt vollständige Probeschnitte.')
 const signal=purge?purgeSignal(plan,pages):lineSignal(plan,pages[0])
 return {...signal,grams:total(pages.map(p=>p.grams)),seconds:total(pages.map(p=>p.seconds)),warnings:[...new Set(pages.flatMap(p=>p.warnings||[]))]}
}

// Never export a re-sliced witness whose evidence diverges from the study.
// Compare against the stored figure and against every neighbouring test.
export function checkRepeat(plan,pages,page){
 const old=verifySeries(plan,pages)
 const next=verifySeries(plan,pages.map((p,i)=>i===page.index?page:p))
 const previous=pages[page.index]
 const pathMismatch=page.readings?.some((v,i)=>{
  const first=previous?.readings?.[i]
  return !first||Math.abs(v.length-first.length)>Math.max(.5,first.length*.01)||Math.abs(v.lines-first.lines)>Math.max(1,first.lines*.02)
 })
 if(!previous||page.layers!==previous.layers||pathMismatch||old.key!==next.key||old.values.some((v,i)=>Math.abs(v-next.values[i])>Math.max(.000001,Math.abs(v)*.005)))
  throw Error('Die neue Berechnung weicht von der geprüften Reihe ab. Bitte eine neue Reihe starten.')
 return next
}
