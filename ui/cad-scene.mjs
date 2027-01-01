import {PartView} from './part-view.mjs'
import {wheelPair} from '../core/cad-gears.mjs'
import * as T from 'three'
import {lx} from './language.mjs'
export class CadScene{
 constructor(host){
  this.view=new PartView(host)
  this.view.renderer.domElement.setAttribute('aria-label',lx('3D-Vorschau · mit Maus drehen und zoomen'))
  this.turn=0
  this.resize=new ResizeObserver(()=>{
   if(this.view.n&&host.clientWidth&&host.clientHeight&&this.view.camera.zoom===1)this.view.reset()
  })
  this.resize.observe(host)
 }
 orient(key='iso'){
  const v=this.view
  if(!v.n)return
  const dirs={iso:[.79,-1.34,1],top:[0,0,1],front:[0,-1,0],right:[1,0,0],bottom:[0,0,-1]}
  v.eye=new T.Vector3(...dirs[key]).normalize()
  v.v=new T.Vector3(...(key==='top'?[0,1,0]:key==='bottom'?[0,-1,0]:[0,0,1]))
  v.reset()
 }
 set(doc,items,part,overview,fit=false){
  const view=this.view
  const pair=doc.kind==='pair'&&overview?wheelPair(doc.values):null
  this.pair=pair
  const shown=items.filter(item=>item.points&&(overview||item.part===part))
  if(!shown.length){view.clear();view.draw();return}
  const dx=shown.length<2?0:pair?pair.center:shown[0].b.maxX-shown[1].b.minX+12
  const frame={eye:[.79,-1.34,1],u:[1,0,0],v:[0,0,1],n:[0,0,1]}
  if(view.eye&&!fit){frame.eye=view.eye.toArray();frame.v=view.v.toArray()}
  const data=shown.map((item,k)=>{
   const points=item.points.slice()
   if(k)for(let i=0;i<points.length;i+=3)points[i]+=dx
   return {points,color:item.part===1?'#e4ad67':'#58c9b8'}
  })
  const span=shown.map(a=>[a.b.w,a.b.h,a.b.d]).flat().reduce((a,b)=>a+b,0)
  const rescale=this.span&&(span/this.span>1.04||span/this.span<.94)
  if(fit||rescale)this.span=span
  view.set(data,frame,{reset:fit||!!rescale})
  if(dx){
   const b=view.root.children[1]
   b.geometry.translate(-dx,0,0);b.position.x=dx
  }
  this.spin(this.turn)
 }
 spin(t){
  this.turn=t
  const meshes=this.view.root.children
  if(this.pair&&meshes.length===2){
   meshes[0].rotation.z=t*this.pair.first.step
   meshes[1].rotation.z=-t*this.pair.second.step
  }
  this.view.draw()
 }
 dispose(){this.resize.disconnect();this.view.dispose()}
}
