import {lx} from './language.mjs'
import {S,$,$$,use,call,modal,ic,err} from './base.mjs'
import {earDefaults,earStyle,earLimit} from '../core/ears-shape.mjs'
import {nearestEar,checkEar,suggestions,advanceEar} from '../core/ears-outline.mjs'
import {makeEarStudy} from './ears-study.mjs'
import {EarScene} from './ears-scene.mjs'
import {earsBody,earsFoot,notice,inputPanel,proofPanel,metrics,statusText,viewTitle} from './ears-view.mjs'

const failure=e=>err(e)===lx('Abgebrochen')?'Berechnung abgebrochen. Du kannst erneut starten.':err(e)
class EarDialog{
 constructor(study){
  this.study=study
  this.edit={points:[],selected:0,next:1,style:earDefaults(study.settings)}
  this.history=[];this.future=[]
  this.view='edit';this.panel='input';this.snap=true
  this.version=0;this.closed=false
  const d=this.dialog=modal({title:study.editing?'Haftohren bearbeiten':'Haftohren setzen',
   subtitle:study.label+' · '+S.meta.id.split('/').at(-1),icon:'circle-dot',width:1290,
   cls:'ears-dialog',body:earsBody(),foot:earsFoot(),onClose:()=>this.close()})
  this.el=q=>$(q,d);this.all=q=>$$(q,d)
  this.field=k=>this.el('[name="'+k+'"]')
  this.action=k=>this.el('[data-ear="'+k+'"]')
  this.el('form').noValidate=true
  try{
   this.scene=new EarScene(this.el('canvas'),{
    status:(t,bad)=>this.status(t,bad),
    warn:t=>this.warn(t),
    remove:id=>this.remove(id),select:id=>this.choose(id),
    place:(p,move)=>this.place(p,move)
   })
   this.bind()
   this.start()
  }catch(error){this.close();d.close();throw error}
 }
 get active(){return !this.closed&&this.dialog.open}
 get locked(){return !!this.busy||!this.study.run.ready}
 get current(){return this.edit.points.find(p=>p.id===this.edit.selected)}
 close(){
  if(this.closed)return
  this.closed=true
  clearTimeout(this.timer);clearTimeout(this.warnTimer)
  this.study.run.close();this.scene?.close()
 }
 async start(){
  if(this.busy||!this.active)return
  this.error='';this.busy='Erste Schicht vorbereiten …'
  this.render()
  try{
   const ref=await this.study.start(message=>this.stage(message))
   if(!this.active)return
   if(!this.started){
    const {points,next}=ref.restored
    if(points.length)this.edit={points,next,selected:points[0].id,style:earStyle(points[0],this.study.settings)}
    this.started=true
   }
  }catch(error){if(this.active)this.error=failure(error)}
  finally{
   this.busy=''
   if(this.active){
    this.render()
    if(this.study.run.ready&&this.edit.points.length)this.preview()
   }
  }
 }
 stage(message){
  if(!this.active)return
  this.busy=message
  const box=this.el('.ea-progress')
  box.innerHTML=ic('loader-circle',17,'spin')+'<span></span>'
  $('span',box).textContent=message
  this.scene.set(this.sceneState())
 }
 status(text,bad=false){
  if(!this.active||this.warning&&!text)return
  const bar=this.el('.ea-status')
  if(text)bar.textContent=text
  else bar.innerHTML=statusText(this.view)
  bar.classList.toggle('ea-bad',bad)
 }
 warn(text){
  if(!this.active)return
  clearTimeout(this.warnTimer)
  this.warning=text;this.status(text,true)
  this.warnTimer=setTimeout(()=>{this.warning='';this.status()},4300)
 }
 setEdit(fresh){
  this.history.push(this.edit)
  if(this.history.length>100)this.history.shift()
  this.future.length=0
  this.edit=fresh
  this.invalidate()
 }
 travel(back){
  const from=back?this.history:this.future,to=back?this.future:this.history
  if(!from.length)return
  to.push(this.edit);this.edit=from.pop()
  this.invalidate()
 }
 invalidate(){
  this.version++
  this.panel='input';this.view='edit'
  this.uncommitted=false;this.proof=this.design=null;this.error=''
  this.warning=''
  this.preview()
 }
 preview(){
  const {points}=this.edit,version=this.version
  clearTimeout(this.timer)
  this.pending=!!points.length
  this.render()
  if(!points.length)return
  this.timer=setTimeout(async()=>{
   try{
    const design=await this.study.preview(points,version)
    if(this.active&&version===this.version)this.design=design
   }catch(error){
    if(this.active&&version===this.version)this.error=failure(error)
   }finally{
    if(this.active&&version===this.version){this.pending=false;this.render()}
   }
  },70)
 }
 choose(id,focus=false){
  const p=this.edit.points.find(p=>p.id===id)
  const style=p?earStyle(p,this.study.settings):this.edit.style
  this.edit={...this.edit,selected:p?.id||0,style}
  if(focus&&this.proof){this.panel='proof';this.view='ours'}
  else{this.panel='input';this.view='edit'}
  this.uncommitted=false
  this.render(true)
  if(focus&&p)this.scene.fit(true,p)
 }
 place(p,moving){
  if(this.locked)return
  const edit=this.edit
  if(!moving&&edit.points.length>=earLimit){this.warn('Pro Platte sind bis zu '+earLimit+' Haftohren möglich.');return}
  const points=moving?edit.points.map(a=>a.id===p.id?p:a):[...edit.points,p]
  this.setEdit({...edit,points,selected:p.id,style:earStyle(p,this.study.settings),next:moving?edit.next:edit.next+1})
 }
 remove(id){
  if(!id||this.locked)return
  const points=this.edit.points.filter(p=>p.id!==id)
  const p=points.find(p=>p.id===this.edit.selected)||points.at(-1)
  this.setEdit({...this.edit,points,selected:p?.id||0,style:p?earStyle(p,this.study.settings):this.edit.style})
 }
 propose(){
  const edit=this.edit
  const more=suggestions(this.study.layout,edit.style,edit.points).map((p,i)=>({...p,id:edit.next+i}))
  if(!more.length){this.warn('Keine weiteren freien Ecken. Kleinere Ohren oder eine Kante von Hand wählen.');return}
  this.setEdit({...edit,points:edit.points.concat(more),selected:more[0].id,next:edit.next+more.length})
  this.scene.fit()
 }
 change(fields,all=false,along=0){
  const edit=this.edit,layout=this.study.layout,p=this.current
  const style=earStyle({...edit.style,...fields},this.study.settings)
  if(!p&&!all){this.setEdit({...edit,style});return}
  const points=[]
  for(const old of edit.points){
   let current=old
   if(all||old.id===p.id){
    current={...old,...style}
    if(along)current=advanceEar(layout,current,along)
    if(fields.x!=null||fields.y!=null){
     const x=fields.x??old.x,y=fields.y??old.y
     const edge=nearestEar(layout,{x,y})
     if(!edge||edge.distance>Math.max(3,layout.settings.line*5))
      throw Error('X und Y näher an einer Außenkante wählen. Bohrungen bleiben frei.')
     current={...current,...edge}
    }
   }
   points.push(checkEar(layout,current,points))
  }
  this.setEdit({...edit,points,style})
 }
 numbers(){
  const fields={}
  for(const f of this.all('.ea-scroll input[type="number"]')){
   const n=f.valueAsNumber
   if(!Number.isFinite(n))throw Error('Eine gültige Zahl eingeben.')
   const old=this.current?.[f.name]??this.edit.style[f.name]
   if(Math.abs(old-n)>.00051)fields[f.name]=n
  }
  this.uncommitted=false
  if(Object.keys(fields).length)this.change(fields)
  else this.render()
 }
 async test(){
  if(this.busy){
   this.study.run.cancel()
   this.stage('Wird abgebrochen …')
   this.action('test').disabled=true
   return
  }
  if(!this.study.run.ready)return this.start()
  if(!this.design||this.pending||this.uncommitted)return
  this.error='';this.proof=null
  this.view='edit';this.panel='input'
  this.busy='Kontakt prüfen …';this.render()
  try{
   const proof=await this.study.compare(this.design,text=>this.stage(text))
   if(!this.active)return
   this.proof=proof;this.panel='proof';this.view='ours'
  }catch(error){if(this.active)this.error=failure(error)}
  finally{this.busy='';if(this.active)this.render(true)}
 }
 apply(){
  if(this.locked||this.uncommitted||this.pending)return
  const empty=!this.edit.points.length&&this.study.editing
  this.study.apply(this.design,this.proof,empty)
  this.dialog.close('ok')
 }
 doAction(key,v){
  if(key==='close'){this.dialog.close();return}
  if(key==='test')return this.test()
  if(key==='fit'){this.scene.fit();return}
  if(key==='plus'||key==='minus'){this.scene.zoom(key==='plus'?1.4:1/1.4);return}
  if(this.locked)return
  switch(key){
   case 'apply':this.apply();break
   case 'undo':case 'redo':this.travel(key==='undo');break
   case 'snap':this.snap=!this.snap;this.render();break
   case 'suggest':this.propose();break
   case 'kind':this.change({kind:v});break
   case 'new':this.choose(0);break
   case 'clear':this.setEdit({...this.edit,points:[],selected:0,next:1});break
   case 'all':this.change({},true);break
   case 'remove':this.remove(this.edit.selected);break
   case 'along':this.change({},false,+v);break
   case 'focus':this.scene.fit(true,this.current);break
   case 'inspect':this.choose(+v,true);break
   case 'view':
    this.view=v;this.panel=v==='edit'||!this.proof?'input':'proof';this.render();break
   case 'panel':
    this.panel=v;this.view=v==='proof'?'ours':'edit';this.render(true);break
  }
 }
 attempt(fn){
  try{fn()}catch(error){
   this.uncommitted=false;this.render()
   this.warn(failure(error))
  }
 }
 bind(){
  const d=this.dialog
  d.addEventListener('click',e=>{
   const node=e.target.closest('[data-ear]')
   if(!node||node.disabled)return
   e.preventDefault()
   this.attempt(()=>this.doAction(node.dataset.ear,node.dataset.key))
  })
  d.addEventListener('input',e=>{
   if(e.target.type==='number'){
    this.uncommitted=true
    this.action('apply').disabled=true;this.action('test').disabled=true
   }
  })
  d.addEventListener('change',e=>{
   if(this.locked)return
   if(e.target.type==='number')this.attempt(()=>this.numbers())
   if(e.target.name==='pick')this.choose(+e.target.value)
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
    key==='delete'||key==='backspace'?'remove':!ctrl&&key==='f'?'fit':''
   if(!action)return
   e.preventDefault();e.stopPropagation()
   this.attempt(()=>this.doAction(action))
  })
 }
 sceneState(){
  const study=this.study,ref=study.reference
  const data=this.view==='ours'?this.proof:this.view==='outer'||this.view==='corners'?this.proof?.automatic[this.view]:ref
  return {...this.edit,view:this.view,layout:study.layout,design:this.design,paths:data?.paths,coverage:data?.coverage,
   locked:this.locked,snap:this.snap,highlight:this.panel==='proof'}
 }
 render(top=false){
  if(!this.active)return
  const {study,edit,panel,view,design,proof,pending,busy,locked}=this
  const el=this.el,all=this.all
  const scroll=el('.ea-scroll'),prior=top?0:scroll.scrollTop
  const opened=!!el('.ea-info[open]')
  if(!this.uncommitted){
   scroll.innerHTML=panel==='input'?inputPanel(study,edit,design):proofPanel(study,proof,edit.selected,view)
   const extra=el('.ea-info')
   if(extra&&opened&&!top)extra.open=true
   scroll.scrollTop=prior
  }
  scroll.inert=locked
  el('.ea-errors').innerHTML=this.error?notice(this.error,'bad'):''
  el('.ea-metrics').innerHTML=metrics(study,edit.points,design,proof,view)
  el('.ea-progress').hidden=!busy
  if(busy)this.stage(busy)
  el('.ea-pill').textContent=viewTitle(view,study)
  this.scene.set(this.sceneState())
  this.status()
  const empty=study.editing&&!edit.points.length
  const ready=!locked&&!pending&&!this.uncommitted
  for(const node of all('[data-ear]')){
   const {ear:k,key:v}=node.dataset
   const at={view,panel,kind:edit.style.kind}
   if(Object.hasOwn(at,k))node.setAttribute('aria-pressed',String(at[k]===v))
   if(k==='snap')node.setAttribute('aria-pressed',String(this.snap))
   node.disabled=locked&&!['close','plus','minus','fit'].includes(k)
   if(k==='test'){
    node.disabled=busy?!!study.run.active?.cancelled:study.run.ready&&(!ready||!design)
    node.innerHTML=busy?ic('square',15)+'Abbrechen':!study.run.ready?ic('rotate-ccw',16)+'Neu starten':ic('layers-3',16)+'Bahnen prüfen'
   }
   if(k==='undo'&&!this.history.length||k==='redo'&&!this.future.length)node.disabled=true
   if(['focus','remove'].includes(k)&&!this.current||k==='suggest'&&edit.points.length>=earLimit)node.disabled=true
   if(k==='panel'&&v==='proof'&&!proof)node.disabled=true
   if(k==='view'&&v!=='edit'&&v!=='base'&&!(v==='ours'?proof:proof?.automatic[v]))node.disabled=true
   if(k==='apply'){
    node.disabled=!ready||!proof&&!empty
    node.innerHTML=ic('plus',15)+(empty?'Kopie ohne Haftohren':'Auf neue Platte')
   }
  }
  el('.ea-foot-note').textContent=busy?'Probe läuft …':pending?'Geometrie wird geprüft …':proof?'Bahnen geprüft':design?'Geometrie geprüft':'Original bleibt erhalten'
 }
}

let opening=false
export async function ears(input){
 if(S.working)throw Error('Die laufende Berechnung zuerst beenden.')
 if(opening||$('.ears-dialog[open]'))return
 opening=true
 try{
  if(S.view!=='prepare')await call('navigate','prepare')
  const study=await makeEarStudy(input==='sample')
  new EarDialog(study)
 }finally{opening=false}
}
export function registerEars(){use({ears})}
