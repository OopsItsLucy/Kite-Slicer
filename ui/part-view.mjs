import * as T from 'three'
import {createViewportRenderer} from './cpu-viewport.mjs'
import {OrbitControls} from '../lib/OrbitControls.js'
// Reusable, self-contained view for fabrication dialogs. Nothing is added to
// the print plate until the user accepts. No loop runs while it is idle.
export class PartView{
 constructor(host){
  this.host=host
  this.root=new T.Group()
  this.scene=new T.Scene()
  this.camera=new T.OrthographicCamera(-1,1,1,-1,.01,20000)
  this.renderer=createViewportRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'})
  this.renderer.setClearColor(0,0)
  this.renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1))
  const canvas=this.renderer.domElement
  canvas.setAttribute('aria-label','3D-Vorschau · mit Maus drehen und zoomen')
  host.prepend(canvas)
  this.controls=new OrbitControls(this.camera,canvas)
  this.controls.enableDamping=false
  this.controls.minZoom=.12;this.controls.maxZoom=90
  this.controls.zoomToCursor=true
  this.controls.addEventListener('change',()=>this.draw())
  const hemi=new T.HemisphereLight(0xfffbf4,0xa6b7cd,1.36)
  const key=new T.DirectionalLight(0xfffdf8,2.18),rim=new T.DirectionalLight(0xc5ddff,1.3)
  key.position.set(-5,7,5);rim.position.set(6,1,-2)
  this.camera.add(key,rim,key.target,rim.target)
  this.scene.add(this.camera,this.root,hemi)
  this.camera.up.set(0,0,1)
  this.watch=new ResizeObserver(()=>this.resize())
  this.watch.observe(host)
  canvas.ondblclick=()=>this.reset()
  this.resize()
 }
 clear(){
  for(const item of [...this.root.children]){
   item.geometry.dispose();item.material.dispose();this.root.remove(item)
  }
 }
 set(items,frame,{reset=false,layer=0}={}){
  this.clear()
  const box=new T.Box3()
  for(const item of items){
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.BufferAttribute(item.points,3))
   geo.computeVertexNormals();geo.computeBoundingBox()
   box.union(geo.boundingBox)
   const material=new T.MeshStandardMaterial({roughness:.65,metalness:.05,color:item.color||'#5eaeab',side:T.DoubleSide})
   if(layer){
    material.onBeforeCompile=shader=>{
     shader.vertexShader='varying float layerZ;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlayerZ=position.z;')
     shader.fragmentShader='varying float layerZ;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat fl=layerZ/'+(+layer).toFixed(4)+';\nfloat freq=smoothstep(.04,.65,.65-fwidth(fl));\ndiffuseColor.rgb*=1.0-.12*freq*pow(.5+.5*cos(fl*6.283),2.);')
    }
    material.customProgramCacheKey=()=>String(layer)
   }
   this.root.add(new T.Mesh(geo,material))
  }
  this.setFrame(box,frame,reset)
 }
 setFrame(box,frame,reset=false){
  this.center=box.getCenter(new T.Vector3())
  this.size=box.getSize(new T.Vector3())
  this.fitLength=Math.max(.1,this.size.length())
  const fresh=!this.n
  const {u,v,n}=frame||{u:[1,0,0],v:[0,1,0],n:[0,0,1]}
  this.n=new T.Vector3(...n)
  this.eye=frame?.eye?new T.Vector3(...frame.eye).normalize():null
  this.u=new T.Vector3(...u)
  this.v=new T.Vector3(...v)
  this.root.position.copy(this.center).negate()
  this.root.updateMatrixWorld()
  if(reset||fresh)this.reset()
  else this.draw()
 }
 resize(){
  const {clientWidth:w,clientHeight:h}=this.host
  if(!w||!h||this.disposed)return
  this.renderer.setSize(w,h,false)
  this.aspect=w/h
  this.frame(this.scale||10)
 }
 frame(scale){
  this.scale=scale
  const c=this.camera
  c.top=scale;c.bottom=-scale;c.left=-scale*this.aspect;c.right=-c.left
  c.updateProjectionMatrix();this.draw()
 }
 explode(on){
  this.spread=!!on
  this.root.children.forEach((item,i)=>item.position.copy(this.n).multiplyScalar(on&&i?this.fitLength*.12:0))
  this.draw()
 }
 reset(front=false){
  if(!this.n)return
  const direction=front?this.n.clone():this.eye?.clone()??this.n.clone().addScaledVector(this.u,.16).addScaledVector(this.v,this.n.z<.7?.30:-.53).normalize()
  const c=this.camera
  c.position.copy(direction).multiplyScalar(Math.min(8500,Math.max(120,this.fitLength*2.7)))
  if(!c.up.equals(this.v)){
   this.controls.dispose()
   c.up.copy(this.v)
   this.controls=new OrbitControls(c,this.renderer.domElement)
   this.controls.minZoom=.12;this.controls.maxZoom=90;this.controls.zoomToCursor=true
   this.controls.addEventListener('change',()=>this.draw())
  }
  c.zoom=1
  this.controls.target.set(0,0,0)
  c.lookAt(this.controls.target);c.updateMatrixWorld()
  this.controls.update()
  let maxX=.001,maxY=.001
  const tmp=new T.Vector3()
  for(const mesh of this.root.children){
   mesh.updateMatrixWorld()
   const p=mesh.userData.framePoints||mesh.geometry.attributes.position.array
   const inv=c.matrixWorldInverse.clone().multiply(mesh.matrixWorld)
   for(let i=0,step=3*Math.max(1,Math.floor(p.length/150000));i<p.length;i+=step){
    tmp.fromArray(p,i).applyMatrix4(inv)
    maxX=Math.max(maxX,Math.abs(tmp.x));maxY=Math.max(maxY,Math.abs(tmp.y))
   }
  }
  this.frame(Math.max(maxY,maxX/this.aspect)*1.25)
 }
 draw(){if(!this.disposed&&this.n)this.renderer.render(this.scene,this.camera)}
 dispose(){
  this.disposed=true
  this.watch.disconnect()
  this.controls.dispose();this.clear()
  this.renderer.domElement.remove()
  this.renderer.dispose();this.renderer.forceContextLoss()
 }
}
