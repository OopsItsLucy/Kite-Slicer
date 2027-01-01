import * as T from 'three'
import {createViewportRenderer} from './cpu-viewport.mjs'
import {lx} from './language.mjs'
import {OrbitControls} from '../lib/OrbitControls.js'
import {TransformControls} from '../lib/controls/TransformControls.js'
import {MeshBVH,acceleratedRaycast} from '../lib/bvh.js'
import {$,S,api,clamp,emit,call,on,run,toast,color} from './base.mjs'
import {bed,world,bounds,combined,groupOf,applyAround,shift,ground,makeMatrix,setMatrix,snapshot,restore,record,changed,pick,select,roleColors,hasTower,towerRect} from './document.mjs'
import {makeBed,bboxCorners,drawCube,lineSegments,dispose} from './bed-render.mjs'
import {facets} from '../core/inspect.mjs'
import {vertexTriplet,readMask,leaves} from '../core/annotations.mjs'

const RAD=Math.PI/180
const axes={right:[1,0,0],left:[-1,0,0],top:[0,-.00001,1],bottom:[0,-.00001,-1],front:[0,-1,.00001],back:[0,1,.00001],home:[.76,-1.34,1.03],iso:[1,-1,1]}
const gizmoModes={move:'translate',rotate:'rotate',scale:'scale'}
function meshGeo(model){
 const g=new T.BufferGeometry()
 const p=model.points
 g.setAttribute('position',new T.BufferAttribute(p,3))
 g.computeVertexNormals()
 if(model.smooth&&p.length<1800000){
  // Average nearby face normals without reordering triangles or joining paint masks.
  const neighbors=new Map(),normal=g.attributes.normal.array.slice()
  for(let i=0;i<p.length;i+=3){
   const key=p[i]+','+p[i+1]+','+p[i+2]
   const list=neighbors.get(key)
   if(list)list.push(i);else neighbors.set(key,[i])
  }
  for(const list of neighbors.values()){
   if(list.length>100)continue
   for(let i of list){
    let x=0,y=0,z=0
    for(let j of list){
     if(normal[i]*normal[j]+normal[i+1]*normal[j+1]+normal[i+2]*normal[j+2]<.66)continue
     x+=normal[j];y+=normal[j+1];z+=normal[j+2]
    }
    const l=Math.hypot(x,y,z)||1
    g.attributes.normal.setXYZ(i/3,x/l,y/l,z/l)
   }
  }
 }
 g.setAttribute('color',new T.BufferAttribute(new Float32Array(p.length),3))
 g.computeBoundingSphere()
 if(p.length>6000)g.boundsTree=new MeshBVH(g,{indirect:true,maxLeafSize:12})
 return g
}
function detailMesh(mesh,m,heat=false){
 if(mesh.userData.layer){dispose(mesh.userData.layer);delete mesh.userData.layer}
 const k=S.tool==='paint'?S.brush?.type||'color':'color'
 const dict=m.paint?.detail?.[k]
 if(!dict||heat||m.role!=='part')return
 const values=k==='color'?[S.tools[m.slot-1].color,...S.tools.map(t=>t.color)]:['#8ba3b9','#38d7a4','#fc4958']
 const cols=values.map(v=>new T.Color(color(v)))
 const points=[],shades=[]
 const negative=m.scale[0]*m.scale[1]*m.scale[2]<0
 for(const [id,raw] of Object.entries(dict)){
  if(+id*9>=m.points.length||+id<0)continue
  const verts=vertexTriplet(m.points,+id)
  if(negative)[verts[1],verts[2]]=[verts[2],verts[1]]
  leaves(verts,readMask(raw,32).root,(v,n)=>{
   let c=cols[n]||cols[0]
   if(negative)points.push(...v[0],...v[2],...v[1])
   else points.push(...v[0],...v[1],...v[2])
   for(let i=0;i<3;i++)shades.push(c.r,c.g,c.b)
  })
 }
 if(!points.length)return
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(points,3))
 g.setAttribute('color',new T.Float32BufferAttribute(shades,3))
 g.computeVertexNormals()
 const mat=mesh.material.clone()
 mat.polygonOffset=true;mat.polygonOffsetFactor=-1;mat.polygonOffsetUnits=-8
 const overlay=new T.Mesh(g,mat)
 overlay.renderOrder=1;overlay.receiveShadow=mesh.receiveShadow
 mesh.add(overlay);mesh.userData.layer=overlay
}
function repaint(mesh,m){
 const colors=S.tools.map(t=>new T.Color(color(t.color)))
 const target=mesh.geometry.attributes.color,arr=target.array
 const main=m.role==='part'?colors[m.slot-1]||colors[0]:new T.Color(roleColors[m.role]||'#888888')
 const a=m.paint
 const paint=S.tool==='paint'?S.brush?.type:''
 const heat=S.analysis&&(!S.selection.size||S.selection.has(m.id))&&m.role==='part'?world(m):null
 const risk=new T.Color('#fc4958'),caution=new T.Color('#ffa848'),calm=new T.Color('#8ba3b9'),good=new T.Color('#38d7a4')
 const threshold=-Math.sin(RAD*(S.config.overhangAngle||48))
 const b=heat?bounds(m):null
 for(let j=0,i=0;i<arr.length;i+=9,j++){
  let col=colors[a.color?.[j]-1]||main
  if(paint==='support'||paint==='seam')col=a[paint]?.[j]===1?good:a[paint]?.[j]===2?risk:calm
  else if(heat){
   const u=heat[i+3]-heat[i],v=heat[i+4]-heat[i+1],w=heat[i+5]-heat[i+2]
   const x=heat[i+6]-heat[i],y=heat[i+7]-heat[i+1],z=heat[i+8]-heat[i+2]
   const nx=v*z-w*y,ny=w*x-u*z,nz=u*y-v*x
   const slope=nz/Math.hypot(nx,ny,nz)
   const bottom=Math.max(heat[i+2],heat[i+5],heat[i+8])<b.minZ+.018
   col=bottom?good:slope<threshold?risk:slope<threshold+.13?caution:calm
  }
  for(let k=i;k<i+9;k+=3){arr[k]=col.r;arr[k+1]=col.g;arr[k+2]=col.b}
 }
 target.needsUpdate=true
 detailMesh(mesh,m,!!heat)
}
export class Stage{
 constructor(host){
  this.host=host
  this.gl=createViewportRenderer({antialias:true,alpha:true,preserveDrawingBuffer:false,powerPreference:'high-performance'})
  this.gl.setClearColor(0,0);this.gl.outputColorSpace=T.SRGBColorSpace
  this.gl.shadowMap.enabled=true;this.gl.shadowMap.type=T.PCFSoftShadowMap
  const el=this.el=this.gl.domElement
  el.id='build-space';el.tabIndex=-1;host.append(el)
  const scene=this.scene=new T.Scene()
  const camera=this.camera=new T.PerspectiveCamera(32,1,.1,30000)
  camera.up.set(0,0,1)
  this.meshes=new Map()
  this.content=new T.Group();scene.add(this.content)
  this.inspector=new T.Group();scene.add(this.inspector)
  this.preview=new T.Group();scene.add(this.preview);this.preview.visible=false
  this.ray=new T.Raycaster();this.ray.firstHitOnly=true
  const ambient=new T.HemisphereLight(0xfffbf7,0x8997af,1.6)
  ambient.position.set(0,0,1);scene.add(ambient)
  const key=this.key=new T.DirectionalLight('#fff8eb',2.08)
  key.castShadow=true;key.shadow.mapSize.set(2048,2048)
  key.shadow.bias=-.00032;key.shadow.normalBias=.25
  scene.add(key,key.target)
  const fill=new T.DirectionalLight(0xd7e9ff,.84);fill.position.set(1,-.7,.8);scene.add(fill)
  this.undersideLight=new T.DirectionalLight(0xfffaf4,0)
  this.undersideLight.position.set(-.35,.48,-1)
  scene.add(this.undersideLight)
  const rim=new T.DirectionalLight(0xe4f7ff,1.9);rim.position.set(.35,1.2,.9);scene.add(rim)
  const controls=this.controls=new OrbitControls(camera,el)
  controls.enableDamping=true;controls.dampingFactor=.15;controls.screenSpacePanning=true;controls.zoomToCursor=true
  controls.rotateSpeed=.82;controls.zoomSpeed=1.28;controls.panSpeed=.8
  controls.mouseButtons={LEFT:T.MOUSE.ROTATE,MIDDLE:T.MOUSE.PAN,RIGHT:T.MOUSE.PAN}
  controls.addEventListener('change',()=>this.request())
  this.pivot=new T.Object3D();scene.add(this.pivot)
  const trans=this.trans=new TransformControls(camera,el)
  trans.setSize(.76)
  scene.add(trans.getHelper());trans.enabled=false
  trans.addEventListener('change',()=>this.request())
  trans.addEventListener('dragging-changed',ev=>{
   this.controls.enabled=!ev.value
   if(ev.value)this.startTransform();else this.finishTransform()
  })
  trans.addEventListener('objectChange',()=>this.updateTransform())
  el.addEventListener('pointerdown',e=>this.down(e),{capture:true})
  el.addEventListener('pointermove',e=>this.move(e),{capture:true})
  el.addEventListener('pointerup',e=>this.up(e),{capture:true})
  el.addEventListener('pointerleave',()=>{if(!this.press){this.hover(null);this.request()}})
  el.addEventListener('pointercancel',()=>this.abort())
  el.addEventListener('contextmenu',e=>e.preventDefault())
  el.addEventListener('dblclick',e=>{if(S.tool==='select'&&S.picked&&this.hit(e))this.view('focus')})
  el.addEventListener('webglcontextlost',event=>{event.preventDefault();toast('Grafikkontext unterbrochen. Versuche die Anzeige wiederherzustellen.','warn')})
  el.addEventListener('webglcontextrestored',()=>this.sync(true))
  new ResizeObserver(()=>this.resize()).observe(host)
  this.resize();this.sync();this.view('home',true)
  this.gadget()
 }
 gadget(){
  this.cube=document.createElement('canvas');this.cube.id='view-cube';this.cube.width=216;this.cube.height=216
  this.cube.dataset.tip=lx('Seite für die Ansicht wählen. Doppelklick für die Gesamtansicht.')
  this.host.append(this.cube)
  this.cube.onpointerdown=e=>e.stopPropagation()
  this.cube.onclick=e=>{
   const ctx=this.cube.getContext('2d')
   const hit=this.cube.regions?.find(r=>ctx.isPointInPath(r.region,e.offsetX*216/this.cube.clientWidth,e.offsetY*216/this.cube.clientHeight))
   if(hit)this.view(hit.view)
  }
  this.cube.ondblclick=()=>this.view('home')
  this.request()
 }
 request(){
  if(!this.frame)this.frame=requestAnimationFrame(()=>this.draw())
 }
 draw(){
  this.frame=0
  if(this.host.clientWidth===0||this.host.clientHeight===0)return
  if(this.animation){
   const a=this.animation,u=clamp((performance.now()-a.at)/265,0,1),t=u*u*(3-2*u)
   this.controls.target.lerpVectors(a.fromTarget,a.target,t)
   const q=new T.Quaternion().identity().slerp(a.q,t)
   this.camera.position.copy(a.dir).applyQuaternion(q).multiplyScalar(a.startDistance+(a.distance-a.startDistance)*t).add(this.controls.target)
   if(u===1)this.animation=null
   else this.request()
  }
  this.controls.update()
  const near=clamp(this.camera.position.distanceTo(this.controls.target)*.028,.04,16)
  if(Math.abs(this.camera.near-near)>.005){this.camera.near=near;this.camera.updateProjectionMatrix()}
  // Evaluate the eye relative to the print surface on every frame.
  // This includes orbit controls, animated view changes and layer preview.
  this.syncBedSurface()
  this.gl.render(this.scene,this.camera)
  if(this.cube)drawCube(this.cube,this.camera)
  if(this.labels?.length){
   for(let [el,point] of this.labels){
    const p=point.clone().project(this.camera)
    el.style.transform='translate('+((p.x+1)*.5*this.host.clientWidth)+'px,'+((1-p.y)*.5*this.host.clientHeight)+'px)'
   }
  }
 }
 resize(){
  let w=this.host.clientWidth,h=this.host.clientHeight
  if(!w||!h)return
  const dpr=Math.min(window.devicePixelRatio||1,S.config.graphics==='low'?1:1.75)
  this.gl.setPixelRatio(dpr);this.gl.setSize(w,h)
  this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.request()
 }
 view(name='home',instant=false,region=null){
  const e=bed()
  let b=name==='focus'&&S.chosen.length?combined(S.chosen):null
  if(name==='focus'&&S.view==='preview'&&S.preview?.stats.objectBounds){
   const [x,y,z,X,Y,Z]=S.preview.stats.objectBounds
   b={x:(x+X)/2,y:(y+Y)/2,z:(z+Z)/2,w:X-x,d:Y-y,h:Z-z}
  }
  if(region)b=region
  const center=b?new T.Vector3(b.x,b.y,b.z):new T.Vector3(e.cx,e.cy,name==='top'||name==='bottom'?0:Math.min(e.H*.093,Math.max(e.W,e.D)*.093))
  const dir=this.camera.position.clone().sub(this.controls.target).normalize()
  const desired=axes[name]?new T.Vector3(...axes[name]).normalize():dir.clone()
  const max=Math.max(e.W,e.D)
  const ratio=this.camera.aspect||1,tan=Math.tan(RAD*this.camera.fov*.5)
  let distance
  if(b)distance=Math.max(8,Math.hypot(b.w,b.h,b.d)*.78/tan*Math.max(1,1/ratio))
  else if(name==='top'||name==='bottom')distance=Math.max(e.D,e.W/ratio)*.625/tan
  else if(name==='front'||name==='back'||name==='right'||name==='left'){
   center.z=e.H*.38;distance=Math.max(e.H*.95,max/ratio)*.69/tan
  }else distance=Math.max(max*.985,(e.W*.94+e.D*.54)/ratio)*.64/tan
  this.controls.minDistance=Math.max(2,max*.018);this.controls.maxDistance=Math.max(max,e.H)*12
  if(instant||S.config.motion===false||matchMedia('(prefers-reduced-motion: reduce)').matches){
   this.animation=null;this.controls.target.copy(center);this.camera.position.copy(desired).multiplyScalar(distance).add(center);this.camera.lookAt(center);this.controls.update()
  }else this.animation={q:new T.Quaternion().setFromUnitVectors(dir,desired),startDistance:this.camera.position.distanceTo(this.controls.target),distance,dir,target:center,fromTarget:this.controls.target.clone(),at:performance.now()}
  this.request()
 }
 zoom(factor){
  let dir=this.camera.position.clone().sub(this.controls.target)
  dir.setLength(clamp(dir.length()*factor,this.controls.minDistance,this.controls.maxDistance))
  this.camera.position.copy(this.controls.target).add(dir);this.request()
 }
 syncBedSurface(){
  const below=S.config.clearUnderside!==false&&this.camera.position.z<0
  if(this.bed)this.bed.surface.visible=!below
  if(this.undersideLight)this.undersideLight.intensity=below?1.9:0
 }
 redrawBed(){
  const e=bed(),max=Math.max(e.W,e.D,e.H)
  if(this.bed)dispose(this.bed)
  this.bed=makeBed(e,S.tools.length>1);this.syncBedSurface();this.scene.add(this.bed)
  this.gl.shadowMap.enabled=S.config.graphics!=='low'&&S.config.shadows!==false
  this.key.position.set(e.cx-max*.85,e.cy-max*.62,1.65*max)
  this.key.target.position.set(e.cx,e.cy,0)
  Object.assign(this.key.shadow.camera,{left:-max,right:max,bottom:-max,top:max,near:.5,far:4*max})
  this.key.shadow.camera.updateProjectionMatrix()
  this.camera.near=Math.max(.02,max/4000);this.camera.far=Math.max(3000,max*25)
  this.camera.updateProjectionMatrix();this.resize()
 }
 sync(force=false){
  const e=bed()
  const key=[e.id,e.W,e.H,e.D,e.minX,e.minY,e.circle,e.keepOut?.flat(),S.setup.preset,S.tools.length,(S.uiTheme||S.config.theme),S.config.bedLabel,S.config.volume,S.config.grid,S.config.zones,S.config.axes,S.config.shadows,S.config.graphics].join('~')
  if(force||this.bedKey!==key){this.redrawBed();this.bedKey=key}
  const keep=new Set(S.models.map(m=>m.id))
  for(let [id,mesh] of this.meshes){
   const m=mesh.userData.model
   if(!keep.has(id)||m!==S.models.find(v=>v.id===id)||m.points!==mesh.userData.original||m.smooth!==mesh.userData.smooth){dispose(mesh);this.meshes.delete(id)}
  }
  for(let m of S.models){
   let mesh=this.meshes.get(m.id)
   if(!mesh){
    const geo=meshGeo(m)
    const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:.055,roughness:.5,side:T.DoubleSide,flatShading:false})
    mesh=new T.Mesh(geo,mat)
    if(geo.boundsTree)mesh.raycast=acceleratedRaycast
    mesh.userData={model:m,original:m.points,smooth:m.smooth}
    mesh.matrixAutoUpdate=false;mesh.frustumCulled=true
    this.meshes.set(m.id,mesh);this.content.add(mesh)
   }
   mesh.matrix.copy(makeMatrix(m));mesh.matrixWorldNeedsUpdate=true
   mesh.visible=!m.hidden
   mesh.castShadow=m.role==='part'&&m.printable
   mesh.receiveShadow=mesh.castShadow
   const mat=mesh.material
   mat.wireframe=!!S.wireframe
   mat.transparent=m.role!=='part'||!m.printable
   mat.opacity=m.role!=='part'?.44:m.printable?1:.27;mat.depthWrite=!mat.transparent
   if(this.clipPlane)mat.clippingPlanes=[this.clipPlane];else mat.clippingPlanes=null
   mat.needsUpdate=true
   repaint(mesh,m)
  }
  this.content.updateMatrixWorld(true)
  this.selection();this.updateTower()
  this.request()
 }
 refreshColors(){
  for(let mesh of this.meshes.values())repaint(mesh,mesh.userData.model)
  this.request()
 }
 pointColor(m,faces){
  const obj=this.meshes.get(m.id)
  if(!obj)return
  const shade=obj.geometry.attributes.color
  const values=S.tools.map(t=>new T.Color(t.color))
  const good=new T.Color('#38d7a4'),bad=new T.Color('#fc4958'),empty=new T.Color('#8ba3b9')
  const k=S.brush.type
  for(let idx of faces){
   const v=m.paint[k][idx]
   const c=k==='color'?values[(v||m.slot)-1]:v===1?good:v===2?bad:empty
   for(let j=0;j<3;j++)shade.setXYZ(idx*3+j,c.r,c.g,c.b)
  }
  shade.needsUpdate=true;detailMesh(obj,m);this.request()
 }
 updateTower(){
  if(this.tower){dispose(this.tower);this.tower=null}
  if(!hasTower())return
  const b=towerRect(),g=this.tower=new T.Group()
  const h=clamp(combined(S.models)?.h||5,4,50)
  const geo=new T.BoxGeometry(b.w,b.d,h)
  g.add(new T.Mesh(geo,new T.MeshBasicMaterial({color:'#dfa962',transparent:true,opacity:.08,depthWrite:false})))
  g.add(new T.LineSegments(new T.EdgesGeometry(geo),new T.LineBasicMaterial({color:'#efb46f',transparent:true,opacity:.72})))
  g.position.set(b.minX+b.w/2,b.minY+b.d/2,h/2)
  this.content.add(g)
 }
 selection(){
  if(S.tool!=='paint')call('paintHover',null,this)
  const models=S.chosen.filter(x=>!x.hidden)
  this.outline()
  if(!this.trans.dragging){
   this.trans.detach();this.trans.enabled=false
   if(models.length&&gizmoModes[S.tool]&&!models.some(x=>x.locked)&&S.view==='prepare'){
    const b=combined(models)
    this.pivot.position.set(b.x,b.y,b.z)
    this.pivot.quaternion.identity();this.pivot.scale.set(1,1,1)
    if(S.tool==='scale'&&models.length===1)this.pivot.quaternion.setFromEuler(new T.Euler(...models[0].rotation.map(x=>x*RAD),'XYZ'))
    this.pivot.updateMatrixWorld(true)
    this.trans.enabled=true;this.trans.attach(this.pivot);this.trans.setMode(gizmoModes[S.tool])
    this.trans.setSpace(S.tool==='scale'?'local':'world')
   }
  }
  if(S.tool!=='paint'&&this.brush){dispose(this.brush);this.brush=null}
  this.cursor();this.request()
 }
 outline(){
  if(this.out){dispose(this.out);this.out=null}
  let models=S.chosen.filter(x=>!x.hidden)
  if(!models.length||S.tool==='paint'||S.tool==='measure'||S.view!=='prepare')return
  const b=combined(models),color=(S.uiTheme||S.config.theme)==='light'?'#087968':'#aeffea'
  this.out=bboxCorners(b,color);this.inspector.add(this.out)
 }
 startTransform(){
  if(!S.chosen.length)return
  this.transform={before:snapshot(),models:S.chosen.map(m=>[m,makeMatrix(m)]),inv:this.pivot.matrixWorld.clone().invert(),moved:false}
 }
 updateTransform(){
  const drag=this.transform
  if(!drag)return
  this.pivot.updateMatrixWorld(true)
  let delta=this.pivot.matrixWorld.clone().multiply(drag.inv)
  if(!Number.isFinite(delta.determinant())||Math.abs(delta.determinant())<.000005||Math.abs(delta.determinant())>1e8)return
  drag.moved=true
  for(let [m,start] of drag.models)setMatrix(m,delta.clone().multiply(start))
  this.live(drag.models.map(x=>x[0]))
 }
 live(models){
  for(let m of models){
   const mesh=this.meshes.get(m.id)
   if(mesh){mesh.matrix.copy(makeMatrix(m));mesh.matrixWorldNeedsUpdate=true}
  }
  this.content.updateMatrixWorld(true);this.outline();emit('transform');this.request()
 }
 finishTransform(){
  let drag=this.transform
  this.transform=null
  if(!drag?.moved)return
  if(S.config.snapBed!==false&&S.chosen.every(m=>m.role==='part'&&(!m.group||groupOf(m).every(x=>S.selection.has(x.id))))&&(S.tool!=='move'||!this.trans.axis?.includes('Z')))ground(S.chosen)
  record(({move:'Verschieben',rotate:'Drehen',scale:'Skalieren'})[S.tool]||'Transformieren',false,drag.before)
  changed()
 }
 snapping(on){
  this.trans.setTranslationSnap(on?1:null);this.trans.setRotationSnap(on?RAD*15:null);this.trans.setScaleSnap(on?.1:null)
 }
 rayAt(e){
  const r=this.el.getBoundingClientRect()
  this.ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1),this.camera)
  return this.ray
 }
 hit(e){
  if(S.view!=='prepare')return null
  const candidates=[...this.meshes.values()].filter(x=>x.visible)
  const hit=this.rayAt(e).intersectObjects(candidates,false).find(a=>a.face&&a.object.userData.model)
  return hit?{...hit,m:hit.object.userData.model,normal:hit.face.normal.clone().applyNormalMatrix(new T.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize()}:null
 }
 planePoint(e,z=0){
  return this.rayAt(e).ray.intersectPlane(new T.Plane(new T.Vector3(0,0,1),-z),new T.Vector3())
 }
 down(e){
  this.animation=null
  if(!e.isPrimary||S.view!=='prepare'||S.working||e.button===1)return
  if(this.trans.enabled&&this.trans.axis&&e.button===0)return
  const hit=this.hit(e)
  this.press={x:e.clientX,y:e.clientY,button:e.button,hit,add:e.shiftKey||e.ctrlKey||e.metaKey,single:e.altKey,time:performance.now()}
  if(S.tool==='paint'&&hit&&!e.ctrlKey&&!e.metaKey&&[0,2].includes(e.button)){
   this.controls.enabled=false;this.press.type='paint';this.el.setPointerCapture(e.pointerId)
   run('paintStart',hit,e);e.stopImmediatePropagation();return
  }
  if(hit&&e.button===0&&!this.press.add&&!['lay','measure','paint','cut','stamp'].includes(S.tool)){
   const m=hit.m,items=S.selection.has(m.id)?S.chosen:this.press.single?[m]:groupOf(m)
   if(!items.some(x=>x.locked)){
    let start=this.planePoint(e,hit.point.z)
    if(start){
     Object.assign(this.press,{type:'drag',items,start,before:null,initial:items.map(x=>x.position.slice())})
     this.controls.enabled=false;this.el.setPointerCapture(e.pointerId)
     e.stopImmediatePropagation()
    }
   }
  }
 }
 move(e){
  const p=this.press
  if(!p){
   if(S.view!=='prepare'||e.buttons||this.trans.dragging)return
   if(['measure','lay','paint','stamp'].includes(S.tool)){
    const hit=this.hit(e)
    this.hover(hit);this.cursor(hit)
    if(S.tool!=='paint')call('hoverHit',hit,e)
   }
   return
  }
  if(Math.hypot(e.clientX-p.x,e.clientY-p.y)>4)p.moved=true
  if(!p.moved)return
  if(p.type==='paint'){
   const hit=this.hit(e)
   this.hover(hit)
   if(hit)run('paintMove',hit,e)
   e.stopImmediatePropagation()
  }else if(p.type==='drag'){
   let target=this.planePoint(e,p.start.z)
   if(!target)return
   if(!p.before){
    if(!S.selection.has(p.hit.m.id))pick(p.hit.m,{single:p.single})
    p.before=snapshot()
   }
   let dx=target.x-p.start.x,dy=target.y-p.start.y
   if(e.shiftKey){dx=Math.round(dx);dy=Math.round(dy)}
   const max=Math.max(bed().W,bed().D)*2
   p.items.forEach((m,i)=>{
    const original=p.initial[i]
    m.position=[original[0]+clamp(dx,-max,max),original[1]+clamp(dy,-max,max),original[2]]
   })
   this.live(p.items);this.el.style.cursor='grabbing';e.stopImmediatePropagation()
  }
 }
 up(e){
  const p=this.press;this.press=null
  if(!p||S.view!=='prepare')return
  this.controls.enabled=true;this.cursor()
  if(p.type){
   if(this.el.hasPointerCapture(e.pointerId))this.el.releasePointerCapture(e.pointerId)
   e.stopImmediatePropagation()
  }
  if(p.type==='paint'){run('paintEnd');return}
  if(p.type==='drag'&&p.before){record('Verschieben',false,p.before);changed();return}
  if(p.moved||Math.hypot(e.clientX-p.x,e.clientY-p.y)>5)return
  if(p.button===2){
   if(p.hit&&!S.selection.has(p.hit.m.id))pick(p.hit.m,{single:p.single})
   run('context',{x:e.clientX,y:e.clientY},p.hit)
   return
  }
  if(p.button!==0)return
  if(S.tool==='lay'&&p.hit)run('layFace',p.hit)
  else if(S.tool==='stamp')run('stampHit',p.hit)
  else if(S.tool==='measure')run('measureAt',p.hit,e)
  else if(S.tool==='paint'||S.tool==='cut')return
  else pick(p.hit?.m,{add:p.add,single:p.single})
 }
 abort(){
  if(this.transform?.before){
   let before=this.transform.before;this.transform=null;this.trans.dragging=false;restore(before);emit('reset')
  }
  if(this.press?.before){restore(this.press.before);emit('reset')}
  if(this.press?.type==='paint')call('paintEnd')
  this.press=null;this.controls.enabled=true;this.cursor();this.request()
 }
 cursor(hit){
  this.el.style.cursor=S.view==='preview'?'grab':['lay','measure','paint','stamp'].includes(S.tool)&&hit?'crosshair':'default'
 }
 hover(hit){
  if(this.brush)this.brush.visible=false
  if(this.face){dispose(this.face);this.face=null}
  if(call('paintHover',hit,this)){this.request();return}
  if(hit&&S.tool==='paint'){
   if(!this.brush){
    const c=new T.Group()
    c.add(new T.Mesh(new T.RingGeometry(.96,1.04,48),new T.MeshBasicMaterial({color:'#fff',side:T.DoubleSide,depthTest:false,transparent:true,opacity:.91})))
    c.add(new T.Mesh(new T.CircleGeometry(.96,48),new T.MeshBasicMaterial({color:'#d4f1ff',side:T.DoubleSide,depthTest:false,transparent:true,opacity:.15})))
    c.children.forEach(o=>o.renderOrder=12)
    this.brush=c;this.inspector.add(c)
   }
   this.brush.position.copy(hit.point)
   this.brush.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),hit.normal)
   this.brush.scale.setScalar(S.brush?.mode==='brush'?S.brush.radius:1.6)
   this.brush.visible=true
  }
  if(hit&&['lay','measure','stamp'].includes(S.tool)){
   const p=world(hit.m),k=hit.faceIndex*9
   const pts=[...p.slice(k,k+6),...p.slice(k+3,k+9),...p.slice(k+6,k+9),...p.slice(k,k+3)]
   this.face=lineSegments(pts,'#60ffd8',1,true);this.inspector.add(this.face)
  }
  this.request()
 }
 measure(points){
  if(this.ruler){dispose(this.ruler);this.ruler=null}
  if(points.length){
   const g=new T.Group()
   if(points.length===2)g.add(lineSegments(points.flatMap(p=>p.toArray()),'#ffcd72',1,true))
   for(let p of points){
    const dot=new T.Mesh(new T.SphereGeometry(Math.max(bed().W,bed().D)*.005,16,12),new T.MeshBasicMaterial({color:'#ffcd72',transparent:true,depthTest:false}))
    dot.renderOrder=10;dot.position.copy(p);g.add(dot)
   }
   this.ruler=g;this.inspector.add(g)
  }
  this.request()
 }
 cutPlane(axis,value){
  if(this.cut){dispose(this.cut);this.cut=null}
  if(axis!=null){
   const b=combined(S.chosen)
   if(!b)return
   const size=Math.max(b.w,b.d,b.h)*1.25
   const mat=new T.MeshBasicMaterial({color:'#4af5cf',transparent:true,opacity:.23,side:T.DoubleSide,depthWrite:false})
   const mesh=new T.Mesh(new T.PlaneGeometry(size,size),mat)
   mesh.position.set(b.x,b.y,b.z).setComponent(axis,value)
   mesh.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3().setComponent(axis,1))
   mesh.add(new T.LineSegments(new T.EdgesGeometry(mesh.geometry),new T.LineBasicMaterial({color:'#4af5cf'})))
   this.inspector.add(mesh);this.cut=mesh
  }
  this.request()
 }
 mode(){
  const is=S.view==='preview'
  this.content.visible=!is;this.inspector.visible=!is;this.preview.visible=is
  this.selection();this.resize();this.request()
 }
}
