// Draggable boundaries use the same integer layer starts as the numeric
// inputs. The chart counts image cells at their top layer, excluding the rim.
import {$,fmt,clamp,toast} from './base.mjs'
import {button} from './paint-form.mjs'
import {balancedStarts} from '../core/relief.mjs'

const spread='Bildhöhen so aufteilen, dass die Abschnitte ähnlich große Bildanteile erhalten'
export function layerMap(host,change){
 host.innerHTML='<div class="line"><output>Farbgrenzen ziehen</output><span class="grow"></span>'+
  button('balance','chart-no-axes-column','Nach Bild','ghost small',spread)+'</div>'+
  '<div class="relief-plot"><canvas aria-hidden="true"></canvas><div class="relief-pins"></div></div>'
 const plot=$('.relief-plot',host),canvas=$('canvas',host),pins=$('.relief-pins',host)
 const info=$('output',host),balance=$('[data-paint-cmd=balance]',host)
 balance.dataset.tip=spread
 canvas.width=960;canvas.height=132
 let entries=[],count=0,bars,area=0,peak=0,drag=null,valid=false,ready=false,focus=0
 const limits=i=>[entries[i-1].from+1,(entries[i+1]?.from??count+1)-1]
 function caption(i=focus){
  if(!valid||!i||!entries[i]){info.textContent='Farbgrenzen ziehen';return}
  const start=entries[i].from,end=entries[i+1]?.from??count+1
  let sum=0
  if(bars?.length===count+1)for(let j=start;j<end;j++)sum+=bars[j]
  info.textContent='Ab Schicht '+start+(area&&bars?.length===count+1?' · '+fmt(100*sum/area,1)+' %':'')
 }
 function draw(){
  const {width:w,height:h}=canvas,c=canvas.getContext('2d')
  c.clearRect(0,0,w,h)
  balance.disabled=!valid||!ready||!area
  if(!valid){pins.replaceChildren();caption();return}
  const dx=w/count
  const chart=bars?.length===count+1&&peak>0
  if(pins.childElementCount!==entries.length-1)
   pins.innerHTML=entries.slice(1).map((_,k)=>'<button type="button" class="relief-pin" data-cut="'+(k+1)+'" role="slider" aria-label="Erste Schicht für Abschnitt '+(k+2)+'"></button>').join('')
  for(const [i,row] of entries.entries()){
   const lo=row.from,hi=entries[i+1]?.from??count+1
   const x=(lo-1)*dx
   c.fillStyle=row.color
   c.globalAlpha=.13;c.fillRect(x,0,(hi-lo)*dx,h)
   c.globalAlpha=1;c.fillRect(x,h-25,(hi-lo)*dx,25)
   if(chart)for(let j=lo;j<hi;j++){
    if(!bars[j])continue
    const size=Math.max(2,Math.round((h-39)*bars[j]/peak))
    c.fillRect((j-1)*dx+Math.min(dx*.1,1.7),h-27-size,dx-Math.min(dx*.2,3.4),size)
   }
   if(!i)continue
   const grip=pins.children[i-1],[min,max]=limits(i)
   grip.style.left=100*x/w+'%'
   grip.setAttribute('aria-valuemin',min)
   grip.setAttribute('aria-valuemax',max)
   grip.setAttribute('aria-valuenow',lo)
   grip.setAttribute('aria-valuetext','Schicht '+lo)
  }
  caption()
 }
 function layout(rows,total){
  entries=rows;count=total
  valid=Number.isInteger(total)&&total>0&&total<=480&&rows.length>1&&rows[0].from===1&&
   rows.every(({from},i)=>Number.isInteger(from)&&from<=total&&(i===0||rows[i-1].from<from))
  draw()
 }
 function data(histogram){
  bars=histogram
  area=0;peak=0
  for(const value of bars){peak=Math.max(peak,value);area+=value}
  draw()
 }
 function current(on){
  ready=on
  balance.disabled=!valid||!ready||!area
 }
 function move(i,start){
  if(!valid||!entries[i])return
  const n=clamp(start,...limits(i))
  if(n!==entries[i].from)change(entries.map((r,j)=>i===j?n:r.from))
  caption(i)
 }
 pins.addEventListener('keydown',e=>{
  const i=+e.target.dataset.cut
  if(!valid||!i)return
  const [min,max]=limits(i)
  const n=entries[i].from
  const keys={Home:min,End:max,ArrowLeft:n-1,ArrowRight:n+1,ArrowUp:n+1,ArrowDown:n-1,PageUp:n+5,PageDown:n-5}
  if(!Object.hasOwn(keys,e.key))return
  e.preventDefault();e.stopPropagation()
  move(i,keys[e.key])
 })
 pins.addEventListener('focusin',e=>{focus=+e.target.dataset.cut;caption()})
 pins.addEventListener('focusout',()=>{focus=0;caption()})
 pins.addEventListener('pointerover',e=>{if(!drag)caption(+e.target.dataset.cut)})
 pins.addEventListener('pointerleave',()=>{if(!drag)caption()})
 pins.addEventListener('pointerdown',e=>{
  const i=+e.target.dataset.cut
  if(!i||!valid||e.button!==0||drag)return
  e.preventDefault()
  const box=plot.getBoundingClientRect()
  drag={id:e.pointerId,x:e.clientX,from:entries[i].from,dx:box.width/count,i}
  e.target.focus({preventScroll:true})
  pins.setPointerCapture(e.pointerId)
  caption(i)
 })
 function slide(e){
  if(drag?.id===e.pointerId)move(drag.i,drag.from+Math.round((e.clientX-drag.x)/drag.dx))
 }
 pins.addEventListener('pointermove',slide)
 pins.addEventListener('pointerup',e=>{slide(e);if(drag?.id===e.pointerId)drag=null})
 pins.addEventListener('lostpointercapture',()=>{drag=null})
 balance.addEventListener('click',()=>{
  try{change(balancedStarts(bars,entries.length))}
  catch(e){toast(e.message,'error')}
 })
 return {layout,data,current}
}
