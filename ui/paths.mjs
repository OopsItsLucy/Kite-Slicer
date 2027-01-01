import * as T from 'three'
import {roles,STRIDE,attr} from '../core/motion.mjs'
import {supportKeys} from '../core/support.mjs'
import {S,color,clamp} from './base.mjs'
import {dispose} from './bed-render.mjs'
export const ramp=['#4a75ee','#20bdd9','#45d990','#ffd26a','#ff8758','#f34e75']
export const modes=[
 ['role','Linientyp','',null],['tool','Filament','',null],
 ['speed','Geschwindigkeit','mm/s','maxSpeed'],['flow','Volumenstrom','mm³/s','maxFlow'],
 ['width','Linienbreite','mm','maxWidth'],['height','Schichthöhe','mm','maxHeight'],
 ['fan','Bauteillüfter','%','maxFan'],['temp','Temperatur','°C','maxTemp'],
 ['bearing','Auflage und Brücken','',null]
]
export const modeBy=id=>modes.find(x=>x[0]===id)||modes[0]
export function rangeFor(stats,key){
 const hi=stats[modeBy(key)[3]]
 if(key==='fan')return [0,100]
 if(key==='temp')return [Math.max(0,Math.floor((hi-70)/10)*10),Math.max(1,hi||250)]
 if(key==='width')return [0,Math.max(.05,Math.min(hi||1,(stats.nozzle||.4)*3))]
 if(key==='height')return [0,Math.max(.05,Math.min(hi||.4,(stats.nozzle||.4)*1.3))]
 if(key==='flow')return [0,Math.max(1,Math.min(200,Math.ceil(hi||1)))]
 return [0,Math.max(1,Math.ceil(hi||1))]
}
const vertex=[
 'attribute vec3 p0;',
 'attribute vec3 p1;',
 'attribute vec4 typeToolVelocityRate;',
 'attribute vec4 sizeCooling;',
 'attribute float lightness;',
 'attribute float bearing;',
 'uniform vec4 loadColor[8];',
 'uniform vec4 roleColors['+roles.length+'];',
 'uniform vec4 toolColors[64];',
 'uniform vec3 ramp[6];',
 'uniform vec2 minMax;',
 'uniform int mode;',
 'uniform int skipCount;',
 'uniform int focusStart;',
 'uniform float dim;',
 'uniform float slim;',
 'varying vec3 tint;',
 'varying float diffuse;',
 'varying float nature;',
 'void main(){',
 '  int role=int(typeToolVelocityRate.x); int tool=int(typeToolVelocityRate.y);',
 '  vec4 a=roleColors[role],b=toolColors[tool];',
 '  if(gl_InstanceID<skipCount || a.a<0.5 || b.a<0.5){gl_Position=vec4(3.,3.,3.,1.);return;}',
 '  vec3 v=p1-p0;',
 '  float len=max(length(v),0.00001); vec3 along=v/len;',
 '  bool move=role==0||role==16||role==17||role==18;',
 '  float height=move?0.065:clamp(sizeCooling.y,0.015,2.);',
 '  float width=move?0.075:clamp(sizeCooling.x,0.04,3.8);',
 '  vec3 across=abs(along.z)>.9999?vec3(0.,1.,0.):normalize(vec3(-along.y,along.x,0.));',
 '  vec3 vertical=cross(along,across);',
 '  vec3 mid=mix(p0,p1,position.x)-vec3(0.,0.,height*0.49);',
 '  vec3 world=mid+along*(position.x-.5)*min(width*.5,len*.325);',
 '  if(slim>0.5){',
 '    vec3 n=cross(along,cameraPosition-mid);',
 '    n=length(n)>.00001?normalize(n):across;',
 '    float radius=.51*length(vec3(width*n.xy,height*n.z));',
 '    world+=n*position.y*radius;',
 '  }else{world+=across*width*.507*position.y+vertical*height*.503*position.z;}',
 '  gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);',
 '  tint=mode==1?b.rgb:a.rgb;',
 '  if(mode==9&&!move){tint=toolColors[int(bearing)].rgb;}else if(mode==8&&!move){',
 '    vec4 load=loadColor[int(bearing)];',
 '    if(load.a<.5){gl_Position=vec4(3.,3.,3.,1.);return;}',
 '    tint=load.rgb;',
 '  } else if(mode>1&&!move){',
 '    float value=mode==2?typeToolVelocityRate.z:mode==3?typeToolVelocityRate.w:mode==4?sizeCooling.x:mode==5?sizeCooling.y:mode==6?sizeCooling.z:sizeCooling.w;',
 '    float q=clamp((value-minMax.x)/max(.0001,minMax.y-minMax.x),0.,1.)*5.;',
 '    int stepIndex=min(4,int(q)); tint=mix(ramp[stepIndex],ramp[stepIndex+1],q-float(stepIndex));',
 '  }',
 '  if(move)tint=a.rgb;',
 '  float fade=gl_InstanceID<focusStart?dim:1.;',
 '  vec3 eye=normalize(cameraPosition-mid);',
 '  vec3 face=across*(dot(eye,across)>0.?1.:-1.);',
 '  float key=dot(face,vec3(-.86,-.51,0.));',
 '  float shade=.74+.25*key+.11*max(0.,dot(eye,face));',
 '  float lit=mix(shade,1.,smoothstep(.72,.97,abs(eye.z)));',
 '  diffuse=fade*mix(lit,1.,.28*max(0.,position.z))*(slim>.5?.91:lightness);',
 '  nature=position.y;',
 '}'
].join('\n')
const fragment=[
 'varying vec3 tint;',
 'varying float diffuse;',
 'varying float nature;',
 'void main(){',
 '  float edge=smoothstep(.72,1.,abs(nature));',
 '  gl_FragColor=vec4(tint*(diffuse*(1.-edge*.21))+.0025,1.);',
 '  #include <colorspace_fragment>',
 '}'
].join('\n')
const paletteEntry=(v,enabled=true)=>{let c=new T.Color(v);return new T.Vector4(c.r,c.g,c.b,enabled?1:0)}
function material(p,slim){
 const uniforms={
  roleColors:{value:roles.map(v=>paletteEntry(v[1]))},
  loadColor:{value:supportKeys.map(v=>paletteEntry(v[1]))},
  toolColors:{value:Array.from({length:64},(_,i)=>paletteEntry(color(p.tools[i]?.color,p.stats.colors[i]||'#91bfdb')))},
  ramp:{value:ramp.map(v=>new T.Color(v))},
  minMax:{value:new T.Vector2(0,1)},mode:{value:0},skipCount:{value:0},focusStart:{value:0},dim:{value:1},slim:{value:slim?1:0}
 }
 return new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms,side:T.DoubleSide})
}
function makeGeo(data,slim,bearing){
 const g=new T.InstancedBufferGeometry()
 let pos=[],indices=[],light=[]
 if(slim){
  pos=[0,-1,0,1,-1,0,1,1,0,0,1,0]
  indices=[0,1,2,2,3,0]
  light=[1,1,1,1]
 }else{
  const outline=[[-1,0,.54],[-.72,.8,.91],[0,1,1.15],[.72,.8,.88],[1,0,.55],[.66,-.83,.43],[0,-1,.38],[-.66,-.83,.45]]
  for(let i=0;i<8;i++){
   const [w,h,l]=outline[i]
   pos.push(0,w,h,1,w,h);light.push(l,l)
   let a=2*i,b=(a+2)%16
   indices.push(a,b,b+1,b+1,a+1,a)
   if(i>=2)indices.push(0,a-2,a,1,a+1,a-1)
  }
 }
 g.setIndex(indices)
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('lightness',new T.Float32BufferAttribute(light,1))
 const buf=new T.InstancedInterleavedBuffer(data,STRIDE,1)
 for(let [field,size,start] of [['p0',3,0],['p1',3,3],['typeToolVelocityRate',4,6],['sizeCooling',4,10]])g.setAttribute(field,new T.InterleavedBufferAttribute(buf,size,start))
 g.instanceCount=data.length/STRIDE
 g.setAttribute('bearing',new T.InstancedBufferAttribute(bearing||new Uint8Array(g.instanceCount),1,false))
 return g
}
// One independent material and layer mask, with read-only shared path data.
export function sectionMesh(p,data,slim){
 const mesh=new T.Mesh(makeGeo(data,slim),material(p,slim))
 mesh.frustumCulled=false
 const u=mesh.material.uniforms
 u.mode.value=9
 for(const role of [0,16,17,18])u.roleColors.value[role].w=0
 return mesh
}
export function motionAt(p,i){
 const n=clamp(i,0,p.segments-1),c=p.chunks[Math.floor(n/p.chunkSize)]
 const j=(n%p.chunkSize)*STRIDE
 return Object.fromEntries(Object.entries(attr).map(([k,offset])=>[k,c[j+offset]]))
}
export class PathView{
 constructor(preview){
  this.p=preview
  this.root=S.renderer.preview
  this.parts=[]
  this.materials={}
  let offset=0
  for(let data of preview.chunks){
   // Share uniforms except for each chunk's clipping range.
   const slim=preview.segments>350000&&offset+preview.chunkSize*1.6<preview.segments
   const mat=material(preview,slim)
   const obj=new T.Mesh(makeGeo(data,slim),mat)
   obj.frustumCulled=false;obj.matrixAutoUpdate=false
   this.root.add(obj);this.parts.push({obj,mat,offset,slim,count:data.length/STRIDE})
   offset+=data.length/STRIDE
  }
  const pointer=this.pointer=new T.Group()
  const nozzle=new T.Mesh(new T.CylinderGeometry(1.7,.28,2.8,12),new T.MeshStandardMaterial({color:'#edbc6e',roughness:.37,metalness:.32}))
  nozzle.rotation.x=Math.PI/2;nozzle.position.z=1.44
  const head=new T.Mesh(new T.CylinderGeometry(2.45,2.45,2,6),new T.MeshStandardMaterial({color:'#e4ae66',roughness:.46,metalness:.5}))
  head.rotation.x=Math.PI/2;head.position.z=3.8
  const marker=new T.Mesh(new T.TorusGeometry(2.2,.12,6,36),new T.MeshBasicMaterial({color:'#ecfff7',depthTest:false,transparent:true,opacity:.8}))
  marker.renderOrder=5
  pointer.add(nozzle,head,marker)
  this.root.add(pointer)
 }
 setBearing(levels){
  for(const {obj,offset,count} of this.parts){
   const att=obj.geometry.getAttribute('bearing')
   att.array.set(levels.subarray(offset,offset+count))
   att.needsUpdate=true
  }
 }
 configure(ui){
  for(let {mat} of this.parts){
   const u=mat.uniforms
   u.mode.value=Math.max(0,modes.findIndex(x=>x[0]===ui.color))
   u.minMax.value.set(...(ui.ranges[ui.color]||rangeFor(this.p.stats,ui.color)))
   u.dim.value=ui.focus?.18:1
   u.roleColors.value.forEach((v,i)=>{v.w=ui.hidden.has(i)?0:1})
   u.loadColor.value.forEach((v,i)=>{v.w=ui.masked?.has(i)?0:1})
   u.toolColors.value.forEach((v,i)=>{v.w=ui.muted.has(i)?0:1})
  }
  this.update(ui)
 }
 update(ui){
  const first=this.p.layers[ui.single?ui.high:ui.low],last=this.p.layers[ui.high]
  const end=ui.step+last.start
  for(let {obj,mat,offset,slim,count} of this.parts){
   obj.visible=end>offset&&first.start<offset+count
   if(!obj.visible)continue
   const skip=Math.max(0,first.start-offset)
   const top=Math.max(0,last.start-offset)
   const size=clamp(end-offset,0,count)
   const detail=(ui.detail||end-first.start<175000||offset+count>last.start)&&S.config.graphics!=='low'
   if(slim===detail){
    const part=this.parts.find(p=>p.obj===obj)
    const data=obj.geometry.attributes.p0.data.array
    const bearing=obj.geometry.attributes.bearing.array
    obj.geometry.dispose();obj.geometry=makeGeo(data,!detail,bearing)
    mat.uniforms.slim.value=detail?0:1;part.slim=!detail
   }
   obj.geometry.instanceCount=size;mat.uniforms.skipCount.value=skip;mat.uniforms.focusStart.value=top
  }
  this.pointer.visible=!!(ui.nozzle&&ui.step>0&&(ui.playing||ui.step<last.end-last.start))
  if(this.pointer.visible){
   const pos=motionAt(this.p,end-1)
   this.pointer.position.set(pos.X,pos.Y,pos.Z+.07)
  }
  S.renderer.request()
 }
 close(){dispose(this.pointer);for(let part of this.parts)dispose(part.obj);this.parts=[];S.renderer.request()}
}
