import {lx} from './language.mjs'
import * as T from 'three'
import {S,clamp,fmt} from './base.mjs'
import {exclusions,bedCheck,rect} from '../core/bed.mjs'

export function dispose(group){
 group.traverse(o=>{
  o.geometry?.dispose()
  if(o.geometry?.boundsTree)o.geometry.boundsTree=null
  for(let m of (Array.isArray(o.material)?o.material:[o.material])){
   m?.map?.dispose();m?.dispose()
  }
 })
 group.removeFromParent()
}
export function lineSegments(points,color='#ffffff',opacity=1,always=false){
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
 let mat=new T.LineBasicMaterial({color,transparent:opacity<1||always,opacity,depthWrite:!always,depthTest:!always,toneMapped:false})
 const mesh=new T.LineSegments(geo,mat)
 if(always)mesh.renderOrder=9
 return mesh
}
export function footprint(e,r=4){
 let shape=new T.Shape()
 const {minX:x,minY:y,maxX:X,maxY:Y}=e
 if(e.rectangle&&r){
  shape.moveTo(x+r,y);shape.lineTo(X-r,y);shape.quadraticCurveTo(X,y,X,y+r);shape.lineTo(X,Y-r);shape.quadraticCurveTo(X,Y,X-r,Y)
  shape.lineTo(x+r,Y);shape.quadraticCurveTo(x,Y,x,Y-r);shape.lineTo(x,y+r);shape.quadraticCurveTo(x,y,x+r,y)
 }else{
  shape.moveTo(...e.area[0])
  for(let i=1;i<e.area.length;i++)shape.lineTo(...e.area[i])
 }
 shape.closePath();return shape
}
function bedTexture(e,multi){
 const light=(S.uiTheme||S.config.theme)==='light',night=(S.uiTheme||S.config.theme)==='night'
 const canvas=document.createElement('canvas'),max=Math.max(e.W,e.D)
 const scale=clamp(2450/max,1,18)
 canvas.width=Math.round(e.W*scale);canvas.height=Math.round(e.D*scale)
 const c=canvas.getContext('2d')
 c.scale(scale,scale)
 const grad=c.createLinearGradient(0,0,e.W,e.D)
 for(let [k,v] of [[0,light?'#bac5cf':night?'#323137':'#394454'],[.58,light?'#d8dfe6':night?'#29292d':'#323c4a'],[1,light?'#c3d0db':night?'#27262b':'#303a45']])grad.addColorStop(k,v)
 c.fillStyle=grad;c.fillRect(0,0,e.W,e.D)
 const thick=max/2450
 let step=max<160?5:max<440?10:max<1200?20:50
 const ink=light?'49,72,93':'218,234,255'
 if(S.config.grid!==false){
  for(let dim=0;dim<2;dim++){
   const len=dim?e.D:e.W,min=dim?e.minY:e.minX
   for(let v=Math.ceil(min/step)*step;v<len+min-.01;v+=step){
    const t=dim?len-(v-min):v-min,major=v%(step*5)===0
    c.strokeStyle='rgba('+ink+','+(major?.29:.135)+')';c.lineWidth=(major?2.45:1.55)*thick
    c.beginPath()
    if(dim){c.moveTo(0,t);c.lineTo(e.W,t)}else{c.moveTo(t,0);c.lineTo(t,e.D)}
    c.stroke()
   }
  }
  if(e.rectangle&&e.W/e.D<3){
   c.fillStyle='rgba('+ink+',.55)';c.font='500 '+(max*.0118)+'px Inter, Arial'
   c.textAlign='center'
   for(let v=Math.ceil(e.minX/(step*5))*step*5;v<e.maxX-12*thick;v+=step*5){
    if(v-e.minX<4)continue
    c.fillText(v,v-e.minX,e.D-13*thick)
   }
   c.textAlign='left'
   for(let v=Math.ceil(e.minY/(step*5))*step*5;v<e.maxY-12*thick;v+=step*5)if(v>e.minY+4)c.fillText(v,15*thick,e.D+e.minY-v-9*thick)
  }
 }
 if(S.config.zones!==false){
  for(let zone of exclusions(e,multi?2:1)){
   c.save();c.beginPath()
   for(let j=0;j<zone.length;j++){
    const [x,y]=zone[j]
    c[j?'lineTo':'moveTo'](x-e.minX,e.maxY-y)
   }
   c.closePath();c.clip()
   c.fillStyle='rgba(215,132,66,.21)';c.fillRect(0,0,e.W,e.D)
   c.strokeStyle='rgba(246,164,92,.42)';c.lineWidth=1.1
   c.beginPath()
   for(let k=-max;k<max*2;k+=5){c.moveTo(k,0);c.lineTo(k+e.D,e.D)}
   c.stroke();c.restore()
  }
 }
 if(S.config.bedLabel!==false&&e.W/e.D<2.8){
  let name=(S.profiles?.machines?.find(p=>p.id===S.setup.preset)?.name||e.model||e.series).replace('Bambu Lab ','').replace('Creality ','').slice(0,27).toUpperCase()
  const size=Math.min(e.W*.028,Math.min(e.D,.9*e.W)*.043)
  c.font='800 '+size+'px Inter, Arial';c.fillStyle='rgba('+ink+',.54)'
  c.textAlign='center'
  const area=bedCheck(e,multi?2:1)
  const width=Math.min(c.measureText(name).width,e.W*.5)+size
  for(const height of [e.rectangle?1.12:2.1,3.8,5.5]){
   const y=e.minY+size*height
   if(area.bounds(rect(e.cx-width/2,y-.2*size,width,size*1.25))){
    c.fillText(name,e.W*.5,e.maxY-y,e.W*.5)
    break
   }
  }
 }
 const texture=new T.CanvasTexture(canvas)
 texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=8
 return texture
}
export function makeBed(e,multi){
 const g=new T.Group(),max=Math.max(e.W,e.D),thickness=max*.018
 // Hide the opaque underside, texture and its shadow as a single unit.
 // The outline and build-volume guides remain useful when working below Z=0.
 const surface=new T.Group()
 g.surface=surface
 g.add(surface)
 const shape=footprint(e,Math.min(e.W,e.D)*.023)
 const body=new T.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:true,bevelSize:max*.0028,bevelThickness:max*.0028,bevelSegments:3,curveSegments:12})
 const frame=new T.Mesh(body,new T.MeshStandardMaterial({color:(S.uiTheme||S.config.theme)==='light'?0x8996a9:0x242b34,metalness:.3,roughness:.65}))
 frame.position.z=-thickness-max*.0028-.13
 surface.add(frame)
 const top=new T.ShapeGeometry(shape,14)
 const {position,uv}=top.attributes
 for(let i=0;i<position.count;i++)uv.setXY(i,(position.getX(i)-e.minX)/e.W,(position.getY(i)-e.minY)/e.D)
 const bed=new T.Mesh(top,new T.MeshBasicMaterial({map:bedTexture(e,multi),side:T.DoubleSide,toneMapped:false}))
 bed.position.z=-.064;surface.add(bed)
 const shadow=new T.Mesh(top.clone(),new T.ShadowMaterial({opacity:(S.uiTheme||S.config.theme)==='light'?.19:.33,transparent:true,depthWrite:false}))
 shadow.position.z=-.04;shadow.receiveShadow=true;shadow.renderOrder=1;surface.add(shadow)
 const outline=shape.getPoints(12),outer=[]
 for(let i=0;i<outline.length-1;i++)outer.push(outline[i].x,outline[i].y,-.03,outline[i+1].x,outline[i+1].y,-.03)
 const border=lineSegments(outer,(S.uiTheme||S.config.theme)==='light'?'#627488':'#afc4db',.59)
 g.add(border)
 if((e.rectangle||e.circle&&e.cx===0&&e.cy===0)&&S.config.axes!==false){
  const origin=new T.Vector3(clamp(0,e.minX,e.maxX),clamp(0,e.minY,e.maxY),.4),len=max*.065
  ;[0xe37578,0x68d898,0x69aafe].forEach((col,axis)=>{
   const arrow=new T.ArrowHelper(new T.Vector3().setComponent(axis,1),origin,len,col,len*.22,len*.118)
   g.add(arrow)
  })
 }
 if(S.config.volume){
  const roof=outer.map((x,i)=>i%3===2?e.H:x),v=[]
  let indices=e.rectangle||e.circle?[[e.minX,e.minY],[e.minX,e.maxY],[e.maxX,e.maxY],[e.maxX,e.minY]]:e.area
  if(e.circle)indices=[[e.minX,e.cy],[e.maxX,e.cy],[e.cx,e.minY],[e.cx,e.maxY]]
  for(let [x,y] of indices)v.push(x,y,0,x,y,e.H)
  g.add(lineSegments([...roof,...v],'#94adcb',.26))
 }
 return g
}
export function bboxCorners(bounds,hex){
 const b=bounds,l=Math.min(Math.max(b.w,b.d,b.h)*.14,16),pts=[]
 const mins=[b.minX-.8,b.minY-.8,b.minZ+.03],maxs=[b.maxX+.8,b.maxY+.8,b.maxZ+.9]
 for(let i=0;i<8;i++){
  const p=mins.map((v,k)=>(i>>k&1)?maxs[k]:v)
  for(let k=0;k<3;k++){
   let x=p.slice()
   x[k]+=(i>>k&1?-1:1)*Math.min(l,(maxs[k]-mins[k])*.28)
   pts.push(...p,...x)
  }
 }
 return lineSegments(pts,hex,.96,true)
}
export function drawCube(canvas,camera){
 let w=canvas.width,ctx=canvas.getContext('2d')
 const q=camera.quaternion.clone().invert()
 const faces=[
  [0,1,'R','right'],[0,-1,'L','left'],[1,1,lx('Hinten'),'back'],[1,-1,lx('Vorn'),'front'],[2,1,lx('Oben'),'top'],[2,-1,lx('Unten'),'bottom']
 ]
 const scheme=(S.uiTheme||S.config.theme)==='light'?['#c2cfdb','#f2f6fa','#8091a6','#334256']:['#313b49','#475566','#899bb1','#ecf2fa']
 const regions=[]
 ctx.clearRect(0,0,w,w);ctx.lineJoin='round'
 for(let [axis,sign,name,view] of faces){
  const n=new T.Vector3().setComponent(axis,sign).applyQuaternion(q)
  if(n.z<.004)continue
  const p=new T.Vector3().setComponent(axis,sign)
  let right=axis===2?new T.Vector3(1,0,0):new T.Vector3().setComponent(axis===0?1:0,axis===0?sign:-sign)
  let up=axis===2?new T.Vector3(0,sign,0):new T.Vector3(0,0,1)
  p.applyQuaternion(q);right.applyQuaternion(q);up.applyQuaternion(q)
  const scale=w*.256,x=w/2+p.x*scale,y=w/2-p.y*scale
  const region=new Path2D()
  for(let [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
   const X=x+(right.x*i+up.x*j)*scale,Y=y-(right.y*i+up.y*j)*scale
   region.lineTo(X,Y)
  }
  region.closePath();ctx.fillStyle=scheme[axis===2?1:0];ctx.fill(region)
  ctx.strokeStyle=scheme[2];ctx.lineWidth=w*.009;ctx.stroke(region)
  ctx.save()
  ctx.setTransform(right.x*scale,-right.y*scale,-up.x*scale,up.y*scale,x,y)
  ctx.scale(.01,.01)
  ctx.fillStyle=scheme[3];ctx.textBaseline='middle';ctx.textAlign='center';ctx.font='650 45px Inter, Arial'
  ctx.fillText(name,0,2,168);ctx.restore()
  regions.push({region,view})
 }
 canvas.regions=regions
}
