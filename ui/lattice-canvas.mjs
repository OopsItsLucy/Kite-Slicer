import {fmt,clamp} from './base.mjs'
import {latticeBox,latticeGuard,latticeContains} from '../core/lattice-layout.mjs'

const ink={front:'#97aec5',edge:'#adc4dc',allowed:'#32736e',safe:'#92f0d7',cut:'#0a1c2b',
 blocked:'#d99655',hidden:'#f47b74',guard:'#fbc579',guide:'#728ea7',text:'#d2e8fa'}
const mm=v=>fmt(v,2)+' mm'
const round=n=>Math.round(n*100)/100
const at=(cam,p)=>[cam.x+p[0]*cam.scale,cam.y-p[1]*cam.scale]
const local=(cam,x,y)=>[(x-cam.x)/cam.scale,(cam.y-y)/cam.scale]
const identity=()=>({x:0,y:0,zoom:1})
function outline(c,cam,rings){
 c.beginPath()
 for(const ring of rings){
  if(!ring.length)continue
  c.moveTo(...at(cam,ring[0]))
  for(let i=1;i<ring.length;i++)c.lineTo(...at(cam,ring[i]))
  c.closePath()
 }
}
function draw(c,cam,rings,fill,stroke,width=1,dash=[]){
 if(!rings?.length)return
 outline(c,cam,rings)
 if(fill){c.fillStyle=fill;c.fill('evenodd')}
 if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.setLineDash(dash);c.stroke();c.setLineDash([])}
}
function marker(c,x,y,r,tone){
 c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=tone;c.fill()
}
function text(c,x,y,label,tone=ink.text,center=true,size=11){
 c.font='550 '+size+'px system-ui, sans-serif'
 c.textAlign=center?'center':'left'
 c.textBaseline='middle'
 c.fillStyle=tone
 c.fillText(label,x,y)
}
function hatch(c,cam,rings,shade,step=8){
 if(!rings?.length)return
 c.save()
 outline(c,cam,rings);c.clip('evenodd')
 const w=c.canvas.clientWidth,h=c.canvas.clientHeight
 c.beginPath()
 for(let x=-h;x<w;x+=step){c.moveTo(x,0);c.lineTo(x+h,h)}
 c.strokeStyle=shade;c.lineWidth=1;c.stroke()
 c.restore()
}
function areaLabel(c,cam,g,label){
 const [x,y]=at(cam,g.circle?[g.x,g.y]:[(g.x+g.X)/2,(g.y+g.Y)/2])
 c.fillStyle='#452b20e0';c.beginPath();c.roundRect(x-14,y-10,28,20,6);c.fill()
 text(c,x,y,label,ink.guard)
}
function backdrop(c,w,H,cam){
 const step=[.1,.2,.5,1,2,5,10,20,50,100,200,500].find(k=>cam.scale*k>19)||500
 const gap=step*cam.scale
 c.beginPath()
 for(let x=((cam.x%gap)+gap)%gap;x<w;x+=gap){c.moveTo(x,0);c.lineTo(x,H)}
 for(let y=((cam.y%gap)+gap)%gap;y<H;y+=gap){c.moveTo(0,y);c.lineTo(w,y)}
 c.lineWidth=.6;c.strokeStyle='#6999ca33';c.stroke()
 return step
}
function line(c,a,b,shade,width=1,dash=[]){
 c.beginPath();c.moveTo(...a);c.lineTo(...b)
 c.lineWidth=width;c.strokeStyle=shade;c.setLineDash(dash);c.stroke();c.setLineDash([])
}
function guide(c,frame,cam,w,h){
 const [x,y]=at(cam,[-frame.w/2,-frame.h/2]),[X,Y]=at(cam,[frame.w/2,frame.h/2])
 if(x>=0&&X<=w&&X-x>95&&y+22<h){
  line(c,[x,y+12],[X,y+12],ink.guide)
  for(const a of [x,X])line(c,[a,y+8],[a,y+16],ink.edge)
  const label=mm(frame.w)
  c.fillStyle='#112237';c.fillRect((x+X)/2-36,y+2,72,20)
  text(c,(x+X)/2,y+12,label)
 }
 if(Y>=0&&y<h&&y-Y>92&&x>22){
  c.save()
  c.translate(x-12,(y+Y)/2);c.rotate(-Math.PI/2)
  const d=(y-Y)*.5
  line(c,[-d,0],[d,0],ink.guide)
  for(const a of [-d,d])line(c,[a,-4],[a,4],ink.edge)
  c.fillStyle='#112237';c.fillRect(-36,-9,72,18)
  text(c,0,0,mm(frame.h))
  c.restore()
 }
}
function stage(c,state,cam,w,h,drag){
 const {field,layout,request,tool,guard,proof,view,layer}=state
 const {frame}=field
 const checking=view==='path'
 const step=backdrop(c,w,h,cam)
 draw(c,cam,field.front,'#445d79',ink.edge,1.3)
 if(!checking){
  draw(c,cam,field.lost,'#805742',ink.blocked)
  hatch(c,cam,field.lost,'#ffb77180')
  draw(c,cam,field.hidden,'#864850',ink.hidden)
  hatch(c,cam,field.hidden,'#ff9997a0')
  draw(c,cam,layout?.allowed,'#346963',ink.safe,.75)
 }
 const failed=new Set(proof?.cells.filter(p=>p.failures||p.checked<2).map(p=>p.id))
 const highlight=state.focus
 for(const item of layout?.cells||[]){
  const active=drag?.ids?.has(item.id)?drag.enabled:item.active
  if(checking&&!active)continue
  const on=item.id===highlight||!checking&&item.id===state.hover
  const shade=failed.has(item.id)?'#ff7588':on?'#fbdf93':ink.safe
  const fill=failed.has(item.id)?'#49283a':on?'#20476a':ink.cut
  draw(c,cam,[item.loop],active?fill:'#507d7d',active?shade:'#a8d7ce',on?2.3:1.1,active?[]:[4,3])
  if(!active&&cam.scale*layout.grid.width>16){
   const [x,y]=at(cam,[item.x,item.y])
   line(c,[x-3,y],[x+3,y],'#d2ecea',1.4);line(c,[x,y-3],[x,y+3],'#d2ecea',1.4)
  }
 }
 if(checking){
  if(layer){
   const z=layer.z-frame.origin[2]
   const y=clamp(at(cam,[0,z])[1],4,h-4)
   line(c,[0,y],[w,y],'#ffd47d',1.45,[7,3])
   c.fillStyle='#413323';c.fillRect(10,y-9,88,18)
   text(c,54,y,'Z '+mm(layer.z),'#ffd47d')
  }
  return
 }
 if(request?.window)draw(c,cam,[latticeGuard(request.window)],null,'#bfc4ff',1.7,[5,3])
 for(const [i,g] of (request?.guards||[]).entries()){
  const rings=[latticeGuard(g)]
  draw(c,cam,rings,'#8e623f95',guard===i?'#ffebc4':ink.guard,guard===i?2.25:1.25)
  hatch(c,cam,rings,'#f3c68399')
  areaLabel(c,cam,g,'S'+(i+1))
 }
 if(drag?.shape)draw(c,cam,[latticeGuard(drag.shape)],'#e4b47424',tool==='window'?'#d3d7ff':ink.guard,1.8,[5,3])
 guide(c,frame,cam,w,h)
 text(c,w-65,h-13,'Raster '+mm(step),'#a2bdd4',true,10)
}
const pathTone=(role,level)=>level===4?'#ff7488':level===3||level===7||role===8?'#f7b76c':
 level===2?'#dec177':role===1?'#8edbd7':role===2||role===3?'#5ea4be':'#6588ab'
function paths(c,state,cam,width,height){
 const {layer,field,before}=state
 if(!layer)return
 const {frame}=field,{strokes,holes}=layer
 const v=frame.standing?frame.n:frame.v,u=frame.u
 const [ox,oy]=frame.origin
 const point=(x,y)=>[(x-ox)*u[0]+(y-oy)*u[1],(x-ox)*v[0]+(y-oy)*v[1]]
 const p=(x,y)=>at(cam,point(x,y))
 if(frame.standing){
  const [a,b]=at(cam,[-frame.w/2,0]),[A,B]=at(cam,[frame.w/2,-frame.depth])
  c.lineWidth=1;c.strokeStyle='#799abd99';c.strokeRect(a,b,A-a,B-b)
 }
 c.lineCap='round'
 for(let i=0;i<strokes.length;i+=7){
  const x=p(strokes[i],strokes[i+1]),y=p(strokes[i+2],strokes[i+3])
  if(Math.max(x[0],y[0])<-12||Math.min(x[0],y[0])>width+12||
   Math.max(x[1],y[1])<-12||Math.min(x[1],y[1])>height+12)continue
  line(c,x,y,pathTone(strokes[i+5],strokes[i+6]),Math.max(.5,strokes[i+4]*cam.scale*.93))
 }
 c.lineCap='butt'
 for(const hole of holes){
  const shade=before?'#c5cfee':hole.failed?'#ff7789':'#8af4be'
  const ring=hole.inside.map(q=>point(...q))
  draw(c,cam,[ring],before?null:hole.failed?'#b82e5e70':'#2ca87534',shade,1,[3,3])
  if(!before){
   for(const side of ['left','right']){
    const t=side==='left'?hole.a:hole.b
    marker(c,...p(...t),2.6,hole[side]?'#aaf4b6':'#ff5166')
   }
  }
 }
 if(frame.standing)text(c,12,14,'Schnitt durch die Wand · '+mm(frame.depth)+' tief','#9bb9d2',false,10)
}
const shape=(tool,a,b)=>{
 if(tool==='circle'){
  const r=round(Math.hypot(a[0]-b[0],a[1]-b[1]))
  return r>=.12?{circle:true,x:a[0],y:a[1],r}:null
 }
 const box=latticeBox(...a,...b)
 return box.X-box.x>=.12&&box.Y-box.y>=.12?box:null
}
export class LatticeCanvas {
 constructor(canvas,events){
  this.canvas=canvas;this.events=events
  this.ctx=canvas.getContext('2d')
  this.watch=new ResizeObserver(()=>this.draw())
  this.watch.observe(canvas)
  this.fit();this.bind()
 }
 close(){this.watch.disconnect();cancelAnimationFrame(this.tick);this.closed=true}
 set(state){
  const prior=this.state
  this.state=state
  if(state.field!==prior?.field||state.view!==prior?.view)this.fit()
  this.draw()
 }
 fit(){
  this.cameras=[identity(),identity()]
  this.draw()
 }
 zoom(mult,x=this.w/2,y=this.h/2){
  if(!this.w)return
  const i=this.paneAt(y)
  const cam=this.cameras[i],start=cam.zoom
  cam.zoom=clamp(start*mult,.22,55)
  const dx=x-this.w/2,dy=y-(i?this.top+(this.h-this.top)/2:this.top/2)
  cam.x=dx-(dx-cam.x)*cam.zoom/start
  cam.y=dy-(dy-cam.y)*cam.zoom/start
  this.draw()
 }
 paneAt(y){return this.top<this.h&&y>this.top?1:0}
 schedule(){
  if(!this.tick)this.tick=requestAnimationFrame(()=>{this.tick=0;this.draw()})
 }
 camera(i,H,w,h,oy=0){
  const camera=this.cameras[i]
  const zoom=camera.zoom
  const scale=Math.max(.0001,Math.min((this.w-(i?32:75))/w,(H-(i?45:68))/h))*zoom
  return {x:this.w/2+camera.x,y:H/2+camera.y+oy*scale,scale}
 }
 draw(){
  if(!this.state||this.closed)return
  const {canvas:c,ctx:g,state}=this
  const ratio=Math.min(2,window.devicePixelRatio||1)
  const w=this.w=c.clientWidth,h=this.h=c.clientHeight
  if(w<20||h<20)return
  if(c.width!==Math.round(w*ratio)||c.height!==Math.round(h*ratio)){
   c.width=Math.round(w*ratio);c.height=Math.round(h*ratio)
  }
  g.setTransform(ratio,0,0,ratio,0,0)
  g.clearRect(0,0,w,h)
  const {field,view}=state
  if(!field)return
  const f=field.frame
  const split=view==='path'&&f.standing
  const H=this.top=split?Math.floor(h*.64):h
  this.cam=this.camera(0,H,f.w,f.h)
  if(view!=='path'||split){
   g.save();g.beginPath();g.rect(0,0,w,H);g.clip()
   stage(g,{...state,hover:this.hover},this.cam,w,H,this.drag)
   g.restore()
  }
  if(view==='path'){
   if(split){
    g.save()
    g.translate(0,H);g.beginPath();g.rect(0,0,w,h-H);g.clip()
    g.fillStyle='#0a1b2b';g.fillRect(0,0,w,h-H)
    paths(g,state,this.camera(1,h-H,f.w,f.depth,-f.depth/2),w,h-H)
    g.restore()
    line(g,[0,H],[w,H],'#537594')
   }else{
    backdrop(g,w,h,this.cam)
    paths(g,state,this.cam,w,h)
   }
  }
 }
 loc(e){
  const rect=this.canvas.getBoundingClientRect()
  const x=e.clientX-rect.x,y=e.clientY-rect.y
  const p=local(this.cam,x,y).map(round)
  return {x,y,p}
 }
 cell(p){return this.state.layout?.cells.find(q=>latticeContains(q.loop,...p))}
 find(p){return this.state.request?.guards.findIndex(g=>latticeContains(latticeGuard(g),...p))??-1}
 down(e){
  if(!this.cam||!this.state.field||this.drag)return
  const {view,tool,locked}=this.state
  const {x,y,p}=this.loc(e)
  const pane=this.paneAt(y)
  this.canvas.setPointerCapture(e.pointerId)
  const pan=e.button!==0||e.shiftKey||tool==='move'||pane||view==='path'&&!this.state.field.frame.standing
  if(pan){this.drag={pan:true,x,y,pane};return}
  if(locked)return
  if(view==='path'){
   this.events.height(this.state.field.frame.origin[2]+p[1])
   this.drag={layer:true}
   return
  }
  const i=this.find(p)
  if(tool==='erase'){if(i>=0)this.events.remove(i);else this.events.warn('Zum Entfernen eine orange Schutzzone anklicken.');return}
  if(tool==='cell'){
   if(i>=0){this.events.pick(i);return}
   const item=this.cell(p)
   if(!item){this.events.warn('Eine vollständige Zelle treffen oder ein Schutzfeld aufziehen.');return}
   this.drag={ids:new Set([item.id]),enabled:!item.active}
  }else this.drag={tool,start:p}
  this.draw()
 }
 move(e){
  if(!this.cam||!this.state.field)return
  const {x,y,p}=this.loc(e)
  const d=this.drag
  if(d?.pan){
   const cam=this.cameras[d.pane]
   cam.x+=x-d.x;cam.y+=y-d.y
   d.x=x;d.y=y
  }else if(d?.layer){
   this.events.height(this.state.field.frame.origin[2]+p[1])
  }else if(this.state.view==='path')return
  else{
   const item=this.cell(p)
   this.hover=item?.id
   if(d?.ids&&item)d.ids.add(item.id)
   if(d?.start)d.shape=shape(d.tool,d.start,p)
   const {shape:q}=d||{}
   const detail=q?q.circle?' · Radius '+mm(q.r):' · '+fmt(q.X-q.x,2)+' × '+mm(q.Y-q.y):
    item?' · Zelle '+(item.active?'ausschalten':'einschalten'):''
   this.events.status('U '+mm(p[0])+' · V '+mm(p[1])+detail)
  }
  this.schedule()
 }
 finish(commit){
  const drag=this.drag
  this.drag=null
  if(commit&&drag){
   if(drag.ids)this.events.cells(drag.ids,drag.enabled)
   if(drag.shape)this.events.shape(drag.tool,drag.shape)
   else if(drag.start)this.events.warn('Mit gedrückter Maustaste eine Fläche aufziehen.')
  }
  this.draw()
 }
 bind(){
  const c=this.canvas
  c.addEventListener('contextmenu',e=>e.preventDefault())
  c.addEventListener('pointerdown',e=>this.down(e))
  c.addEventListener('pointermove',e=>this.move(e))
  c.addEventListener('pointerup',()=>this.finish(true))
  c.addEventListener('pointercancel',()=>this.finish(false))
  c.addEventListener('pointerleave',()=>{this.hover=null;this.events.status();this.draw()})
  c.addEventListener('wheel',e=>{
   e.preventDefault()
   if(!this.cam)return
   const {x,y}=this.loc(e)
   this.zoom(Math.exp(-clamp(e.deltaY,-150,150)*.002),x,y)
  },{passive:false})
 }
}
