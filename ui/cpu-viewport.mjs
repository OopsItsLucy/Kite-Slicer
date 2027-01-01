import {Box3,Color,DoubleSide,BackSide,Frustum,Matrix3,Matrix4,Vector3,WebGLRenderer,SRGBColorSpace} from '../lib/three.js'
import {Raster,project,rgb,bedLevel} from './cpu-raster.mjs'
import {drawPaths,pathRange} from './cpu-paths.mjs'

// Keep the normal Three renderer whenever WebGL 2 initializes. Reuse its
// requested context attributes and the very same context, so a capability
// check never consumes a second graphics context.
export function createViewportRenderer(options={}){
 const canvas=options.canvas||document.createElement('canvas')
 let gl
 try{
  const {depth=true,stencil=false,antialias=false,premultipliedAlpha=true,
   preserveDrawingBuffer=false,powerPreference='default',failIfMajorPerformanceCaveat=false}=options
  gl=options.context||canvas.getContext('webgl2',{alpha:true,depth,stencil,antialias,
   premultipliedAlpha,preserveDrawingBuffer,powerPreference,failIfMajorPerformanceCaveat})
  if(gl&&!gl.isContextLost())return new WebGLRenderer({...options,canvas,context:gl})
 }catch{
  // Some graphics drivers return a context but fail during initialization.
  // A canvas with a WebGL context cannot switch to Canvas 2D.
 }
 return new CpuRenderer({canvas:gl?undefined:canvas})
}
const maxPixels=1400000
const priorSegments=125000
const unit=(v,limit)=>Math.max(1,Math.min(limit,Math.round(v)||1))
const alpha=v=>Math.min(1,Math.max(0,v))
const white=new Color(0xffffff)

// Bed graphics (grid, labels and exclusions) already exist on a local canvas.
// Cache a bounded copy by texture identity so moving the camera needs no
// further canvas readbacks, and disposing the bed releases its pixels.
function texturePixels(cache,map){
 const source=map?.image
 if(!source?.width||!source.height)return null
 const old=cache.get(map)
 if(old?.version===map.version)return old
 try{
  let canvas=source
  const scale=Math.min(1,1280/Math.max(source.width,source.height))
  if(scale<1||!source.getContext){
   canvas=document.createElement('canvas')
   canvas.width=unit(source.width*scale,1280)
   canvas.height=unit(source.height*scale,1280)
   const ctx=canvas.getContext('2d',{willReadFrequently:true})
   ctx.imageSmoothingQuality='high'
   ctx.drawImage(source,0,0,canvas.width,canvas.height)
  }
  const w=canvas.width,h=canvas.height
  const image=canvas.getContext('2d').getImageData(0,0,w,h)
  const texture={version:map.version,w,h,flip:map.flipY,data:new Uint32Array(image.data.buffer,image.data.byteOffset,w*h)}
  cache.set(map,texture)
  return texture
 }catch{return null}
}
function bedTexture(raster,map,positions,m){
 // Estimate projected area at the centre of the XY plate. The derivative
 // includes perspective foreshortening, including when zoomed into one edge.
 const box=map.box??=new Box3().setFromBufferAttribute(positions)
 const c=box.getCenter(new Vector3()),size=box.getSize(new Vector3())
 const p=project({},m,c.x,c.y,c.z)
 if(p.w<=0)return map
 const x=p.x/p.w,y=p.y/p.w
 const area=Math.abs((m[0]-m[3]*x)*(m[5]-m[7]*y)-(m[1]-m[3]*y)*(m[4]-m[7]*x))
 return bedLevel(map,area*size.x*size.y*raster.width*raster.height/(4*p.w*p.w))
}
function localPlane(m,x,y,z,d){
 return [m[0]*x+m[1]*y+m[2]*z,m[4]*x+m[5]*y+m[6]*z,m[8]*x+m[9]*y+m[10]*z,
  m[12]*x+m[13]*y+m[14]*z+d]
}
function planesFor(object,material,local){
 const m=object.matrixWorld.elements,band=material.uniforms?.band?.value
 if(band&&band.y>band.x)return [localPlane(m,0,0,1,-band.x),localPlane(m,0,0,-1,band.y)]
 if(local&&material.clippingPlanes?.length)return material.clippingPlanes.slice(0,2).map(p=>
  localPlane(m,p.normal.x,p.normal.y,p.normal.z,p.constant))
 return null
}
// Flat diffuse shading uses world normals. Basic materials (selection,
// handles, cut planes and outlines) keep their original, unlit colours.
function shade(n,normal,i,j,k){
 const x=normal.getX(i)+normal.getX(j)+normal.getX(k)
 const y=normal.getY(i)+normal.getY(j)+normal.getY(k)
 const z=normal.getZ(i)+normal.getZ(j)+normal.getZ(k)
 const a=n[0]*x+n[3]*y+n[6]*z,b=n[1]*x+n[4]*y+n[7]*z,c=n[2]*x+n[5]*y+n[8]*z
 const inv=1/(Math.sqrt(a*a+b*b+c*c)||1)
 const key=Math.max(0,-.55*a-.43*b+.72*c)
 const fill=Math.max(0,.82*a-.25*b+.50*c)
 const rim=Math.max(0,.25*a+.8*b+.54*c)
 return .29+(.85*key+.32*fill+.3*rim+.085*c)*inv
}
function vertex(point,i,positions,m,planes,uv){
 return project(point,m,positions.getX(i),positions.getY(i),positions.getZ(i),planes,
  uv?uv.getX(i):0,uv?uv.getY(i):0)
}
function geometryPass(raster,job,m,planes,info){
 const {object,material,start,end}=job
 const {attributes,index}=object.geometry
 const positions=attributes.position,normal=attributes.normal
 const uv=raster.texture&&attributes.uv
 if(uv)raster.texture=bedTexture(raster,raster.texture,positions,m)
 const base=material.uniforms?.ink?.value||material.color||white
 const colors=material.vertexColors&&attributes.color
 const indices=index?.array
 const a={},b={},c={}
 if(object.isLine){
  const color=rgb(base.r,base.g,base.b)
  for(let offset=start;offset+1<end;offset+=object.isLineSegments?2:1){
   vertex(a,indices?indices[offset]:offset,positions,m,planes)
   vertex(b,indices?indices[offset+1]:offset+1,positions,m,planes)
   raster.segment(a,b,material.linewidth||1,color)
   info.lines++
  }
  return
 }
 const lit=material.isMeshStandardMaterial&&normal&&!raster.wire
 const n=lit?new Matrix3().getNormalMatrix(object.matrixWorld).elements:null
 for(let offset=start;offset+2<end;offset+=3){
  const i=indices?indices[offset]:offset,j=indices?indices[offset+1]:offset+1,k=indices?indices[offset+2]:offset+2
  vertex(a,i,positions,m,planes,uv)
  vertex(b,j,positions,m,planes,uv)
  vertex(c,k,positions,m,planes,uv)
  const l=lit?shade(n,normal,i,j,k):1
  let r=base.r*l,g=base.g*l,blue=base.b*l
  if(colors){
   r*=(colors.getX(i)+colors.getX(j)+colors.getX(k))/3
   g*=(colors.getY(i)+colors.getY(j)+colors.getY(k))/3
   blue*=(colors.getZ(i)+colors.getZ(j)+colors.getZ(k))/3
  }
  raster.triangle(a,b,c,rgb(r,g,blue))
  info.triangles++
 }
}
function queue(scene,camera,view){
 const work=[]
 const frustum=new Frustum().setFromProjectionMatrix(view)
 let previous=0
 scene.traverseVisible(object=>{
  if(!(object.isMesh||object.isLine)||!object.layers.test(camera.layers))return
  const g=object.geometry
  if(!g?.attributes.position)return
  // Stage has already bounded imported models for picking. Skip invisible
  // models without computing new bounds or touching the source geometry.
  if(object.frustumCulled&&g.boundingSphere&&!frustum.intersectsObject(object))return
  const n=g.index?.count??g.attributes.position.count
  const enqueue=(material,offset=0,count=n)=>{
   if(!material?.visible||material.isShadowMaterial||material.opacity<=0)return
   const paths=g.isInstancedBufferGeometry?pathRange(g,material):null
   if(paths){
    if(paths.start>=paths.end)return
    previous+=paths.focus-paths.start
   }else if(material.isShaderMaterial){
    // Keep already-selected paint islands and height bands. The precision
    // brush has a separate geometric cursor, not a CPU copy of its shader.
    if(!material.uniforms?.ink||material.uniforms.count?.value>0)return
   }
   const start=Math.max(offset,g.drawRange.start)
   const end=Math.min(n,offset+count,g.drawRange.start+g.drawRange.count)
   const pass=!material.depthTest?2:material.transparent?1:0
   if(paths||start<end)work.push({object,material,pass,start,end,paths})
  }
  if(Array.isArray(object.material)){
   for(const g1 of g.groups)enqueue(object.material[g1.materialIndex],g1.start,g1.count)
  }else enqueue(object.material)
 })
 work.sort((a,b)=>a.pass-b.pass||a.object.renderOrder-b.object.renderOrder)
 return {work,previous}
}

// Stage remains in charge of the camera, picking, transforms, BVHs, brush
// data and user input. This adapter implements only its rendering surface,
// which is shared by miniature generation and fabrication dialogs.
export class CpuRenderer{
 constructor({canvas=document.createElement('canvas')}={}){
  this.isCpuRenderer=true
  this.domElement=canvas
  this.context=canvas.getContext('2d',{alpha:true,willReadFrequently:true})
  if(!this.context)throw Error('Canvas 2D ist auf diesem Gerät nicht verfügbar.')
  if(canvas.dataset)canvas.dataset.engine='Kite CPU'
  this.shadowMap={enabled:false}
  this.outputColorSpace=SRGBColorSpace
  this.localClippingEnabled=false
  this.renderLists={dispose(){}}
  this.textures=new WeakMap()
  this.pixelRatio=1
  this.clear=0
  this.info={render:{}}
  this.setSize(canvas.width||1,canvas.height||1,false)
 }
 setClearColor(value,opacity=1){
  const c=new Color(value)
  this.clear=rgb(c.r,c.g,c.b,alpha(opacity))
 }
 setPixelRatio(value){
  this.pixelRatio=Math.max(.5,Math.min(1.5,Number(value)||1))
  this.setSize(this.width,this.height,false)
 }
 setSize(width,height,style=true){
  this.width=unit(width,32768)
  this.height=unit(height,32768)
  const ratio=Math.min(this.pixelRatio,4096/Math.max(this.width,this.height),Math.sqrt(maxPixels/(this.width*this.height)))
  const w=Math.max(1,Math.floor(this.width*ratio)),h=Math.max(1,Math.floor(this.height*ratio))
  const canvas=this.domElement
  if(style){
   canvas.style.width=this.width+'px'
   canvas.style.height=this.height+'px'
  }
  if(!this.raster||this.raster.width!==w||this.raster.height!==h){
   canvas.width=w;canvas.height=h
   this.raster=new Raster(this.context.createImageData(w,h))
  }
 }
 render(scene,camera){
  if(!this.raster)return
  if(camera.parent===null)camera.updateMatrixWorld()
  scene.updateMatrixWorld()
  const raster=this.raster
  raster.clear(this.clear)
  const info=this.info.render={triangles:0,lines:0,segments:0,calls:0}
  const view=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  const matrix=new Matrix4()
  const {work,previous}=queue(scene,camera,view)
  const step=Math.max(1,previous/priorSegments)
  this.reduced=step>1
  for(const job of work){
   const {object,material,paths}=job
   matrix.multiplyMatrices(view,object.matrixWorld)
   const face=material.side===DoubleSide?0:material.side===BackSide?-1:1
   const side=object.matrixWorld.determinant()<0?-face:face
   const opacity=material.uniforms?.ink?.value?.isColor ? .8 : material.transparent?alpha(material.opacity):1
   raster.pen(material,side,texturePixels(this.textures,material.map),opacity)
   if(paths){
    const scale=.5*camera.projectionMatrix.elements[5]*raster.height*object.matrixWorld.getMaxScaleOnAxis()
    info.segments+=drawPaths(raster,paths,matrix.elements,scale,step,previous>50000)
   }else{
    const planes=planesFor(object,material,this.localClippingEnabled)
    geometryPass(raster,job,matrix.elements,planes,info)
   }
   info.calls++
  }
  this.context.putImageData(raster.image,0,0)
 }
 dispose(){this.raster=null;this.textures=new WeakMap()}
 forceContextLoss(){}
}
