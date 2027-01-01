import {project,rgb} from './cpu-raster.mjs'

// Read the same interleaved motion buffer, range and display masks that
// PathView sends to its shader. No G-code, layer boundaries or tools change.
export function pathRange(geometry,material){
 const a=geometry.attributes,u=material.uniforms
 if(!a.p0?.data||!a.p1||!a.typeToolVelocityRate||!a.sizeCooling||!u?.roleColors||!u.toolColors)return null
 const end=Math.min(a.p0.count,geometry.instanceCount)
 const start=Math.min(end,Math.max(0,u.skipCount.value))
 const mode=u.mode.value
 const focus=mode===9?end:Math.max(start,Math.min(end,u.focusStart.value))
 return {a,u,mode,start,focus,end}
}
function palette(u,mode,dim){
 const tint=v=>v.w<.5?0:rgb(v.x*dim,v.y*dim,v.z*dim)
 const roles=u.roleColors.value.map(tint),tools=u.toolColors.value.map(tint)
 const loads=mode===8?u.loadColor.value.map(tint):null
 const ramp=[]
 if(mode>=2&&mode<=7){
  const steps=u.ramp.value
  for(let i=0;i<=255;i++){
   const q=i*(steps.length-1)/255,j=Math.min(steps.length-2,Math.floor(q))
   const a=steps[j],b=steps[j+1],f=q-j
   ramp.push(rgb((a.r+(b.r-a.r)*f)*dim,(a.g+(b.g-a.g)*f)*dim,(a.b+(b.b-a.b)*f)*dim))
  }
 }
 return {roles,tools,loads,ramp}
}
export function drawPaths(raster,range,matrix,pixelsPerUnit,stride,fast){
 const {start,end,focus,u,a,mode}=range
 const {array:data,stride:step}=a.p0.data
 const p=a.p0.offset,q=a.p1.offset,type=a.typeToolVelocityRate.offset,size=a.sizeCooling.offset
 const bearing=a.bearing?.array,scale=u.minMax.value
 const factor=255/Math.max(.0001,scale.y-scale.x)
 const full=palette(u,mode,1),dim=u.dim.value===1?full:palette(u,mode,u.dim.value)
 const from={},to={}
 let drawn=0,batch=0
 for(let i=start;i<end;){
  const prior=i<focus
  // The selected layer is always complete, even when it begins part-way
  // through a chunk. Only older layers of very large jobs are thinned.
  const next=prior&&stride>1?Math.min(focus,start+Math.floor(++batch*stride)):i+1
  const span=next-i
  const colors=prior?dim:full
  let at,move,color
  // Vary the sample within each group. A fixed stride can pick only hidden
  // travel moves, or only one edge of a repeated contour.
  for(let j=0;j<span&&!color;j++){
   const index=span===1?i:i+(batch+j)%span
   at=index*step
   const role=data[at+type],tool=data[at+type+1]
   if(!colors.roles[role]||!colors.tools[tool])continue
   move=role===0||role===16||role===17||role===18
   color=colors.roles[role]
   if(!move){
    if(mode===1)color=colors.tools[tool]
    else if(mode===8)color=colors.loads[bearing?.[index]]
    else if(mode===9)color=colors.tools[bearing?.[index]]
    else if(mode>=2&&mode<=7){
     const value=data[at+(mode<4?type+mode:size+mode-4)]
     color=colors.ramp[Math.min(255,Math.max(0,Math.round((value-scale.x)*factor)))]
    }
   }
  }
  i=next
  if(!color)continue
  const width=move ? .075 : Math.max(.04,Math.min(3.8,data[at+size]))
  const height=move ? .065 : Math.max(.015,Math.min(2,data[at+size+1]))
  const z=height*.49
  project(from,matrix,data[at+p],data[at+p+1],data[at+p+2]-z)
  project(to,matrix,data[at+q],data[at+q+1],data[at+q+2]-z)
  raster.segment(from,to,pixelsPerUnit*width,color,true,prior&&fast)
  drawn++
 }
 return drawn
}
