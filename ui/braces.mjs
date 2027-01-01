import {lx} from './language.mjs'
import {S,$,$$,call,use,modal,h,fmt,err,ic,toast} from './base.mjs'
import {freshBraces,editBraces,braceSelection,remainingBraces} from '../core/braces-edit.mjs'
import {makeBraceStudy} from './braces-study.mjs'
import {BraceScene} from './braces-scene.mjs'
import {BraceLens} from './braces-lens.mjs'
import {bracesBody,bracesFoot,notice,selectionBar,welcome,pointPanel,stemPanel,proofPanel,metrics,concern} from './braces-view.mjs'

const guide={
 new:'Unterseite anklicken',move:'Neue Kontaktposition wählen',foot:'Neue Fußposition auf dem Bett wählen',branch:'Nächsten Ast unter dem Teil setzen'
}
const failure=e=>err(e)===lx('Abgebrochen')?lx('Berechnung abgebrochen. Du kannst erneut starten.'):err(e)
const legend=(color,text)=>'<span><i style="background:'+color+'"></i>'+h(text)+'</span>'
class BraceDialog{
 constructor(study){
  this.study=study
  this.edit=study.restored||freshBraces(study.settings)
  this.history=[];this.future=[]
  this.mode='new';this.tab='point';this.view='scene';this.lensMode='both'
  this.risk=!study.restored;this.ghost=false;this.version=0;this.closed=false
  const d=this.dialog=modal({title:study.restored?lx('Abreißstützen bearbeiten'):lx('Abreißstützen setzen'),subtitle:study.label+' · '+S.meta.id.split('/').at(-1),
   cls:'braces-dialog',width:1320,icon:'git-fork',body:bracesBody(),foot:bracesFoot(),onClose:()=>this.close()})
  this.el=q=>$(q,d);this.all=q=>$$(q,d)
  this.control=k=>this.el('[name="'+k+'"]')
  this.action=k=>this.el('[data-br="'+k+'"]')
  this.el('form').noValidate=true
  try{
   this.scene=new BraceScene(this.el('.br-world'),study.source,{
    click:(p,remove)=>this.choose(p,remove),
    status:text=>this.status(text),
    warn:text=>this.warn(text)
   })
   this.lens=new BraceLens(this.el('.br-lens'))
   this.bind()
   this.render()
   this.start()
  }catch(e){this.close();d.close();throw e}
 }
 get active(){return !this.closed&&this.dialog.open}
 get locked(){return !!this.busy||!this.study.run.ready}
 get selection(){return braceSelection(this.edit)}
 close(){
  if(this.closed)return
  this.closed=true
  clearTimeout(this.timer);clearTimeout(this.warnTimer)
  this.study.run.close()
  this.scene?.dispose();this.lens?.close()
 }
 async start(){
  if(this.busy||!this.active)return
  this.error='';this.busy=lx('Ausgangslage vorbereiten …')
  this.render()
  try{
   const ref=await this.study.start(message=>this.stage(message))
   if(!this.active)return
   this.scene.showRisk(ref.risk)
  }catch(error){if(this.active)this.error=failure(error)}
  finally{
   this.busy=''
   if(this.active){
    this.render()
    if(this.study.run.ready&&this.selection.point)this.preview()
   }
  }
 }
 stage(message){
  if(!this.active)return
  this.busy=message
  const bar=this.el('.br-progress')
  bar.hidden=false
  bar.innerHTML=ic('loader-circle',17,'spin')+'<span>'+h(message)+'</span>'
 }
 async compare(){
  if(!this.active)return
  if(this.busy){
   this.study.run.cancel()
   this.stage(lx('Berechnung beenden …'))
   return
  }
  if(!this.study.run.ready){await this.start();return}
  if(!this.layout||this.pending||this.uncommitted)return
  this.busy=lx('Vergleich vorbereiten …');this.error=''
  this.proof=null;this.view='scene'
  this.render()
  try{
   const result=await this.study.compare(this.layout,this.edit,this.control('with-auto').checked,msg=>this.stage(msg))
   if(!this.active||result.version!==this.version)return
   this.proof=result;this.tab='proof';this.view='lens';this.lensMode='both'
  }catch(error){if(this.active)this.error=failure(error)}
  finally{
   this.busy=''
   if(this.active)this.render(true)
  }
 }
 async project(x,y){
  const key=this.version
  const id=this.edit.selected
  this.uncommitted=false
  this.pending=true;this.proof=null;this.view='scene'
  this.render()
  try{
   const point=await this.study.project({x,y})
   if(!this.active||key!==this.version||id!==this.edit.selected)return
   this.update('move',point)
  }catch(error){
   if(this.active&&key===this.version)this.warn(err(error))
  }finally{
   if(this.active&&key===this.version){this.pending=false;this.render()}
  }
 }
 preview(){
  const version=++this.version
  clearTimeout(this.timer)
  this.layout=null;this.proof=null;this.error='';this.uncommitted=false
  if(this.view==='lens')this.view='scene'
  const {families,settings}=this.edit
  if(!families.length){
   this.mode='new';this.tab='point';this.pending=false
   this.render(true)
   return
  }
  this.pending=true;this.render()
  this.timer=setTimeout(async()=>{
   try{
    const preview=await this.study.preview(families,settings,version)
    if(this.active&&version===this.version)this.layout=preview
   }catch(error){if(this.active&&version===this.version)this.error=err(error)}
   finally{
    if(this.active&&version===this.version){this.pending=false;this.render()}
   }
  },70)
 }
 update(action,value){
  if(this.locked)return
  try{
   const next=editBraces(this.edit,action,value)
   if(this.history.length>=80)this.history.shift()
   this.history.push(this.edit);this.future=[]
   this.edit=next
   if(['suggest','new','branch','move'].includes(action))this.tab='point'
   if(['suggest','new','branch'].includes(action))this.risk=false
   if(action==='move')this.mode='new'
   if(action==='foot'){this.mode='new';this.orient('underside')}
   this.preview()
  }catch(e){
   this.uncommitted=false
   this.render()
   this.warn(err(e))
  }
 }
 undo(forward){
  if(this.locked)return
  const from=forward?this.future:this.history,to=forward?this.history:this.future
  if(!from.length)return
  to.push(this.edit);this.edit=from.pop()
  this.mode='new'
  this.preview()
 }
 choose(p,remove){
  if(this.locked)return
  if(p.kind==='suggest'){
   const suggestion=this.study.reference.suggestions[p.id]
   if(suggestion)this.update('suggest',[suggestion])
  }else if(p.kind==='point'){
   this.edit={...this.edit,selected:p.id}
   if(remove)this.update('remove')
   else this.render(true)
  }else this.update(this.mode,p)
 }
 orient(name){
  this.control('camera').value=name
  this.scene.orient(name)
 }
 setMode(value){
  if(this.locked||value!=='new'&&!this.selection.point)return
  this.mode=value
  if(value==='foot'){
   this.tab='stem'
   this.orient('bottom')
  }else{
   if(this.tab==='proof')this.tab='point'
   if(['upper','top','front','side'].includes(this.control('camera').value))this.orient('underside')
  }
  this.view='scene';this.render()
 }
 warn(message){
  if(!this.active)return
  const node=this.el('.br-hud')
  node.innerHTML=ic('triangle-alert',15)+h(message)
  node.hidden=false
  clearTimeout(this.warnTimer)
  this.warnTimer=setTimeout(()=>{node.hidden=true},3800)
 }
 status(text=''){
  if(!this.active)return
  const status=this.el('.br-status')
  status.textContent=text||lx('Ziehen zum Drehen · Rechts zum Verschieben · Rad zum Zoomen')
 }
 bind(){
  const d=this.dialog
  d.addEventListener('click',e=>{
   const b=e.target.closest('[data-br]')
   if(!b||b.disabled)return
   try{this.dispatch(b.dataset.br,b.dataset.key)}catch(error){toast(err(error),'error')}
  })
  d.addEventListener('change',e=>{
   const t=e.target
   if(!t.name)return
   if(t.name==='camera'){this.orient(t.value);return}
   if(this.locked)return
   if(t.name==='with-auto'||t.name==='buddy')return
   if(t.name==='contact'){
    this.edit={...this.edit,selected:+t.value};this.render(true)
    return
   }
   const name=t.name
   const value=t.type==='number'?t.valueAsNumber:Number(t.value)
   if(!Number.isFinite(value)||!t.checkValidity()){
    this.uncommitted=false;this.render()
    this.warn(lx('Zahl im angegebenen Bereich wählen.'))
    return
   }
   const {point:p,family:f}=this.selection
   if(!p)return
   if(name==='angle-mode')this.update('turn',value?(this.layout?.tips.find(t=>t.id===p.id)?.head.turn||0):null)
   if(['span','turn','fork'].includes(name))this.update(name,value)
   if(['gap','foot','stem','neck'].includes(name))this.update('settings',{[name]:value})
   if(['px','py'].includes(name))this.project(name==='px'?value:p.x,name==='py'?value:p.y)
   if(['bx','by'].includes(name))this.update('foot',{...f.base,[name[1]]:value})
  })
  d.addEventListener('input',e=>{
   const t=e.target
   if(!['number','range'].includes(t.type)||this.locked)return
   this.uncommitted=true;this.proof=null
   this.el('.dialog-foot [data-br="apply"]').disabled=true
   this.el('.dialog-foot [data-br="test"]').disabled=true
   if(t.name==='fork')this.el('.br-fork .br-read b').textContent=t.value+' %'
  })
  d.addEventListener('keydown',e=>{
   if(e.target.matches('input,select,textarea,summary')){
    if(e.key==='Enter'&&e.target.type==='number'){e.preventDefault();e.target.blur()}
    return
   }
   if(e.altKey)return
   if(e.ctrlKey||e.metaKey){
    if(['z','y'].includes(e.key.toLowerCase())){
     e.stopPropagation();e.preventDefault();this.undo(e.shiftKey||e.key.toLowerCase()==='y')
    }
    return
   }
   if(e.key.toLowerCase()==='f'){this.dispatch('fit');e.preventDefault()}
   if(e.key==='Delete'||e.key==='Backspace'){
    e.stopPropagation();e.preventDefault()
    if(this.selection.point&&this.view==='scene')this.update('remove')
   }
  })
 }
 dispatch(key,v){
  if(key==='test'){this.compare();return}
  if(key==='fit'){if(this.view==='lens')this.lens.reset();else this.scene.fit();return}
  if(['ghost','risk'].includes(key)){
   this[key]=!this[key];this.render()
   return
  }
  if(this.locked)return
  if(key==='apply'){
   if(!this.pending&&!this.uncommitted&&this.proof){
    this.study.apply(this.layout,this.proof)
    this.dialog.close('ok')
   }
   return
  }
  if(key==='view'||key==='lens'||key==='tab'){
   if((key==='lens'||key==='view'&&v==='lens')&&!this.proof)return
   if(key==='tab'){
    this.tab=v
    if(v!=='proof')this.view='scene'
   }else if(key==='view')this.view=v
   else this.lensMode=v
   this.render(true)
   return
  }
  if(key==='mode'){this.setMode(v);return}
  if(key==='undo'||key==='redo'){this.undo(key==='redo');return}
  if(key==='focus'){
   const p=this.selection.point
   this.view='scene';this.render()
   if(p)this.scene.focus(p)
   return
  }
  if(key==='suggest'){this.update(key,remainingBraces(this.edit,this.study.reference.suggestions));return}
  if(key==='restore'){
   const {stem,neck,foot}=this.study.settings
   this.update('settings',{stem,neck,foot})
   return
  }
  if(key==='join'){this.update(key,+this.control('buddy').value);return}
  if(['shape','style','split','remove','clear','center'].includes(key))this.update(key,v)
 }
 render(resetScroll=false){
  if(!this.active)return
  const {study,edit,layout,proof,locked,busy,pending}=this
  const {point:p}=this.selection
  const {reference:ref}=study
  const el=this.el,all=this.all
  if(!proof&&this.view==='lens')this.view='scene'
  const lens=this.view==='lens'
  const page=el('.br-scroll')
  const scroll=resetScroll?0:page.scrollTop
  const picks=el('.br-pick')
  picks.innerHTML=selectionBar(edit);picks.hidden=!p
  if(!p)page.innerHTML=welcome(study)
  else if(this.tab==='point')page.innerHTML=pointPanel(study,edit,layout)
  else if(this.tab==='stem')page.innerHTML=stemPanel(study,edit,layout)
  else page.innerHTML=proofPanel(study,edit,proof)
  page.scrollTop=scroll
  page.inert=locked
  picks.inert=locked
  const problem=el('.br-errors')
  problem.innerHTML=this.error?notice(this.error,'bad'):''
  const alert=proof&&concern(study,proof)
  el('.br-caution').innerHTML=alert?notice(alert,'bad'):''
  el('.br-metrics').innerHTML=metrics(study,edit,layout,proof)
  el('.br-progress').hidden=!busy
  if(busy)this.stage(busy)
  el('.br-hud').hidden=true
  el('.br-world').hidden=lens;el('.br-lens').hidden=!lens
  for(const node of all('.br-camera,.br-scene-foot'))node.hidden=lens
  for(const node of all('.br-lens-tools,.br-lens-foot'))node.hidden=!lens
  const at={view:this.view,mode:this.mode,tab:this.tab,shape:p?.shape,style:this.selection.family?.style,lens:this.lensMode}
  const ready=!locked&&!pending&&!this.uncommitted&&!!layout
  for(const node of all('[data-br]')){
   const {br:k,key:v}=node.dataset
   const footer=node.closest('.dialog-foot')
   const always=['risk','ghost','fit'].includes(k)
   if(Object.hasOwn(at,k))node.setAttribute('aria-pressed',String(at[k]===v))
   if(['risk','ghost'].includes(k))node.setAttribute('aria-pressed',String(this[k]))
   node.disabled=locked&&!always
   if(k==='risk')node.disabled=!ref
   if(k==='test'){
    node.disabled=footer?!!busy&&!!study.run.active?.cancelled||!busy&&study.run.ready&&!ready:!ready
    if(footer)node.innerHTML=busy?ic('square',15)+lx('Abbrechen'):!study.run.ready?ic('rotate-ccw',16)+lx('Neu starten'):ic('layers-3',16)+lx('Bahnen prüfen')
   }
   if(k==='mode'&&v!=='new'&&!p||k==='tab'&&!p&&v!=='point')node.disabled=true
   if(k==='view'&&v==='lens'&&!proof)node.disabled=true
   if(k==='undo'&&!this.history.length||k==='redo'&&!this.future.length)node.disabled=true
   if(k==='apply')node.disabled=!ready||!proof
  }
  this.control('with-auto').disabled=locked
  const summary=busy?lx('Probe läuft …'):pending?lx('Geometrie prüfen …'):proof?fmt(proof.checked,0)+(' '+lx('Stammschichten geprüft')):layout?study.restored?lx('Entwurf geladen · erneut prüfen'):lx('Geometrie geprüft'):study.run.ready?lx('Original bleibt erhalten'):''
  el('.br-note-foot').textContent=summary
  const badge=el('.br-pill'),overlay=el('.br-overlay')
  if(lens){
   const check=proof.checks.find(c=>c.id===p?.id)
   this.lens.set(check,this.lensMode)
   badge.textContent='P'+p.id+' · S'+(check.top+1)+' → S'+(check.target+1)+' · '+fmt(check.gap,3)+(' '+lx('mm Luft'))
   overlay.innerHTML=''
   el('.br-lens-legend').innerHTML=this.lensMode==='both'?
    legend('#f1ae62',lx('Auflage'))+legend('#669fde',lx('Modell'))+legend('#73efca',lx('Zusätzliche Deckung')):
    h(this.lensMode==='cap'?lx('Letzte gedruckte Auflage'):this.lensMode==='before'?lx('Ausgangsbahnen ohne Stützen'):lx('Modell und vorherige Schicht'))
  }else{
   this.scene.view.resize()
   this.scene.refresh({edit,layout,risk:this.risk,ghost:this.ghost,mode:this.mode,
    suggestions:ref?.suggestions||[],locked,error:!!this.error})
   badge.textContent=locked?lx('Vorschau der Kopie'):lx(guide[this.mode])
   overlay.innerHTML=this.risk&&ref?
    legend('#ffb35e',lx('Brücke'))+legend('#ff767e',lx('Einseitig frei')):
    p&&layout?legend('#49e5c4',lx('Stamm'))+legend('#ffc472',lx('Auflage')):''
   this.status()
  }
 }
}

let opening=false
export async function braces(input){
 if(S.working)throw Error(lx('Die laufende Berechnung zuerst beenden.'))
 if(opening||$('.braces-dialog[open]'))return
 opening=true
 try{
  if(S.view!=='prepare')await call('navigate','prepare')
  const study=await makeBraceStudy(input==='sample')
  new BraceDialog(study)
 }finally{opening=false}
}
export function registerBraces(){use({braces})}
