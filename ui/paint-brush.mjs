import {lx} from './language.mjs'
import * as T from 'three'
import {S,$,clamp,color,fmt} from './base.mjs'
import {bounds,makeMatrix,world} from './document.mjs'
import {facets,selectFaces,topology} from '../core/inspect.mjs'
import {locateMask,maskTree,vertexTriplet} from '../core/annotations.mjs'
import {KEEP,bandSampler,brushSampler,mirroredStrokes,paintFace} from '../core/paint-masks.mjs'
import {paintRegions,regionAt,replaceRegions,visitRegion} from '../core/paint-regions.mjs'

const cache=new WeakMap()
let overlay,delay
export function preparePaint(m){
 const p=world(m)
 if(cache.get(m)?.p!==p)cache.set(m,{p})
 return cache.get(m)
}
export function paintValue(){
 const b=S.brush
 return b.erase?0:b.type==='color'?b.slot:b.marker
}
export function markColor(kind,n,base=1){
 if(kind==='color')return color(S.tools[(n||base)-1]?.color)
 return n===1?'#38d7a4':n===2?'#fc4958':'#8ba3b9'
}
export function markLabel(kind,n){
 if(n===0)return kind==='color'?lx('Grundfarbe'):lx('Löschen')
 if(n===KEEP)return lx('Unverändert')
 if(kind==='color')return (lx('Platz')+' ')+n
 return n===1?kind==='support'?lx('Erzwingen'):lx('Bevorzugen'):lx('Sperren')
}
export function pickValue(hit){
 const {m,faceIndex:i}=hit,k=S.brush.type
 const tree=maskTree(m.paint,k,i)
 const raw=typeof tree==='number'?tree:locateMask(vertexTriplet(world(m),i),tree,hit.point.toArray()).value
 return raw||(k==='color'?m.slot:0)
}
function strokes(hit,from){
 const b=bounds(hit.m),center=[b.x,b.y,b.z]
 return mirroredStrokes(from||hit.point.toArray(),hit.point.toArray(),hit.normal.toArray(),center,S.brush.axes)
}
function surface(hit,c){
 const m=hit.m,b=S.brush,i=hit.faceIndex
 if(b.mode==='facet'){
  if(c.facet?.face!==i)c.facet={face:i,indices:[i],area:0}
  return c.facet
 }
 if(c.p.length>600000*9)throw Error(lx('Für Füllungen das Netz auf höchstens 600.000 Dreiecke vereinfachen.'))
 c.faces??=facets(c.p);c.mesh??=topology(c.p,true)
 if(b.mode==='island'||b.same){
  const angle=b.mode==='island'?null:b.angle
  const key=[S.serial,b.type,angle,m.slot].join('/')
  if(c.regions?.key!==key||c.regions.g.paint!==m.paint){
   const n=c.faces.normals,cos=Math.cos(angle*Math.PI/180)
   const canCross=angle===null?null:(a,b)=>n[3*a]*n[3*b]+n[3*a+1]*n[3*b+1]+n[3*a+2]*n[3*b+2]+1e-6>=cos
   const g=paintRegions(c.p,m.paint,b.type,m.slot,{mesh:c.mesh,geometry:c.faces,canCross})
   c.regions={key,g}
  }
  const {g}=c.regions,id=regionAt(g,i,hit.point.toArray())
  if(c.region?.g!==g||c.region.id!==id)c.region={g,id,area:g.area[id]}
  return c.region
 }
 if(c.flood?.angle!==b.angle||!c.flood.included[i]){
  const indices=selectFaces(c.p,c.faces,c.mesh.adj,i,b.angle)
  const included=new Uint8Array(c.faces.n)
  let area=0
  for(const f of indices){included[f]=1;area+=c.faces.area[f]}
  c.flood={indices,included,area,angle:b.angle}
 }
 return c.flood
}
function visitBrush(hit,c,stroke,value,add){
 const p=c.p,b=S.brush,i=hit.faceIndex,m=hit.m
  const tree=hit.object?.geometry.boundsTree,r=b.radius
  const inv=tree?makeMatrix(m).invert():null
  const scale=Math.min(...m.scale.map(Math.abs))
  if(b.front)c.faces??=facets(p)
  // Connect successive samples on the same side of the part. Moving through
  // free space or around a sharp corner starts a fresh stroke segment.
  const link=stroke?.last&&stroke.normal.dot(hit.normal)>.25&&
   (stroke.face===i||stroke.last.distanceTo(hit.point)<Math.max(14,8*r))
  for(const {start,end,normal} of strokes(hit,link?stroke.last.toArray():null)){
   const sampler=brushSampler(start,end,r,value)
   const visit=j=>{
    if(b.front){
     const n=c.faces.normals
     if(n[j*3]*normal[0]+n[j*3+1]*normal[1]+n[j*3+2]*normal[2]<.05)return false
    }
    if(!b.precision){if(sampler.classify(vertexTriplet(p,j))!==KEEP)add(j)}
    else add(j,sampler,clamp(.065*r,.07,.35))
    return false
   }
   if(tree){
    const box=new T.Box3().setFromPoints([new T.Vector3(...start).applyMatrix4(inv),new T.Vector3(...end).applyMatrix4(inv)]).expandByScalar(r/scale)
    tree.shapecast({intersectsBounds:bounds=>bounds.intersectsBox(box),intersectsTriangle:(tri,j)=>visit(j)})
   }else for(let j=0;j<p.length/9;j++)visit(j)
  }
}
function coarseSelection(hit,c){
 const ids=new Set()
 visitBrush(hit,c,null,paintValue(),i=>ids.add(i))
 const indices=[...ids]
 if(c.coarse?.indices.length===indices.length&&indices.every((n,i)=>n===c.coarse.indices[i]))return c.coarse
 c.coarse={indices}
 return c.coarse
}
export function paintPixels(m,hit,stroke){
 const c=preparePaint(m),p=c.p,b=S.brush,k=b.type
 const value=stroke.value,changed=new Set()
 const add=(j,sampler=null,res=.2)=>{if(paintFace(m.paint,k,p,j,value,sampler,res))changed.add(j)}
 if(b.mode==='height'){
  const lo=hit.point.z-b.band/2,hi=lo+b.band
  const sampler=bandSampler([{lo,hi,value}])
  for(let j=0,t=0;t<p.length;t+=9,j++){
   if(Math.max(p[t+2],p[t+5],p[t+8])>=lo&&Math.min(p[t+2],p[t+5],p[t+8])<=hi)add(j,sampler,clamp(b.band/6,.05,.18))
  }
 }else if(b.mode==='brush'){
  visitBrush(hit,c,stroke,value,add)
 }else{
  const area=surface(hit,c)
  if(area.g){
   const list=replaceRegions(area.g,new Map([[area.id,value]]))
   c.regions=null;c.region=null
   return list
  }
  for(const j of area.indices)add(j)
 }
 if(changed.size){c.regions=null;c.region=null}
 return [...changed]
}

function geometryFor(area,p){
 const geo=new T.BufferGeometry()
 let points
 if(area.g){
  const {g,id}=area
  let count=0
  for(let k=g.head[id];k>=0;k=g.next[k])count++
  points=new Float32Array(count*9)
  let off=0
  visitRegion(g,id,v=>{
   for(let j=0;j<3;j++){points.set(v[j],off);off+=3}
  })
 }else{
  points=new Float32Array(area.indices.length*9)
  let offset=0
  for(const f of area.indices)for(let k=0;k<9;k++)points[offset++]=p[9*f+k]
 }
 geo.setAttribute('position',new T.BufferAttribute(points,3))
 return geo
}
function showHint(message){
 const label=$('#paint-hit')
 if(label)label.textContent=message||label.dataset.idle
}
export function clearPaintHover(){
 clearTimeout(delay)
 if(overlay){
  const {mesh,stage,owned}=overlay
  stage.inspector.remove(mesh)
  if(owned)mesh.geometry.dispose()
  mesh.material.dispose();stage.request()
  overlay=null
 }
 showHint()
}
function setup(stage,hit,area){
 const {m}=hit
 if(overlay?.m===m&&overlay.area===area&&overlay.stage===stage)return overlay.mesh
 clearPaintHover()
 const geo=area?geometryFor(area,world(m)):hit.object.geometry
 const uniforms={
  ink:{value:new T.Color()},normalWorld:{value:new T.Matrix3().getNormalMatrix(makeMatrix(m))},
  radius:{value:0},band:{value:new T.Vector2()},count:{value:0},front:{value:false},
  centers:{value:Array.from({length:8},()=>new T.Vector3())},
  directions:{value:Array.from({length:8},()=>new T.Vector3())}
 }
 // Analytic brush and height previews share the original geometry. A colour
 // island instead supplies only the selected leaf triangles in world space.
 const material=new T.ShaderMaterial({
  uniforms,transparent:true,side:T.DoubleSide,depthWrite:false,
  polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-14,
  vertexShader:'varying vec3 worldP; varying vec3 worldN; uniform mat3 normalWorld; void main(){ vec4 p=modelMatrix*vec4(position,1.0); worldP=p.xyz; worldN=normalWorld*normal; gl_Position=projectionMatrix*viewMatrix*p; }',
  fragmentShader:[
  'varying vec3 worldP; varying vec3 worldN;',
  'uniform vec3 ink; uniform float radius; uniform vec2 band; uniform int count; uniform bool front;',
  'uniform vec3 centers[8]; uniform vec3 directions[8];',
  'void main(){',
  ' if(band.y>band.x&&(worldP.z<band.x||worldP.z>band.y))discard;',
  ' float d=1e9;',
  ' if(count>0){',
  '  for(int j=0;j<8;j++){',
  '   if(j>=count)break;',
  '   if(!front||dot(normalize(worldN),directions[j])>=.05)d=min(d,distance(worldP,centers[j]));',
  '  }',
  '  if(d>radius)discard;',
  ' }',
  ' float stripe=smoothstep(.72,.93,fract((gl_FragCoord.x-gl_FragCoord.y)/13.));',
  ' vec3 contrast=dot(ink,vec3(.21,.72,.07))>.45?vec3(.02):vec3(1.);',
  ' float rim=count>0?smoothstep(.89,.99,d/radius):0.;',
  ' gl_FragColor=vec4(mix(ink,contrast,max(.46*stripe,rim)),.86+.12*rim);',
  ' #include <colorspace_fragment>',
  '}'
  ].join('\n')
 })
 const mesh=new T.Mesh(geo,material)
 if(!area){mesh.matrixAutoUpdate=false;mesh.matrix.copy(makeMatrix(m))}
 mesh.renderOrder=10
 stage.inspector.add(mesh)
 overlay={stage,mesh,area,m,owned:!!area}
 return mesh
}
export function previewPaint(hit,stage,stroke,deferred=false){
 clearTimeout(delay)
 if(!hit||S.tool!=='paint'||hit.m.locked||hit.m.role!=='part'){
  if(overlay)clearPaintHover()
  else if(S.tool==='paint')showHint()
  if(stroke&&S.brush.mode==='brush')stroke.last=null
  return false
 }
 const b=S.brush,m=hit.m,c=preparePaint(m)
 if(stroke&&stroke.m!==m){stroke.last=null;clearPaintHover();return true}
 if(stroke&&b.mode!=='brush'){clearPaintHover();return true}
 if(b.mode==='sample'){
  showHint(markLabel(b.type,pickValue(hit))+' aufnehmen')
  return false
 }
 const flood=b.mode==='fill'||b.mode==='island'
 if(flood&&!deferred&&!c.mesh&&c.p.length>80000*9){
  showHint(lx('Auswahl wird ermittelt …'))
  delay=setTimeout(()=>{if(S.tool==='paint'&&S.view==='prepare')previewPaint(hit,stage,null,true)},95)
  return false
 }
 try{
  const area=flood||b.mode==='facet'?surface(hit,c):b.mode==='brush'&&!b.precision?coarseSelection(hit,c):null
  const mesh=setup(stage,hit,area),u=mesh.material.uniforms
  const value=stroke?.value??paintValue()
  u.ink.value.set(markColor(b.type,value,m.slot))
  u.count.value=0;u.band.value.set(0,0)
  const name=markLabel(b.type,value)
  if(b.mode==='height'){
   const lo=hit.point.z-b.band/2
   u.band.value.set(lo,lo+b.band)
   showHint('Z '+fmt(lo,2)+' bis '+fmt(lo+b.band,2)+' mm')
  }else if(b.mode==='brush'){
   const all=strokes(hit)
   u.count.value=b.precision?all.length:0;u.front.value=b.front;u.radius.value=b.radius
   all.forEach(({end,normal},i)=>{u.centers.value[i].fromArray(end);u.directions.value[i].fromArray(normal)})
   showHint(name+' · Ø '+fmt(b.radius*2,2)+' mm'+(all.length>1?' · '+all.length+'-fach':''))
  }else if(b.mode==='facet')showHint((lx('Dreieck')+' ')+fmt(hit.faceIndex+1,0)+' · '+name)
  else showHint((area.g?markLabel(b.type,area.g.values[area.id])+' → '+name:name)+' · '+fmt(area.area,2)+' mm²')
  stage.request()
  return b.mode!=='brush'
 }catch(e){
  clearPaintHover();showHint(e.message)
  return false
 }
}
