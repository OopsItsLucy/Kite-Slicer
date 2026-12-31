// Bundle neighbouring unsupported extrusion lines. A crossbar cuts across
// the print direction, with a bias towards the loose end of a cantilever.
import {readLayer,lineDistance,elevated,segmentDistance,headAxis} from './braces-motion.mjs'
import {newBrace,axisDistance} from './braces-profile.mjs'

const clamp=(v,l,h)=>Math.max(l,Math.min(v,h))

function strips(lines,step){
 const groups=new Map()
 for(const s of lines){
  if(!elevated(s.level)||s.length<Math.max(4,step*7))continue
  let a=Math.atan2(s.dy,s.dx)*180/Math.PI
  if(a<0)a+=180
  const degrees=Math.round(a/2)*2%180
  const u=Math.cos(degrees*Math.PI/180),v=Math.sin(degrees*Math.PI/180)
  const x=(s.x+s.X)/2,y=(s.y+s.Y)/2
  const index=Math.round((x*u+y*v)/4)
  const key=[degrees,index,Math.round(s.length/4),s.level===4].join('/')
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push({s,z:y*u-x*v})
 }
 const bundles=[]
 for(const rows of groups.values()){
  rows.sort((a,b)=>a.z-b.z)
  for(let i=0;i<rows.length;){
   let j=i
   while(j+1<rows.length&&rows[j+1].z-rows[j].z<step*3.1)j++
   const width=rows[j].z-rows[i].z
   const middle=rows[(i+j)>>1]
   const {s}=middle
   const score=s.length*(width+step)*(s.level===4?1.48:s.level===7?1.22:1)
   bundles.push({s,width,shift:(rows[j].z+rows[i].z)/2-middle.z,score})
   i=j+1
  }
 }
 return bundles.sort((a,b)=>b.score-a.score)
}

function locations(bundle,below,settings,z){
 const {s,width}=bundle,{line}=settings
 const {x,y,X,Y,dx,dy,length}=s,u=dx/length,v=dy/length
 const supported=q=>below.some(b=>lineDistance(q,b)<b.width*.53+line*1.6)
 const left=supported({x,y}),right=supported({x:X,y:Y})
 const loose=s.level===4&&left!==right
 const n=clamp(Math.ceil(length/20)-(loose?0:1),1,4)
 const margins=Math.min(length*.21,line*1.98)
 const usable=Math.min(23,.83*(z-4)*settings.slope*2)
 const rows=clamp(Math.ceil(width/Math.max(7,usable)),1,4)
 const starts=[]
 const sign=dy<0||dy===0&&dx<0?-1:1
 let turn=Math.atan2(dy,dx)*180/Math.PI+90
 if(turn>90)turn-=180
 if(turn<=-90)turn+=180
 for(let r=0;r<rows;r++){
  const cross=sign*(bundle.shift+width*((r+.5)/rows-.5))
  for(let i=0;i<n;i++){
   let t=(i+1)/(n+1)
   if(loose){
    const towardEnd=(n-i)/n*(1-margins/length)
    t=left?towardEnd:1-towardEnd
   }
   const span=Math.min(usable,width/rows+(rows===1?line*2.7:-line*.95))
   const shape=span>line*7?'bridge':width<line?'pin':'pad'
   const end=loose&&!i?(left?1:-1):0
   starts.push({x:x+t*dx-v*cross,y:y+t*dy+u*cross,z,shape,turn,span,length,ux:end*u,uy:end*v})
  }
 }
 return starts
}

export function proposeBraces(context,reference,settings=reference.settings,limit=8){
 const {layers,report}=reference
 const candidates=[]
 const sorted=report.order.filter(i=>i>1).slice(0,40)
 for(const i of sorted){
  const z=layers[i-1].z
  if(z<settings.first+8*settings.layer)continue
  const layer=readLayer(reference,i)
  if(layer.length>80000)continue
  const groups=strips(layer,settings.line).slice(0,20)
  if(!groups.length)continue
  const below=readLayer(reference,i-1).filter(s=>s.role<=9||s.role===19)
  for(const g of groups){
   const choices=locations(g,below,settings,z)
   for(const c of choices)candidates.push({...c,score:g.score/choices.length,level:g.s.level,index:i})
  }
 }
 candidates.sort((a,b)=>b.score-a.score)
 const families=[],tips=[]
 let tries=0
 for(const c of candidates.slice(0,200)){
  if(families.length>=Math.min(12,limit)||tries>36)break
  if(families.some(f=>axisDistance(f.base,c)<settings.foot+settings.line))continue
  const hit=context.underside(c.x,c.y)
  if(!hit||hit.normal[2]>-.2||Math.abs(c.z-hit.position[2])>settings.layer*.8+.01)continue
  let x=c.x,y=c.y
  if(c.ux||c.uy){
   // Extend the terminal bar far enough to catch the outer perimeter.
   const step=settings.line*.28
   for(let j=1;j<=27;j++){
    const h=context.underside(x+j*step*c.ux,y+j*step*c.uy)
    if(h&&Math.abs(h.position[2]-hit.position[2])<settings.layer*.48)continue
    const distance=(j-.5)*step-2*settings.line
    x+=distance*c.ux;y+=distance*c.uy
    break
   }
  }
  const f=newBrace(families.length+1,{x,y,z:hit.position[2]},settings,c.shape)
  const p=f.contacts[0]
  if(c.shape==='bridge'){
   p.span=Math.round(c.span*100)/100
   p.turn=Math.round(c.turn*100)/100
  }
  if(c.shape==='pin'&&hit.normal[2]>-.999&&hit.position[2]>8){
   p.shape='bridge';p.turn=null
   p.span=Math.round(Math.min(18,c.length-settings.line,1.1*(hit.position[2]-5))*100)/100
  }
  for(const shape of new Set([p.shape,'pad','pin'])){
   p.shape=shape
   try{
    const t=context.contact(p,reference,settings)
    if(!elevated(t.level)||Math.abs(c.index-t.target)>Math.max(1,t.lowered+1))break
    if(tips.some(o=>segmentDistance(headAxis(o),headAxis(t))<o.head.r+t.head.r+settings.line*1.4))break
    tries++
    context.layout([...families,f],reference,settings)
    tips.push(t);families.push(f)
    break
   }catch{/* A shorter pad can fit where a crossbar would intersect a wall. */}
  }
 }
 return families
}
