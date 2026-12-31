// All dimensions are millimetres. Each specimen is one watertight extrusion.
// The raised half of the two-colour witness and its substrate are grouped so
// neither part is individually dropped to the bed.
import {Shape,ExtrudeGeometry} from '../lib/three.js'
import {labKinds,labRound} from './lab-plan.mjs'

const fmt=v=>String(v).replace('.',',')
function prism(loop,depth,side=false,x=0,y=0,z=0){
 const s=new Shape()
 s.moveTo(...loop[0])
 for(const p of loop.slice(1))s.lineTo(...p)
 s.closePath()
 const g=new ExtrudeGeometry(s,{depth,steps:1,bevelEnabled:false})
 if(side)g.rotateX(Math.PI/2)
 g.center()
 g.computeBoundingBox()
 g.translate(x,y,z-g.boundingBox.min.z)
 const a=g.attributes.position.array
 g.dispose()
 return a
}
const rectangle=(w,d)=>[[0,0],[w,0],[w,d],[0,d]]
const rise=(height,step,first)=>labRound(first+Math.ceil((height-first)/step-1e-8)*step,4)
function position(i,count,w,d,cols){
 const r=Math.floor(i/cols)
 const size=Math.min(cols,count-r*cols)
 return [(i%cols-(size-1)/2)*(w+5),(r-(Math.ceil(count/cols)-1)/2)*(d+5)]
}
function layout(plan,w,d,bed){
 const n=plan.count
 const available=Math.floor((bed.W-3)/(w+5))
 const max=n===7?4:n
 const min=Math.max(1,Math.ceil(n/Math.max(1,Math.floor((bed.D-3)/(d+5)))))
 const cols=Math.min(available,Math.max(min,max))
 if(cols<min||cols<1||Math.ceil(n/cols)*(d+5)>bed.D-3)throw Error('Die Reihe passt nicht komplett auf die Platte. Weniger Stufen oder eine kürzere Spannweite wählen.')
 return cols
}
function caption(plan,row){
 return row.n+' · '+fmt(row.value)+(plan.kind==='purge'?' mm³':' ×')
}

function tiles(plan,bed,first,step,nozzle){
 const pitch=Math.max(2.8,nozzle*4.5)
 const w=Math.max(25,plan.count*pitch+5,nozzle*30),d=Math.max(25,nozzle*28)
 const h=rise(Math.max(1.4,first+6*step),step,first)
 const cols=layout(plan,w,d,bed)
 return plan.rows.map((row,i)=>{
  const loop=[[0,0]]
  for(let j=0;j<row.n;j++){
   const x=(w-(row.n-1)*pitch)/2+j*pitch
   loop.push([x-.38*pitch,0],[x-.12*pitch,.6*pitch],[x+.12*pitch,.6*pitch],[x+.38*pitch,0])
  }
  loop.push([w,0],[w,d-2.5],[w-2.5,d],[0,d])
  const [x,y]=position(i,plan.count,w,d,cols)
  return {name:'Fluss '+caption(plan,row),slot:plan.slot,points:prism(loop,h,false,x,y),settings:{print_flow_ratio:String(row.setting)}}
 })
}

function bridges(plan,bed,first,step,nozzle){
 const pitch=Math.max(2.5,nozzle*4),size=pitch*plan.count+3
 const right=Math.max(5,6*nozzle)
 const w=size+plan.span+right,d=Math.max(13,15*nozzle)
 const h=rise(Math.max(5,first+8*step),step,first)
 const top=rise(h+Math.max(2.2,6*step,.5*pitch+4*step),step,first)
 const cols=layout(plan,w,d,bed)
 return plan.rows.map((row,i)=>{
  const loop=[[0,0],[size,0],[size,h],[w-right,h],[w-right,0],[w,0],[w,top]]
  // Notches are cut only into the top of the left foot. The underside, the
  // span and the width of the reference bridge are identical in every test.
  for(let j=0;j<row.n;j++){
   const x=size/2+((row.n-1)/2-j)*pitch
   loop.push([x+.39*pitch,top],[x,top-.5*pitch],[x-.39*pitch,top])
  }
  loop.push([0,top])
  const [x,y]=position(i,plan.count,w,d,cols)
  return {name:'Brücke '+caption(plan,row),slot:plan.slot,points:prism(loop,d,true,x,y),settings:{bridge_flow:String(row.setting)}}
 })
}

function witness(plan,first,step,nozzle){
 const w=Math.max(32,nozzle*32),d=Math.max(24,nozzle*24)
 const h=rise(Math.max(.9,first+4*step),step,first)
 const t=labRound(4*step,4)
 const profile=[[0,0],[w,0],[w,t],[w/2,t],[w/2,step],[0,step]]
 return [
  {name:'Grundfarbe · Platz '+plan.slot,slot:plan.slot,group:'lab-witness',points:prism(rectangle(w,d),h)},
  {name:'Zielfarbe · Platz '+plan.target,slot:plan.target,group:'lab-witness',points:prism(profile,d,true,0,0,h)}
 ]
}

export function labGeometry(plan,bed,index=0){
 const kind=plan.kind,cfg=labKinds[kind]
 if(!cfg||!plan.rows[index]||kind!=='purge'&&index!==0)throw Error('Unbekannte Probe.')
 const first=+plan.conditions.initial_layer_print_height,step=+plan.conditions.layer_height
 const nozzle=+plan.device.nozzle
 if(![first,step,nozzle].every(n=>Number.isFinite(n)&&n>0))throw Error('Düse und Schichthöhe prüfen.')
 const parts=kind==='flow'?tiles(plan,bed,first,step,nozzle):kind==='bridge'?bridges(plan,bed,first,step,nozzle):witness(plan,first,step,nozzle)
 const label=kind==='purge'?caption(plan,plan.rows[index]):plan.rows.map(r=>caption(plan,r)).join('  ·  ')
 const title=cfg.title+(kind==='purge'?' '+label:' · '+plan.count+' Proben')
 const intro=kind==='flow'?'Die Kerben an der Vorderseite zeigen die Nummer. Die Mitte der Deckfläche nach dem Abkühlen im Streiflicht vergleichen.':
  kind==='bridge'?'Die Kerben auf dem breiten Fuß zeigen die Nummer. Die Unterseite über '+plan.span+' mm freier Strecke vergleichen.':
  'Platz '+plan.slot+' → '+plan.target+'. Die flache Seite zeigt eine Lage der Zielfarbe, die hohe Seite vier. Die Probe sofort beschriften.'
 const legend='Materiallabor · '+cfg.title+' · '+plan.device.printer+' · '+fmt(nozzle)+' mm Düse · Platz '+plan.slot+'\n'+intro+'\n'+label+
  '\nNur für den ursprünglichen Material- und Prozessstand. Nach einer Änderung eine neue Reihe erzeugen.'
 return {id:'lab-'+kind,title,legend,parts,settings:{...plan.settings},process:plan.device.process,events:[]}
}
