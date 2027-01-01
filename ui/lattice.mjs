import {lx} from './language.mjs'
import {S,$,$$,use,call,modal,ic,err,fmt,clone,clamp} from './base.mjs'
import {latticeDefaults,latticeRequest} from '../core/lattice-profile.mjs'
import {makeLatticeStudy} from './lattice-study.mjs'
import {LatticeScene} from './lattice-scene.mjs'
import {LatticeCanvas} from './lattice-canvas.mjs'
import {latticeBody,latticeFoot,latticeInputs,latticeResults,latticeMetrics,statusText,notice} from './lattice-view.mjs'

const failure=e=>err(e)===lx('Abgebrochen')?'Probeschnitt abgebrochen. Du kannst erneut starten.':err(e)
const copyRequest=(edit,changes)=>({...edit,request:{...edit.request,...changes}})
const cap=history=>{if(history.length>60)history.shift()}

class LatticeDialog{
 constructor(study){
  this.study=study
  this.version=0;this.closed=false
  this.tool='cell';this.view='solid';this.panel='input'
  this.history=[];this.future=[]
  this.guard=-1
  const d=this.dialog=modal({title:'Leichtbau',icon:'hexagon',subtitle:study.label+' · '+S.meta.id.split('/').at(-1),
   cls:'lattice-dialog',width:1348,body:latticeBody(),foot:latticeFoot(),onClose:()=>this.close()})
  this.el=q=>$(q,d);this.all=q=>$$(q,d)
  this.input=k=>this.el('[name="'+k+'"]')
  this.action=k=>this.el('[data-lattice="'+k+'"]')
  this.el('form').noValidate=true
  try{
   const events={status:(...args)=>this.status(...args),warn:s=>this.warn(s)}
   this.scene=new LatticeScene(this.el('.lt-solid'),{...events,choose:id=>this.choose(id)})
   this.plan=new LatticeCanvas(this.el('.lt-canvas'),{...events,
    shape:(tool,g)=>this.region(tool,g),cells:(ids,on)=>this.cells(ids,on),
    remove:i=>this.remove(i),pick:i=>this.pick(i),height:z=>this.height(z)})
   this.bind()
   this.start(study.standing)
  }catch(error){this.close();d.close();throw error}
 }
 get active(){return !this.closed&&this.dialog.open}
 get locked(){return !!(this.busy||this.pending||!this.study.run.ready)}
 close(){
  if(this.closed)return
  this.closed=true
  clearTimeout(this.timer);cancelAnimationFrame(this.tick)
  this.study.run.close()
  this.plan?.close();this.scene?.close()
 }
 async start(standing,restore=false){
  if(this.busy||this.pending||!this.active)return
  const last=restore?this.edit:null
  this.error='';this.busy='Ebene Flächen und Hohlräume prüfen …'
  this.result=this.design=this.field=this.planes=this.edit=null
  this.layer=null;this.guard=-1;this.before=false
  this.view='solid';this.panel='input';this.tool='cell'
  if(!restore){this.history=[];this.future=[]}
  this.render(true)
  try{
   const {field,planes,issue}=await this.study.start(standing)
   if(!this.active)return
   this.scene.setSource(this.study.points)
   this.planes=planes;this.field=field
   if(issue)this.error=issue
   if(field){
    this.edit=last||{front:field.frame.id,back:field.frame.back,request:latticeRequest(this.study.settings,field.frame.standing)}
    this.busy=''
    await this.change(this.edit,'start')
   }
  }catch(error){if(this.active)this.error=failure(error)}
  finally{this.busy='';if(this.active)this.render(true)}
 }
 status(text,bad=false){
  if(!this.active||this.warning&&!text)return
  const bar=this.el('.lt-status')
  if(text)bar.textContent=text
  else bar.innerHTML=statusText(this.view,this.tool,this.field?.frame.standing,this.before)
  bar.classList.toggle('bad',bad)
 }
 warn(message){
  if(!this.active)return
  clearTimeout(this.timer)
  this.warning=message;this.status(message,true)
  this.timer=setTimeout(()=>{this.warning='';this.status()},4200)
 }
 async change(next,mode='push',optimize=false){
  if(!this.active||this.locked)return
  if(this.edit&&mode==='push'&&!optimize&&JSON.stringify(this.edit)===JSON.stringify(next)){
   this.render();return
  }
  this.pending=true;this.error='';this.warning='';this.uncommitted=false
  const version=++this.version
  const previous=this.edit
  this.render()
  try{
   const design=await this.study.preview({...next,version,optimize})
   if(!this.active||version!==this.version)return
   if(previous){
    if(mode==='push'){this.history.push(previous);this.future=[];cap(this.history)}
    if(mode==='undo'){this.history.pop();this.future.push(previous)}
    if(mode==='redo'){this.future.pop();this.history.push(previous)}
   }
   this.field=design.field||this.field
   const frame=this.field.frame
   this.edit={front:frame.id,back:frame.back,request:design.request}
   this.design=design
   this.result=null;this.layer=null;this.focus=null
   this.before=false;this.panel='input'
   if(this.view==='path')this.view='solid'
   if(optimize)this.status('Versatzsuche abgeschlossen · '+design.layout.gained+' zusätzliche Zellen')
   if(design.field){this.tool='cell';this.guard=-1}
   this.fixGuard()
  }catch(error){
   if(this.active)this.error=failure(error)
  }finally{
   this.pending=false
   if(this.active){
    this.render()
    if(optimize&&this.design?.version===version){
     const n=this.design.layout.gained
     this.warning='Suche'
     this.status(n?'Versatz optimiert · '+n+' zusätzliche Zellen':'Keine der 64 Positionen liefert mehr vollständige Zellen.')
     clearTimeout(this.timer)
     this.timer=setTimeout(()=>{this.warning='';this.status()},4100)
    }
   }
  }
 }
 choose(front,back=null){
  if(this.locked||this.edit?.front===front&&(back==null||this.edit.back===back))return
  this.change({front,back,request:null})
 }
 travel(back){
  const next=(back?this.history:this.future).at(-1)
  if(next)this.change(next,back?'undo':'redo')
 }
 params(values){
  const prev=this.edit.request
  if(prev.omitted.length)this.warn('Geändertes Raster. Einzelzellen werden neu belegt.')
  this.change(copyRequest(this.edit,{params:{...prev.params,...values},omitted:[]}))
 }
 optimize(){
  if(this.edit.request.omitted.length)return this.warn('Vor der Versatzsuche zuerst alle Zellen einschalten.')
  this.change(this.edit,'push',true)
 }
 cells(ids,active){
  if(this.locked||!this.edit)return
  const omitted=new Set(this.edit.request.omitted)
  for(const id of ids)if(active)omitted.delete(id);else omitted.add(id)
  this.change(copyRequest(this.edit,{omitted:[...omitted]}))
 }
 region(tool,g){
  if(this.locked||!this.edit)return
  const {guards}=this.edit.request
  if(tool!=='window'&&guards.length>=48)return this.warn('Höchstens 48 Schutzzonen möglich.')
  this.guard=tool==='window'?-1:guards.length
  this.change(copyRequest(this.edit,tool==='window'?{window:g}:{guards:[...guards,g]}))
 }
 fixGuard(){
  const req=this.edit?.request
  if(!req)return
  if(this.guard<0&&!req.window||this.guard>=req.guards.length)this.guard=req.guards.length-1
 }
 pick(i){
  this.guard=i
  this.render()
  this.input('guard')?.scrollIntoView({block:'center'})
 }
 remove(i){
  if(this.locked||!this.edit)return
  this.change(copyRequest(this.edit,i<0?{window:null}:{guards:this.edit.request.guards.filter((_,k)=>k!==i)}))
 }
 numeric(input){
  if(!input.checkValidity()||!Number.isFinite(input.valueAsNumber)){
   const msg='Einen Wert zwischen '+fmt(+input.min,2)+' und '+fmt(+input.max,2)+' eingeben.'
   this.uncommitted=false;this.render();this.warn(msg);return
  }
  const key=input.name,value=input.valueAsNumber
  if(key==='jump')return this.jump(value-1)
  this.uncommitted=false
  if(!key.startsWith('g'))return this.params({[key]:value})
  const {window,guards}=this.edit.request
  const old=this.guard===-1?window:guards[this.guard]
  if(!old)return this.render()
  const x=key==='gx'?value:old.x,y=key==='gy'?value:old.y
  const area=old.circle?{circle:true,x,y,r:key==='gr'?value:old.r}:
   {x,y,X:x+(key==='gw'?value:old.X-old.x),Y:y+(key==='gh'?value:old.Y-old.y)}
  this.change(copyRequest(this.edit,this.guard===-1?{window:area}:{guards:guards.map((g,i)=>i===this.guard?area:g)}))
 }
 stage(label){
  if(!this.active)return
  this.busy=label
  this.el('.lt-progress span').textContent=label
  const action=this.action('test')
  action.innerHTML=ic('square',15)+'Abbrechen'
  action.disabled=!!this.study.run.active?.cancelled
 }
 async test(){
  if(this.busy){
   this.study.run.cancel()
   this.stage('Wird abgebrochen …')
   this.action('test').disabled=true
   return
  }
  if(!this.study.run.ready)return this.start(this.study.standing,true)
  if(!this.design?.build||this.pending||this.uncommitted)return
  this.error='';this.result=null;this.layer=null;this.before=false
  this.panel='input';this.view='solid';this.busy='Probeschnitt vorbereiten …'
  this.render()
  try{
   const data=await this.study.compare(this.design,label=>this.stage(label))
   if(!this.active)return
   this.result=data;this.panel='proof';this.view='path'
   this.layerId=data.proof.initial
   this.focus=(data.proof.cells.find(c=>c.failures)||data.proof.cells.find(c=>c.first<=this.layerId&&c.last>=this.layerId))?.id
  }catch(error){if(this.active)this.error=failure(error)}
  finally{
   this.busy=''
   if(this.active){this.render(true);if(this.result)this.loadLayer()}
  }
 }
 async loadLayer(){
  if(!this.result||this.view!=='path'||this.layerBusy)return
  const {version}=this.result,layer=this.layerId,before=this.before
  this.layerBusy=true
  const stale=()=>this.result?.version!==version||this.layerId!==layer||this.before!==before
  try{
   const data=await this.study.layer(version,layer,before)
   if(!this.active||stale())return
   this.layer=data
   this.draw()
  }catch(error){
   if(this.active&&!stale()){this.error=failure(error);this.render()}
  }finally{
   this.layerBusy=false
   if(this.active&&stale())this.loadLayer()
  }
 }
 jump(k){
  if(!this.result||!Number.isInteger(k))return
  this.layerId=clamp(k,0,this.result.proof.layers.length-1)
  this.layerUI()
  this.loadLayer()
 }
 height(z){
  const {layer,first}=this.study.settings
  this.jump(Math.round((z-first)/layer))
 }
 layerUI(){
  if(!this.result||this.view!=='path')return
  const {layers}=this.result.proof
  const range=this.input('layer'),jump=this.input('jump')
  range.max=layers.length-1;range.value=this.layerId
  jump.max=layers.length;jump.value=this.layerId+1
  this.el('.lt-layer span').textContent='/ '+layers.length
  const entry=layers[this.layerId]
  this.el('.lt-pill').textContent='Z '+fmt(entry.z,3)+' mm · '+entry.checked+' Querschnitte'+(entry.bad?' · '+entry.bad+' prüfen':'')
  for(const node of this.all('[data-lattice="step"]'))node.disabled=this.layerId+(+node.dataset.key)<0||this.layerId+(+node.dataset.key)>=layers.length
 }
 inspect(){
  const q=this.result?.proof.cells.find(c=>c.id===this.focus)
  if(q?.first==null)return
  this.view='path';this.before=false;this.layer=null
  this.layerId=q.issue??Math.floor((q.first+q.last)/2)
  this.render();this.loadLayer()
 }
 switchView(key){
  if(key==='path'&&!this.result||key==='plan'&&!this.field)return
  this.view=key
  if(key==='path')this.panel='proof'
  if(key==='plan'){this.panel='input';this.before=false}
  this.render()
  if(key==='path')this.loadLayer()
 }
 apply(){
  if(this.locked||this.uncommitted)return
  this.study.apply(this.design,this.result,this.field)
  this.dialog.close('ok')
 }
 doAction(key,value){
  if(key==='close'){this.dialog.close();return}
  if(key==='test')return this.test()
  const scene=this.view==='solid'?this.scene:this.plan
  if(key==='fit')return this.view==='solid'?this.scene.orient('iso'):scene.fit()
  if(key==='plus'||key==='minus')return scene.zoom(key==='plus'?1.45:1/1.45)
  if(this.locked)return
  switch(key){
   case 'apply':this.apply();break
   case 'view':this.switchView(value);break
   case 'panel':
    this.panel=value
    if(value==='proof')this.switchView('path')
    else this.switchView(this.view==='path'?'solid':this.view)
    break
   case 'before':this.before=!!+value;this.layer=null;this.render();this.loadLayer();break
   case 'undo':case 'redo':this.travel(key==='undo');break
   case 'orient':this.scene.orient(value);break
   case 'preset':this.params(latticeDefaults(this.study.settings,this.field.frame.standing,value));break
   case 'tool':this.tool=value;this.render();break
   case 'optimize':this.optimize();break
   case 'clear':this.change(copyRequest(this.edit,{guards:[],window:null,omitted:[]}));break
   case 'restore':this.change(copyRequest(this.edit,{omitted:[]}));break
   case 'remove':this.remove(this.guard);break
   case 'step':this.jump(this.layerId+Number(value));break
   case 'focus':this.inspect();break
   case 'worst':
    this.view='path';this.before=false;this.layer=null
    this.render();this.jump(this.result.after.worst)
    break
  }
 }
 attempt(fn){
  try{fn()}catch(error){this.uncommitted=false;this.render();this.warn(failure(error))}
 }
 bind(){
  const d=this.dialog
  d.addEventListener('cancel',()=>this.close())
  d.addEventListener('click',e=>{
   const button=e.target.closest('[data-lattice]')
   if(!button||button.disabled)return
   e.preventDefault()
   this.attempt(()=>this.doAction(button.dataset.lattice,button.dataset.key))
  })
  d.addEventListener('input',e=>{
   const node=e.target
   if(node.name==='layer')this.jump(node.valueAsNumber)
   if(node.type==='number'&&node.name!=='jump'){
    this.uncommitted=true
    this.action('test').disabled=true;this.action('apply').disabled=true
   }
  })
  d.addEventListener('change',e=>{
   if(this.locked)return
   const node=e.target
   this.attempt(()=>{
    if(node.type==='number')return this.numeric(node)
    const v=+node.value
    switch(node.name){
     case 'sample':this.start(!!v);break
     case 'front':if(node.value!=='')this.choose(v);break
     case 'back':this.choose(this.edit.front,v);break
     case 'guard':this.pick(v);break
     case 'opening':this.focus=node.value;this.inspect();break
    }
   })
  })
  d.addEventListener('keydown',e=>{
   if(e.key==='Escape')return
   if(e.target.matches('input,select')){
    if(e.key==='Enter'){e.preventDefault();e.target.blur()}
    return
   }
   if(this.locked)return
   const key=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey
   const action=ctrl&&key==='z'?(e.shiftKey?'redo':'undo'):ctrl&&key==='y'?'redo':
    !ctrl&&key==='f'?'fit':this.view==='plan'&&key==='delete'?'remove':''
   if(!action)return
   e.preventDefault();e.stopPropagation()
   this.attempt(()=>this.doAction(action))
  })
 }
 draw(){
  const {view,field,study,design,edit,tool,layer,before,locked,guard,focus}=this
  const original=before||!design?.build
  this.el('.lt-solid').hidden=view!=='solid'
  const canvas=this.el('.lt-canvas')
  canvas.hidden=view==='solid'
  if(view==='solid'){
   this.scene.update({points:original?study.points:design.build.points,field,planes:this.planes,original})
  }else{
   this.plan.set({view,field,request:edit?.request,layout:design?.layout,layer,proof:this.result?.proof,before,locked,guard,tool,focus})
  }
 }
 render(top=false){
  if(!this.active)return
  const {el,all,view,panel,tool,design,result,before,busy,pending,locked,study}=this
  const scroll=el('.lt-scroll'),pos=top?0:scroll.scrollTop
  const opened=all('.lt-details[open]').map(d=>d.dataset.open)
  if(!this.uncommitted){
   scroll.innerHTML=panel==='proof'&&result?latticeResults(this):latticeInputs(this)
   for(const node of all('.lt-details'))if(opened.includes(node.dataset.open))node.open=true
   scroll.scrollTop=pos
  }
  scroll.inert=locked
  const issue=this.error||design?.layout.issue
  el('.lt-errors').innerHTML=issue?notice(issue,'bad'):''
  el('.lt-metrics').innerHTML=latticeMetrics(this)
  el('.lt-progress').hidden=!busy&&!pending
  if(busy||pending){
   el('.lt-progress').innerHTML=ic('loader-circle',17,'spin')+'<span></span>'
   el('.lt-progress span').textContent=busy||'Stege und Durchbrüche prüfen …'
  }
  const f=this.field?.frame
  el('.lt-pill').hidden=!f
  if(f)el('.lt-pill').textContent=view==='plan'?'Zeichenebene · U × V':(before||!design?.build?'Original':'Entwurf')+
   ' · '+(f.standing?'stehend':'liegend')+' · '+fmt(f.depth,2)+' mm'
  for(const n of all('[data-for]'))n.hidden=n.dataset.for!==view
  for(const node of all('[data-lattice]')){
   const {lattice:key,key:value}=node.dataset
   const states={view,panel,tool,before:String(+(before||!design?.build))}
   if(Object.hasOwn(states,key))node.setAttribute('aria-pressed',String(states[key]===value))
   node.disabled=locked&&!['close','plus','minus','fit'].includes(key)
   if(key==='view'&&value==='plan'&&!this.field||key==='before'&&value==='0'&&!design?.build||
    key==='undo'&&!this.history.length||key==='redo'&&!this.future.length||key==='orient'&&!this.field||
    key==='view'&&value==='path'&&!result||key==='panel'&&value==='proof'&&!result)node.disabled=true
   if(key==='test'){
    node.disabled=busy?!study.run.active||!!study.run.active.cancelled:pending||this.uncommitted||study.run.ready&&!design?.build
    node.innerHTML=busy&&study.run.active?ic('square',15)+'Abbrechen':!study.run.ready?ic('rotate-ccw',16)+'Neu starten':ic('layers-3',16)+'Bahnen prüfen'
   }
   if(key==='apply')node.disabled=locked||this.uncommitted||!result?.proof.ok
  }
  this.layerUI();this.draw();this.status()
  el('.lt-foot').textContent=busy?'Berechnung läuft …':pending?'Geometrie prüfen …':result?.proof.ok?'Druckwege geprüft':
   result?'Öffnungen prüfen':design?.build?'Kopie mit eigenem Prozess':'Original bleibt erhalten'
 }
}

let opening=false
export async function lattice(kind){
 if(S.working)throw Error('Zuerst die laufende Berechnung beenden.')
 if(opening||$('.lattice-dialog[open]'))return
 opening=true
 try{
  if(S.view!=='prepare')await call('navigate','prepare')
  new LatticeDialog(makeLatticeStudy(kind))
 }finally{opening=false}
}
export function registerLattice(){use({lattice})}
