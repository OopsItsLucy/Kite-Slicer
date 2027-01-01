import * as T from 'three'
import {MeshBVH,acceleratedRaycast} from '../lib/bvh.js'
import {PartView} from './part-view.mjs'
import {fmt} from './base.mjs'
import {fromFrame} from '../core/lattice-surfaces.mjs'

const vec=a=>new T.Vector3(...a)
const color=s=>new T.Color(s)
function contour(rings,frame,shade,z=.015){
 const points=[]
 for(const loop of rings)for(let i=0,j=loop.length-1;i<loop.length;j=i++)
  points.push(...fromFrame(frame,...loop[j],z),...fromFrame(frame,...loop[i],z))
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
 return new T.LineSegments(geo,new T.LineBasicMaterial({color:shade,transparent:true,opacity:.9}))
}
function shadeMesh(mesh,frame,original){
 const geo=mesh.geometry
 const p=geo.attributes.position.array
 const front=color(original?'#83cbd2':'#65cdbe'),back=color('#95b4ce'),base=color('#718ca9')
 const a=new Float32Array(p.length)
 const {n,origin,depth}=frame
 const d=origin[0]*n[0]+origin[1]*n[1]+origin[2]*n[2]
 const z=i=>p[i]*n[0]+p[i+1]*n[1]+p[i+2]*n[2]-d
 const plane=(i,at)=>Math.abs(z(i)-at)<.0015&&Math.abs(z(i+3)-at)<.0015&&Math.abs(z(i+6)-at)<.0015
 for(let i=0;i<p.length;i+=9){
  const tone=plane(i,0)?front:plane(i,-depth)?back:base
  for(let k=i;k<i+9;k+=3)tone.toArray(a,k)
 }
 geo.setAttribute('color',new T.BufferAttribute(a,3))
 mesh.material.vertexColors=true
 mesh.material.needsUpdate=true
 mesh.material.polygonOffset=true
 mesh.material.polygonOffsetFactor=1
 mesh.material.polygonOffsetUnits=1
}
function release(node){
 if(!node)return
 node.removeFromParent()
 node.geometry?.dispose();node.material?.dispose()
}
export class LatticeScene {
 constructor(host,events){
  const v=this.view=new PartView(host)
  this.events=events
  this.ray=new T.Raycaster()
  this.ray.firstHitOnly=true
  this.canvas=v.renderer.domElement
  this.canvas.setAttribute('aria-label','3D-Entwurf. Fläche anklicken, ziehen zum Drehen, Mausrad zum Zoomen.')
  this.canvas.tabIndex=0
  this.canvas.ondblclick=()=>this.orient('iso')
  this.bind()
 }
 clear(){
  for(const node of [...(this.mesh?.children||[])])release(node)
  this.mesh=null
 }
 close(){
  cancelAnimationFrame(this.tick)
  this.clear()
  release(this.picker)
  this.view.dispose()
 }
 setSource(points){
  if(points===this.source)return
  this.source=points
  release(this.picker)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(points,3))
  const mesh=this.picker=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide}))
  if(points.length>4500){
   geo.boundsTree=new MeshBVH(geo,{indirect:true,maxLeafSize:12})
   mesh.raycast=acceleratedRaycast
  }
  this.update({points})
 }
 update({points,field,planes,original=false}){
  this.planes=planes
  if(!points||points===this.points&&field===this.field&&this.original===original)return
  const orient=this.field!==field||!this.mesh
  this.field=field;this.original=original;this.points=points
  this.clear()
  const v=this.view
  const frame=field?.frame
  v.set([{points,color:frame?'#ffffff':'#7998b7'}],frame,{reset:false})
  this.picker.position.copy(v.root.position)
  this.picker.updateMatrixWorld()
  const mesh=this.mesh=v.root.children[0]
  if(frame)shadeMesh(mesh,frame,original)
  if(mesh.geometry.attributes.position.count<160000){
   const lines=new T.LineSegments(new T.EdgesGeometry(mesh.geometry,26),new T.LineBasicMaterial({
    color:'#152d47',opacity:.45,transparent:true,depthWrite:false}))
   mesh.add(lines)
  }
  if(frame){
   mesh.add(contour(field.front,frame,'#a9f3e5'))
   if(original){
    mesh.add(contour(field.lost,frame,'#fdb866'))
    mesh.add(contour(field.hidden,frame,'#ff838a',.023))
   }
  }
  if(orient)this.orient('iso')
  else v.draw()
 }
 orient(direction){
  const {view:v}=this
  const frame=this.field?.frame
  if(!v.n)return
  if(frame){
   const n=vec(frame.n),up=vec(frame.v),u=vec(frame.u)
   v.n=direction==='back'?n.negate():n
   v.u=direction==='back'?u.negate():u
   v.v=up
   if(direction==='iso')v.n.addScaledVector(u,.37).addScaledVector(up,frame.standing?.34:-.54).normalize()
  }else{
   v.n=vec([.54,-1,.49]).normalize()
   v.u=vec([1,0,0]);v.v=vec([0,0,1])
  }
  v.reset(true)
  v.frame(v.scale*.94)
 }
 zoom(amount){
  const v=this.view
  v.camera.zoom=Math.min(70,Math.max(.15,v.camera.zoom*amount))
  v.camera.updateProjectionMatrix()
  v.draw()
 }
 hit(e){
  if(!this.picker||!this.planes)return null
  const rect=this.canvas.getBoundingClientRect()
  this.ray.setFromCamera({x:(e.clientX-rect.x)*2/rect.width-1,y:1-(e.clientY-rect.y)*2/rect.height},this.view.camera)
  const q=this.ray.intersectObject(this.picker,false)[0]
  if(!q)return null
  const id=this.planes.plane[q.faceIndex]
  const face=this.planes.faces.find(f=>f.id===id)
  return {face,id}
 }
 bind(){
  const c=this.canvas
  const enter=e=>{
   this.down=e.button===0?{x:e.clientX,y:e.clientY}:null
  }
  const clear=()=>{this.down=null;this.events.status();c.style.cursor=''}
  c.addEventListener('pointerdown',enter)
  c.addEventListener('pointercancel',clear)
  c.addEventListener('pointerleave',clear)
  c.addEventListener('pointerup',e=>{
   const start=this.down;this.down=null
   if(!start||e.button!==0||Math.hypot(start.x-e.clientX,start.y-e.clientY)>4)return
   const hit=this.hit(e)
   if(!hit)return
   if(hit.face)this.events.choose(hit.id)
   else this.events.warn('Diese Fläche hat keine passende parallele Rückseite. Eine größere ebene Wand wählen.')
  })
  c.addEventListener('pointermove',e=>{
   if(e.buttons||this.tick)return
   this.tick=requestAnimationFrame(()=>{
    this.tick=0
    const hit=this.hit(e)
    c.style.cursor=hit?.face?'pointer':hit?'not-allowed':'grab'
    const f=hit?.face
    this.events.status(f?'Ebene · '+fmt(f.area,1)+' mm² · '+(f.standing?'stehend':'liegend')+
     (f.id===this.field?.frame.id?' · gewählt':' · zum Wählen klicken'):'')
   })
  })
 }
}
