import {S,$,h,use,toast,call,clamp,btn,fmt,hint,field,numberInput,tag} from './base.mjs'
import {allPoints,groupOf,combined,edit,bed,process} from './document.mjs'
import {task,working} from './tasks.mjs'
let quality=64
function state(){
 if(!S.picked)return {}
 const parts=groupOf(S.picked).filter(x=>x.printable&&x.role==='part')
 if(!parts.length)return {}
 const m=parts[0],b=combined(parts),e=bed(),p=process()
 return {m,b,e,parts,first:+p.initial_layer_print_height||+p.layer_height||.2,normal:clamp(+m.settings?.layer_height||+p.layer_height||.2,e.minLayer,e.maxLayer)}
}
function heightBody(){
 const {m,b,e,normal}=state()
 if(!m)return hint('Wähle ein druckbares Bauteil.')
 if(m.locked)return hint('Zuerst das Objekt entsperren.','lock')
 if(m.ranges?.some(r=>r.settings?.layer_height))return hint('Die Schichthöhe wird für einzelne Bereiche vorgegeben.')+btn('objectSettings','Höhenbereiche bearbeiten','settings-2','full mt')
 if(e.minLayer>=e.maxLayer)return hint('Dieses Profil legt die Schichthöhe fest.')
 const line=m.heights?.length
 return '<div class="line"><strong class="clip">'+h(m.name)+'</strong>'+tag(line?'Variabel':'Konstant',line?'good':'')+'</div>'+
 '<div class="graph-limits"><small>Fein · '+fmt(e.minLayer,3)+'</small><small>'+fmt(e.maxLayer,3)+' mm · Grob</small></div><canvas id="height-plot" role="img" aria-label="Schichthöhe über der Modellhöhe"></canvas>'+
 '<div id="height-value" class="muted small">Z · '+fmt(b.h,2)+' mm &nbsp; / &nbsp; Standard · '+fmt(normal,3)+' mm</div>'+
 '<p class="copy">Ziehe im Diagramm, um die Schichthöhe lokal zu ändern. Oben liegt die Modellspitze.</p>'+
 '<div class="line sub-label"><span>Detailtreue</span><strong id="height-q">'+quality+' %</strong></div><input type="range" min="0" max="100" step="1" value="'+quality+'" data-f="heightQuality">'+
 btn('heightAuto','Verlauf berechnen','chart-spline','primary full mt')+'<div class="grid2 mt">'+btn('heightSmooth','Glätten','waves','small','','',!line)+btn('heightClear','Zurücksetzen','rotate-ccw','small','','',!line)+'</div>'+btn('objectSettings','Werte je Höhenbereich','sliders-horizontal','ghost small full mt')
}
function heightAt(g,z,normal){
 if(!g?.length)return normal
 let i=2
 while(i<g.length&&g[i]<z)i+=2
 if(i>=g.length)return g.at(-1)
 return g[i-1]+(g[i+1]-g[i-1])*clamp((z-g[i-2])/Math.max(.000001,g[i]-g[i-2]),0,1)
}
function sample(s){
 const {m,b,e,first,normal}=s
 const n=clamp(Math.round(b.h/.2),50,2500)
 const g=[0,clamp(first,e.minLayer,e.maxLayer)]
 if(first>0&&first<b.h)g.push(+first.toFixed(5),g[1])
 for(let i=1;i<=n;i++){
  const z=+(b.h*i/n).toFixed(5)
  if(z>g.at(-2))g.push(z,+heightAt(m.heights,z,normal).toFixed(4))
 }
 return g
}
function heightMount(){
 const c=$('#height-plot')
 if(!c)return
 const s=state()
 const {b,e,m,normal}=s,{minLayer:lo,maxLayer:hi}=e
 const ctx=c.getContext('2d'),css=getComputedStyle(c)
 const w=260,ht=214,edge=9,W=w-edge*2,H=ht-edge*2
 c.width=w*2;c.height=ht*2;ctx.scale(2,2)
 const x=v=>edge+(v-lo)/(hi-lo)*W,y=z=>ht-edge-z/b.h*H
 let g=m.heights?.length?m.heights:[0,normal,b.h,normal]
 let painting=false,prior
 function draw(){
  ctx.clearRect(0,0,w,ht)
  ctx.strokeStyle=css.getPropertyValue('--stroke')
  ctx.lineWidth=.6;ctx.beginPath()
  for(let i=0;i<5;i++){
   ctx.moveTo(edge+i*W/4,edge);ctx.lineTo(edge+i*W/4,ht-edge)
   ctx.moveTo(edge,edge+i*H/4);ctx.lineTo(w-edge,edge+i*H/4)
  }
  ctx.stroke()
  ctx.setLineDash([3,5]);ctx.strokeStyle=css.getPropertyValue('--dim');ctx.beginPath();ctx.moveTo(x(normal),edge);ctx.lineTo(x(normal),ht-edge);ctx.stroke();ctx.setLineDash([])
  ctx.fillStyle=css.getPropertyValue('--soft');ctx.strokeStyle=css.getPropertyValue('--accent');ctx.lineWidth=2
  ctx.beginPath()
  for(let i=0;i<g.length;i+=2)ctx.lineTo(x(g[i+1]),y(g[i]))
  ctx.stroke();ctx.lineTo(edge,edge);ctx.lineTo(edge,ht-edge);ctx.closePath();ctx.fill()
 }
 function paint(ev){
  const r=c.getBoundingClientRect()
  let z=clamp((ht-edge-(ev.clientY-r.y)*ht/r.height)/H,0,1)*b.h
  let value=lo+(hi-lo)*clamp(((ev.clientX-r.x)*w/r.width-edge)/W,0,1)
  if(painting){
   const radius=Math.max(b.h*.035,.35)
   let prev=prior||{z,value}
   for(let i=4;i<g.length;i+=2){
    let delta=Math.max(0,Math.min(prev.z,z)-g[i],g[i]-Math.max(prev.z,z))
    let t=1-clamp(delta/radius,0,1)
    if(t>0){
     let target=value
     if(Math.abs(prev.z-z)>.0001)target=prev.value+(value-prev.value)*clamp((g[i]-prev.z)/(z-prev.z),0,1)
     g[i+1]=clamp(+(g[i+1]+(target-g[i+1])*Math.sin(t*Math.PI*.5)).toFixed(4),lo,hi)
    }
   }
   prior={z,value}
  }
  draw()
  ctx.strokeStyle=css.getPropertyValue('--text');ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(edge,y(z));ctx.lineTo(w-edge,y(z));ctx.stroke()
  $('#height-value').textContent='Z '+fmt(z,2)+' mm   ·   '+fmt(heightAt(g,z,normal),3)+' mm pro Schicht'
 }
 draw()
 c.onpointerdown=ev=>{if(S.working)return;c.setPointerCapture(ev.pointerId);g=sample(s);painting=true;paint(ev)}
 c.onpointermove=paint
 c.onpointerup=()=>{if(painting){painting=false;edit('Schichthöhen malen',()=>m.heights=g)}}
 c.onpointercancel=()=>{painting=false;call('inspector')}
 c.onpointerleave=()=>{if(!painting)draw()}
}
export function registerHeights(){
 use({heightBody,heightMount,
  heightAuto:async()=>{
   let {m,parts,e,first}=state()
   const g=await working('Schichtverlauf ermitteln',()=>task('adaptive',{points:allPoints(parts),opts:{low:e.minLayer,high:e.maxLayer,quality:quality/100,first}}))
   edit('Variable Schichten',()=>m.heights=g)
  },
  heightClear:()=>edit('Konstante Schichten',()=>state().m.heights=[]),
  heightSmooth:()=>{
   let s=state(),g=sample(s),raw=g.slice()
   for(let i=5;i<g.length;i+=2){
    let w=0,t=0
    for(let d=-5;d<=5;d++){
     let k=i+d*2
     if(k>=1&&k<g.length){w+=6-Math.abs(d);t+=raw[k]*(6-Math.abs(d))}
    }
    g[i]=clamp(+(t/w).toFixed(4),s.e.minLayer,s.e.maxLayer)
   }
   edit('Höhen glätten',()=>s.m.heights=g)
  }
 },{},{heightQuality:v=>{quality=+v;$('#height-q').textContent=v+' %'}})
}
