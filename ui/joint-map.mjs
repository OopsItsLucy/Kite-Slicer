import {$,fmt,clamp} from './base.mjs'
import {inside} from '../core/joint.mjs'
import {scaleTick} from '../core/imprint.mjs'
const num=n=>Math.round(n*10000)/10000
const path=loops=>loops.map(loop=>'M'+loop.map(([x,y])=>num(x)+' '+num(-y)).join('L')+'Z').join('')
const color=['#62bdff','#51dfbb','#f6bd6d']
export const jointColors=color
// SVG keeps the section selectable at any zoom. Work in U, -V here since
// positive SVG Y points down, then invert once at the pointer boundary.
export class SectionMap{
 constructor(host,change,select){
  this.host=host
  this.update=change
  this.pick=select
  this.zoom=1
  host.innerHTML='<svg tabindex="0" role="application" aria-label="Schnittfläche mit verschiebbaren Verbindern" xmlns="http://www.w3.org/2000/svg"></svg>'
  const el=this.el=$('svg',host)
  el.oncontextmenu=e=>e.preventDefault()
  const toMap=e=>{
   const matrix=el.getScreenCTM()
   if(!matrix)return [0,0]
   const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse())
   return [point.x,-point.y]
  }
  el.onpointerdown=e=>{
   if(!this.plan)return
   const pt=toMap(e)
   const marker=e.target.closest('[data-pin]')
   const i=e.button===0&&marker?+marker.dataset.pin:-1
   if(i>=0){
    this.selected=i
    this.pick(i)
    this.drawPins()
   }
   this.drag={id:e.pointerId,i,pt,center:i<0?[this.x,this.y]:[...this.points[i]],screen:[e.clientX,e.clientY],moved:false,button:e.button}
   el.setPointerCapture(e.pointerId)
  }
  el.onpointermove=e=>{
   const t=this.drag
   if(!t||t.id!==e.pointerId)return
   const [u,v]=toMap(e)
   if(Math.hypot(e.clientX-t.screen[0],e.clientY-t.screen[1])>2)t.moved=true
   if(!t.moved)return
   if(t.i>=0){
    const place=(val,i)=>Math.round((val+t.center[i]-t.pt[i])*(e.shiftKey?1:100))/(e.shiftKey?1:100)
    this.points[t.i]=[place(u,0),place(v,1)]
    this.drawPins()
    this.update(this.points,t.i,false)
   }else if(t.moved){
    this.x+=t.pt[0]-u;this.y+=v-t.pt[1]
    this.frame()
   }
  }
  el.onpointerup=e=>{
   const t=this.drag
   if(!t||t.id!==e.pointerId)return
   this.drag=null
   if(t.i<0&&!t.moved&&t.button===0&&this.points.length){
    this.points[this.selected]=toMap(e).map(x=>Math.round(x*100)/100)
    this.drawPins()
    this.update(this.points,this.selected,true)
   }else if(t.i>=0&&t.moved)this.update(this.points,t.i,true)
  }
  el.onlostpointercapture=el.onpointercancel=()=>{
   if(this.drag?.i>=0)this.update(this.points,this.drag.i,true)
   this.drag=null
  }
  el.onwheel=e=>{
   if(!this.plan)return
   e.preventDefault()
   const [u,v]=toMap(e)
   const z=clamp(this.zoom*Math.exp(clamp(-e.deltaY*.0019,-.6,.6)),.6,24)
   this.x=u+(this.x-u)*this.zoom/z
   this.y=-v+(this.y+v)*this.zoom/z
   this.zoom=z
   this.frame()
  }
  el.onkeydown=e=>{
   if(!this.points?.length)return
   const delta={ArrowDown:[0,-1],ArrowUp:[0,1],ArrowRight:[1,0],ArrowLeft:[-1,0]}[e.key]
   if(!delta)return
   e.preventDefault()
   const k=this.selected
   this.points[k]=this.points[k].map((p,i)=>Math.round((p+delta[i]*(e.shiftKey?1:.1))*100)/100)
   this.drawPins()
   this.update(this.points,k,true)
  }
 }
 set(plan,index,reset){
  this.plan=plan
  this.points=plan.centers.map(p=>[...p])
  this.selected=clamp(index,0,Math.max(0,this.points.length-1))
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
  for(const loop of plan.outline)for(const [x,y] of loop){
   x0=Math.min(x,x0);x1=Math.max(x,x1)
   y0=Math.min(y,y0);y1=Math.max(y,y1)
  }
  const span=this.span=Math.max(2,x1-x0,y1-y0)
  const pad=span*.145
  this.width=x1-x0+2*pad
  this.height=y1-y0+2*pad
  this.middle=[(x1+x0)/2,-(y1+y0)/2]
  const line=span*.002,text=span*.025
  const tick=scaleTick(span/15)
  const guide=plan.joint.count?'<path class="joint-ok-area" fill-rule="evenodd" d="'+path(plan.allowed)+'" stroke-width="'+line+'"/>':''
  const w=y0-pad*.38,h=x0-pad*.38
  this.el.innerHTML='<defs><pattern id="joint-grid" width="'+tick+'" height="'+tick+'" patternUnits="userSpaceOnUse"><path d="M0 '+tick+'V0H'+tick+'" fill="none" stroke="var(--stroke)" stroke-width="'+line*.8+'"/></pattern></defs>'+
   '<rect x="'+(x0-span*3)+'" y="'+(-y1-span*3)+'" width="'+span*7+'" height="'+span*7+'" fill="url(#joint-grid)"/>'+
   '<path class="joint-material" fill-rule="evenodd" stroke-width="'+(line*1.35)+'" d="'+path(plan.outline)+'"/>'+guide+
   '<path d="M'+x0+' '+(-w)+'h'+(x1-x0)+'M'+h+' '+(-y0)+'v'+(y0-y1)+'" stroke="var(--dim)" stroke-width="'+line+'"/>'+
   '<g font-size="'+text+'" fill="var(--muted)" text-anchor="middle" font-weight="570"><text x="'+this.middle[0]+'" y="'+(-w+text*1.75)+'">U · '+fmt(x1-x0,2)+' mm</text><text transform="translate('+(h-text)+' '+this.middle[1]+')rotate(-90)">V · '+fmt(y1-y0,2)+' mm</text></g>'+
   '<g class="joint-points"></g>'
  if(reset||this.x==null)this.reset()
  else this.frame()
  this.drawPins()
 }
 reset(){
  if(!this.middle)return
  this.zoom=1;[this.x,this.y]=this.middle;this.frame()
 }
 frame(){
  const w=this.width/this.zoom,h=this.height/this.zoom
  this.el.setAttribute('viewBox',[this.x-w/2,this.y-h/2,w,h].join(' '))
 }
 drawPins(){
  const plan=this.plan,j=plan.joint
  const r=(j.diameter+j.play)/2,n=j.profile==='hex'?6:j.profile==='square'?4:64
  const lines=Array.from({length:n},(_,i)=>{
   const a=(i*2+(n===64?0:1))*Math.PI/n
   return [num(Math.cos(a)*j.radius),num(Math.sin(a)*j.radius)].join(',')
  }).join(' ')
  const t=this.span*.0023
  $('.joint-points',this.el).innerHTML=this.points.map(([x,y],i)=>{
   const ok=inside(plan.allowed,[x,y])&&this.points.every((p,k)=>i===k||Math.hypot(x-p[0],y-p[1])>=j.gap)
   const size=Math.max(t*6,r*.85)
   const selected=i===this.selected
   return '<g transform="translate('+x+' '+(-y)+')" data-pin="'+i+'" style="color:'+(ok?color[2]:'var(--bad)')+'">'+
    '<circle r="'+Math.max(r,t*11)+'" fill="transparent"/>'+
    '<circle fill="none" r="'+j.keep+'" stroke="currentColor" stroke-dasharray="'+t*3+' '+t*2+'" stroke-width="'+t+'" opacity="'+(selected?1:.6)+'"/>'+
    '<polygon points="'+lines+'" fill="currentColor" fill-opacity="'+(selected?1:.8)+'" stroke="'+(selected?'var(--text)':'var(--base)')+'" stroke-width="'+t*(selected?2:1)+'"/>'+
    '<text text-anchor="middle" dominant-baseline="central" fill="#17181a" font-size="'+size+'" font-weight="740">'+(i+1)+'</text></g>'
  }).join('')
 }
}
