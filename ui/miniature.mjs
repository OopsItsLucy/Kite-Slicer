import * as T from 'three'
import {createViewportRenderer} from './cpu-viewport.mjs'
import {color} from './base.mjs'

// A separate small render target lets us preview solids without changing the open scene.
let renderer,drop
export function releaseMiniatures(){
 clearTimeout(drop)
 if(renderer){renderer.dispose();renderer.forceContextLoss();renderer=null}
}
export function miniature(parts,{width=512,height=256,direction=[.58,-1,.58],layer=.26,margin=1.2,paint='#6ddac0',edge=false,shadow=true}={}){
 clearTimeout(drop)
 let scene=new T.Scene(),group=new T.Group(),box=new T.Box3()
 if(!renderer)renderer=createViewportRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true,powerPreference:'low-power'})
 drop=setTimeout(releaseMiniatures,4200)
 renderer.setSize(width,height,false)
 renderer.setClearColor(0,0)
 const camera=new T.OrthographicCamera(-1,1,1,-1,.01,20000)
 camera.up.set(0,0,1)
 const material=new Map()
 for(let item of parts){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(item.points,3))
  if(item.vertexColors)g.setAttribute('color',new T.BufferAttribute(item.vertexColors,3))
  g.computeVertexNormals()
  const tone=item.vertexColors?'vertex':color(item.color,paint)
  if(!material.has(tone)){
   const m=new T.MeshStandardMaterial({color:item.vertexColors?'#ffffff':tone,vertexColors:!!item.vertexColors,roughness:.65,metalness:.035,side:T.DoubleSide})
   if(layer>0)m.onBeforeCompile=shader=>{
    shader.vertexShader='varying float layerZ;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlayerZ=position.z;')
    shader.fragmentShader='varying float layerZ;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat fl=layerZ/'+Number(layer).toFixed(4)+';\nfloat freq=smoothstep(.04,.65,.65-fwidth(fl));\ndiffuseColor.rgb*=1.0-.12*freq*pow(.5+.5*cos(fl*6.283),2.);')
   }
   m.customProgramCacheKey=()=>String(layer)
   material.set(tone,m)
  }
  let mesh=new T.Mesh(g,material.get(tone))
  if(edge&&item.points.length<20000)mesh.add(new T.LineSegments(new T.EdgesGeometry(g,28),new T.LineBasicMaterial({color:'#fff',transparent:true,opacity:.18})))
  group.add(mesh)
 }
 scene.add(group)
 box.setFromObject(group)
 group.position.copy(box.getCenter(new T.Vector3())).negate()
 group.updateMatrixWorld()
 camera.position.set(...direction).normalize().multiplyScalar(7500)
 camera.lookAt(0,0,0)
 camera.updateMatrixWorld()
 const uv=new T.Vector3(),projected=new T.Box3(),inv=camera.matrixWorldInverse.clone().multiply(group.matrixWorld)
 const size=box.getSize(new T.Vector3())
 for(let item of parts){
  const p=item.points,step=3*Math.max(1,Math.floor(p.length/150000))
  for(let i=0;i<p.length;i+=step)projected.expandByPoint(uv.fromArray(p,i).applyMatrix4(inv))
 }
 let mid=projected.getCenter(new T.Vector3()),d=projected.getSize(new T.Vector3())
 const half=Math.max(.01,d.y,d.x*height/width)*.5*margin
 camera.top=mid.y+half;camera.bottom=mid.y-half;camera.left=mid.x-half*width/height;camera.right=mid.x+half*width/height
 camera.updateProjectionMatrix()
 scene.add(new T.HemisphereLight(0xfffaff,0x9097ab,1.66))
 for(const [x,y,z,c,v] of [[-4,-6,9,0xfffcf4,2.4],[5,-1,2,0xd1e8ff,.75],[1,6,5,0xfffdfe,1.88]]){
  let sun=new T.DirectionalLight(c,v)
  sun.position.set(x,y,z);scene.add(sun)
 }
 if(shadow){
  // Shadow catcher in local model coordinates, no external textures.
  const span=Math.max(size.x,size.y,size.z,1)
  const plane=new T.Mesh(new T.PlaneGeometry(span*4,span*4),new T.ShadowMaterial({opacity:.32,transparent:true}))
  plane.position.z=-size.z*.5-span*.0007
  plane.receiveShadow=true;scene.add(plane)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const caster=new T.DirectionalLight(0xffffff,.01)
  caster.position.set(-.7,-.85,3.8).multiplyScalar(span);caster.castShadow=true
  caster.shadow.mapSize.set(512,512)
  Object.assign(caster.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:span*.5,far:span*8})
  caster.shadow.camera.updateProjectionMatrix()
  caster.shadow.bias=-.0002
  scene.add(caster)
  group.children.forEach(o=>o.castShadow=true)
 }else renderer.shadowMap.enabled=false
 try{
  renderer.render(scene,camera)
  return renderer.domElement.toDataURL('image/png')
 }finally{
  scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();o.shadow?.dispose()})
  renderer.renderLists.dispose()
 }
}
