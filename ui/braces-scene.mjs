import {lx} from './language.mjs'
import * as T from 'three'
import {MeshBVH,acceleratedRaycast} from '../lib/bvh.js'
import {PartView} from './part-view.mjs'
import {clamp,fmt} from './base.mjs'
import {braceSelection} from '../core/braces-edit.mjs'

const views={
 underside:[[.46,-1,-.38],[0,0,1]],bottom:[[0,0,-1],[0,-1,0]],front:[[0,-1,0],[0,0,1]],
 side:[[1,0,0],[0,0,1]],upper:[[.7,-1,.61],[0,0,1]],top:[[0,0,1],[0,1,0]]
}
const svgNS='http://www.w3.org/2000/svg'
function lines(points,color,opacity,depth=true){
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.BufferAttribute(points instanceof Float32Array?points:new Float32Array(points),3))
 const line=new T.LineSegments(geo,new T.LineBasicMaterial({color,opacity,
  transparent:true,depthTest:depth,depthWrite:false}))
 if(!depth)line.renderOrder=5
 return line
}
function grid(b){
 const {cx,cy,W,D,circle}=b
 const points=[],step=Math.max(5,Math.round(Math.max(W,D)/300)*5)
 for(let i=0;i<2;i++){
  const w=(i?D:W)/2,d=(i?W:D)/2
  for(let k=-Math.floor(w/step);k<=w/step;k++){
   const j=k*step
   const span=circle?Math.sqrt(Math.max(0,d*d-j*j)):d
   if(i)points.push(cx-span,cy+j,-.04,cx+span,cy+j,-.04)
   else points.push(cx+j,cy-span,-.04,cx+j,cy+span,-.04)
  }
 }
 return lines(points,'#86a8c0',.18)
}
function release(item){
 item.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
 item.removeFromParent()
}
function colorTree(tree,on){
 const geometry=new T.BufferGeometry()
 const {points}=tree
 geometry.setAttribute('position',new T.BufferAttribute(points,3))
 geometry.computeVertexNormals()
 const stem=new T.Color(on?'#49e5c4':'#48bcb6')
 const head=new T.Color(on?'#ffc472':'#e9ad5b')
 const neck=new T.Color(on?'#fff5b1':'#ffd893')
 const colors=new Float32Array(points.length)
 for(let i=0;i<points.length;i+=3){
  let tint=stem
  for(const t of tree.tips){
   if(points[i+2]<t.neckZ-.02||points[i+2]>t.topZ+.01)continue
   if(Math.hypot(points[i]-t.x,points[i+1]-t.y)>t.head.half+.5)continue
   tint=points[i+2]>=t.headZ-.01?head:points[i+2]<=t.neckZ+.02?neck:stem
   if(tint!==stem)break
  }
  tint.toArray(colors,i)
 }
 geometry.setAttribute('color',new T.BufferAttribute(colors,3))
 const mat=new T.MeshStandardMaterial({roughness:.65,metalness:.06,vertexColors:true,side:T.DoubleSide})
 return new T.Mesh(geometry,mat)
}
export class BraceScene{
 constructor(host,source,events){
  this.host=host;this.events=events
  this.view=new PartView(host)
  const v=this.view
  const svg=this.svg=document.createElementNS(svgNS,'svg')
  svg.classList.add('brace-pins')
  svg.setAttribute('aria-hidden','true')
  host.append(svg)
  this.svg=svg
  this.group=new T.Group()
  this.grid=grid(source.bed)
  this.group.add(this.grid)
  v.scene.add(this.group)
  this.nodes=[]
  this.risk=[]
  this.ray=new T.Raycaster()
  this.ray.firstHitOnly=true
  this.plane=new T.Plane(new T.Vector3(0,0,1))
  const original=v.draw.bind(v)
  v.draw=()=>{
   this.grid.material.opacity=v.camera.position.z<v.controls.target.z ? .085 : .19
   original();this.schedule()
  }
  v.set(source.models.map((item,k)=>({points:item.points,color:['#7b9cc9','#9eb1c8','#6b94a7'][k%3]})),null,{reset:true})
  this.group.position.copy(v.root.position)
  this.plane.constant=-v.root.position.z
  this.meshes=v.root.children
  for(const mesh of this.meshes){
   mesh.material.roughness=.74
   mesh.material.polygonOffset=true
   mesh.material.polygonOffsetFactor=1
   mesh.material.polygonOffsetUnits=1
   const geo=mesh.geometry
   if(geo.attributes.position.count<=200000){
    const wire=new T.LineSegments(new T.EdgesGeometry(geo,27),new T.LineBasicMaterial({
     color:'#24374d',transparent:true,opacity:.45,depthWrite:false}))
    mesh.add(wire)
   }
   if(geo.attributes.position.count>1200){
    geo.boundsTree=new MeshBVH(geo,{indirect:true,maxLeafSize:12})
    mesh.raycast=acceleratedRaycast
   }
  }
  this.orient('underside')
  this.bind(v.renderer.domElement)
 }
 orient(key){
  const [normal,up]=views[key]||views.underside
  const v=this.view
  v.n=new T.Vector3(...normal).normalize();v.v=new T.Vector3(...up)
  v.u=new T.Vector3().crossVectors(v.v,v.n).normalize()
  v.reset(true)
  this.hover=null
  this.fit()
 }
 fit(){
  const v=this.view,c=v.camera
  c.position.sub(v.controls.target)
  v.controls.target.set(0,0,0)
  c.zoom=1;c.lookAt(v.controls.target);c.updateMatrixWorld();v.controls.update()
  let maxX=.001,maxY=.001
  const vector=new T.Vector3()
  for(const mesh of [...this.meshes,...this.nodes]){
   mesh.updateWorldMatrix(true,false)
   const p=mesh.geometry.attributes.position.array
   const inv=c.matrixWorldInverse.clone().multiply(mesh.matrixWorld)
   for(let i=0,step=3*Math.max(1,Math.floor(p.length/150000));i<p.length;i+=step){
    vector.fromArray(p,i).applyMatrix4(inv)
    maxX=Math.max(maxX,Math.abs(vector.x));maxY=Math.max(maxY,Math.abs(vector.y))
   }
  }
  v.frame(Math.max(maxY,maxX/v.aspect)*1.3)
 }
 zoom(amount){
  const c=this.view.camera
  c.zoom=clamp(c.zoom*amount,.12,80)
  c.updateProjectionMatrix();this.view.draw()
 }
 focus(p){
  const v=this.view,c=v.camera
  const q=new T.Vector3(p.x,p.y,p.z).add(v.root.position)
  c.position.sub(v.controls.target).add(q);v.controls.target.copy(q)
  c.zoom=clamp(v.scale/Math.max(3,Math.min(11,v.fitLength*.12)),1,45)
  c.updateProjectionMatrix();c.updateMatrixWorld();v.controls.update();v.draw()
 }
 showRisk(paths){
  this.risk.forEach(release)
  this.risk=[lines(paths.anchored,'#ffb35e',.69,false),lines(paths.loose,'#ff767e',.8,false)]
  this.group.add(...this.risk)
  this.view.draw()
 }
 refresh(state){
  this.state=state
  const {edit,layout,risk,ghost}=state
  this.risk.forEach(l=>{l.visible=risk})
  for(const mesh of this.meshes){
   mesh.material.transparent=ghost
   mesh.material.opacity=ghost ? .32 : 1
   mesh.material.depthWrite=!ghost
   mesh.material.needsUpdate=true
  }
  for(const item of this.nodes)release(item)
  this.nodes=[]
  if(layout){
   const {family}=braceSelection(edit)
   this.nodes=layout.trees.map(t=>colorTree(t,t.id===family?.id))
   if(this.nodes.length)this.group.add(...this.nodes)
  }
  this.hover=null
  this.view.draw()
 }
 project(q){
  const p=new T.Vector3(q.x,q.y,q.z||0).add(this.view.root.position).project(this.view.camera)
  return [this.host.clientWidth*(p.x+1)*.5,this.host.clientHeight*(1-p.y)*.5]
 }
 circle(q,r,cls){
  const xy=[]
  for(let i=0;i<48;i++){
   const a=i/24*Math.PI
   xy.push(this.project({x:q.x+r*Math.cos(a),y:q.y+r*Math.sin(a),z:q.z}).map(n=>n.toFixed(2)).join(','))
  }
  return '<polygon class="'+cls+'" points="'+xy.join(' ')+'"/>'
 }
 schedule(){
  if(!this.frame&&!this.view.disposed)this.frame=requestAnimationFrame(()=>{
   this.frame=null
   if(this.state&&!this.view.disposed)this.overlay()
  })
 }
 overlay(){
  const {edit,mode,suggestions,locked,error}=this.state
  const {family,point,contacts}=braceSelection(edit)
  const body=[]
  this.marks=[]
  const marker=(p,kind,id,selected=false,text=id)=>{
   const [x,y]=this.project(p)
   const radius=kind==='suggest'?10:selected?12:10
   this.marks.push({x,y,radius,kind,id})
   body.push('<g class="brace-pin '+kind+(selected?' selected':'')+'" transform="translate('+x+' '+y+')" data-contact="'+id+'">'+
    '<circle r="'+radius+'"/><text y=".33em" text-anchor="middle">'+text+'</text></g>')
  }
  const link=(a,b,cls='')=>{
   const [x,y]=this.project(a),[X,Y]=this.project(b)
   body.push('<path class="brace-guide '+cls+'" d="M'+x+' '+y+' L'+X+' '+Y+'"/>')
  }
  if(!contacts.length&&!locked)for(const [i,f] of suggestions.entries()){
   const p=f.contacts[0]
   body.push(this.circle(f.base,edit.settings.foot/2,'brace-halo'))
   link(f.base,p)
   marker(p,'suggest',i,false,'+')
  }
  for(const f of edit.families){
   if(f!==family&&!error)continue
   body.push(this.circle(f.base,edit.settings.foot/2,'brace-halo'+(error?' invalid':'')))
   if(mode==='foot'||error)for(const p of f.contacts)link(f.base,p,error?'invalid':'')
  }
  for(const p of contacts)if(p!==point)marker(p,'point',p.id)
  if(point)marker(point,'point',point.id,true)
  if(family&&mode==='foot')marker(family.base,'base',family.id,true,'⊙')
  if(!locked&&this.hover&&!this.hover.kind){
   const p=this.hover
   const [x,y]=this.project(p)
   if(mode==='foot'&&point)link(p,point)
   const size=mode==='foot'?edit.settings.foot/2:edit.settings.neck*.8
   body.push(this.circle(p,size,'brace-halo live'))
   body.push('<path class="brace-cursor" d="M'+(x-8)+' '+y+'h16 M'+x+' '+(y-8)+'v16"/>')
  }
  this.svg.innerHTML=body.join('')
 }
 hit(event){
  const bounds=this.host.getBoundingClientRect()
  const x=event.clientX-bounds.left,y=event.clientY-bounds.top
  const mode=this.state?.mode
  const mark=mode==='new'&&this.marks?.slice().reverse().find(p=>Math.hypot(p.x-x,p.y-y)<p.radius+3)
  if(mark)return mark
  const cursor=new T.Vector2(x*2/bounds.width-1,1-y*2/bounds.height)
  this.ray.setFromCamera(cursor,this.view.camera)
  const bed=mode==='foot'
  let pos
  if(bed){
   if(Math.abs(this.ray.ray.direction.z)<.06)return null
   pos=this.ray.ray.intersectPlane(this.plane,new T.Vector3())
  }else{
   const first=this.ray.intersectObjects(this.meshes,false)[0]
   if(!first)return null
   const normal=first.face.normal.clone()
   if(normal.dot(this.ray.ray.direction)>0)normal.negate()
   if(normal.z>-.2)return {kind:'wall'}
   pos=first.point
  }
  if(!pos)return null
  pos.sub(this.view.root.position)
  if(!bed&&pos.z<.002)return {kind:'bed'}
  return {x:pos.x,y:pos.y,z:bed?0:pos.z}
 }
 bind(canvas){
  let start
  const message=(p,mode)=>{
   if(!p)return mode==='foot'?lx('Zur Fußposition von unten oder oben auf das Bett blicken.'):lx('Eine freie Unterseite anklicken.')
   if(p.kind==='wall')return lx('Modell drehen und eine Unterseite wählen.')
   if(p.kind==='bed')return lx('Diese Fläche liegt bereits auf dem Druckbett.')
   if(p.kind==='point')return (lx('Punkt')+' ')+p.id+(' '+lx('wählen · Umschalt + Klick entfernt ihn.'))
   if(p.kind==='suggest')return lx('Vorschlag übernehmen')
   return 'X '+fmt(p.x,2)+'  ·  Y '+fmt(p.y,2)+'  ·  Z '+fmt(p.z,2)+' mm'
  }
  canvas.ondblclick=null
  canvas.addEventListener('pointerdown',e=>{
   if(e.button===0)start={x:e.clientX,y:e.clientY,id:e.pointerId}
   this.hover=null;this.schedule()
  },true)
  canvas.addEventListener('pointermove',e=>{
   if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>4)start=null
   if(e.buttons||this.state?.locked)return
   this.hover=this.hit(e)
   this.events.status(message(this.hover,this.state.mode))
   this.schedule()
  })
  canvas.addEventListener('pointerleave',()=>{this.hover=null;this.events.status('');this.schedule()})
  canvas.addEventListener('pointercancel',()=>{start=null})
  canvas.addEventListener('pointerup',e=>{
   const origin=start;start=null
   if(!origin||origin.id!==e.pointerId||e.button!==0||this.state?.locked)return
   if(Math.hypot(e.clientX-origin.x,e.clientY-origin.y)>4)return
   const p=this.hit(e)
   if(!p||['wall','bed'].includes(p.kind)){this.events.warn(message(p,this.state.mode));return}
   this.events.click(p,e.shiftKey)
  })
 }
 dispose(){
  cancelAnimationFrame(this.frame)
  for(const mesh of this.meshes){
   for(const node of [...mesh.children])release(node)
   if(mesh.geometry.boundsTree)mesh.geometry.boundsTree=null
  }
  release(this.group)
  this.svg.remove();this.view.dispose()
 }
}
