// Original, closed example meshes. Loops are traversed from the underside,
// along the outside, over the lip and back down the inside.
const TAU=Math.PI*2
const pt=(r,a,z)=>[r*Math.cos(a),r*Math.sin(a),z]
function lathe(n,loops){
 const rows=loops.map(fn=>Array.from({length:n},(_,i)=>fn(i*TAU/n,i)))
 const data=[]
 for(let k=1;k<rows.length;k++){
  const lo=rows[k-1],hi=rows[k]
  for(let i=0;i<n;i++){
   const j=(i+1)%n
   data.push(...lo[i],...lo[j],...hi[j],...lo[i],...hi[j],...hi[i])
  }
 }
 const first=rows[0],last=rows.at(-1)
 for(let i=0;i<n;i++){
  const j=(i+1)%n
  data.push(0,0,first[i][2],...first[j],...first[i],0,0,last[i][2],...last[i],...last[j])
 }
 return new Float32Array(data)
}
export function ripple({diameter=86,height=96,ribs=18,twist=92,wall=2.4,base=2.4,depth=3.6,shape='wave'}={}){
 if(!(height>base+.5&&diameter>=12&&wall>0&&wall+depth+1<diameter*.4&&ribs>=3&&ribs<=60))throw Error('Bechermaße prüfen. Mehr Platz für Boden, Wand und Rillen einplanen.')
 const radius=diameter*.5,turn=twist*Math.PI/180,segments=Math.min(150,Math.max(28,Math.round(height*.57),Math.round(Math.abs(turn)*ribs*1.6)))
 const r=(a,t)=>{
  const phase=(a-turn*(t+.032*Math.sin(t*TAU)))*ribs
  const ridge=.5+.5*Math.cos(phase)
  const relief=shape==='diamond'?(.5+.5*Math.cos(ribs*(a+turn*t)))*ridge:shape==='facet'?Math.acos(Math.cos(phase))/Math.PI:Math.pow(ridge,.66)
  const taper=shape==='straight'?1:shape==='hourglass'?1-.19*Math.sin(Math.PI*t)**2:.83+.14*t+.046*Math.cos(TAU*(t+.04))-.016
  return radius*taper-depth*(1-relief)
 }
 const loops=[]
 const add=(z,w)=>loops.push(a=>pt(r(a,z/height)-w,a,z))
 const edge=Math.min(.65,wall*.26,height*.02)
 add(0,edge)
 for(let i=0;i<=segments;i++)add(edge+(height-edge*2)*i/segments,0)
 add(height-edge*.25,edge*.25);add(height,edge)
 add(height,wall-edge);add(height-edge*.25,wall-edge*.25)
 for(let i=segments;i>=0;i--)add(base+edge+(height-base-edge*2)*i/segments,wall)
 add(base,wall+edge)
 return lathe(ribs*(shape==='facet'?2:12),loops)
}
export function gear({teeth=24,diameter=52,height=8,bore=8,rotation=0}={}){
 if(!(teeth>=6&&teeth<=200&&diameter>bore+6&&bore>0&&height>0))throw Error('Zahnradmaße prüfen.')
 const outer=diameter/2,inner=outer-2.25*diameter/(teeth+2)
 if(inner<bore/2+1)throw Error('Der Bohrungsdurchmesser ist zu groß.')
 const profile=[inner,inner,inner+.22*(outer-inner),outer,outer,outer-.78*(outer-inner)]
 const n=teeth*profile.length,out=[]
 const turn=rotation*Math.PI/180
 const row=(i,t,inside)=>pt(inside?bore/2:profile[i%profile.length],TAU*i/n+t*turn,t*height)
 const slices=Math.max(1,Math.ceil(Math.abs(rotation)*teeth/84))
 function quad(a,b,c,d){out.push(...a,...b,...c,...a,...c,...d)}
 for(let i=0;i<n;i++){
  const j=(i+1)%n
  for(let k=0;k<slices;k++){
   let t=k/slices,T=(k+1)/slices
   quad(row(i,t),row(j,t),row(j,T),row(i,T))
  }
  quad(row(i,1),row(j,1),row(j,1,true),row(i,1,true))
  quad(row(j,0),row(i,0),row(i,0,true),row(j,0,true))
  quad(row(j,0,true),row(i,0,true),row(i,1,true),row(j,1,true))
 }
 return new Float32Array(out)
}
export function tray({width=80,depth=64,height=28,radius=9,wall=2,base=2}={}){
 if(!(height>base&&radius>wall&&radius<Math.min(width,depth)/2&&base>0&&wall>0))throw Error('Wandstärke, Boden und Eckenradius prüfen.')
 const n=13
 function section(z,off){return (a,i)=>{
  const corner=Math.floor(i/n),theta=corner*TAU/4+(i%n)/(n-1)*TAU/4
  const x=(width/2-radius)*(corner===0||corner===3?1:-1),y=(depth/2-radius)*(corner<2?1:-1)
  return [x+(radius-off)*Math.cos(theta),y+(radius-off)*Math.sin(theta),z]
 }}
 return lathe(4*n,[section(0,.35),section(.35,0),section(height-.25,0),section(height,.25),section(height,wall-.25),section(height-.25,wall),section(base+.6,wall),section(base,wall+.6)])
}
export function waveVase(){return ripple({height:122,diameter:94,ribs:22,twist:-71,depth:3.1,wall:2.1,shape:'hourglass'})}
import {knot} from './knot.mjs'
export const examples=[
 {id:'knot',name:'Endlosknoten',desc:'Das Modell der Startseite. Vor dem Druck Stützen und Auflage prüfen.',icon:'infinity',build:knot},
 {id:'ripple',name:'Spiralbecher',desc:'Gedrehte Rippen und eine offene, abgerundete Kante.',icon:'cylinder',build:ripple},
 {id:'vase',name:'Wellenvase',desc:'Tailliertes Gefäß mit feinen Spiralen.',icon:'spline',build:waveVase},
 {id:'tray',name:'Ablageschale',desc:'Abgerundete Schale für Kleinteile.',icon:'square-round-corner',build:tray},
 {id:'gear',name:'Zahnradmodell',desc:'Anschauungsmodell mit einfacher Zahnform.',icon:'cog',build:gear}
]
