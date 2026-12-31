import {$,$$,S,call,clamp,color,fmt,h,ic,modal,toast,use} from './base.mjs'
import {bed,edit,world} from './document.mjs'
import {alignmentPlan,commitAlignment} from './precision-plan.mjs'
import {PrecisionScene} from './precision-scene.mjs'
import {openFeatureList,recordsDialog,sectionDialog,geometryDialog,geometryHint} from './precision-lists.mjs'
import {anchorCount,anchorsView,badge,button,featureTitle,message,modes,operations,planView,
 precisionBody,precisionFooter,primaryView,reportView,settingsView,snaps,value,xyz} from './precision-view.mjs'
import {cylinderFeature} from '../core/precision-features.mjs'
import {measurePair,measureThree,wallThickness} from '../core/precision-measure.mjs'
import {needsReference,referenceDirection} from '../core/precision-align.mjs'
import {fitMessage,radialFit} from '../core/precision-fit.mjs'
import {appendPrecisionNote,describeMeasurement,recordMeasurement} from '../core/precision-report.mjs'
import {distance,isVector} from '../core/precision-math.mjs'

const paramsFor=op=>({
 orientation:op==='plane'?'opposed':op==='world'?'same':'nearest',anchor:'center',target:'+Z',
 gap:0,turn:op==='rotate'?90:0,offsetU:0,offsetV:0,dX:0,dY:0,dZ:0,centerBed:false,join:false,
 ground:op==='world'||op==='rotate'
})
function defaultSnap(mode,op){
 if(mode==='wall')return 'point'
 if(mode!=='align')return 'auto'
 if(op==='axis')return 'axis'
 if(['bed','plane'].includes(op))return 'face'
 if(['world','rotate'].includes(op))return 'edge'
 return 'auto'
}
function allowed(f,mode,op){
 if(!f)return false
 if(f.kind==='free')return mode==='measure'||mode==='angle'
 if(mode==='wall')return f.kind==='point'
 if(mode!=='align'||op==='point')return true
 return !!referenceDirection(f,op)
}
function snapAllowed(key,mode,op){
 if(mode==='wall')return key==='point'
 if(mode!=='align'||op==='point'||key==='auto')return true
 if(['plane','bed'].includes(op))return ['face','center','circle'].includes(key)
 if(op==='axis')return ['axis','edge','circle'].includes(key)
 return ['face','center','edge','circle','axis'].includes(key)
}
function span(items,axis){
 const boxes=items.filter(item=>item.mesh.visible).map(item=>item.mesh.geometry.boundingBox.clone().applyMatrix4(item.mesh.matrix))
 const lo=Math.min(...boxes.map(b=>b.min.getComponent(axis)))
 const hi=Math.max(...boxes.map(b=>b.max.getComponent(axis)))
 return [lo,Math.max(lo+.001,hi)]
}
function uiError(error){toast(error.message||String(error),'error')}

class PrecisionDialog{
 constructor(items,mode,op,limited,points){
  this.items=items
  this.serial=S.serial
  this.mode=mode
  this.op=op
  this.params=paramsFor(op)
  this.method='reference'
  this.ruler=mode==='measure'&&Array.isArray(points)?points.slice(0,2).filter(isVector):[]
  this.radius=0
  this.digits=3
  this.circumcircle=true
  this.section=false
  this.ghost=false
  this.reverse=false
  this.snap=defaultSnap(mode,op)
  this.anchors=[]
  this.index=0
  this.records=[]
  this.showPreview=true
  this.preview=false
  this.triangles=items.reduce((sum,item)=>sum+item.points.length/9,0)
  const subtitle=(limited?'Aktuelle Auswahl':'Messen und ausrichten')+' · '+items.length+(items.length===1?' Bauteil':' Bauteile')+' · '+fmt(this.triangles,0)+' Dreiecke'
  const d=modal({title:'Präzision',subtitle,icon:'ruler',width:1360,cls:'precision-dialog',
   body:precisionBody(items),foot:precisionFooter(),onClose:()=>this.dispose()})
  this.d=d
  this.$=s=>$(s,d)
  this.$$=s=>$$(s,d)
  this.input=name=>this.$('[name="'+name+'"]')
  this.action=name=>this.$('[data-pr="'+name+'"]')
  this.$('form').noValidate=true
  this.$('.pr-side').inert=true
  this.action('clip').disabled=true
  this.action('apply').hidden=true
  this.action('records').disabled=true
  this.action('record').disabled=true
  this.renderFields()
  try{
   this.scene=new PrecisionScene(this.$('.pr-world'),items,bed(),{
    hover:f=>this.hover(f),select:f=>this.choose(f),error:m=>this.hint(m),
    manual:()=>{this.input('camera').value='free'},section:rows=>this.sectionInfo(rows)
   })
   const free=new Option('Frei','free')
   free.disabled=true
   this.input('camera').append(free)
   this.bind()
   this.analyse()
  }catch(error){d.close();throw error}
 }
 dispose(){
  this.closed=true
  clearTimeout(this.tipTimer)
  clearTimeout(this.inputFrame)
  this.worker?.terminate()
  this.scene?.dispose()
  if(this.applied)S.renderer?.view('focus')
 }
 analyse(){
  const worker=this.worker=new Worker(new URL('./precision-worker.mjs',import.meta.url),{type:'module'})
  let k=0
  const fail=text=>{
   if(this.closed)return
   this.worker?.terminate()
   this.worker=null
   this.$('.pr-progress').textContent=text
  }
  const next=()=>{
   if(this.closed)return
   if(k===this.items.length){
    worker.terminate();this.worker=null
    this.scene.ready=true
    this.info=geometryHint(this.items)
    if(this.ruler.length){
     this.anchors=this.ruler.map(p=>this.scene.rulerPoint(p))
     this.method='direct'
     this.next()
     this.renderFields()
    }
    this.$('.pr-side').inert=false
    this.action('clip').disabled=false
    this.$('.pr-progress').hidden=true
    this.recompute()
    if(this.ruler.length)this.scene.fit()
    return
   }
   const {id,points,m}=this.items[k]
   this.$('.pr-progress').textContent='Geometrie prüfen · '+(k+1)+' / '+this.items.length+' · '+m.name
   worker.postMessage({id,points})
  }
  worker.onerror=e=>{e.preventDefault();fail(e.message||'Die Geometrieanalyse konnte nicht gestartet werden.')}
  worker.onmessage=({data})=>{
   if(this.closed)return
   const item=this.items[k]
   if(data.error||!data.index||item?.id!==data.id)return fail(data.error||'Ungültige Geometrieanalyse.')
   try{
    item.index=data.index
    this.scene.attach(item)
    k++;next()
   }catch(error){fail(error.message)}
  }
  next()
 }
 bind(){
  this.d.addEventListener('click',e=>{
   const ctrl=e.target.closest('[data-pr]')
   if(!ctrl||ctrl.disabled||ctrl.closest('.pr-catalog'))return
   try{this.activate(ctrl.dataset.pr,ctrl.dataset.key)}catch(error){uiError(error)}
  })
  this.d.addEventListener('input',e=>{
   if(!e.target.name||e.target.closest('.pr-catalog'))return
   try{this.change(e.target)}catch(error){uiError(error)}
  })
  this.d.addEventListener('keydown',e=>{
   if(e.altKey||e.ctrlKey||e.metaKey||!this.scene.ready||e.target.closest('.pr-catalog,input,textarea,select,summary'))return
   if(e.key.toLowerCase()==='f'){this.scene.fit();e.preventDefault()}
   if(/^[1-9]$/.test(e.key)&&this.mode!=='wall'){
    this.activate('snap',snaps[+e.key-1][0]);e.preventDefault()
   }
   if(e.key==='Backspace'&&this.anchors.some(Boolean)){
    const i=this.index>=0&&this.anchors[this.index]?this.index:this.anchors.findLastIndex(Boolean)
    this.activate('remove',String(i));e.preventDefault()
   }
  })
 }
 change(ctrl){
  const key=ctrl.name,v=ctrl.value,scene=this.scene
  if(key==='camera'){scene.orient(v);return}
  if(key==='isolate'){scene.showOnly(v);if(this.section)this.updateSection('view');return}
  if(key==='digits'){this.digits=+v;if(scene.ready)this.recompute();return}
  if(!scene.ready)return
  if(['clipAxis','cut','level'].includes(key)){this.updateSection(key);return}
  if(key==='operation'){this.setMode(this.mode,v);return}
  if(key==='method'){
   this.method=v
   this.$('.pr-intro').textContent=v==='mesh'?'Je einen Punkt an zwei Teilen wählen. Die Messung berücksichtigt jeweils das ganze Netz.':
    'Ersten Bezug wählen. Für einen Abstand einen zweiten hinzufügen.'
   this.recompute()
   return
  }
  if(key.startsWith('end')){
   const i=+key.slice(3),f=this.anchors[i]
   const replacement=cylinderFeature(scene.byId.get(f.id),f.cylinder,+v)
   if(!allowed(replacement,this.mode,this.op)){
    ctrl.value=f.end??-1
    this.hint('Für diese Ausrichtung den Stirnkreis verwenden.')
    return
   }
   this.anchors[i]=replacement
   this.showPreview=true;this.recompute()
   return
  }
  if(key==='circumcircle')this.circumcircle=ctrl.checked
  else if(key==='radius')this.radius=ctrl.valueAsNumber
  else if(Object.hasOwn(this.params,key)){
   this.params[key]=ctrl.type==='checkbox'?ctrl.checked:ctrl.type==='number'?ctrl.valueAsNumber:v
  }else return
  this.showPreview=true
  // Combine rapid changes from key repeat or pointer input into a single
  // calculation without ever applying an older frame.
  if(this.inputFrame)return
  this.action('apply').disabled=true
  this.action('record').disabled=true
  this.inputFrame=setTimeout(()=>{this.inputFrame=null;this.recompute()},16)
 }
 activate(action,key){
  const scene=this.scene
  if(action==='fit'){scene.fit();return}
  if(action==='zoom'){scene.zoom(+key);return}
  if(action==='wire'){scene.showEdges(!scene.edges);this.pressed(action,scene.edges);return}
  if(action==='grid'){scene.grid.visible=!scene.grid.visible;scene.draw();this.pressed(action,scene.grid.visible);return}
  if(!scene.ready)return
  if(action==='clip'||action==='closeClip'){this.section=action==='clip'&&!this.section;this.updateSection();return}
  if(action==='reverse'){this.reverse=!this.reverse;this.updateSection('reverse');return}
  if(action==='sectionInfo'){sectionDialog(scene.sectionData,scene.cut,this.digits,this.preview);return}
  if(action==='mode'){this.setMode(key,this.op);return}
  if(action==='focus'){
   const f=this.anchors[+key]
   if(this.input('isolate').value&&this.input('isolate').value!==f.id)this.showAll()
   scene.fit(f.id,f)
   return
  }
  if(action==='preview'){this.showPreview=!this.preview;this.recompute(true);return}
  if(action==='ghost'){this.ghost=!this.ghost;this.recompute(true);return}
  if(action==='about'){geometryDialog(this.items);return}
  if(action==='clearance'){
   this.clearance=scene.meshDistance(this.anchors[0],this.anchors[1],this.plan.pose)
   this.showPreview=true
   this.recompute(true)
   return
  }
  if(action==='record'){this.remember();return}
  if(action==='records'){this.showRecords();return}
  if(action==='apply'){this.apply();return}
  if(action==='catalog'){
   if(this.preview){this.showPreview=false;this.recompute(true)}
   this.closeCatalog=openFeatureList(this.$('.pr-side'),scene,this,f=>this.choose(f))
   return
  }
  if(action==='snap'){
   if(!snapAllowed(key,this.mode,this.op))return
   this.snap=key;this.showPreview=false
  }else if(action==='swap'){
   const [a,b]=this.anchors
   this.anchors[0]=b;this.anchors[1]=a
   this.showPreview=true;this.next()
  }else if(action==='clear'){
   this.anchors=[];this.index=0;this.showPreview=true
  }else if(action==='replace'||action==='remove'){
   this.index=+key
   if(action==='remove')this.anchors[this.index]=null
   this.showPreview=false
  }else return
  this.recompute()
 }
 updateSection(key='clipAxis'){
  const axis=+this.input('clipAxis').value,level=this.input('level'),cut=this.input('cut')
  this.pressed('reverse',this.reverse)
  this.pressed('clip',this.section)
  const clip=this.$('.pr-clip')
  if(clip.hidden===this.section){
   clip.hidden=!this.section
   this.scene.view.resize()
  }
  if(!this.section){this.scene.setSection(-1);return}
  if(key==='clipAxis'||key==='view'){
   const previous=+level.value
   const [lo,hi]=span(this.items,axis)
   for(const s of [level,cut]){s.min=lo;s.max=hi}
   level.value=key==='view'&&previous>lo&&previous<hi?previous:(hi+lo)/2
  }
  if(key==='cut'){
   if(!cut.value||!cut.validity.valid)return
   level.value=cut.value
  }else cut.value=clamp(+Number(level.value).toFixed(4),+level.min,+level.max)
  this.scene.setSection(axis,+level.value,this.reverse)
 }
 sectionInfo(rows){
  const valid=rows.length&&rows.every(r=>r.valid)
  const total=valid?value(rows.reduce((sum,r)=>sum+r.area,0),'mm²',this.digits):''
  const text='Querschnitt'+(valid?' · '+(rows.length>1?'Σ ':'')+total:' prüfen')
  this.$('.pr-section-info').innerHTML=rows.length?button('sectionInfo',text,'scissors','','btn small','Fläche und Randlänge je Teil anzeigen'):''
 }
 showAll(){
  this.input('isolate').value=''
  this.scene.showOnly(null)
 }
 setMode(mode,op){
  if(op!==this.op)this.params=paramsFor(op)
  this.mode=mode;this.op=op
  this.anchors=this.anchors.slice(0,anchorCount(mode,op)).map(f=>allowed(f,mode,op)?f:null)
  this.snap=defaultSnap(mode,op)
  this.showPreview=true
  this.next()
  this.renderFields()
  this.$('.pr-scroll').scrollTop=0
  this.recompute()
 }
 next(){
  this.index=-1
  for(let i=0;i<anchorCount(this.mode,this.op);i++)if(!this.anchors[i]){this.index=i;break}
 }
 choose(f){
  if(!f){this.hint(this.snap==='circle'||this.snap==='axis'?'Kein vollständiger Kreis erkannt. Liste „Kreise“ öffnen oder die Ansicht drehen.':'An eine sichtbare Stelle auf dem Teil klicken.');return}
  if(!allowed(f,this.mode,this.op)){
   this.hint(['plane','bed'].includes(this.op)?'Eine Fläche oder einen Stirnkreis wählen.':'Eine passende Kante, Fläche oder Achse wählen.')
   return
  }
  if(this.$('.pr-catalog'))this.closeCatalog?.()
  clearTimeout(this.tipTimer);this.tipTimer=null
  if(this.index<0){this.anchors=[];this.index=0}
  this.anchors[this.index]=f
  this.showPreview=true
  this.next()
  this.recompute()
 }
 pressed(action,on){this.action(action).setAttribute('aria-pressed',String(!!on))}
 renderFields(){
  this.$('.pr-primary').innerHTML=primaryView(this)
  this.$('.pr-settings').innerHTML=settingsView(this)
  for(const s of this.$$('[data-pr=mode]'))s.setAttribute('aria-pressed',String(s.dataset.key===this.mode))
 }
 hint(text){
  this.$('.pr-hover').textContent=text
  this.$('.pr-hover').classList.add('warn')
  clearTimeout(this.tipTimer)
  this.tipTimer=setTimeout(()=>{this.tipTimer=null;this.hover(null)},3600)
 }
 hover(f){
  if(this.tipTimer&&!f)return
  clearTimeout(this.tipTimer);this.tipTimer=null
  const status=this.$('.pr-hover')
  status.classList.remove('warn')
  status.textContent=f?featureTitle(f,this.digits)+'  ·  '+xyz(f.point,this.digits):
   this.preview?'Vorschau aktiv · Original zeigen, um neu zu wählen':
   this.index===-1?'Nächster Klick startet eine neue Auswahl.':this.mode==='wall'?'Eine Stelle auf der Wand wählen.':
   !snapAllowed('vertex',this.mode,this.op)?'Passenden Bezug in der 3D-Ansicht wählen.':'Umschalt halten, um eine Ecke zu fangen.'
 }
 measure(){
  const [a,b,c]=this.anchors
  if(!a)return
  let result
  if(this.mode==='angle'){
   if(!b||!c)return
   result=measureThree(a,b,c)
   this.readout={...result,arc:result.arc||[],circle:this.circumcircle,text:value(result.angle,'°',this.digits)}
  }else if(this.mode==='wall'){
   const item=this.scene.byId.get(a.id)
   result=wallThickness(item,a,{radius:this.radius,cast:this.scene.cast(item)})
  }else if(b){
   if(this.method==='mesh'){
    const key=a.id+'_'+b.id
    if(this.nearest?.key!==key)this.nearest={key,result:this.scene.meshDistance(a,b)}
    result=this.nearest.result
   }else result=measurePair(a,b,{direct:this.method==='direct'})
  }else if(this.method==='mesh')return
  if(result?.from)this.readout={...result,text:value(result.distance,'mm',this.digits)}
  this.report=describeMeasurement(this.mode,this.anchors,result,this)
  if(this.mode==='measure'&&this.report&&this.method!=='mesh')this.report.fit=this.radial()
 }
 radial(pose){
  const [a,b]=this.anchors
  if(!(a?.cylinder>=0&&b?.cylinder>=0)||a.id===b.id||a.inner===b.inner)return null
  const get=f=>this.scene.byId.get(f.id).index.cylinders[f.cylinder]
  return radialFit(get(a),get(b),pose)
 }
 align(){
  if(!this.anchors[0]||needsReference(this.op)&&!this.anchors[1])return
  const {target,dX,dY,dZ}=this.params
  const worldAxis=[...'XYZ'].map(k=>k===target[1]?target[0]==='+'?1:-1:0)
  this.plan=alignmentPlan(this.scene.byId,this.anchors,{...this.params,mode:this.op,delta:[dX,dY,dZ],worldAxis})
  if(needsReference(this.op))this.plan.fit=this.radial(this.plan.pose)
  this.preview=this.showPreview
  if(!this.preview)return
  const {pose}=this.plan
  if(this.clearance?.from)this.readout={...this.clearance,text:value(this.clearance.distance,'mm',this.digits)}
  else if(needsReference(this.op)){
   const n=distance(pose.actual,pose.target)
   if(n>.000001)this.readout={from:pose.actual,to:pose.target,reference:true,text:value(n,'mm',this.digits)}
  }
 }
 recompute(keepClearance=false){
  if(this.closed||!this.scene.ready)return
  clearTimeout(this.inputFrame);this.inputFrame=null
  if(!keepClearance)this.clearance=null
  const wasPreview=this.preview
  this.preview=false
  this.report=null;this.plan=null;this.readout=null
  let error=''
  const align=this.mode==='align'
  this.$('.pr-anchors').innerHTML=anchorsView(this,this.scene.byId)
  try{
   if(this.$('.pr-settings input:invalid'))throw Error('Alle Werte im zulässigen Bereich eingeben.')
   if(align)this.align()
   else this.measure()
  }catch(e){error=e.message;this.report=null;this.plan=null;this.preview=false;this.readout=null}
  const details=this.$('.pr-fit details')?.open
  this.$('.pr-result').innerHTML=error?message(error,'error','triangle-alert'):
   (align?planView(this.plan,this,this.clearance):reportView(this.report,this.anchors,this.digits))||
   (!this.anchors.some(Boolean)?this.info:'')
  if(details!=null&&this.$('.pr-fit details'))this.$('.pr-fit details').open=details
  if(this.preview&&this.input('isolate').value)this.showAll()
  this.scene.select(this.anchors,this.readout,{preview:this.preview,pose:this.plan?.pose,
   snap:this.snap,vertex:snapAllowed('vertex',this.mode,this.op),showNormal:align,moved:this.plan?.moved,ghost:this.ghost})
  if(this.preview!==wasPreview)this.scene.fit()
  if(this.section)this.updateSection('view')
  this.scene.renderOverlay()
  this.refreshTools(error)
 }
 refreshTools(error){
  const align=this.mode==='align',scene=this.scene
  const done=this.index===-1
  const count=anchorCount(this.mode,this.op)
  const apply=this.action('apply')
  apply.hidden=!align;apply.disabled=!this.plan||!!this.plan?.blocks.length||!this.preview
  this.action('record').hidden=align
  this.action('record').disabled=!this.report
  this.action('records').disabled=this.records.length===0
  this.action('records').innerHTML=ic('list-ordered',16)+'Protokoll'+(this.records.length?' · '+this.records.length:'')
  this.action('swap').hidden=count<2
  this.action('swap').disabled=!this.anchors[0]||!this.anchors[1]
  this.action('clear').disabled=!this.anchors.some(Boolean)
  const catalog=this.action('catalog')
  catalog.hidden=this.mode==='wall'
  catalog.disabled=!this.items.some(item=>item.index.circles.length||item.index.cylinders.length)
  this.pressed('wire',scene.edges)
  this.pressed('grid',scene.grid.visible)
  for(const s of this.$$('[data-pr=snap]')){
   s.setAttribute('aria-pressed',String(s.dataset.key===this.snap))
   s.disabled=!snapAllowed(s.dataset.key,this.mode,this.op)
  }
  this.input('isolate').disabled=this.preview
  const label=this.mode==='wall'?'Wand wählen':!align?'Bezug setzen':this.index===1?'Fester Bezug':'Bewegliches Teil'
  this.$('.pr-state').innerHTML=this.preview?ic('eye',15)+'Vorschau':done?ic('check',15)+(align?'Original':'Gemessen'):badge(this.index)+h(label)
  this.$('.pr-bookmark').innerHTML=(this.preview?button('ghost','','scan','','btn small','Kontur der Ausgangslage'):'')+
   (this.plan?button('preview',this.preview?'Original zeigen':'Vorschau zeigen',this.preview?'eye-off':'eye'):'')
  if(this.preview)this.pressed('ghost',this.ghost)
  const bottom=this.$('.pr-foot-status')
  const problems=error||this.plan?.blocks[0]||fitMessage(this.plan?.fit||this.report?.fit)||this.plan?.warnings[0]||''
  bottom.classList.toggle('warn',!!problems)
  bottom.textContent=problems||(!align&&this.report?this.report.main.name+' · '+value(this.report.main.value,this.report.main.unit,this.digits):'')
  bottom.title=bottom.textContent
 }
 remember(){
  if(!this.report)return
  if(this.records.length>=300)throw Error('Maximal 300 Messungen pro Protokoll.')
  const names=this.anchors.map(f=>f&&(this.scene.byId.get(f.id)?.m.name||'Schnellmessung'))
  const payload=recordMeasurement(this.report,this.anchors,names)
  const {mode,op,snap,method,radius,circumcircle,digits,index}=this
  this.records.push({payload,anchors:this.anchors.slice(),mode,op,snap,method,radius,circumcircle,digits,index})
  this.refreshTools()
  toast('Messung '+this.records.length+' im Protokoll.','info',1200)
 }
 showRecords(){
  if(!this.records.length)return
  recordsDialog(this.records,{
   restore:r=>{
    const {mode,snap,method,radius,circumcircle,digits,index}=r
    Object.assign(this,{mode,snap,method,radius,circumcircle,digits,index,anchors:r.anchors.slice()})
    this.input('digits').value=digits
    this.showAll();this.renderFields();this.recompute()
   },
   note:records=>{
    this.current()
    const text=appendPrecisionNote(S.plate.note,records,this.digits)
    edit('Messprotokoll ergänzen',()=>{S.plate.note=text})
    this.serial=S.serial
   },
   refresh:()=>this.refreshTools()
  })
 }
 current(){
  if(S.working||S.serial!==this.serial||this.items.some(item=>!S.models.includes(item.m)))
   throw Error('Die Druckplatte wurde geändert. Präzision erneut öffnen.')
 }
 apply(){
  if(this.inputFrame||!this.preview||!this.plan)return
  this.current()
  const reset=S.tool!=='select'
  commitAlignment(this.plan)
  if(reset)call('tool','select')
  this.applied=true
  this.d.close('ok')
 }
}

export async function precision(options={}){
 if(S.working)throw Error('Berechnung läuft. Bitte kurz warten oder abbrechen.')
 if($('.precision-dialog[open]'))return
 if(S.view!=='prepare')await call('navigate','prepare')
 const visible=S.models.filter(m=>m.role==='part'&&!m.hidden)
 if(!visible.length)throw Error('Zuerst ein sichtbares Bauteil auf die Platte legen.')
 const total=models=>models.reduce((n,m)=>n+m.points.length/9,0)
 const limited=total(visible)>900000
 const selected=limited?visible.filter(m=>S.selection.has(m.id)):visible
 if(!selected.length||total(selected)>900000)throw Error('Für Präzision Teile mit zusammen höchstens 900.000 Dreiecken auswählen oder das Netz vereinfachen.')
 const want=typeof options==='string'?options:options?.mode
 const mode=modes.some(([k])=>k===want)?want:'measure'
 const op=operations.some(([k])=>k===options?.alignMode)?options.alignMode:
  new Set(selected.map(m=>m.group||m.id)).size>1?'plane':'bed'
 const items=selected.map(m=>({id:m.id,m,points:world(m),color:color(S.tools[m.slot-1]?.color),index:null}))
 new PrecisionDialog(items,mode,op,limited,options?.points)
}

export function registerPrecision(){use({precision})}
