import {fmt} from './base.mjs'
import {corners,exclusions,within} from '../core/bed.mjs'
import {earShape,earBox} from '../core/ears-shape.mjs'
import {nearestEar,checkEar} from '../core/ears-outline.mjs'

const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
function pathFor(loops){
 const path=new Path2D()
 for(const p of loops){
  path.moveTo(...p[0])
  for(let i=1;i<p.length;i++)path.lineTo(...p[i])
  path.closePath()
 }
 return path
}
function disc(x,y,r){
 const path=new Path2D()
 path.arc(x,y,r,0,Math.PI*2)
 return path
}
function bodyColor(role){
 if(role===12)return '#ffc279'
 if(role===13)return '#da8fa6'
 if(role===10||role===11)return '#9b91d7'
 if(role===1||role===3)return '#91caec'
 if(role===2)return '#6faacb'
 return '#507e9f'
}
function pathGroups(paths){
 const rows=new Map()
 for(let i=0;i<paths.length;i+=7){
  const w=Math.round(paths[i+4]*1000)/1000,role=paths[i+5]
  const color=bodyColor(role),key=color+w
  if(!rows.has(key))rows.set(key,{path:new Path2D(),w,color})
  const path=rows.get(key).path
  path.moveTo(paths[i],paths[i+1]);path.lineTo(paths[i+2],paths[i+3])
 }
 return [...rows.values()]
}

export class EarScene{
 constructor(canvas,actions){
  this.canvas=canvas;this.actions=actions
  this.static=document.createElement('canvas')
  this.groups=new WeakMap()
  this.events=new AbortController()
  this.observer=new ResizeObserver(()=>this.resize())
  this.observer.observe(canvas)
  this.bind();this.resize()
 }
 close(){
  this.observer.disconnect();this.events.abort()
  cancelAnimationFrame(this.frame)
 }
 bind(){
  const c=this.canvas
  const on=(key,fn)=>c.addEventListener(key,fn,{signal:this.events.signal,passive:false})
  on('wheel',e=>{
   if(!this.camera)return
   e.preventDefault()
   this.zoom(Math.exp(-clamp(e.deltaY,-600,600)*.0015),this.css(e))
  })
  on('contextmenu',e=>e.preventDefault())
  on('pointerdown',e=>this.down(e))
  on('pointermove',e=>this.move(e))
  on('pointerup',e=>this.up(e))
  on('pointerleave',()=>{if(!this.drag)this.clearHover()})
  on('pointercancel',()=>{this.drag=null;this.clearHover()})
  on('dblclick',e=>{if(this.state?.view!=='edit')this.zoom(1.7,this.css(e))})
 }
 get canEdit(){return this.state&&!this.state.locked&&this.state.view==='edit'}
 resize(){
  const r=this.canvas.getBoundingClientRect()
  if(r.width<10||r.height<10)return
  this.w=r.width;this.h=r.height;this.res=Math.min(devicePixelRatio||1,2.4)
  for(const c of [this.static,this.canvas]){
   c.width=Math.round(this.w*this.res);c.height=Math.round(this.h*this.res)
  }
  if(!this.userView)this.fit(false)
  this.request(true)
 }
 set(state){
  const prev=this.state
  this.state=state
  if(prev?.layout!==state.layout&&state.layout){
   this.islands=state.layout.islands.map(i=>pathFor([i.outer,...i.holes]))
   if(!this.userView)this.fit(false)
  }
  if(prev?.points!==state.points||state.locked||state.view!=='edit')this.clearHover()
  this.request(prev?.paths!==state.paths||prev?.view!==state.view||prev?.design!==state.design||prev?.layout!==state.layout)
 }
 fit(user=true,only=null){
  const {layout,points}=this.state||{}
  if(!layout||!this.w)return
  const boxes=only?[earBox(earShape(only),2)]:layout.islands.map(i=>i.bounds).concat(points.map(p=>earBox(earShape(p))))
  const x=Math.min(...boxes.map(b=>b.minX)),y=Math.min(...boxes.map(b=>b.minY))
  const X=Math.max(...boxes.map(b=>b.maxX)),Y=Math.max(...boxes.map(b=>b.maxY))
  const pad=only?4:points.length?8:21
  const k=Math.min(65,Math.max(.05,Math.min((this.w-64)/(X-x+pad),(this.h-65)/(Y-y+pad))))
  this.camera={x:(x+X)/2,y:(y+Y)/2,k}
  this.userView=user;this.request(true)
 }
 css(e){
  const b=this.canvas.getBoundingClientRect()
  return {x:e.clientX-b.left,y:e.clientY-b.top}
 }
 world(p){
  const c=this.camera
  return {x:c.x+(p.x-this.w*.5)/c.k,y:c.y-(p.y-this.h*.5)/c.k}
 }
 screen(p){
  const c=this.camera
  return {x:this.w*.5+(p.x-c.x)*c.k,y:this.h*.5-(p.y-c.y)*c.k}
 }
 zoom(factor,around={x:this.w/2,y:this.h/2}){
  if(!this.camera)return
  const c=this.camera,before=this.world(around)
  c.k=clamp(c.k*factor,.04,110)
  const after=this.world(around)
  c.x+=before.x-after.x;c.y+=before.y-after.y
  this.userView=true;this.clearHover();this.request(true)
 }
 hit(p){
  const candidates=[]
  for(const point of this.state.points){
   const s=earShape(point)
   const d=Math.min(dist(this.screen(point),p),dist(this.screen({x:s.cx,y:s.cy}),p))
   if(d<15)candidates.push({d,id:point.id})
  }
  const marker=candidates.sort((a,b)=>a.d-b.d)[0]
  if(marker)return marker.id
  const {x,y}=this.world(p)
  return this.state.design?.items.find(i=>i.loops.reduce((inside,loop)=>inside!==within(x,y,loop),false))?.point.id
 }
 down(e){
  if(!this.camera||this.drag||e.button>2)return
  e.preventDefault()
  const at=this.css(e),id=this.hit(at)
  if(e.button===2){if(this.canEdit&&id)this.actions.remove(id);return}
  const move=this.canEdit&&e.button===0&&!e.shiftKey
  const press=move&&!id?this.project(at):null
  const pan=!move||!press&&!id
  const anchor=id&&this.screen(this.state.points.find(p=>p.id===id))
  const delta=anchor&&dist(anchor,at)>10?{x:anchor.x-at.x,y:anchor.y-at.y}:null
  this.drag={at,id,pan,press,delta,camera:{...this.camera},pointer:e.pointerId}
  this.canvas.setPointerCapture(e.pointerId)
  this.canvas.style.cursor=pan?'grabbing':'crosshair'
 }
 move(e){
  if(!this.camera)return
  const at=this.css(e),g=this.drag
  if(g){
   if(g.pointer!==e.pointerId)return
   if(dist(at,g.at)>4)g.moved=true
   if(g.pan){
    const c=g.camera
    this.camera={k:c.k,x:c.x-(at.x-g.at.x)/c.k,y:c.y+(at.y-g.at.y)/c.k}
    this.userView=true;this.clearHover();this.request(true)
    return
   }
   if(!g.moved)return
  }
  if(!this.canEdit)return
  const id=!g&&this.hit(at)
  const value=id?null:this.dragTarget(at,g)
  this.canvas.style.cursor=id?'grab':value?'crosshair':'move'
  this.hover=value
  if(id)this.actions.status('Haftohr '+id+' · Ziehen verschiebt, Rechtsklick entfernt')
  else if(value){
   const p=value.point
   const label=(value.error||((value.corner?'Ecke':'Kante')+' · X '+fmt(p.x,2)+'  Y '+fmt(p.y,2)+' mm'))
   this.actions.status(label,!!value.error)
  }else if(g?.id)this.actions.status('Zum Verschieben auf eine Außenkante ziehen.',true)
  else this.actions.status()
  this.request()
 }
 up(e){
  const g=this.drag
  if(!g||g.pointer!==e.pointerId)return
  this.drag=null
  if(this.canvas.hasPointerCapture(e.pointerId))this.canvas.releasePointerCapture(e.pointerId)
  this.canvas.style.cursor=this.canEdit?'crosshair':'grab'
  this.clearHover()
  if(!this.canEdit||g.pan)return
  if(g.id&&!g.moved){this.actions.select(g.id);return}
  const p=g.moved?this.dragTarget(this.css(e),g):g.press
  if(!p||p.error){this.actions.warn(p?.error||'Einen Kontakt an der Außenkante wählen.');return}
  this.actions.place(p.point,!!g.id)
 }
 dragTarget(at,g){
  if(g?.delta){
   const offset=this.project({x:at.x+g.delta.x,y:at.y+g.delta.y},g.id)
   if(offset)return offset
  }
  return this.project(at,g?.id)
 }
 project(at,id){
  const {layout,points,snap,style,next}=this.state
  const k=this.camera.k
  const hit=nearestEar(layout,this.world(at),snap?Math.min(4,16/k):0,Math.min(7,28/k))
  if(!hit)return
  const preset=id?points.find(p=>p.id===id):style
  const point={...preset,...hit,id:id||next}
  try{return {point:checkEar(layout,point,points.filter(p=>p.id!==id)),corner:hit.corner}}
  catch(e){return {point,error:e.message}}
 }
 clearHover(){
  this.hover=null
  this.actions.status()
  this.request()
 }
 request(base=false){
  if(base)this.dirty=true
  if(this.frame)return
  this.frame=requestAnimationFrame(()=>{
   this.frame=null
   if(this.dirty){this.drawBase();this.dirty=false}
   this.drawOverlay()
  })
 }
 transform(c){
  const {x,y,k}=this.camera
  c.setTransform(this.res*k,0,0,-this.res*k,this.res*(this.w*.5-k*x),this.res*(this.h*.5+k*y))
 }
 screenSpace(c){c.setTransform(this.res,0,0,this.res,0,0)}
 drawBase(){
  const c=this.static.getContext('2d')
  c.resetTransform();c.clearRect(0,0,this.static.width,this.static.height)
  if(!this.state?.layout||!this.camera)return
  const {layout,paths,view,design}=this.state
  const {bed,tools,tower}=layout,{k}=this.camera
  this.transform(c)
  const area=pathFor([bed.rectangle?corners(bed):bed.area])
  c.save()
  c.clip(area)
  c.fillStyle='#213246';c.fill(area)
  const pitch=k>28?1:k>12?2:k>4?5:k>.8?10:50
  const lo=this.world({x:0,y:this.h}),hi=this.world({x:this.w,y:0})
  for(const q of [pitch,pitch*5]){
   c.beginPath()
   for(let x=Math.ceil(lo.x/q)*q;x<hi.x;x+=q){c.moveTo(x,lo.y);c.lineTo(x,hi.y)}
   for(let y=Math.ceil(lo.y/q)*q;y<hi.y;y+=q){c.moveTo(lo.x,y);c.lineTo(hi.x,y)}
   c.lineWidth=.85/k;c.strokeStyle=q===pitch?'#8dc6ef1c':'#8dc6ef24';c.stroke()
  }
  c.restore()
  c.lineWidth=1.5/k;c.strokeStyle='#8cabc8';c.stroke(area)
  for(const polygon of exclusions(bed,tools).concat(tower?[corners(tower)]:[])){
   const zone=pathFor([polygon])
   c.fillStyle='#eb688938';c.fill(zone);c.strokeStyle='#df8397';c.setLineDash([6/k,5/k]);c.stroke(zone);c.setLineDash([])
  }
  if(view==='edit'||!paths){
   for(const p of this.islands){
    c.fillStyle='#355572';c.fill(p,'evenodd')
    c.strokeStyle='#75a2bf';c.lineWidth=1.5/k;c.stroke(p)
   }
  }
  if(paths){
   let groups=this.groups.get(paths)
   if(!groups){groups=pathGroups(paths);this.groups.set(paths,groups)}
   const paint=(pad=false)=>{
    c.lineCap=c.lineJoin='round'
    for(const g of groups){
     c.lineWidth=g.w;c.strokeStyle=pad?'#ffc279':g.color;c.stroke(g.path)
     if(g.w*k>1.8){
      c.strokeStyle='#152d4668';c.lineWidth=Math.min(.16*g.w,1/k);c.stroke(g.path)
     }
    }
   }
   c.globalAlpha=view==='edit'?.37:1
   paint()
   c.globalAlpha=1
   if(view==='ours'&&design){
    const sheet=design.items.filter(x=>x.mesh)
    if(sheet.length){
     c.save();c.clip(pathFor(sheet.flatMap(x=>x.loops)),'evenodd');paint(true);c.restore()
    }
   }
  }
  if(view==='edit')for(const p of this.islands){
   c.lineWidth=1.5/k;c.strokeStyle='#94c1df';c.stroke(p)
  }
  this.screenSpace(c)
  const distance=[.5,1,2,5,10,20,50,100,200,500].find(v=>v*k>=48)||500
  const sx=21,sy=this.h-23
  c.lineWidth=1.6;c.strokeStyle='#e2edfb';c.fillStyle='#e2edfb';c.font='500 11px system-ui'
  c.textAlign='left';c.textBaseline='alphabetic'
  c.beginPath();c.moveTo(sx,sy-5);c.lineTo(sx,sy);c.lineTo(sx+distance*k,sy);c.lineTo(sx+distance*k,sy-5);c.stroke()
  c.fillText(fmt(distance,1)+' mm',sx,sy-9)
  c.textAlign='right';c.fillStyle='#a5c1dc';c.fillText('X →    Y ↑',this.w-19,sy)
 }
 drawOverlay(){
  const c=this.canvas.getContext('2d')
  c.resetTransform();c.clearRect(0,0,this.canvas.width,this.canvas.height);c.drawImage(this.static,0,0)
  if(!this.camera||!this.state?.layout)return
  const {layout,points,selected,design,view,snap}=this.state
  const {k}=this.camera
  this.transform(c)
  if(view==='edit'&&snap){
   for(const island of layout.islands)for(const p of island.corners){
    const circle=disc(p.x,p.y,4.7/k)
    c.fillStyle='#c2dfe9';c.fill(circle);c.lineWidth=1.8/k;c.strokeStyle='#2f5773';c.stroke(circle)
   }
  }
  if(view!=='edit'&&view!=='ours'){
   if(this.state.coverage){
    this.screenSpace(c)
    c.font='700 11px system-ui';c.textAlign='center';c.textBaseline='middle'
    for(const result of this.state.coverage.points){
     const p=points.find(p=>p.id===result.id)
     if(!p)continue
     const q=this.screen(p),pin=disc(q.x,q.y,10)
     c.fillStyle=result.hit?'#74ead1':'#ff9da8'
     c.strokeStyle='#172c44';c.lineWidth=1.6;c.fill(pin);c.stroke(pin)
     c.fillStyle='#132436';c.fillText(String(p.id),q.x,q.y+.3)
    }
   }
   return
  }
  const paint=(p,hover=false)=>{
   const s=earShape(p),active=selected===p.id
   const color=hover&&this.hover.error?'#ff8b89':active||hover?'#5df0ce':'#ffc17d'
   const raw=disc(s.cx,s.cy,s.r)
   if(s.neckPath.length)raw.addPath(pathFor([s.neckPath]))
   const loops=(!hover&&design)?.items?.find(i=>i.point.id===p.id)?.loops
   const shape=loops?pathFor(loops):raw
   if(view==='ours'){
    if(active&&this.state.highlight){
     c.strokeStyle='#76f9d6';c.lineWidth=1.5/k
     c.setLineDash([5/k,5/k]);c.stroke(shape);c.setLineDash([])
    }
    return
   }
   c.fillStyle=color+(hover?'44':'75');c.fill(shape,loops?'evenodd':'nonzero')
   c.lineWidth=(active?2.3:1.75)/k;c.strokeStyle=color
   if(hover)c.setLineDash([5/k,4/k])
   c.stroke(shape);c.setLineDash([])
   c.strokeStyle=color+'91';c.lineWidth=1/k;c.setLineDash([3/k,4/k]);c.stroke(disc(s.cx,s.cy,s.r));c.setLineDash([])
   if(s.advance>0){
    c.strokeStyle=color;c.lineWidth=1.75/k;c.beginPath();c.moveTo(s.x,s.y);c.lineTo(s.cx,s.cy);c.stroke()
    c.fillStyle=color;c.fill(disc(s.x,s.y,4.5/k))
   }
   if(hover)return
   this.screenSpace(c)
   const pos=this.screen({x:s.cx,y:s.cy})
   c.fillStyle=color;c.strokeStyle='#132b3f';c.lineWidth=2
   const pin=disc(pos.x,pos.y,12)
   c.fill(pin);c.stroke(pin)
   c.fillStyle='#102236';c.font='700 12px system-ui';c.textAlign='center';c.textBaseline='middle'
   c.fillText(String(s.id),pos.x,pos.y+.4)
   this.transform(c)
  }
  for(const point of points)paint(point)
  if(this.hover&&view==='edit')paint(this.hover.point,true)
 }
}
