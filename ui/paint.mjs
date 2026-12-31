import * as T from 'three'
import {S,$,$$,uid,h,ic,ib,btn,act,opt,field,hint,tag,numberInput,toggle,modal,confirmFoot,ask,clamp,fmt,chip,readable,shortMat,run,use,emit,on,call,toast,saveSoon,color} from './base.mjs'
import {bed,world,bounds,groupOf,makeMatrix,record,snapshot,restore,select,changed,edit,process,activeProcess} from './document.mjs'
import {facets,topology,selectFaces} from '../core/inspect.mjs'
import {readMask,children,annotate,vertexTriplet} from '../core/annotations.mjs'

let stroke
const meshCache=new WeakMap()
const defaultBrush={mode:'brush',radius:3,type:'color',marker:1,angle:18,slot:1,precision:true,erase:false,band:2,front:true}
const types={color:'Farbe',support:'Stützen',seam:'Naht'}
const names={brush:'Pinsel',fill:'Fläche füllen',height:'Höhenband',facet:'Dreieck'}
const modes={brush:'paintbrush',fill:'paint-bucket',height:'layers-2',facet:'triangle'}
const val=()=>S.brush.erase?0:S.brush.type==='color'?S.brush.slot:S.brush.marker
function paintBody(){
 const b=S.brush
 b.slot=clamp(b.slot,1,S.tools.length)
 const sync=S.tools.map((t,i)=>'<button type="button" class="model-color '+(!b.erase&&b.slot===i+1?'on':'')+'"'+act('paintSlot',i+1,'Platz '+(i+1)+' · '+shortMat(t.material))+'>'+chip(t.color,i+1)+'</button>').join('')
 const toggleType=Object.keys(types).map(k=>'<button type="button" class="'+(k===b.type?'active':'')+'"'+act('paintType',k)+'>'+types[k]+'</button>').join('')
 const active=b.type==='color'?'<div class="row wrap gap4 mt">'+sync+(S.tools.length<S.meta.cap?ib('addMaterial','plus','Platz hinzufügen','','outline'):'')+'</div>'+
  (S.tools.length===1?'<div class="mt">'+hint(S.meta.cap>1?'Für eine zweite Farbe einen Platz ergänzen.':'Dieses Profil hat einen Filamentplatz. Stützen und Nähte sind verfügbar.')+'</div>':''):
  '<div class="grid2 mt">'+btn('paintMarker',b.type==='support'?'Erzwingen':'Bevorzugen','circle-plus','small '+(!b.erase&&b.marker===1?'green-flag':''),1)+btn('paintMarker','Sperren','circle-minus','small '+(!b.erase&&b.marker===2?'red-flag':''),2)+'</div>'
 const brush='<div class="selection-actions">'+Object.entries(modes).map(([v,i])=>ib('paintBrush',i,names[v],v,b.mode===v?'active':'')).join('')+'</div>'
 const range=(k,low,hi,suffix,step=1)=>'<div class="line sub-label"><span>'+({radius:'Radius',angle:'Kantenwinkel',band:'Bandhöhe'})[k]+'</span><strong id="paint-value">'+fmt(b[k],2)+' '+suffix+'</strong></div><input type="range" min="'+low+'" max="'+hi+'" step="'+step+'" value="'+b[k]+'" data-f="brushSlider" data-v="'+k+'">'
 const more=b.mode==='brush'?range('radius',.25,28,'mm',.25)+'<div class="line mt">'+toggle('brushCheck',b.precision,'Feine Kanten','precision','Unterteilt große Dreiecke für rundere Pinselstriche.')+toggle('brushCheck',b.front,'Vorne','front','Nur nach vorn gerichtete Flächen.')+'</div>':
 b.mode==='fill'?range('angle',0,135,'°'):b.mode==='height'?range('band',.1,50,'mm',.1):''
 const m=S.picked
 const count=m?new Set([...Object.keys(m.paint[b.type]),...Object.keys(m.paint.detail?.[b.type]||{})]).size:0
 return '<div class="segment">'+toggleType+'</div>'+active+brush+'<div class="line"><strong>'+names[b.mode]+'</strong>'+btn('paintErase','Radierer','eraser','small '+(b.erase?'active':''))+'</div>'+more+
 '<p class="copy mt">Links malen, rechts löschen. Mit Strg und linker Maustaste drehen.</p>'+
 (b.type==='support'?'<div class="mt">'+hint(process().enable_support==='1'?'Grüne Markierung erzwingt Stützen, rot sperrt sie.':'Beim ersten Erzwingen wird die manuelle Stützung aktiviert.')+'</div>':'')+
 '<div class="inspector-links">'+btn('paintByAngle','Überhang markieren','triangle-right','ghost small')+
 btn('paintBand','Exakter Höhenbereich','layers-3','ghost small')+'</div><div class="line inspector-end"><small class="clip">'+(m?fmt(count,0)+' Flächen':'Modell wählen')+'</small>'+btn('paintClear','Löschen','eraser','small','','Markierungen für die Auswahl löschen',!m)+'</div>'
}
function prep(m){
 const p=world(m)
 if(meshCache.get(m)?.p!==p)meshCache.set(m,{p})
 return meshCache.get(m)
}
const tri=new T.Triangle(),closest=new T.Vector3()
function dist2(a,b){return (a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2}
function refit(verts,node,selector,value,res,depth=0){
 if(node===value)return node
 const test=selector(verts)
 if(test===0)return node
 if(test===1)return value
 const [a,b,c]=verts
 if(depth>=11||Math.max(dist2(a,b),dist2(a,c),dist2(c,b))<=res**2){
  if(typeof node==='number')return selector([a.map((x,i)=>(x+b[i]+c[i])/3)])===1?value:node
  if(depth>=11)return node
 }
 const leaf=typeof node==='number'
 const splits=leaf?3:node.splits,side=leaf?0:node.side
 const parts=children(verts,splits,side).map((child,i)=>refit(child,leaf?node:node.parts[i],selector,value,res,depth+1))
 if(parts.every(t=>t===parts[0]))return parts[0]
 if(!leaf&&parts.every((t,i)=>t===node.parts[i]))return node
 return {parts,splits,side}
}
function colorOne(m,cache,i,k,value,selector=null,res=.3){
 const raw=m.paint.detail?.[k]?.[i]
 const node=raw?readMask(raw,32).root:m.paint[k][i]||0
 if(node===value)return false
 const next=selector?refit(vertexTriplet(cache.p,i),node,selector,value,res):value
 if(next===node)return false
 annotate(m.paint,k,i,next)
 return true
}
function band(lo,hi){
 return v=>{
  if(v.length===1)return v[0][2]>=lo&&v[0][2]<=hi?1:0
  if(Math.max(v[0][2],v[1][2],v[2][2])<lo||Math.min(v[0][2],v[1][2],v[2][2])>hi)return 0
  return v.every(p=>p[2]>=lo&&p[2]<=hi)?1:2
 }
}
function ball(pt,radius){
 const center=pt.toArray(),rr=radius**2
 return v=>{
  if(v.length===1)return dist2(v[0],center)<=rr?1:0
  tri.a.fromArray(v[0]);tri.b.fromArray(v[1]);tri.c.fromArray(v[2])
  if(tri.closestPointToPoint(pt,closest).distanceToSquared(pt)>rr)return 0
  return v.every(p=>dist2(p,center)<=rr)?1:2
 }
}
function markPixels(m,hit,c,value){
 const p=c.p,b=S.brush,k=b.type,i=hit.faceIndex
 let result=[]
 const add=(j,selector=null,res=.3)=>{if(colorOne(m,c,j,k,value,selector,res))result.push(j)}
 if(b.mode==='facet')add(i)
 else if(b.mode==='fill'){
  if(p.length>600000*9)throw Error('Für Füllen das Netz vereinfachen oder einen Pinsel verwenden.')
  c.faces??=facets(p);c.adj??=topology(p,true).adj
  for(let j of selectFaces(p,c.faces,c.adj,i,b.angle))add(j)
 }else if(b.mode==='height'){
  const lo=hit.point.z-b.band/2,hi=lo+b.band,selector=band(lo,hi)
  for(let j=0,t=0;t<p.length;t+=9,j++){
   if(Math.max(p[t+2],p[t+5],p[t+8])>=lo&&Math.min(p[t+2],p[t+5],p[t+8])<=hi)add(j,selector,.28)
  }
 }else{
  const center=hit.point,r=b.radius,selector=ball(center,r)
  const tree=hit.object.geometry.boundsTree
  const forward=hit.normal
  if(b.front)c.faces??=facets(p)
  const hitTri=j=>{
   if(b.front){
    const n=c.faces.normals
    if(n[j*3]*forward.x+n[j*3+1]*forward.y+n[j*3+2]*forward.z<.05&&j!==i)return false
   }
   if(!b.precision){if(selector(vertexTriplet(p,j)))add(j)}
   else add(j,selector,clamp(.10*r,.16,.55))
   return false
  }
  if(tree){
   const sphere=new T.Sphere(center.clone().applyMatrix4(makeMatrix(m).invert()),r/Math.min(...m.scale.map(Math.abs)))
   tree.shapecast({intersectsBounds:box=>box.intersectsSphere(sphere),intersectsTriangle:(t,j)=>hitTri(j)})
  }else for(let j=0;j<p.length/9;j++)hitTri(j)
 }
 return result
}
function paintStart(hit,e){
 const m=hit.m
 if(m.locked||m.role!=='part')throw Error('Ein entsperrtes Bauteil auswählen.')
 if(S.brush.slot>S.tools.length)S.brush.slot=1
 if(S.picked!==m)select([m])
 stroke={m,before:snapshot(),value:e.button===2?0:val(),touched:false}
 paintMove(hit,e)
}
function paintMove(hit){
 if(!stroke||stroke.m!==hit.m||S.working)return
 if(stroke.last&&S.brush.mode!=='brush')return
 if(stroke.last&&stroke.last.distanceToSquared(hit.point)<Math.min(.55,S.brush.radius*.12)**2)return
 try{
  const m=hit.m,cache=prep(m)
  let pixels=markPixels(m,hit,cache,stroke.value)
  stroke.last=hit.point.clone()
  if(pixels.length){
   stroke.touched=true
   S.renderer.pointColor(m,pixels)
  }
 }catch(e){let s=stroke;stroke=null;restore(s.before);emit('reset');throw e}
}
function autoSupport(k,value){
 if(k==='support'&&value===1&&process().enable_support!=='1'){
  Object.assign(activeProcess().settings,{enable_support:'1',support_type:'normal(manual)',support_style:'default'})
  return true
 }
 return false
}
function paintEnd(){
 const s=stroke;stroke=null
 if(!s?.touched)return
 const global=autoSupport(S.brush.type,s.value)
 S.showcase=false
 record('Malen · '+types[S.brush.type],false,s.before)
 changed(global?'settings':'paint')
}
function batchMark(items,selector,byFace){
 const k=S.brush.type,value=val()
 let total=0
 const enable=k==='support'&&value===1&&process().enable_support!=='1'
 edit('Markieren · '+types[k],()=>{
  for(const m of items){
   const c=prep(m)
   if(byFace)c.faces??=facets(c.p)
   for(let j=0;j<c.p.length/9;j++){
    if(byFace&&!byFace(j,c))continue
    if(colorOne(m,c,j,k,value,selector))total++
   }
  }
  if(!total)return false
  autoSupport(k,value)
  S.showcase=false
 },enable?'settings':'paint')
 toast(fmt(total,0)+' Flächen geändert.','info')
}
function selected(){
 const models=(S.chosen.length?S.chosen:S.models).filter(m=>m.role==='part'&&!m.locked&&!m.hidden)
 if(!models.length)throw Error('Kein bearbeitbares Bauteil ausgewählt.')
 return models
}
function paintByAngle(){
 const models=selected()
 modal({title:'Überhänge markieren',icon:'triangle-right',subtitle:types[S.brush.type]+' · '+models.length+' Teile',width:458,
 body:field('Neigung von der Senkrechten',numberInput('angle',S.config.overhangAngle,1,89,1,'°','required'))+
 '<p class="copy mt">Erfasst abwärts gerichtete Flächen oberhalb der ersten Schicht. Die aktuelle Farbe oder Markierung wird verwendet.</p>',
 foot:confirmFoot('Markieren'),submit:f=>{
  const limit=-Math.sin(+f.get('angle')*Math.PI/180)
  batchMark(models,null,(j,c)=>c.faces.normals[3*j+2]<limit&&Math.max(c.p[j*9+2],c.p[j*9+5],c.p[j*9+8])>.25)
 }})
}
function paintBand(){
 const models=selected()
 const z=Math.max(...models.map(m=>bounds(m).maxZ))
 modal({title:'Höhenbereich markieren',icon:'layers-3',subtitle:types[S.brush.type]+' · '+models.length+' Teile',width:445,
 body:'<div class="grid2">'+field('Von Z',numberInput('from',0,0,bed().H,'any','mm','required'))+field('Bis Z',numberInput('to',+Math.min(z/2,bed().H).toFixed(3),0,bed().H,'any','mm','required'))+'</div><p class="copy mt">Bezieht sich auf das Druckbett. Die Bemalung folgt der Dreiecksoberfläche. Einen Farbwechsel über den gesamten Querschnitt setzt du in der Vorschau.</p>',
 foot:confirmFoot('Markieren'),submit:f=>{
  let low=+f.get('from'),high=+f.get('to')
  if(high<=low)throw Error('Obergrenze prüfen.')
  batchMark(models,band(low,high))
 }})
}
function refresh(){S.renderer.refreshColors();call('inspector')}
export function registerPaint(){
 S.brush={...defaultBrush}
 const b=S.brush
 use({paintBody,paintEnd,paintStart,paintMove,paintByAngle,paintBand,
  paintType:v=>{b.type=v;b.erase=false;refresh()},
  paintBrush:v=>{b.mode=v;refresh()},
  paintSlot:v=>{b.slot=+v;b.erase=false;refresh()},
  paintMarker:v=>{b.marker=+v;b.erase=false;refresh()},
  paintErase:()=>{b.erase=!b.erase;refresh()},
  paintClear:async()=>{
   let items=selected()
   if(!await ask('Markierungen löschen?','Entfernt nur „'+types[b.type]+'“ auf den ausgewählten Teilen.','Entfernen',true))return
   edit('Markierungen löschen',()=>{for(const m of items){m.paint[b.type]={};if(m.paint.detail)m.paint.detail[b.type]={}}})
  }
 },{brushCheck:(v,el,key)=>b[key]=v},{brushSlider:(v,el,key)=>{b[key]=+v;$('#paint-value').textContent=fmt(+v,2)+(key==='angle'?' °':' mm')}})
}
