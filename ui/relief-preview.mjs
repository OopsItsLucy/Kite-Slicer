import * as T from 'three'
import {PartView} from './part-view.mjs'
import {cutRelief} from '../core/relief-cut.mjs'
import {layerTop} from '../core/relief.mjs'

const top={u:[1,0,0],v:[0,1,0],n:[0,0,1]}
function lightChannel(value,gain){return Math.round(255*Math.min(1,Math.max(0,value*gain))**(1/2.2))}
function drawFlat(canvas,result,options,mode,gain){
 const {raster,levels,light,margin,width,depth,innerWidth,innerDepth,frameLight}=result
 const original=mode==='image'
 const source=document.createElement('canvas')
 source.width=raster.width;source.height=raster.height
 const pixels=new Uint8ClampedArray(raster.data)
 if(!original)for(let i=0;i<levels.length;i++){
  const level=Math.round(255*Math.max(0,levels[i]-options.base)/options.detail)
  for(let k=0;k<3;k++)pixels[i*4+k]=mode==='light'?lightChannel(light[i*3+k],gain):level
  pixels[i*4+3]=255
 }
 source.getContext('2d').putImageData(new ImageData(pixels,raster.width,raster.height),0,0)
 const w=original?innerWidth:width,d=original?innerDepth:depth
 const factor=1280/Math.max(w,d)
 canvas.width=Math.max(1,Math.round(w*factor));canvas.height=Math.max(1,Math.round(d*factor))
 const context=canvas.getContext('2d')
 if(!original&&margin){
  const level=Math.round(255*Math.max(0,options.frame-options.base)/options.detail)
  const rgb=mode==='light'?frameLight.map(x=>lightChannel(x,gain)):[level,level,level]
  context.fillStyle='rgb('+rgb.join(',')+')'
  context.fillRect(0,0,canvas.width,canvas.height)
 }
 const offset=original?0:Math.round(margin*factor)
 context.imageSmoothingEnabled=mode!=='height'
 context.drawImage(source,offset,offset,Math.max(1,canvas.width-2*offset),Math.max(1,canvas.height-2*offset))
}
function decorate(mesh,result,options,slots){
 const material=mesh.material,geometry=mesh.geometry
 if(slots){
  const colors=options.colors.map(c=>new T.Color(c))
  const attr=new T.BufferAttribute(new Float32Array(slots.length*9),3)
  for(let i=0;i<slots.length;i++){
   const {r,g,b}=colors[slots[i]-1]
   for(let j=0;j<3;j++)attr.setXYZ(3*i+j,r,g,b)
  }
  geometry.setAttribute('color',attr)
  material.vertexColors=true
 }
 const sequence=slots?[]:result.segments
 const bounds=new Float32Array(16)
 const inks=Array.from({length:16},()=>new T.Color('#ffffff'))
 for(let i=0;i<sequence.length;i++){
  bounds[i]=layerTop(sequence[i].from-1,options)
  inks[i].set(sequence[i].color)
 }
 material.roughness=.82
 material.metalness=.025
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{
   reliefStack:{value:inks},reliefCuts:{value:bounds},reliefLength:{value:sequence.length},
   reliefStep:{value:options.layer},reliefFirst:{value:options.first}
  })
  shader.vertexShader='varying float reliefZ;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nreliefZ=position.z;')
  shader.fragmentShader='varying float reliefZ; uniform vec3 reliefStack[16]; uniform float reliefCuts[16]; uniform int reliefLength; uniform float reliefStep; uniform float reliefFirst;\n'+shader.fragmentShader.replace('#include <color_fragment>',[
   '#include <color_fragment>',
   'for(int i=0;i<16;i++){',
   ' if(i>=reliefLength)break;',
   ' if(i==0||reliefZ>reliefCuts[i]+.00001)diffuseColor.rgb=reliefStack[i];',
   '}',
   'float band=(reliefZ-reliefFirst)/reliefStep;',
   'float scale=1.-smoothstep(.18,.8,fwidth(band));',
   'diffuseColor.rgb*=1.-.1*scale*pow(.5+.5*cos(band*6.283),3.);'
  ].join('\n'))
 }
 material.customProgramCacheKey=()=> 'relief-steps-v1'
 material.needsUpdate=true
}
export class ReliefPreview{
 constructor(host){
  this.host=host
  this.view=new PartView(host)
  this.flat=document.createElement('canvas')
  this.flat.className='relief-sheet'
  this.flat.hidden=true
  host.append(this.flat)
  this.mode='solid'
  this.gain=1.6
 }
 set(result,options){
  const reset=!this.result||this.result.width!==result.width||this.result.depth!==result.depth
  this.result=result;this.options=options;this.level=result.maximum
  this.redraw(reset)
 }
 redraw(reset=false){
  if(!this.result)return
  const scene=this.mode==='solid'
  this.view.renderer.domElement.hidden=!scene
  this.flat.hidden=scene
  this.host.dataset.reliefView=this.mode
  if(scene){
   const {points,faceSlots}=cutRelief(this.result,layerTop(this.level,this.options))
   this.view.set([{points,color:'#ffffff'}],top,{reset})
   decorate(this.view.root.children[0],this.result,this.options,faceSlots)
   this.view.draw()
  }else drawFlat(this.flat,this.result,this.options,this.mode,this.gain)
 }
 show(mode){
  this.mode=mode
  this.redraw(true)
 }
 cut(level){
  if(!this.result)return
  this.level=level
  cancelAnimationFrame(this.frame)
  this.frame=requestAnimationFrame(()=>this.redraw())
 }
 reset(flat=false){this.view.reset(flat)}
 setGain(gain){this.gain=gain;if(this.mode==='light')this.redraw()}
 dispose(){cancelAnimationFrame(this.frame);this.view.dispose();this.flat.remove()}
}
