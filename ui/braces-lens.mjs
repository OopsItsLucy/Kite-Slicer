import {clamp,fmt} from './base.mjs'

// Real XY strokes from the verified native job. The green overlay is the
// very same raster used by the local area calculation, including seams.
export class BraceLens{
 constructor(canvas){
  this.canvas=canvas
  this.zoom=1;this.x=0;this.y=0
  this.watch=new ResizeObserver(()=>this.draw())
  this.watch.observe(canvas)
  canvas.addEventListener('wheel',e=>{
   e.preventDefault()
   const factor=Math.exp(-e.deltaY*.002),old=this.zoom
   this.zoom=clamp(old*factor,.6,12)
   this.x=this.x-(e.offsetX-canvas.clientWidth/2-this.x)*(this.zoom/old-1)
   this.y=this.y-(e.offsetY-canvas.clientHeight/2-this.y)*(this.zoom/old-1)
   this.draw()
  },{passive:false})
  canvas.onpointerdown=e=>{
   this.drag={x:e.clientX-this.x,y:e.clientY-this.y,id:e.pointerId}
   canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove=e=>{
   if(this.drag?.id!==e.pointerId)return
   this.x=e.clientX-this.drag.x;this.y=e.clientY-this.drag.y
   this.draw()
  }
  canvas.onpointerup=canvas.onpointercancel=()=>{this.drag=null}
  canvas.ondblclick=()=>this.reset()
 }
 reset(){
  this.x=0;this.y=0;this.zoom=1;this.draw()
 }
 set(check,mode){
  const next=check!==this.check
  this.check=check
  this.mode=mode
  if(next)this.reset()
  else this.draw()
 }
 draw(){
  const {check,canvas,mode}=this
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!check||!w||!h)return
  const dpr=Math.min(2,window.devicePixelRatio||1)
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
  const c=canvas.getContext('2d'),{box,lower,before,model,cap,gain,step}=check.trace
  const size=box.maxX-box.minX
  const px=this.zoom*Math.min(w*.92,h*.87)/size
  this.x=clamp(this.x,-size*px*.5,size*px*.5)
  this.y=clamp(this.y,-size*px*.5,size*px*.5)
  const cx=(box.minX+box.maxX)/2,cy=(box.minY+box.maxY)/2
  c.setTransform(dpr,0,0,dpr,0,0)
  c.save()
  c.translate(w*.5+this.x,h*.5+this.y)
  c.scale(px,-px);c.translate(-cx,-cy)
  const tick=px<9?5:px<140?1:.2
  const rx=w/px/2+Math.abs(this.x/px),ry=h/px/2+Math.abs(this.y/px)
  c.lineWidth=.85/px;c.strokeStyle='#87aac928'
  c.beginPath()
  for(let i=Math.floor((cx-rx)/tick);i<=(cx+rx)/tick;i++){c.moveTo(i*tick,cy-ry);c.lineTo(i*tick,cy+ry)}
  for(let i=Math.floor((cy-ry)/tick);i<=(cy+ry)/tick;i++){c.moveTo(cx-rx,i*tick);c.lineTo(cx+rx,i*tick)}
  c.stroke()
  const strokes=(p,fill,edge)=>{
   c.lineCap='round'
   for(let pass=0;pass<2;pass++){
    c.strokeStyle=pass?fill:edge
    for(let i=0;i<p.length;i+=5){
     c.lineWidth=pass?Math.max(.45*p[i+4],p[i+4]-1.2/px):p[i+4]
     c.beginPath();c.moveTo(p[i],p[i+1]);c.lineTo(p[i+2],p[i+3]);c.stroke()
    }
   }
  }
  if(mode==='before')strokes(before,'#74ace6','#2c5478')
  if(mode==='model'||mode==='both'){
   strokes(lower,'#516079','#293d53')
   strokes(model,'#669fde','#315276')
  }
  if(mode==='cap'||mode==='both'){
   strokes(cap,'#f1ae62','#975520')
   if(mode==='both'){
    c.fillStyle='#73efca'
    c.beginPath()
    for(let i=0;i<gain.length;i+=3)c.rect(gain[i],gain[i+1],gain[i+2],step)
    c.fill()
   }
  }
  c.restore()
  const n=[.05,.1,.2,.5,1,2,5,10,20,50].filter(t=>t*px<=100).at(-1)||.05
  c.fillStyle='#111f31da'
  c.beginPath();c.roundRect(12,h-45,24+n*px,34,7);c.fill()
  c.fillStyle=c.strokeStyle='#dfecfa'
  c.textAlign='center';c.font='11px system-ui'
  c.fillText(fmt(n,2)+' mm',24+n*px/2,h-30)
  c.beginPath();c.moveTo(24,h-24);c.lineTo(24,h-20);c.lineTo(24+n*px,h-20);c.lineTo(24+n*px,h-24)
  c.lineWidth=1.5;c.stroke()
 }
 close(){this.watch.disconnect()}
}
