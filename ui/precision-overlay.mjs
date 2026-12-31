import {fmt,h} from './base.mjs'
import {along,basis,bounded} from '../core/precision-math.mjs'
import {placePoint,rotateVector} from '../core/precision-align.mjs'

export const inks=['#3eddb8','#ffb76a','#b79aff','#f8fbff']
const text=(p,s,cls='')=>'<text class="'+cls+'" x="'+p[0]+'" y="'+p[1]+'">'+h(s)+'</text>'
const line=(a,b,cls='')=>'<line class="'+cls+'" x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'"/>'
const circle=(p,r,cls='')=>'<circle class="'+cls+'" cx="'+p[0]+'" cy="'+p[1]+'" r="'+r+'"/>'
const point=p=>p[0]+','+p[1]
const path=(list,cls='',close=false)=>'<path class="'+cls+'" d="M'+list.map(point).join('L')+(close?'Z':'')+'"/>'
const shift=(p,x,y)=>[p[0]+x,p[1]+y]
const inside=(p,w,h,extra=0)=>p[0]>=-extra&&p[0]<=w+extra&&p[1]>=-extra&&p[1]<=h+extra
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
function ring(center,axis,r,screen){
 const {u,v}=basis(axis)
 const out=[]
 for(let i=0;i<64;i++){
  const t=i*Math.PI/32
  out.push(screen(along(along(center,u,r*Math.cos(t)),v,r*Math.sin(t))))
 }
 return path(out,'pr-circle',true)
}
function moved(f,pose){
 if(!pose||!f)return f
 const result={...f}
 for(const key of ['point','center','a','b'])if(f[key])result[key]=placePoint(pose,f[key])
 for(const key of ['normal','direction'])if(f[key])result[key]=rotateVector(pose.rows,f[key])
 return result
}
function chip(center,label,width,height){
 const size=Math.max(54,label.length*7.5+17)
 const x=bounded(center[0],size/2+5,width-size/2-5),y=bounded(center[1],16,height-18)
 return '<g class="pr-dim-label"><rect x="'+(x-size/2)+'" y="'+(y-13)+'" width="'+size+'" height="26" rx="7"/>'+
  text([x,y+.6],label)+'</g>'
}

export function precisionOverlay({width,height,screen,reference,pixel,anchors,hover,pose,readout,centers,colors=inks,showNormal=false}){
 const shapes=[],pins=[],labels=[]
 function mark(f,id){
  if(!f)return
  const p=screen(f.point),color=colors[id]
  let geometry=''
  if(f.a&&f.b){
   const a=screen(f.a),b=screen(f.b)
   geometry+=line(a,b,f.kind==='axis'?'pr-axis':'pr-edge')+circle(a,3,'pr-dot')+circle(b,3,'pr-dot')
   if(f.kind==='axis'&&f.perpendicularEnds){
    geometry+=ring(f.a,f.direction,f.radius,screen)
    geometry+=ring(f.b,f.direction,f.radius,screen)
   }
  }
  if(f.kind==='circle')geometry+=ring(f.point,f.normal,f.radius,screen)
  if(showNormal&&f.normal){
   const end=screen(along(f.point,f.normal,32*pixel))
   if(length(p,end)>12)geometry+=line(p,end,'pr-axis')+circle(end,2,'pr-dot')
  }
  if(f.radius)geometry+=line(shift(p,-8,0),shift(p,8,0))+line(shift(p,0,-8),shift(p,0,8))
  shapes.push('<g style="color:'+color+'">'+geometry+'</g>')
  if(!inside(p,width,height,10))return
  const key=id<3?'ABC'[id]:''
  const dx=id===0||p[0]>width-42?-22:22
  const dy=id===2||p[1]<40?22:-22
  let pin=circle(p,id===3?6:5,'pr-hit')+circle(p,1.8,'pr-dot')
  if(key){
   const end=[bounded(p[0]+dx,12,width-12),bounded(p[1]+dy,12,height-12)]
   pin+=line(p,end,'pr-thread')+circle(end,10,'pr-tag')+text(shift(end,0,.7),key,'pr-letter')
  }
  pins.push('<g style="color:'+color+'">'+pin+'</g>')
 }
 for(const p of centers||[])if(inside(p,width,height,3))shapes.push(circle(p,3.8,'pr-center'))
 const placed=anchors.map((a,i)=>i===0?moved(a,pose):a)
 for(let i=0;i<placed.length;i++)mark(placed[i],i)
 if(hover)mark(hover,3)
 if(readout){
  const r=readout
  if(r.arc){
   shapes.push(path(placed.map(x=>screen(x.point)),'pr-guide'))
   if(r.arc.length){
    const arc=r.arc.map(screen)
    shapes.push(path(arc,'pr-measure'))
    labels.push(chip(shift(arc[Math.floor(arc.length/2)],0,19),r.text,width,height))
   }
   if(r.circle&&r.normal&&r.center)shapes.push(ring(r.center,r.normal,r.radius,screen))
  }else if(r.from&&r.to){
   const a=screen(r.from),b=screen(r.to)
   const d=length(a,b)
   if(inside(a,width,height,80)||inside(b,width,height,80)){
    if(r.reference){
     for(const [i,p] of [a,b].entries())if(placed[i]){
      const v=screen(placed[i].point)
      if(length(p,v)>3)shapes.push(line(v,p,'pr-guide'))
     }
    }
    if(d>1)shapes.push(line(a,b,'pr-measure')+circle(a,3,'pr-foot')+circle(b,3,'pr-foot'))
    const normal=d>1?[(a[1]-b[1])/d,(b[0]-a[0])/d]:[0,1]
    if(normal[1]<0){normal[0]*=-1;normal[1]*=-1}
    const pad=d<84?44:18
    labels.push(chip([(a[0]+b[0])/2+normal[0]*pad,(a[1]+b[1])/2+normal[1]*pad],r.text,width,height))
   }
   if(r.samples)for(const sample of r.samples.slice(1))shapes.push(circle(screen(sample.from),2.6,'pr-foot')+line(screen(sample.from),screen(sample.to),'pr-guide'))
  }
 }
 const rulerWorld=85*pixel
 const factor=10**Math.floor(Math.log10(rulerWorld))
 const scale=[10,5,2,1].find(n=>factor*n<=rulerWorld)*factor
 const at=[width-19,height-16],x0=at[0]-scale/pixel
 const ruler='<g class="pr-ruler">'+line([x0,at[1]],at)+line([x0,at[1]-4],[x0,at[1]+4])+line(shift(at,0,-4),shift(at,0,4))+text([(x0+at[0])/2,at[1]-12],fmt(scale,4)+' mm')+'</g>'
 const center=screen(reference),base=[48,height-46]
 const axes=[[1,0,0],[0,1,0],[0,0,1]].map((axis,i)=>{
  const p=screen(along(reference,axis,pixel*25))
  const dx=p[0]-center[0],dy=p[1]-center[1]
  const end=shift(base,dx,dy)
  const key=Math.hypot(dx,dy)>9?text(shift(base,dx*1.35,dy*1.35),'XYZ'[i]):''
  return '<g style="color:'+['#ff837d','#61d9a1','#69aeff'][i]+'">'+line(base,end)+circle(end,2.4,'pr-dot')+key+'</g>'
 }).join('')
 return shapes.join('')+pins.join('')+labels.join('')+ruler+'<g class="pr-coordinates">'+axes+'</g>'
}
