import {fmt,clamp} from './base.mjs'
import {lx} from './language.mjs'
import {outline,planarCopy,localPoint,frames,planeBox} from '../core/cad-paths.mjs'
import {copies} from '../core/cad-design.mjs'
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const nice=x=>Math.round(x*1000)/1000
const bounds=points=>{
 const p={x0:Infinity,x1:-Infinity,y0:Infinity,y1:-Infinity}
 for(const [x,y] of points){
  p.x0=Math.min(p.x0,x);p.x1=Math.max(p.x1,x)
  p.y0=Math.min(p.y0,y);p.y1=Math.max(p.y1,y)
 }
 return p
}
const rectangle=(a,b)=>[a,[b[0],a[1]],b,[a[0],b[1]]]
const hit=(point,loop)=>{
 let inside=false
 for(let i=0,j=loop.length-1;i<loop.length;j=i++){
  const [x,y]=loop[i],[X,Y]=loop[j]
  if((y>point[1])!==(Y>point[1])&&point[0]<(X-x)*(point[1]-y)/(Y-y)+x)inside=!inside
 }
 return inside
}
function lineGap(a,b,p){
 const dx=b[0]-a[0],dy=b[1]-a[1],t=clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1),0,1)
 return dist(p,[a[0]+t*dx,a[1]+t*dy])
}
export class Sketch{
 constructor(canvas,controller){
  this.canvas=canvas;this.c=controller;this.g=canvas.getContext('2d')
  this.tool='move';this.snap=1;this.reset()
  this.watch=new ResizeObserver(()=>this.resize())
  this.watch.observe(canvas)
  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.onpointerdown=e=>this.down(e)
  canvas.onpointermove=e=>this.move(e)
  canvas.onpointerup=e=>this.up(e)
  canvas.onpointercancel=()=>{this.drag=null;this.draw()}
  canvas.ondblclick=e=>{
   if(['sketch','turn'].includes(this.tool))this.finish()
   else if(!this.insert(e))this.fit()
  }
  canvas.onwheel=e=>{
   e.preventDefault()
   const p=this.pos(e),start=this.mm(p)
   this.zoom=clamp(this.zoom*Math.exp(-e.deltaY*.0012),.04,420)
   this.ox=p[0]-this.zoom*start[0];this.oy=p[1]+this.zoom*start[1]
   this.draw()
  }
 }
 reset(){
  this.drag=null;this.pointer=null;this.line=[];this.measure=[];this.vertex=null
  this.zoom=0;this.ox=this.oy=0
 }
 cancel(){this.drag=null;this.line=[];this.measure=[];this.draw()}
 select(tool){
  this.cancel();this.tool=tool
  this.canvas.style.cursor=tool==='move'?'default':tool==='pan'?'grab':'crosshair'
  this.draw()
 }
 resize(){
  const {clientWidth:w,clientHeight:h}=this.canvas
  if(!w||!h)return
  const dpr=Math.min(devicePixelRatio,2.5)
  this.canvas.width=w*dpr;this.canvas.height=h*dpr
  this.g.setTransform(dpr,0,0,dpr,0,0)
  if(this.w&&this.zoom){this.ox+=(w-this.w)/2;this.oy+=(h-this.h)/2}
  this.w=w;this.h=h
  if(!this.zoom)this.fit()
  else this.draw()
 }
 set({doc,part,index,plane,item},fit){
  this.doc=doc;this.part=part;this.index=index;this.plane=plane;this.item=item
  if(fit||!this.zoom)this.fit()
  else this.draw()
 }
 get step(){return this.doc?.steps[this.index]}
 get loops(){
  if(!this.item?.points)return []
  if(this.item.loops.length)return this.item.loops
  const b=this.item.b
  const {min,max}=planeBox({min:[b.minX,b.minY,b.minZ],max:[b.maxX,b.maxY,b.maxZ]},this.plane)
  return [rectangle(min,max)]
 }
 get traces(){
  if(!this.doc)return []
  const list=[]
  for(const [i,s] of this.doc.steps.entries()){
   if(s.part!==this.part||s.values.plane!==this.plane||s.hidden)continue
   if(Object.values(s.values).some(n=>typeof n==='number'&&(!Number.isFinite(n)||Math.abs(n)>4000)))continue
   if(s.kind==='polygon'&&(!Number.isInteger(s.values.sides)||s.values.sides>96||s.values.sides<3))continue
   const v=s.values
   let path=s.points
   if(!path)try{path=s.kind==='text'?rectangle([-v.size*v.text.length*.3,-v.size/2],[v.size*v.text.length*.3,v.size/2]):outline(s)}catch{continue}
   for(const copy of copies(v))list.push({index:i,loop:planarCopy(path,copy),copy,active:i===this.index,op:v.op})
  }
  return list
 }
 fit(){
  if(!this.w||!this.h||!this.doc)return
  const pts=this.loops.flat().concat(this.traces.flatMap(t=>t.loop))
  const b=bounds(pts.length?pts:[[-40,-28],[40,28]])
  this.zoom=clamp(Math.min((this.w-110)/Math.max(4,b.x1-b.x0),(this.h-120)/Math.max(4,b.y1-b.y0)),.04,180)
  this.ox=this.w/2-(b.x0+b.x1)*this.zoom/2;this.oy=this.h/2+(b.y0+b.y1)*this.zoom/2
  this.draw()
 }
 pos(e){const r=this.canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
 mm([x,y]){return [(x-this.ox)/this.zoom,(this.oy-y)/this.zoom]}
 px([x,y]){return [this.ox+x*this.zoom,this.oy-y*this.zoom]}
 snapPoint(e){
  const pt=this.mm(this.pos(e))
  if(e.altKey||!this.snap)return pt.map(nice)
  return pt.map(x=>nice(Math.round(x/this.snap)*this.snap))
 }
 nearTrace(p,t,pixels=7){
  return hit(p,t.loop)||t.loop.some((a,i)=>lineGap(a,t.loop[(i+1)%t.loop.length],p)*this.zoom<=pixels)
 }
 down(e){
  if(!this.zoom||!this.doc)return
  const p=this.snapPoint(e),at=this.pos(e)
  this.canvas.setPointerCapture(e.pointerId)
  if(e.button===1||e.button===2||this.tool==='pan'){this.drag={type:'pan',at,ox:this.ox,oy:this.oy};return}
  if(e.button!==0)return
  if(this.tool==='measure'){
   if(this.measure.length===2)this.measure=[]
   this.measure.push(p);this.draw();return
  }
  if(['sketch','turn'].includes(this.tool)){
   if(this.line.length>=3&&dist(at,this.px(this.line[0]))<10)return this.finish()
   if(!this.line.length||dist(this.line.at(-1),p)>.001)this.line.push(p)
   this.draw();this.c.drawing(this.line.length);return
  }
  if(this.tool!=='move'){
   this.drag={type:'new',tool:this.tool,a:p,b:p}
   this.draw();return
  }
  const raw=this.mm(at)
  const traces=this.traces
  const t=traces.slice().reverse().sort((a,b)=>Number(b.active)-Number(a.active)).find(t=>this.nearTrace(raw,t,9))
  if(t){
   const s=this.doc.steps[t.index]
   const v=s.points?t.loop.findIndex(a=>dist(at,this.px(a))<10):-1
   this.vertex=v<0?null:v
   this.c.select(t.index)
   this.drag={type:v>=0?'vertex':'step',copy:t.copy,step:structuredClone(s),index:t.index,vertex:v,a:p,b:p}
  }else{this.vertex=null;this.c.select(-1)}
  this.draw()
 }
 move(e){
  if(!this.doc||!this.zoom)return
  const d=this.drag
  if(d?.type==='pan'){
   const [x,y]=this.pos(e)
   this.ox=d.ox+x-d.at[0];this.oy=d.oy+y-d.at[1]
   return this.draw()
  }
  const p=this.snapPoint(e)
  this.pointer=p
  if(d){
   d.b=p
   if(d.step){
    const s=structuredClone(d.step)
    if(d.type==='vertex')s.points[d.vertex]=localPoint(p,d.copy).map(nice)
    else{
     s.values.x=nice(s.values.x+(p[0]-d.a[0])*(d.copy.flip===0?-1:1))
     s.values.y=nice(s.values.y+(p[1]-d.a[1])*(d.copy.flip===1?-1:1))
    }
    d.draft=s
    this.c.preview(d.index,s)
   }
  }
  this.draw()
 }
 up(e){
  const d=this.drag
  this.drag=null
  if(!d)return
  if(d.type==='new'){
   const {a,b,tool}=d,w=Math.abs(b[0]-a[0]),h=Math.abs(b[1]-a[1]),values={x:a[0],y:a[1]}
   if(tool==='rect'||tool==='slot'){
    if(w>.04&&h>.04){
     Object.assign(values,{x:nice((a[0]+b[0])/2),y:nice((a[1]+b[1])/2),width:w,depth:h})
     if(tool==='slot'&&w<h)Object.assign(values,{width:h,depth:w,angle:90})
     if(tool==='rect')values.radius=0
    }
   }else if(dist(a,b)>.1)values.diameter=nice(2*dist(a,b))
   this.c.add(tool,values)
  }
  if(d.step&&d.draft)this.c.commit(d.index,d.draft)
  this.draw()
 }
 insert(e){
  if(this.tool!=='move'||!this.step?.points)return false
  const pt=this.mm(this.pos(e))
  const t=this.traces.find(t=>t.active&&this.nearTrace(pt,t))
  if(!t)return false
  const i=t.loop.findIndex((a,k)=>lineGap(a,t.loop[(k+1)%t.loop.length],pt)*this.zoom<7)
  const p=localPoint(this.snapPoint(e),t.copy).map(nice)
  if(i<0||this.step.points.some(a=>dist(a,p)<.01))return false
  const s=structuredClone(this.step)
  s.points.splice(i+1,0,p);this.vertex=i+1
  this.c.commit(t.index,s)
  return true
 }
 finish(){
  if(this.line.length<3){this.c.drawing(this.line.length);return}
  const points=this.line;this.line=[]
  this.c.add(this.tool,{},points)
 }
 back(){
  if(this.line.length){this.line.pop();this.c.drawing(this.line.length);this.draw();return true}
  if(this.vertex!=null&&this.step?.points?.length>3){
   const s=structuredClone(this.step);s.points.splice(this.vertex,1);this.vertex=null
   this.c.commit(this.index,s);return true
  }
  return false
 }
 draw(){
  if(!this.doc||!this.w||!this.h||!this.zoom)return
  const g=this.g,{w,h}=this
  const vars=getComputedStyle(this.canvas)
  const c=name=>vars.getPropertyValue('--'+name).trim()
  const main=c('accent'),dim=c('dim'),soft=c('soft'),ink=c('text'),bg=c('panel'),error=c('bad')
  const px=p=>this.px(p)
  g.clearRect(0,0,w,h)
  function path(pts,close=false){
   g.beginPath()
   for(let i=0;i<pts.length;i++)i?g.lineTo(...pts[i]):g.moveTo(...pts[i])
   if(close)g.closePath()
  }
  function line(a,b,color,width=1){
   path([a,b]);g.strokeStyle=color;g.lineWidth=width;g.stroke()
  }
  function circle([x,y],r,fill){
   g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=fill;g.fill()
  }
  function label(msg,x,y,color=ink,align='center',size=12){
   g.font='550 '+size+'px Inter, sans-serif';g.textAlign=align;g.textBaseline='middle'
   const l=g.measureText(msg).width+10
   g.fillStyle=bg;g.fillRect(x-(align==='center'?l/2:5),y-9,l,18)
   g.fillStyle=color;g.fillText(msg,x,y)
  }
  let pitch=this.snap||1
  while(pitch*this.zoom<14)pitch*=pitch<1?2:5
  const step=pitch*this.zoom
  g.save()
  for(let axis=0;axis<2;axis++){
   const shift=axis?this.oy:this.ox
   for(let i=Math.ceil(-shift/step);i*step+shift<(axis?h:w);i++){
    const p=Math.round(shift+i*step)+.5
    g.globalAlpha=i===0?.92:i%5===0?.3:.12
    line(axis?[0,p]:[p,0],axis?[w,p]:[p,h],i===0?axis?error:main:dim,i===0?1.2:1)
   }
  }
  g.restore()
  g.beginPath()
  const loops=this.loops
  for(const loop of loops){
   for(let i=0;i<loop.length;i++)i?g.lineTo(...px(loop[i])):g.moveTo(...px(loop[i]))
   g.closePath()
  }
  g.fillStyle=soft;g.fill('evenodd');g.strokeStyle=dim;g.lineWidth=1.5;g.stroke()
  const traces=this.traces
  for(const t of traces.sort((a,b)=>a.active-b.active)){
   const col=t.op==='cut'?error:t.op==='common'?c('purple'):main
   path(t.loop.map(px),true)
   g.save();g.globalAlpha=t.active?.17:.045;g.fillStyle=col;g.fill();g.restore()
   g.strokeStyle=col;g.lineWidth=t.active?2:1;g.setLineDash(t.active?[]:[4,4]);g.stroke();g.setLineDash([])
   if(t.active){
    const v=this.step.values
    if(this.step.kind==='hole'&&v.style!=='plain'&&v.head>0){
     const x=px([t.copy.x,t.copy.y]),r=v.head*this.zoom/2
     g.beginPath()
     if(v.style==='nut'){
      const rad=r/Math.cos(Math.PI/6)
      for(let j=0;j<6;j++){
       const a=t.copy.a*Math.PI/180+j*Math.PI/3
       g.lineTo(x[0]+Math.cos(a)*rad,x[1]-Math.sin(a)*rad)
      }
      g.closePath()
     }else g.arc(...x,r,0,Math.PI*2)
     g.setLineDash([5,4]);g.strokeStyle=col;g.lineWidth=1.2;g.stroke();g.setLineDash([])
    }
    if(this.step.points)t.loop.forEach((p,i)=>{circle(px(p),5,col);circle(px(p),this.vertex===i?1:3,bg)})
    else{const [x,y]=px([t.copy.x,t.copy.y]);line([x-6,y],[x+6,y],col);line([x,y-6],[x,y+6],col)}
   }
  }
  const selection=traces.filter(t=>t.active)
  const geometry=selection.length?selection.map(t=>t.loop):loops
  if(geometry.length&&!this.line.length&&!this.drag&&this.tool!=='measure'){
   const grid=this.step?.values.pattern==='grid'&&selection.length>1
   const b=bounds(grid?selection.map(t=>[t.copy.x,t.copy.y]):geometry.flat())
   const [x0,y0]=px([b.x0,b.y1]),[x1,y1]=px([b.x1,b.y0])
   const y=y1+22
   if(x1-x0>20){
    line([x0,y],[x1,y],dim)
    for(const x of [x0,x1])line([x,y-5],[x,y+5],dim)
    label(fmt(b.x1-b.x0,2)+' mm',(x0+x1)/2,y)
   }
   if(y1-y0>20){
    const x=x1+20
    line([x,y0],[x,y1],dim)
    for(const v of [y0,y1])line([x-5,v],[x+5,v],dim)
    g.save();g.translate(x,(y0+y1)/2);g.rotate(-Math.PI/2)
    label(fmt(b.y1-b.y0,2)+' mm',0,0);g.restore()
   }
  }
  if(this.line.length){
   const pts=this.line.map(px)
   if(this.pointer)pts.push(px(this.pointer))
   path(pts);g.strokeStyle=main;g.lineWidth=2;g.stroke()
   for(const p of this.line)circle(px(p),3,main)
   circle(pts[0],6,main);circle(pts[0],3,bg)
  }
  const drag=this.drag
  if(drag?.type==='new'){
   const {a,b,tool}=drag
   if(['rect','slot'].includes(tool))path(rectangle(a,b).map(px),true)
   else{g.beginPath();g.arc(...px(a),dist(a,b)*this.zoom,0,Math.PI*2)}
   g.strokeStyle=main;g.lineWidth=2;g.stroke()
   const text=['rect','slot'].includes(tool)?fmt(Math.abs(a[0]-b[0]),2)+' × '+fmt(Math.abs(a[1]-b[1]),2):'Ø '+fmt(2*dist(a,b),2)
   label(text+' mm',px(b)[0],px(b)[1]-18,main)
  }
  if(this.tool==='measure'&&this.measure.length){
   const [a,b=this.pointer||this.measure[0]]=this.measure
   const p=px(a),q=px(b)
   line(p,q,main,2);circle(p,4,main);circle(q,4,main)
   label(fmt(dist(a,b),3)+' mm',(p[0]+q[0])/2,(p[1]+q[1])/2-14,main)
  }
  const uv=frames[this.plane].uv
  const status=this.pointer?uv[0]+' '+fmt(this.pointer[0],2)+'   '+uv[1]+' '+fmt(this.pointer[1],2)+' mm':''
  label(lx('Raster')+' '+fmt(pitch,2)+' mm   ·   '+status,14,h-16,dim,'left',11)
 }
 dispose(){this.watch.disconnect()}
}
