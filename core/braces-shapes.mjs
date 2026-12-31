// Continuous lofts in machine coordinates. Keep the sections alongside the
// triangle soup to independently identify the printed material at each Z.
import {axisDistance} from './braces-profile.mjs'

const sides=40
const linear=(a,b,t)=>a+(b-a)*t
const ceilTo=(z,h)=>Math.ceil(z/h-1e-8)*h
const angle=slope=>Math.atan(slope)*180/Math.PI

function ring({x,y},z,r,{rib=false,turn=0,half=r}={}){
 const outline=new Float64Array(2*sides)
 const a=turn*Math.PI/180,u=Math.cos(a),v=Math.sin(a)
 for(let i=0;i<sides;i++){
  // The half-step keeps samples off the two straight sides of a stadium.
  const t=(i+.5)*Math.PI*2/sides,d=r*(rib ? .865+.135*Math.cos(3*t) : 1)
  const p=Math.cos(t)*d+Math.sign(Math.cos(t))*(half-r),q=Math.sin(t)*d
  outline[2*i]=x+u*p-v*q
  outline[2*i+1]=y+v*p+u*q
 }
 return {x,y,z,outline}
}
export function loft(frames){
 const out=[]
 const v=(f,i)=>out.push(f.outline[i*2],f.outline[i*2+1],f.z)
 const a=frames[0],b=frames.at(-1)
 for(let i=0;i<sides;i++){
  const j=(i+1)%sides
  out.push(a.x,a.y,a.z);v(a,j);v(a,i)
  out.push(b.x,b.y,b.z);v(b,i);v(b,j)
  for(let k=1;k<frames.length;k++){
   const lo=frames[k-1],hi=frames[k]
   if(!(hi.z>lo.z+1e-5))throw Error('Zu wenig Höhe für diesen Stamm.')
   v(lo,i);v(lo,j);v(hi,j)
   v(lo,i);v(hi,j);v(hi,i)
  }
 }
 return new Float32Array(out)
}

export function treeFrames(family,tips,settings){
 const {base,style}=family
 const {line,layer:h,first,slope,stem,neck,foot}=settings
 const shared=tips.length>1
 const hollow=style==='hollow',rib=style==='rib'
 const R=stem/2*(hollow?1.32:1),N=neck/2,F=foot/2
 const trunkR=R*(shared?Math.min(1.32,1+.065*tips.length):1)
 if(F-trunkR<.9*line)throw Error('Für diesen Stamm einen größeren Fuß wählen.')
 let pad=first+2*h
 let root=pad+ceilTo(Math.max(h*3,(F-trunkR)*.72),h)
 let shoulder=ceilTo(Math.max(3*h,(R-N)*.84),h)
 let neckLength=3*h,compact=false
 const ends=tips.map(tip=>{
  const rise=ceilTo(Math.max(2*h,(tip.head.half-N)/slope),h)
  const lip=tip.topZ-2*h
  const throat=lip-rise
  if(!shared&&!hollow&&throat-neckLength-shoulder<root+2*h-.001){
   // Short, solid supports can collapse the inward taper. Retain two
   // complete foot layers, two neck layers and the full outward ramp.
   pad=first+h;root=pad+2*h
   shoulder=2*h;neckLength=2*h;compact=true
  }
  const waist=throat-neckLength,end=waist-shoulder
  if(end<root+(compact?1:2)*h-.001)
   throw Error('Punkt '+tip.id+' liegt zu tief. Kürzeren Steg, kleineren Fuß oder höhere Unterseite wählen.')
  if(tip.topZ>Math.min(F*27,R*56))
   throw Error('Punkt '+tip.id+' ist für diesen Stamm zu hoch. Stamm und Fuß verbreitern.')
  const d=axisDistance(base,tip)
  return {tip,lip,throat,waist,end,d,room:end-d/slope}
 })
 const latest=Math.min(...ends.map(e=>e.room))
 if(latest<root-1e-5){
  const limit=ends.find(e=>e.room===latest)
  const allowed=Math.floor((limit.end-root)*slope*100)/100
  throw Error('Punkt '+limit.tip.id+' braucht einen näheren Fuß. Hier sind höchstens '+allowed.toLocaleString('de-DE')+' mm Versatz möglich.')
 }
 const join=shared?linear(root,latest,family.fork/100):root
 const pieces=[],footFrames=turn=>[
  ring(base,0,F,{turn}),ring(base,pad,F,{turn}),ring(base,root,trunkR,{turn,rib})]
 if(shared){
  const frames=footFrames(0)
  if(join>root+.0001)frames.push(ring(base,join,trunkR,{rib}))
  frames.push(ring(base,join+h*.28,trunkR,{rib}))
  pieces.push({frames,contact:null})
 }
 let tilt=0
 for(const {tip,lip,throat,waist,end,d} of ends){
  const {head}=tip,{turn}=head
  const frames=shared?[ring(base,join-h*.42,R*.91,{turn,rib})]:footFrames(turn)
  if(shared)frames.push(ring(base,join,R,{turn,rib}))
  const span=end-join
  if(span>.0001)frames.push(ring(tip,end,R,{turn,rib}))
  const drift=d/Math.max(.0001,span)
  tilt=Math.max(tilt,drift)
  frames.push(ring(tip,waist,N,{turn}),ring(tip,throat,N,{turn}),
   ring(tip,lip,head.r,head),ring(tip,tip.topZ,head.r,head))
  pieces.push({frames,contact:tip.id})
  Object.assign(tip,{tilt:angle(drift),reach:(end-root)*slope,neckZ:waist,headZ:lip})
 }
 // The hollow version has a through opening in its foot. Its inner cone
 // closes before the neck (or fork), without a horizontal unsupported lid.
 let cavity=null
 if(hollow){
  const e=ends[0]
  const end=shared?join-h:e.end
  const center=shared?base:e.tip
  const available=slope-(shared?0:tilt)
  const inner=Math.min(trunkR-line*1.95,(end-root-h)*available)
  if(inner<line*.85||available<=0)throw Error('Für den Hohlkern einen geraderen oder höheren Stamm wählen.')
  const fine=.18*line
  const closing=end-(inner-fine)/available
  const q=(closing-root)/(end-root)
  const k={x:linear(base.x,center.x,q),y:linear(base.y,center.y,q)}
  cavity=[ring(base,-.03,inner),ring(base,root,inner),ring(k,closing,inner),ring(center,end,fine)]
 }
 return {pieces,cavity,root,join:shared?join:null,tilt:angle(tilt),compact}
}

function sectionAt(frames,z){
 if(frames[0].z>z+.0001||frames.at(-1).z<z-.0001)return null
 let j=1
 while(j+1<frames.length&&frames[j].z<z)j++
 const a=frames[j-1],b=frames[j],t=(z-a.z)/(b.z-a.z)
 const outline=new Float64Array(2*sides)
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity
 for(let i=0;i<outline.length;i+=2){
  const x=outline[i]=linear(a.outline[i],b.outline[i],t)
  const y=outline[i+1]=linear(a.outline[i+1],b.outline[i+1],t)
  minX=Math.min(minX,x);maxX=Math.max(maxX,x)
  minY=Math.min(minY,y);maxY=Math.max(maxY,y)
 }
 return {minX,minY,maxX,maxY,outline}
}

export function sectionsAt(tree,z){
 const sections=[]
 for(const piece of tree.pieces){
  const s=sectionAt(piece.frames,z)
  if(s)sections.push({...s,contact:piece.contact,tree:tree.id})
 }
 return sections
}

export function insideSection(s,x,y,tolerance=0){
 if(x<s.minX-tolerance||x>s.maxX+tolerance||y<s.minY-tolerance||y>s.maxY+tolerance)return false
 const p=s.outline
 let inside=false
 for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
  const a=p[i],b=p[i+1],c=p[j],d=p[j+1]
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside
  if(tolerance>0){
   const u=c-a,v=d-b
   const t=Math.max(0,Math.min(1,((x-a)*u+(y-b)*v)/(u*u+v*v)))
   if((x-a-u*t)**2+(y-b-v*t)**2<=tolerance*tolerance)return true
  }
 }
 return inside
}
