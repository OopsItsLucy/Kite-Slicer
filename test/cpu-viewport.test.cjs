const test=require('node:test')
const assert=require('node:assert/strict')
const {registerHooks}=require('node:module')
const {pathToFileURL}=require('node:url')
const T=require('../lib/three.js')
const {CpuRenderer,createViewportRenderer}=require('../ui/cpu-viewport.mjs')
const {parseMotion,STRIDE}=require('../core/motion.mjs')
const {customBed}=require('../core/bed.mjs')

// Use the application's actual PathView and its material uniforms, with the
// same local Three.js import mapping as the browser. No DOM or GPU is needed.
const three=pathToFileURL(require.resolve('../lib/three.js')).href
const hooks=registerHooks({resolve(id,context,next){return next(id==='three'?three:id,context)}})
globalThis.window={}
const {PathView,sectionMesh}=require('../ui/paths.mjs')
const {S}=require('../ui/base.mjs')
const {Stage}=require('../ui/viewport.mjs')
const {PartView}=require('../ui/part-view.mjs')
const {miniature,releaseMiniatures}=require('../ui/miniature.mjs')
const {makeModel,newPlate}=require('../ui/document.mjs')
delete globalThis.window
hooks.deregister()

function canvas2D(){
 const ctx={
  reads:0,
  createImageData(width,height){return {width,height,data:new Uint8ClampedArray(width*height*4)}},
  putImageData(image){this.image=image},
  getImageData(){this.reads++;return this.image}
 }
 return {style:{},dataset:{},width:2,height:2,ctx,getContext(type){return type==='2d'?ctx:null}}
}
function viewport(size=120){
 const gl=new CpuRenderer({canvas:canvas2D()})
 gl.setSize(size,size)
 const scene=new T.Scene()
 const camera=new T.OrthographicCamera(-2,2,2,-2,.1,100)
 camera.position.z=10
 return {gl,scene,camera,render:()=>gl.render(scene,camera)}
}
function pixel(gl,x,y){
 const {width,data}=gl.domElement.ctx.image
 const i=4*(width*Math.floor(y)+Math.floor(x))
 return [...data.subarray(i,i+4)]
}
function worldPixel(gl,camera,x,y,z=0){
 const point=new T.Vector3(x,y,z).project(camera)
 return pixel(gl,(1+point.x)*gl.domElement.width/2,(1-point.y)*gl.domElement.height/2)
}
const red=[255,0,0,255],green=[0,255,0,255],blue=[0,0,255,255],empty=[0,0,0,0]
const square=(size,color)=>new T.Mesh(new T.PlaneGeometry(size,size),new T.MeshBasicMaterial({color}))

test('a missing or blocked WebGL 2 context keeps a transparent, bounded, resizable viewport',()=>{
 for(const blocked of [false,true]){
  const canvas=canvas2D()
  canvas.getContext=type=>{
   if(type==='2d')return canvas.ctx
   assert.equal(type,'webgl2')
   if(blocked)throw Error('Driver unavailable')
   return null
  }
  const gl=createViewportRenderer({canvas,alpha:true,antialias:true})
  assert.equal(gl.isCpuRenderer,true)
  assert.equal(gl.domElement,canvas)
  gl.setPixelRatio(3)
  gl.setSize(3840,2160)
  assert.ok(canvas.width*canvas.height<=1400000)
  assert.ok(Math.abs(canvas.width/canvas.height-16/9)<.01)
  assert.equal(canvas.style.width,'3840px')
  gl.setSize(32,18,false)
  assert.equal(canvas.style.width,'3840px')
  gl.setClearColor(0,0)
  gl.render(new T.Scene(),new T.PerspectiveCamera())
  assert.deepEqual(pixel(gl,0,0),empty)
  gl.setClearColor(0x0000ff)
  gl.render(new T.Scene(),new T.PerspectiveCamera())
  assert.deepEqual(pixel(gl,0,0),blue)
  gl.dispose()
  gl.forceContextLoss()
  assert.equal(gl.raster,null)
 }
})

test('the real Stage starts, picks via BVH, drags and orbits without WebGL, including dialogs and thumbnails',t=>{
 const noop=()=>{}
 const host={clientWidth:480,clientHeight:300,append:noop,prepend:noop}
 function createElement(){
  const c=canvas2D()
  Object.assign(c.ctx,{
   createLinearGradient:()=>({addColorStop:noop}),scale:noop,fillRect:noop,drawImage:noop,
   getImageData:(x,y,w,h)=>c.ctx.createImageData(w,h),
   clearRect:noop,fill:noop,stroke:noop,save:noop,setTransform:noop,fillText:noop,restore:noop
  })
  return Object.assign(c,{
   addEventListener:noop,removeEventListener:noop,getRootNode:()=>document,setAttribute:noop,
   setPointerCapture:noop,releasePointerCapture:noop,hasPointerCapture:()=>true,remove:noop,
   getBoundingClientRect:()=>({left:0,top:0,width:host.clientWidth,height:host.clientHeight}),
   toDataURL:()=>c.ctx.image.data.some(x=>x)?'rendered':'empty'
  })
 }
 const globals={
  document:{createElement,addEventListener:noop,removeEventListener:noop},window:{devicePixelRatio:1},
  ResizeObserver:class{observe(){}disconnect(){}},requestAnimationFrame:()=>1,
  Path2D:class{lineTo(){}closePath(){}}
 }
 Object.assign(globalThis,globals)
 t.after(()=>{
  releaseMiniatures()
  for(const key of Object.keys(globals))delete globalThis[key]
 })
 // A lost context cannot be reused as a 2D context. Fall back on a new canvas.
 const lost=createElement()
 lost.getContext=()=>({isContextLost:()=>true})
 const recovery=createViewportRenderer({canvas:lost})
 assert.equal(recovery.isCpuRenderer,true)
 assert.notEqual(recovery.domElement,lost)
 recovery.dispose()
 S.config={theme:'dark',motion:false,grid:false,bedLabel:false,zones:false}
 S.meta=customBed({id:'demo',model:'Demo',keepOut:[]},{size:{width:256,depth:256,height:256}})
 S.plates=[newPlate('Demo')]
 S.setup.tools=[{color:'#5bd6bc'}]
 const stage=S.renderer=new Stage(host)
 stage.draw()
 assert.equal(stage.gl.isCpuRenderer,true)
 assert.ok(stage.gl.info.render.triangles>0)
 const points=new T.BoxGeometry(55,40,52,10,10,10).toNonIndexed().attributes.position.array
 const model=makeModel(points,'Demo')
 S.plate.models.push(model)
 stage.sync();stage.draw()
 const cursor={isPrimary:true,button:0,pointerId:1,clientX:240,clientY:150,stopImmediatePropagation:noop}
 assert.ok(stage.meshes.get(model.id).geometry.boundsTree)
 assert.equal(stage.hit(cursor).m,model)
 S.selection.add(model.id)
 S.tool='move'
 stage.selection();stage.draw()
 assert.equal(stage.trans.enabled,true)
 S.tool='select'
 stage.selection()
 const moved={...cursor,clientX:308}
 stage.down(cursor);stage.move(moved);stage.draw()
 assert.ok(model.position[0]>128)
 assert.equal(stage.hit(moved).m,model)
 assert.equal(stage.hit(cursor),null)
 const previous=stage.camera.position.clone()
 stage.view('top',true);stage.draw()
 assert.ok(stage.camera.position.distanceTo(previous)>100)
 stage.abort()
 stage.gl.dispose()
 const dialog=new PartView(host)
 dialog.set([{points}])
 assert.equal(dialog.renderer.isCpuRenderer,true)
 assert.ok(dialog.renderer.raster.pixels.some(p=>p))
 dialog.dispose()
 assert.equal(miniature([{points}]),'rendered')
})

test('model movement, negative scales, selection lines and depth agree with the Three.js ray',()=>{
 const {gl,scene,camera,render}=viewport()
 const back=square(3,0x0000ff),front=square(1,0xff0000)
 front.matrixAutoUpdate=false
 front.matrix.makeTranslation(0,0,1)
 const coordinates=front.geometry.attributes.position.array.slice()
 scene.add(front,back)
 render()
 assert.deepEqual(pixel(gl,60,60),red)
 assert.deepEqual(pixel(gl,30,30),blue)
 const ray=new T.Raycaster()
 ray.setFromCamera(new T.Vector2(0,0),camera)
 assert.equal(ray.intersectObjects(scene.children)[0].object,front)
 front.matrix.makeScale(-1,1,1).setPosition(1,0,1)
 front.matrixWorldNeedsUpdate=true
 render()
 assert.deepEqual(pixel(gl,60,60),blue)
 assert.deepEqual(pixel(gl,90,60),red)
 assert.equal(ray.intersectObjects(scene.children)[0].object,back)
 const path=new T.BufferGeometry().setFromPoints([new T.Vector3(-1,0,-1),new T.Vector3(1,0,-1)])
 const handle=new T.LineSegments(path,new T.LineBasicMaterial({color:0x00ff00,depthTest:false,linewidth:2}))
 scene.add(handle)
 render()
 assert.deepEqual(pixel(gl,60,60),green)
 handle.visible=false
 back.layers.set(1)
 front.visible=false
 render()
 assert.deepEqual(pixel(gl,60,60),empty)
 assert.deepEqual(front.geometry.attributes.position.array,coordinates)
})

test('orbit, model colours, transparency and cut planes update without modifying mesh data',()=>{
 const {gl,scene}=viewport(200)
 const camera=new T.PerspectiveCamera(36,1,.1,100)
 camera.up.set(0,0,1)
 camera.position.set(1,-4,3)
 camera.lookAt(0,0,0)
 const geo=new T.BoxGeometry(1,1,1).toNonIndexed()
 const colors=new Float32Array(geo.attributes.position.count*3)
 for(let i=0;i<colors.length;i+=3)colors[i+1]=1
 geo.setAttribute('color',new T.BufferAttribute(colors,3))
 const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}))
 scene.add(mesh)
 gl.render(scene,camera)
 const before=gl.raster.pixels.slice()
 assert.ok(pixel(gl,100,100)[1]>100)
 assert.ok(new Set(before).size>=4)
 camera.position.set(-4,-2,1)
 camera.lookAt(0,0,0)
 gl.render(scene,camera)
 assert.notDeepEqual(gl.raster.pixels,before)
 assert.equal(gl.info.render.triangles,12)
 mesh.material.wireframe=true
 gl.render(scene,camera)
 assert.ok(gl.raster.pixels.filter(x=>x).length<before.filter(x=>x).length/2)
 mesh.visible=false
 const section=square(2,0xff0000)
 section.material.transparent=true
 section.material.opacity=.5
 section.material.clippingPlanes=[new T.Plane(new T.Vector3(1,0,0),0)]
 section.position.x=-.25
 gl.localClippingEnabled=true
 scene.add(section)
 gl.render(scene,camera)
 assert.deepEqual(worldPixel(gl,camera,-.5,0),empty)
 assert.deepEqual(worldPixel(gl,camera,.4,0),[255,0,0,128])
})

test('bed canvas UVs retain orientation under perspective and refresh only on texture change',()=>{
 const {gl,scene}=viewport(200)
 const camera=new T.PerspectiveCamera(44,1,.1,100)
 camera.position.set(.5,-2,3)
 camera.lookAt(0,0,0)
 const surface=canvas2D()
 surface.ctx.image=surface.ctx.createImageData(2,2)
 surface.ctx.image.data.set([...red,...green,...blue,...red])
 const plate=square(2,0xffffff)
 plate.material.map=new T.CanvasTexture(surface)
 scene.add(plate)
 gl.render(scene,camera)
 assert.deepEqual(worldPixel(gl,camera,-.7,.7),red)
 assert.deepEqual(worldPixel(gl,camera,.7,.7),green)
 assert.deepEqual(worldPixel(gl,camera,-.7,-.7),blue)
 camera.position.set(-2,-.25,3)
 camera.lookAt(0,0,0)
 gl.render(scene,camera)
 assert.deepEqual(worldPixel(gl,camera,-.7,-.7),blue)
 assert.equal(surface.ctx.reads,1)
 plate.material.map.flipY=false
 plate.material.map.needsUpdate=true
 gl.render(scene,camera)
 assert.deepEqual(worldPixel(gl,camera,-.7,-.7),red)
 assert.equal(surface.ctx.reads,2)
})

test('a fine bed grid is area-filtered when zoomed out instead of aliasing to one colour',()=>{
 const {scene,gl,render}=viewport()
 const surface=canvas2D()
 surface.width=surface.height=128
 const image=surface.ctx.image=surface.ctx.createImageData(128,128)
 for(let i=0;i<128*128;i++)image.data.set(i%2?red:blue,i*4)
 const plate=square(1,0xffffff)
 plate.material.map=new T.CanvasTexture(surface)
 scene.add(plate)
 render()
 assert.deepEqual(pixel(gl,60,60),[127,0,127,255])
})

test('triangles and outlines crossing the camera plane are clipped before projection',()=>{
 const {gl,scene}=viewport()
 const camera=new T.PerspectiveCamera(60,1,1,20)
 const g=new T.BufferGeometry().setFromPoints([
  new T.Vector3(-1,-1,-3),new T.Vector3(1,-1,-3),new T.Vector3(0,1,1)
 ])
 const tri=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide,color:0xff0000}))
 scene.add(tri)
 gl.render(scene,camera)
 assert.deepEqual(pixel(gl,60,70),red)
 assert.deepEqual(pixel(gl,60,42),empty)
 const line=new T.Line(g,new T.LineBasicMaterial({color:0x00ff00,linewidth:2}))
 scene.add(line)
 gl.render(scene,camera)
 assert.equal(gl.info.render.lines,2)
 assert.ok(gl.raster.depth.every(d=>Number.isFinite(d)&&d>=0&&d<=2.00001))
 tri.position.z=line.position.z=5
 gl.render(scene,camera)
 assert.ok(gl.raster.pixels.every(p=>!p))
})

function paths(p){
 const {gl,scene}=viewport(120)
 const camera=new T.OrthographicCamera(0,10,10,0,.1,100)
 camera.position.z=10
 S.renderer={preview:new T.Group(),request(){}}
 scene.add(S.renderer.preview)
 S.config={graphics:'low'}
 p.tools=[{color:'#00ff00'},{color:'#0000ff'}]
 const view=new PathView(p)
 const ui={color:'role',ranges:{},hidden:new Set([0]),muted:new Set(),low:0,high:1,step:4}
 const draw=change=>{view.configure({...ui,...change});gl.render(scene,camera)}
 const at=y=>worldPixel(gl,camera,5,y)
 return {gl,scene,camera,view,at,draw}
}
function example(){
 return parseMotion([
  'G90','M83',';LAYER:0','G0 Z0.2 X1 Y2',';TYPE:Outer wall','G1 X9 E.3 F2400',
  ';LAYER:1','G0 Z0.4 X1 Y6','G1 X9 E.3 F1200','G0 Y8',';TYPE:Internal infill','G1 X1 E.3'
 ].join('\n'))
}
test('actual parsed motion honours layer and step sliders, path masks and colours',()=>{
 const p=example(),original=structuredClone(p)
 const {gl,view,draw,at}=paths(p)
 draw({high:0,step:2,color:'tool'})
 assert.deepEqual(at(2),green)
 assert.deepEqual(at(6),empty)
 draw({step:2,single:true,color:'tool'})
 assert.deepEqual(at(2),empty)
 assert.deepEqual(at(6),green)
 assert.deepEqual(at(8),empty)
 draw({step:2,focus:true,color:'tool'})
 assert.ok(at(2)[1]>0&&at(2)[1]<at(6)[1])
 draw({hidden:new Set([0,1])})
 assert.deepEqual(at(6),empty)
 assert.equal(at(8)[3],255)
 draw({muted:new Set([0])})
 assert.ok(gl.raster.pixels.every(p=>!p))
 draw({color:'speed'})
 assert.notDeepEqual(at(6),at(2))
 for(const color of ['flow','width','height','fan','temp']){
  draw({color})
  assert.equal(at(6)[3],255)
 }
 view.setBearing(new Uint8Array([0,1,0,2,0,1]))
 draw({color:'bearing',masked:new Set([2])})
 assert.deepEqual(at(6),empty)
 assert.equal(at(2)[3],255)
 draw({step:1,nozzle:true})
 assert.equal(view.pointer.visible,true)
 assert.equal(view.pointer.position.y,6)
 view.close()
 assert.deepEqual(p.chunks,original.chunks)
 assert.deepEqual(p.layers,original.layers)
})
test('spool assignments use each segment’s actual bearing attribute',()=>{
 const p=example()
 const {view,gl,scene,camera,at}=paths(p)
 view.close()
 const section=sectionMesh(p,p.chunks[0],true)
 section.geometry.attributes.bearing.array[3]=1
 scene.add(section)
 gl.render(scene,camera)
 assert.deepEqual(at(2),green)
 assert.deepEqual(at(6),blue)
})
test('large multi-chunk previews reduce only prior layers, even at a partial chunk boundary',()=>{
 const p=example(),n=65536,prior=n*4-1
 const chunk=new Float32Array(n*STRIDE)
 const path=p.chunks[0].subarray(STRIDE,2*STRIDE)
 for(let i=0;i<n;i++){
  const j=i*STRIDE
  chunk.set(path,j)
  chunk[j]=4.8;chunk[j+3]=5.2
  chunk[j+6]=i%2 // every second segment is a hidden travel move
 }
 p.chunks=[chunk,chunk,chunk,chunk.slice(),p.chunks[0].slice(5*STRIDE)]
 p.chunks[3].set(path,(n-1)*STRIDE)
 p.chunks[3][(n-1)*STRIDE+1]=p.chunks[3][(n-1)*STRIDE+4]=6
 p.segments=prior+2
 p.layers=[{start:0,end:prior},{start:prior,end:p.segments}]
 const {gl,draw,at,view}=paths(p)
 draw({step:2,color:'tool'})
 assert.equal(gl.reduced,true)
 assert.ok(gl.info.render.segments<prior)
 assert.deepEqual(at(2),green)
 assert.deepEqual(at(6),green)
 assert.deepEqual(at(8),green)
 draw({step:2,single:true,color:'tool'})
 assert.equal(gl.reduced,false)
 assert.equal(gl.info.render.segments,2)
 assert.deepEqual(at(2),empty)
 assert.deepEqual(at(6),green)
 assert.deepEqual(at(8),green)
 view.close()
})
