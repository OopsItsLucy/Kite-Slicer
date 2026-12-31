import * as T from 'three'
import {MeshBVH,acceleratedRaycast} from '../lib/bvh.js'
import {PartView} from './part-view.mjs'
import {clamp} from './base.mjs'
import {circleFeature,cylinderFeature,snapFeature} from '../core/precision-features.mjs'
import {planeFaces,nextEdge} from '../core/precision-index.mjs'
import {precisionSection,sectionHatches} from '../core/precision-section.mjs'
import {sub} from '../core/precision-math.mjs'
import {inks,precisionOverlay} from './precision-overlay.mjs'

const views={
 angled:[[.79,-1.34,.91],[0,0,1]],iso:[[1,-1,1],[0,0,1]],top:[[0,0,1],[0,1,0]],bottom:[[0,0,-1],[0,-1,0]],
 front:[[0,-1,0],[0,0,1]],right:[[1,0,0],[0,0,1]],back:[[0,1,0],[0,0,1]],left:[[-1,0,0],[0,0,1]]
}
const vector=v=>new T.Vector3(...v)
export function poseMatrix(pose){
 if(!pose)return new T.Matrix4()
 const [a,b,c]=pose.rows,[x,y,z]=pose.shift
 return new T.Matrix4().set(...a,x,...b,y,...c,z,0,0,0,1)
}
function segments(points,color,opacity){
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.BufferAttribute(points instanceof Float32Array?points:new Float32Array(points),3))
 const material=new T.LineBasicMaterial({color,opacity,transparent:true,depthWrite:false})
 return new T.LineSegments(geometry,material)
}
function dispose(node){
 if(!node)return
 node.removeFromParent()
 node.geometry?.dispose();node.material?.dispose()
}
function gridFor({cx,cy,W,D,circle}){
 const grid=[],step=Math.max(5,Math.round(Math.max(W,D)/250)*10)
 const nx=Math.floor(W/(2*step)),ny=Math.floor(D/(2*step))
 const span=(i,k)=>circle?Math.sqrt(Math.max(0,Math.min(W,D)**2*.25-(i*step)**2)):k*.5
 for(let i=-nx;i<=nx;i++){
  const y=span(i,D)
  grid.push(cx+i*step,cy-y,-.035,cx+i*step,cy+y,-.035)
 }
 for(let i=-ny;i<=ny;i++){
  const x=span(i,W)
  grid.push(cx-x,cy+i*step,-.035,cx+x,cy+i*step,-.035)
 }
 return segments(grid,'#829ebb',.22)
}
function featureLines({index,points}){
 const {twin,plane,normals,circleAt}=index
 const edges=[]
 for(let i=0;i<twin.length;i++){
  const t=twin[i]
  if(t>=0&&t<i)continue
  if(t>=0&&circleAt[i]<0){
   const f=(i/3)|0,g=(t/3)|0
   if(plane[f]===plane[g])continue
   const a=f*3,b=g*3
   if(normals[a]*normals[b]+normals[a+1]*normals[b+1]+normals[a+2]*normals[b+2]>.972)continue
  }
  edges.push(i)
 }
 const p=new Float32Array(6*edges.length)
 let k=0
 for(const e of edges){
  const i=3*e,j=3*nextEdge(e)
  p[k++]=points[i];p[k++]=points[i+1];p[k++]=points[i+2]
  p[k++]=points[j];p[k++]=points[j+1];p[k++]=points[j+2]
 }
 return segments(p,'#203346',.46)
}

function emphasis(part,feature,color){
 const {index,points}=part
 const faces=feature.kind==='face'?planeFaces(index,feature.face):index.cylinders[feature.cylinder]?.faces
 if(!faces?.length)return null
 const positions=new Float32Array(9*faces.length)
 let i=0
 for(const f of faces){
  for(let j=f*9;j<f*9+9;j++)positions[i++]=points[j]
 }
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.BufferAttribute(positions,3))
 const material=new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,opacity:.43,
  depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-6})
 const mesh=new T.Mesh(geometry,material)
 mesh.renderOrder=5
 return mesh
}

export class PrecisionScene{
 constructor(host,items,bed,callbacks){
  this.host=host
  this.items=items
  this.callbacks=callbacks
  this.byId=new Map(items.map(item=>[item.id,item]))
  this.view=new PartView(host)
  const v=this.view
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.classList.add('precision-overlay')
  svg.setAttribute('aria-hidden','true')
  host.append(svg)
  this.svg=svg
  this.anchors=[]
  this.highlights=[]
  this.sectionLines=[]
  this.sectionData=[]
  this.snap='auto'
  this.edges=true
  this.ready=false
  this.ray=new T.Raycaster()
  this.scratch=new T.Vector3()
  this.selection=new T.Group()
  this.view.scene.add(this.selection)
  this.grid=gridFor(bed);this.selection.add(this.grid)
  const original=v.draw.bind(v)
  v.draw=()=>{original();this.schedule()}
  v.set(items.map(({points,color})=>({points,color})),null,{reset:true})
  this.selection.position.copy(v.root.position)
  this.meshes=items.map((item,k)=>{
   const mesh=v.root.children[k]
   item.mesh=mesh
   mesh.userData.key=item.id
   mesh.matrixAutoUpdate=false
   mesh.material.color.lerp(new T.Color('#93afc9'),.39)
   mesh.material.roughness=.74
   mesh.material.metalness=.035
   if(item.points.length>=4500){
    mesh.geometry.boundsTree=new MeshBVH(mesh.geometry,{indirect:true,maxLeafSize:12})
    mesh.raycast=acceleratedRaycast
   }
   return mesh
  })
  this.orient('angled')
  this.bind(v.renderer.domElement)
 }
 attach(item){
  item.wire=featureLines(item)
  item.wire.visible=this.edges
  item.mesh.add(item.wire)
  this.draw()
 }
 orient(name='iso'){
  const [normal,up]=views[name]||views.iso
  const v=this.view
  v.n=vector(normal).normalize();v.v=vector(up);v.u=new T.Vector3().crossVectors(v.v,v.n).normalize()
  v.reset(true)
  this.fit()
 }
 fit(id=null,feature=null){
  const v=this.view,c=v.camera
  const box=new T.Box3()
  for(const item of this.items){
   if(id&&item.id!==id||!id&&!item.mesh.visible)continue
   box.union(item.mesh.geometry.boundingBox.clone().applyMatrix4(item.mesh.matrix))
  }
  if(!id)for(const f of this.anchors)if(f?.kind==='free')box.expandByPoint(vector(f.point))
  if(box.isEmpty())return
  const target=feature?vector(feature.point):box.getCenter(new T.Vector3())
  if(feature?.id)target.applyMatrix4(this.byId.get(feature.id).mesh.matrix)
  target.sub(v.center)
  const dir=c.position.clone().sub(v.controls.target).normalize()
  v.controls.target.copy(target)
  c.position.copy(target).addScaledVector(dir,Math.min(8500,Math.max(120,box.getSize(new T.Vector3()).length()*2.5)))
  c.zoom=1;c.lookAt(target)
  v.controls.update();c.updateMatrixWorld()
  const e=c.matrixWorldInverse.elements,size=box.getSize(new T.Vector3())
  const span=i=>Math.abs(e[i])*size.x+Math.abs(e[i+4])*size.y+Math.abs(e[i+8])*size.z
  const scale=feature?Math.max(.5,feature.radius?2.3*feature.radius:feature.length*.7||size.length()*.18):
   Math.max(.01,span(0)/(v.aspect||1),span(1))*.647
  v.frame(scale)
 }
 zoom(amount){
  const c=this.view.camera
  c.zoom=clamp(c.zoom*amount,.12,80);c.updateProjectionMatrix();this.draw()
 }
 showOnly(id){
  for(const item of this.items)item.mesh.visible=!id||item.id===id
  this.setHover(null)
  this.fit(id)
  if(this.cut)this.refreshSection()
 }
 setSection(axis,value,reverse=false){
  const active=axis>=0
  this.cut=active?{axis,level:value,reverse}:null
  this.clip=null
  if(active){
   const n=new T.Vector3().setComponent(axis,reverse?1:-1)
   const level=value-this.view.center.getComponent(axis)
   this.clip=new T.Plane(n,-n.getComponent(axis)*level)
  }
  this.view.renderer.localClippingEnabled=active
  const planes=this.clip?[this.clip]:null
  for(const item of this.items){
   item.mesh.material.clippingPlanes=planes
   if(item.wire)item.wire.material.clippingPlanes=planes
   if(item.ghost)item.ghost.material.clippingPlanes=planes
  }
  for(const highlight of this.highlights)if(highlight?.mesh)highlight.mesh.material.clippingPlanes=planes
  this.setHover(null)
  this.refreshSection()
 }
 refreshSection(){
  for(const node of this.sectionLines)dispose(node)
  this.sectionLines=[];this.sectionData=[]
  if(this.cut){
   const {axis,level}=this.cut
   for(const item of this.items){
    if(!item.mesh.visible)continue
    const pose=item.moved?this.pose:null
    const tree=item.mesh.geometry.boundsTree
    let visit
    if(tree){
     const n=pose?vector(pose.rows[axis]):new T.Vector3().setComponent(axis,1)
     const local=new T.Plane(n,(pose?.shift[axis]??0)-level)
     visit=triangle=>tree.shapecast({
      intersectsBounds:b=>b.intersectsPlane(local),
      intersectsRange:(offset,count)=>{
       for(let i=offset;i<offset+count;i++)if(triangle(tree.resolveTriangleIndex(i)))return true
       return false
      }
     })
    }
    const result=precisionSection(item.points,{...this.cut,pose,visit})
    const index=item.index
    const valid=result.closed&&!(index.open||index.nonmanifold||index.reverse||index.broken||index.volume<=0)
    if(result.lines.length){
     const tint=new T.Color(item.color).lerp(new T.Color('#e9f2ff'),.48)
     const outline=segments(result.lines,tint,.95)
     outline.renderOrder=6
     this.sectionLines.push(outline)
     if(valid){
      const shade=segments(sectionHatches(result,this.pixel()*8),tint,.56)
      shade.renderOrder=6
      this.sectionLines.push(shade)
     }
    }
    this.sectionData.push({id:item.id,name:item.m.name,valid,busy:result.busy,
     area:valid?result.area:null,length:result.length,contours:valid?result.contours:null})
   }
   for(const node of this.sectionLines)this.selection.add(node)
  }
  this.callbacks.section?.(this.sectionData)
  this.draw()
 }
 showEdges(value){
  this.edges=value
  for(const item of this.items)if(item.wire)item.wire.visible=value
  this.draw()
 }
 draw(){this.view.draw()}
 pixel(){return this.view.scale*2/(this.host.clientHeight*this.view.camera.zoom)}
 screen(p){
  const s=this.scratch.fromArray(p).sub(this.view.center).project(this.view.camera)
  return [Math.round((1+s.x)*50*this.host.clientWidth)/100,Math.round((1-s.y)*50*this.host.clientHeight)/100,s.z]
 }
 renderOverlay(){
  if(!this.host.isConnected||this.disposed)return
  const width=this.host.clientWidth,height=this.host.clientHeight
  if(width<1||height<1)return
  const screen=p=>this.screen(p)
  const reference=this.view.controls.target.clone().add(this.view.center).toArray()
  const centers=[]
  if(this.ready&&!this.locked&&(this.snap==='circle'||this.snap==='axis')){
   for(const item of this.items){
    if(!item.mesh.visible)continue
    for(const c of item.index.circles){
     if(centers.length>=220)break
     if(this.snap==='axis'&&c.cylinder<0)continue
     if(this.clip&&this.clip.distanceToPoint(vector(c.center).sub(this.view.center))<0)continue
     centers.push(screen(c.center))
    }
   }
  }
  this.svg.setAttribute('viewBox','0 0 '+width+' '+height)
  this.svg.innerHTML=precisionOverlay({width,height,screen,reference,pixel:this.pixel(),anchors:this.anchors,
   hover:this.hover,pose:this.pose,readout:this.readout,centers,showNormal:this.showNormal})
 }
 schedule(){
  if(this.frame||this.disposed)return
  this.frame=requestAnimationFrame(()=>{this.frame=null;this.renderOverlay()})
 }
 highlight(feature,slot){
  const key=feature&&['face','axis'].includes(feature.kind)?[feature.kind,feature.id,feature.root??feature.cylinder].join('_'):null
  const prior=this.highlights[slot]
  if(prior?.key===key)return
  dispose(prior?.mesh)
  let mesh=null
  if(key){
   const item=this.byId.get(feature.id)
   mesh=emphasis(item,feature,inks[slot])
   if(mesh){
    mesh.material.clippingPlanes=this.clip?[this.clip]:null
    if(slot===3)mesh.material.opacity=.29
    item.mesh.add(mesh)
   }
  }
  this.highlights[slot]={key,mesh}
  this.draw()
 }
 setHover(f){
  this.hover=f
  this.highlight(f,3)
  this.schedule()
  this.callbacks.hover(f)
 }
 select(anchors,readout,options={}){
  this.anchors=anchors
  this.readout=readout
  this.showNormal=!!options.showNormal
  this.locked=!!options.preview
  this.pose=options.preview?options.pose:null
  this.snap=options.snap||'auto'
  this.vertex=!!options.vertex
  this.setHover(null)
  for(let i=0;i<3;i++)this.highlight(anchors[i],i)
  const matrix=poseMatrix(this.pose)
  for(const item of this.items){
   const moved=!!this.pose&&options.moved?.has(item.id)
   item.moved=moved
   if(moved)item.mesh.matrix.copy(matrix)
   else item.mesh.matrix.identity()
   item.mesh.matrixWorldNeedsUpdate=true
   if(moved&&options.ghost&&!item.ghost&&item.wire){
    item.ghost=new T.LineSegments(item.wire.geometry,new T.LineBasicMaterial({color:'#adb6c8',opacity:.23,transparent:true,depthWrite:false}))
    item.ghost.material.clippingPlanes=this.clip?[this.clip]:null
    this.selection.add(item.ghost)
   }
   if(item.ghost)item.ghost.visible=!!(moved&&options.ghost)
  }
  this.host.classList.toggle('is-preview',this.locked)
  this.draw()
 }
 cast(item){
  const tree=item.mesh.geometry.boundsTree
  if(!tree)return undefined
  return (origin,direction,eps)=>tree.raycast(new T.Ray(vector(origin),vector(direction)),T.DoubleSide,eps)
 }
 // The quick ruler can also supply plate points that do not belong to an
 // STL. Associate a model only when its surface actually contains the hit.
 rulerPoint(point){
  const p=vector(point)
  let best=Infinity,feature
  for(const item of this.items){
   const g=item.mesh.geometry,tolerance=item.index.tolerance*3
   if(g.boundingBox.distanceToPoint(p)>tolerance)continue
   g.boundsTree??=new MeshBVH(g,{indirect:true,maxLeafSize:12})
   const hit=g.boundsTree.closestPointToPoint(p,{},1e-12,tolerance)
   if(!hit||hit.distance>=best)continue
   const f=snapFeature(item,{face:hit.faceIndex,point},'point')
   if(f){best=hit.distance;feature=f}
  }
  return feature||{kind:'free',id:null,point}
 }
 // The model buffers are in the original plate reference frame. Only A is
 // transformed for preview. BVH returns the feet in each mesh's own frame.
 meshDistance(a,b,pose=null){
  if(!a.id||!b.id)throw Error('Für den Oberflächenabstand beide Bezugspunkte am Modell setzen.')
  if(a.id===b.id)throw Error('Für den Oberflächenabstand zwei verschiedene Bauteile wählen.')
  const A=this.byId.get(a.id).mesh.geometry,B=this.byId.get(b.id).mesh.geometry
  for(const g of [A,B])g.boundsTree??=new MeshBVH(g,{indirect:true,maxLeafSize:12})
  const M=poseMatrix(pose),p={},q={}
  const result=A.boundsTree.closestPointToGeometry(B,M.clone().invert(),p,q,1e-10)
  if(!result||!Number.isFinite(p.distance))throw Error('Kein eindeutiger Oberflächenabstand. Netze prüfen.')
  const from=p.point.applyMatrix4(M).toArray(),to=q.point.toArray()
  // For coplanar contact there may be an entire shared patch rather than
  // one witness. The BVH does not return a reliable point for this case.
  return p.distance<=1e-9?{distance:0,contact:true}:{from,to,delta:sub(to,from),distance:p.distance}
 }
 nearestCircle(x,y,front){
  const axis=this.snap==='axis'
  let selected=null
  for(const item of this.items){
   if(!item.mesh.visible)continue
   const circles=item.index.circles
   if(circles.length>1500)continue
   for(let id=0;id<circles.length;id++){
    const c=circles[id]
    if(axis&&c.cylinder<0)continue
    const [u,v,z]=this.screen(c.center)
    const d=Math.hypot(u-x,v-y)
    // Explicit circle and axis modes display through-body centre marks.
    // A precise click on such a mark also works from the back of a part.
    if(d>11||z>front+1e-6&&(this.snap==='auto'||d>6))continue
    if(this.clip&&this.clip.distanceToPoint(vector(c.center).sub(this.view.center))<0)continue
    const score=d+(axis&&!c.inner?2:0)
    if(!selected||score<selected.score-.5||Math.abs(score-selected.score)<=.5&&
     (z<selected.z-1e-7||Math.abs(z-selected.z)<=1e-7&&c.radius<selected.radius))
     selected={item,id,score,z,radius:c.radius}
   }
  }
  if(!selected)return null
  const {item,id}=selected
  return axis?cylinderFeature(item,item.index.circles[id].cylinder):circleFeature(item,id)
 }
 pick(e){
  if(this.locked||!this.ready)return null
  const r=this.host.getBoundingClientRect()
  const x=e.clientX-r.left,y=e.clientY-r.top
  const ray=this.ray
  ray.firstHitOnly=!this.clip
  const meshes=this.meshes.filter(m=>m.visible)
  const at=(u,v)=>{
   ray.setFromCamera({x:2*u/r.width-1,y:1-2*v/r.height},this.view.camera)
   const hits=ray.intersectObjects(meshes,false)
   return hits.find(h=>!this.clip||this.clip.distanceToPoint(h.point)>=-1e-6)
  }
  const hit=at(x,y)
  const point=hit?hit.point.add(this.view.center).toArray():null
  const mode=e.shiftKey&&this.vertex?'vertex':this.snap
  if(['auto','circle','axis'].includes(mode)){
   const center=this.nearestCircle(x,y,point?this.screen(point)[2]:Infinity)
   if(center)return center
  }
  const feature=(target,p)=>snapFeature(this.byId.get(target.object.userData.key),
   {face:target.faceIndex,point:p},mode,this.pixel()*9)
  if(hit)return feature(hit,point)
  // A vertex or edge on the silhouette has no projected area. Sample a
  // bounded neighbourhood when the centre ray just misses the model.
  if(['point','face','center'].includes(mode)||meshes.length>128)return null
  let best=null,score=Infinity
  for(const radius of [3,7]){
   for(let i=0;i<8;i++){
    const theta=i*Math.PI/4
    const target=at(x+radius*Math.cos(theta),y+radius*Math.sin(theta))
    if(!target)continue
    const f=feature(target,target.point.add(this.view.center).toArray())
    if(!f||f.kind==='face')continue
    const [u,v]=this.screen(f.point),d=Math.hypot(u-x,v-y)
    if(d>14&&['vertex','edge'].includes(f.kind))continue
    if(d<score){score=d;best=f}
   }
   if(best)break
  }
  return best
 }
 bind(canvas){
  let press=null,pending,requested=null
  canvas.ondblclick=null
  canvas.addEventListener('pointerdown',e=>{
   press={x:e.clientX,y:e.clientY,id:e.pointerId,button:e.button,moved:false}
   if(this.hover)this.setHover(null)
  })
  canvas.addEventListener('pointermove',e=>{
   if(press&&press.id===e.pointerId){
    if(Math.hypot(e.clientX-press.x,e.clientY-press.y)>3)press.moved=true
    return
   }
   if(e.buttons||this.locked||!this.ready)return
   pending=e
   if(requested)return
   requested=requestAnimationFrame(()=>{
    requested=null
    if(pending&&!press&&!this.disposed)this.setHover(this.pick(pending))
   })
  })
  const leave=()=>{pending=null;if(this.hover)this.setHover(null)}
  canvas.addEventListener('pointercancel',()=>{press=null;leave()})
  canvas.addEventListener('pointerleave',leave)
  canvas.addEventListener('wheel',leave,{passive:true})
  canvas.addEventListener('pointerup',e=>{
   const start=press
   press=null
   if(start?.moved&&start.button===0)this.callbacks.manual?.()
   if(!start||start.id!==e.pointerId||start.moved||start.button!==0||this.locked||!this.ready)return
   if(Math.hypot(start.x-e.clientX,start.y-e.clientY)>3)return
   pending=null
   try{this.callbacks.select(this.pick(e))}catch(error){this.callbacks.error(error.message)}
  })
 }
 dispose(){
  this.disposed=true
  cancelAnimationFrame(this.frame)
  for(const h of this.highlights)dispose(h?.mesh)
  for(const node of this.sectionLines)dispose(node)
  for(const item of this.items){
   if(item.ghost){item.ghost.removeFromParent();item.ghost.material.dispose()}
   dispose(item.wire)
   delete item.mesh.geometry.boundsTree
  }
  dispose(this.grid)
  this.selection.removeFromParent()
  this.view.dispose();this.svg.remove()
 }
}
