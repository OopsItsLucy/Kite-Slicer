import {lx,localSetting,numberLocale} from './language.mjs'
import * as T from 'three'
import {registerJoints} from './joint.mjs'
import {designCaption,editDesign} from './recipes.mjs'
import {S,api,$,$$,uid,h,ic,ib,btn,act,opt,field,hint,tag,numberInput,toggle,modal,confirmFoot,menu,menuItem,textPrompt,ask,clone,clamp,fmt,grams,time,chip,readable,shortMat,run,use,emit,on,call,toast,saveSoon} from './base.mjs'
import {bed,world,bounds,combined,groupOf,applyAround,shift,ground,center,makeMatrix,setMatrix,snapshot,restore,record,changed,pick,select,roleColors,roles,hasTower,arrange,canUndo,canRedo,undo,edit,flipAxis,rotate,copyModels,newPlate,fit,grouped,makeModel,appendModels,orientBy,layFlat,process,allPoints,blankPaint,activeProcess} from './document.mjs'
import {working,task} from './tasks.mjs'
import {scan,extent} from '../core/inspect.mjs'
import {options,check,supportsScope,intent} from '../core/options.mjs'
import {control} from './sidebar.mjs'
import {dock,tools} from './shell.mjs'

const axes=['X','Y','Z'],dims=['w','d','h']
const labels={move:'Verschieben',scale:'Skalieren',rotate:'Drehen',select:'Auswahl',paint:'Malen',cut:'Schneiden',measure:'Messen',layers:'Variable Schichten',lay:'Auf Fläche legen'}
const real=x=>+Number(x).toFixed(3)
const isModifier=m=>m&&m.role!=='part'
const groupedSelection=()=>S.chosen.some(m=>m.group)
const showColors=models=>S.tools.map((t,i)=>'<button type="button" class="model-color '+(models.every(m=>m.slot===i+1)?'on':'')+'"'+act('setSlot',i+1,(lx('Platz')+' ')+(i+1)+' · '+shortMat(t.material))+'>'+chip(t.color,i+1)+'</button>').join('')
let collapsed=false,units='mm',uniform=true,clipboard=[],ruler=[],cutMode={axis:2,value:null,keep:'both',pin:false},analysisID=0
export function inspectorBox(title,icon,body,more=''){
 return '<aside class="inspector glass"><div class="inspect-title">'+ic(icon,17)+'<b class="clip">'+h(title)+'</b><span class="grow"></span>'+more+ib('leaveTool','x',lx('Schließen · Esc'),'','tiny')+'</div><div class="inspect-body">'+body+'</div></aside>'
}
function leaveTool(){
 if(S.tool==='select')select([])
 else setTool('select')
}
function setTool(type){
 if(S.view!=='prepare')return
 if(S.working)return
 if(S.tool===type&&type!=='select')type='select'
 if(S.tool==='paint')call('paintEnd')
 if(!S.chosen.length&&S.models.length===1&&type!=='select')select(S.models,false)
 if(type!=='select'&&!S.chosen.length&&['move','rotate','scale','layers','cut'].includes(type)){
  const m=S.models.find(m=>!m.hidden&&!m.locked)
  if(m)select([m],false)
 }
 S.tool=type;collapsed=false
 S.renderer.measure([]);S.renderer.cutPlane(null);ruler=[];cutMode={axis:2,value:null,keep:'both',pin:false}
 if(type==='paint')S.analysis=false
 S.renderer.selection();S.renderer.refreshColors();dock();inspector();tree()
}
function numeric(key,values,lo,hi,unit='',label=''){
 return '<div class="axis-inputs">'+axes.map((name,i)=>'<label><span class="axis axis-'+i+'">'+name+'</span><input aria-label="'+h(label+' '+name)+'" type="number" step="any" min="'+lo+'" max="'+hi+'" data-f="'+key+'" data-v="'+i+'" value="'+real(values[i])+'"></label>').join('')+'</div>'
}
function rotationValues(m,single){return single?m.rotation:[0,0,0]}
function transformBody(){
 const models=S.chosen,b=combined(models),m=S.picked
 if(!m)return ''
 const multiple=models.length>1,kind=S.tool
 const local=extent(m.points)
 const position=[b.x,b.y,b.minZ]
 const subject=multiple?models.length+(' '+lx('ausgewählt')):m.name
 let top='<div class="line"><strong class="clip" data-tip="'+h(subject)+'">'+h(subject)+'</strong>'+(!multiple?ib('renameModel','pencil',lx('Umbenennen'),m.id,'tiny'):'')+'</div>'+
 '<div class="measure-dims" id="object-size">'+dims.map(x=>fmt(b[x],2)).join(' × ')+' mm</div>'
 if(models.some(m=>m.locked))return top+hint(lx('Auswahl ist gesperrt.'),'lock-keyhole')+btn('toggleLock',lx('Entsperren'),'lock-keyhole-open','full mt')
 let content=''
 if(kind==='move'){
  content=('<div class="line sub-label"><span>'+lx('Mittelpunkt X/Y · Unterkante Z')+'</span><small>mm</small></div>')+numeric('position',position,-10000,10000,'mm',lx('Position'))+
  '<div class="grid2 mt">'+btn('toCenter',lx('Zentrieren'),'crosshair','small')+btn('ground',lx('Aufsetzen'),'arrow-down-to-line','small')+'</div>'
 }else if(kind==='rotate'){
  content='<div class="line sub-label"><span>'+(multiple?lx('Um Betrag drehen'):lx('Winkel'))+('</span><small>'+lx('Grad')+'</small></div>')+numeric('rotation',rotationValues(m,!multiple),-36000,36000,'°',lx('Winkel'))+
  '<div class="axis-inputs rotate-steps">'+axes.map((key,i)=>'<div>'+ib('turn','rotate-ccw',(lx('−90° um')+' ')+key,i+'|-90','tiny')+ib('turn','rotate-cw',(lx('+90° um')+' ')+key,i+'|90','tiny')+'</div>').join('')+'</div>'+
  '<div class="grid2 mt">'+btn('resetRotation',lx('Zurücksetzen'),'rotate-ccw','small')+btn('orient',lx('Optimieren'),'scan-line','small')+'</div>'
 }else if(kind==='scale'){
  const values=units==='mm'?dims.map((key,i)=>multiple?b[key]:local[key]*Math.abs(m.scale[i])):multiple?[100,100,100]:m.scale.map(x=>Math.abs(x*100))
  content='<div class="line sub-label"><span>'+(multiple?lx('Auswahl'):lx('Lokales Maß'))+'</span><span class="segment">'+['mm','%'].map(u=>'<button type="button"'+act('sizeUnit',u)+' class="'+(units===u?'active':'')+'">'+u+'</button>').join('')+'</span></div>'+numeric('size',values,.001,100000,units,lx('Größe'))+
  '<div class="mt">'+toggle('uniform',uniform,lx('Gleichmäßig'))+'</div><div class="grid2 mt">'+btn('fit',lx('Einpassen'),'maximize','small')+btn('resetScale','100 %','rotate-ccw','small')+('</div><div class="line sub-label"><span>'+lx('Spiegeln')+'</span></div><div class="grid3">')+axes.map((x,i)=>btn('mirror',x,'flip-horizontal-2','small',i)).join('')+'</div>'
 }else{
  const quick=[['move','move',lx('Verschieben')],['rotate','rotate-3d',lx('Drehen')],['scale','scaling',lx('Skalieren')],['lay','flip-vertical-2',lx('Fläche wählen')]]
  content='<div class="selection-actions">'+quick.map(([k,a,t])=>ib('tool',a,t,k)).join('')+'</div>'
 }
 if(!isModifier(m)&&S.tools.length>1)content+=('<div class="line sub-label"><span>'+lx('Filament')+'</span><div class="row gap4 wrap">')+showColors(models)+'</div></div>'
 let other='<div class="inspector-links">'+(designCaption(m)?btn('editDesign',designCaption(m),'pencil-ruler','ghost small'):'')+btn('orient',lx('Ausrichtung optimieren'),'scan-line','ghost small')+btn('objectSettings',lx('Objekt-Einstellungen'),'sliders-horizontal','ghost small')+btn('inspectMesh',lx('Netz prüfen'),'scan','ghost small')+'</div>'
 if(isModifier(m))other='<div class="row mt">'+tag(lx(roles[m.role]))+(m.role==='modifier'?btn('objectSettings',lx('Werte ändern'),'sliders-horizontal','small'):'')+'</div>'
 return top+content+(kind==='select'?other:'')+
 '<div class="line inspector-end"><div class="row gap4">'+ib('duplicate','copy-plus',lx('Duplizieren · Strg+D'))+ib('toggleLock','lock',lx('Position sperren'))+ib('contextActive','ellipsis',lx('Mehr Optionen'))+'</div>'+ib('delete','trash-2',lx('Auswahl entfernen · Entf'),'','red')+'</div>'
}
function cutInspector(){
 const m=S.picked,b=combined(S.chosen)
 if(S.chosen.length!==1||m.role!=='part')return hint(lx('Zum Schneiden ein einzelnes Bauteil auswählen.'))
 let a=cutMode.axis,low=b['min'+axes[a]],high=b['max'+axes[a]]
 if(cutMode.value==null||cutMode.value<=low||cutMode.value>=high)cutMode.value=(low+high)*.5
 S.renderer.cutPlane(a,cutMode.value)
 return '<div class="segment">'+axes.map((x,i)=>'<button class="'+(i===a?'active':'')+'"'+act('cutAxis',i)+' type="button">'+x+'</button>').join('')+'</div>'+
 ('<div class="line sub-label"><span>'+lx('Schnittebene')+'</span><span class="number cut-value"><input type="number" step="any" data-f="cutNumber" value="')+real(cutMode.value)+'" min="'+low+'" max="'+high+'"><em>mm</em></span></div>'+
 '<input type="range" min="'+(low+.001)+'" max="'+(high-.001)+'" step=".001" data-f="cutRange" value="'+cutMode.value+'">'+
 field(lx('Behalten'),'<select data-f="cutKeep">'+opt('both',lx('Beide Teile'),cutMode.keep)+opt('low',lx('Unterhalb'),cutMode.keep)+opt('high',lx('Oberhalb'),cutMode.keep)+'</select>')+
 (cutMode.keep==='both'?'<div class="mt">'+toggle('pin',cutMode.pin,lx('Loser Passstift'))+'</div>':'')+
 (cutMode.pin&&cutMode.keep==='both'?'<div class="grid2 mt">'+axes.map((x,i)=>i===a?'':field((lx('Mitte')+' ')+x,numberInput('pin'+x,real([b.x,b.y,b.z][i]),-1000,2500,.001,'mm','required'))).join('')+field(lx('Durchmesser'),numberInput('diameter',4,1.1,50,.1,'mm'))+field(lx('Tiefe je Seite'),numberInput('depth',5,1,80,.1,'mm'))+field(lx('Spiel Ø'),numberInput('fit',.3,0,3,.05,'mm'))+'</div>':'')+
 '<div class="mt">'+hint(lx('Schnittflächen werden geschlossen. Bemalung und lokale Höhenverläufe am neuen Netz erneut prüfen.'))+'</div>'+
 btn('applyCut',lx('Schneiden'),'scissors','primary full mt')+btn('jointSetup',lx('Winkel und Verbinder …'),'blocks','full mt')
}
function measureBody(){
 const d=ruler.length===2?ruler[0].distanceTo(ruler[1]):null
 return ('<p class="copy">'+lx('Wähle zwei Punkte auf dem Modell oder der Druckplatte. Mit Umschalt rastet die Messung am nächsten Eckpunkt ein.')+'</p><div id="hover-data" class="hover-data"></div>')+
 (d==null?hint(ruler.length?lx('Erster Punkt gesetzt.'):lx('Warte auf den ersten Punkt.'),'ruler'):'<div class="distance">'+fmt(d,3)+' mm</div><div class="grid3">'+axes.map((key,i)=>'<div><small>Δ'+key+'</small><p>'+fmt(Math.abs(ruler[1].getComponent(i)-ruler[0].getComponent(i)),3)+'</p></div>').join('')+'</div>')+btn('measureReset',lx('Neu messen'),'rotate-ccw','full mt')+btn('precisionFromRuler',lx('Präzise messen und ausrichten'),'ruler','primary full mt')
}
function inspector(){
 const el=$('#inspection')
 if(S.view!=='prepare'){el.innerHTML='';return}
 let t=S.tool
 if(t==='paint'){el.innerHTML=inspectorBox(lx('Malen'),'paintbrush',call('paintBody')||'');return}
 if(t==='stamp'){
  el.innerHTML=inspectorBox(lx('Beschriften'),'type',hint(lx('Klicke auf eine freie Stelle direkt am Modell. Der Punkt wird zur Mitte des Motivs. Ziehe zum Drehen der Ansicht.'),'mouse-pointer-click')+'<div id="hover-data" class="hover-data"></div>'+(S.picked?btn('stampTop',lx('Mittig auf der Oberseite'),'arrow-down-to-line','full mt'):'')+btn('plaque',lx('Neues Schild erstellen'),'tags','full mt'))
  return
 }
 if(t==='measure'){el.innerHTML=inspectorBox(lx('Messen'),'ruler',measureBody());return}
 if(t==='lay'){
  el.innerHTML=inspectorBox(lx('Auf Fläche legen'),'flip-vertical-2',hint(lx('Klicke auf die Modellfläche, die auf dem Bett liegen soll. Die zugehörige Baugruppe dreht sich mit.'),'mouse-pointer-click')+'<div id="hover-data" class="hover-data"></div>'+btn('orient',lx('Vorschlag berechnen'),'scan-line','full mt'))
  return
 }
 if(!S.chosen.length){el.innerHTML='';return}
 let body=t==='cut'?cutInspector():t==='layers'?call('heightBody'):transformBody()
 el.innerHTML=inspectorBox(lx(labels[t])||lx('Objekt'),tools.find(x=>x[0]===t)?.[1]||'box',body||'')
 if(t==='layers')call('heightMount')
}
function tree(){
 const el=$('#assistant')
 if(S.view!=='prepare'||!S.tree){el.innerHTML='';return}
 let pos=$('.tree-list',el)?.scrollTop||0
 const rows=grouped().map(g=>{
  const head=g.length>1?'<button type="button" class="group-row"'+act('selectGroup',g[0].id)+'>'+ic('blocks',15)+(lx('Baugruppe ·')+' ')+g.length+'</button>':''
  return head+g.map(m=>{
   const active=S.selection.has(m.id)
   const marker=m.role==='part'?chip(S.tools[m.slot-1].color,m.slot):ic(m.role==='negative'?'minus-square':'settings-2',15)
   return '<div class="tree-row '+(active?'active ':'')+(head?'sub':'')+'"><button type="button" class="tree-main"'+act('pickOne',m.id,m.name+' · '+lx(roles[m.role]))+'>'+marker+'<span class="clip">'+h(m.name)+'</span></button>'+
   (m.locked?ib('unlockOne','lock-keyhole',lx('Entsperren'),m.id,'tiny'):'')+
   ib('visible',m.hidden?'eye-off':'eye',m.hidden?lx('Einblenden'):lx('Ausblenden'),m.id,'tiny'+(m.hidden?' red':''))+
   ib('printable',m.printable?'printer':'printer-check',m.printable?lx('Vom Druck ausschließen'):lx('Mitdrucken'),m.id,'tiny'+(m.printable?'':' red'))+ib('modelMenu','ellipsis',lx('Objektmenü'),m.id,'tiny')+'</div>'
  }).join('')
 }).join('')
 el.innerHTML='<aside class="tree-panel glass"><div class="inspect-title">'+ic('list-tree',17)+('<b>'+lx('Objekte')+'</b><span class="grow"></span>')+ib('addMenu','plus',lx('Hinzufügen'),'','tiny')+ib('objectList','x',lx('Liste schließen'),'','tiny')+'</div><div class="tree-list">'+(rows||('<p class="empty">'+lx('Keine Objekte')+'</p>'))+'</div><div class="line tree-end">'+btn('selectAll',lx('Alle auswählen'),'','ghost small')+btn('group',lx('Gruppieren'),'blocks','small','',null,S.chosen.length<2)+'</div></aside>'
 $('.tree-list',el).scrollTop=pos
}
const where=id=>S.models.find(m=>m.id===id)
function transformField(k,v,i){
 const models=S.chosen,m=S.picked
 if(!m||models.some(x=>x.locked))return
 const b=combined(models),n=+v
 if(v===''||!Number.isFinite(n)||Math.abs(n)>100000||k==='size'&&n<=0)throw Error(lx('Eingabe prüfen.'))
 edit(lx('Maß ändern'),()=>{
  if(k==='position'){
   const v=[0,0,0];v[i]=n-[b.x,b.y,b.minZ][i];shift(models,...v)
  }else if(k==='rotation'){
   if(models.length===1)m.rotation[i]=n
   else rotate(models,+i,n)
  }else if(k==='size'){
   if(models.length===1){
    const len=extent(m.points)[dims[i]]
    if(len<.00001)throw Error(lx('Bauteil hat in dieser Richtung keine Ausdehnung.'))
    const next=units==='mm'?n/len:n/100,delta=next/Math.abs(m.scale[i])
    m.scale=m.scale.map((s,axis)=>uniform||axis===+i?s*delta:s)
   }else{
    const f=units==='mm'?n/b[dims[i]]:n/100
    const scale=axes.map((a,axis)=>uniform||axis===+i?f:1)
    applyAround(models,new T.Matrix4().makeScale(...scale))
   }
  }
  if(k!=='position'&&S.config.snapBed!==false&&!isModifier(m)&&(!m.group||groupOf(m).every(x=>models.includes(x))))ground(models)
  if(k!=='position')for(let m of models)if(m.heights?.length)m.heights=[]
 },'model',true)
}
function liveTransform(){
 const b=combined(S.chosen)
 if(!b)return
 const size=$('#object-size')
 if(size)size.textContent=dims.map(k=>fmt(b[k],2)).join(' × ')+' mm'
 for(let el of $$('#inspection [data-f="position"]'))el.value=real([b.x,b.y,b.minZ][+el.dataset.v])
 for(let el of $$('#inspection [data-f="rotation"]'))el.value=real(S.picked.rotation[+el.dataset.v])
}
function immutableCheck(){
 if(!S.chosen.length)throw Error(lx('Zuerst ein Objekt auswählen.'))
 if(S.chosen.some(x=>x.locked))throw Error(lx('Die Auswahl enthält gesperrte Objekte.'))
}
function modify(label,fn,groundIt=false){
 immutableCheck()
 edit(label,()=>{
  fn(S.chosen)
  if(groundIt&&S.config.snapBed!==false)ground(S.chosen)
 })
}
function context(anchor,hit){
 const b=anchor?.getBoundingClientRect?anchor:{x:anchor.x,y:anchor.y}
 const n=S.chosen.length,m=S.picked
 const item=(a,t,i,v='',kbd='',off=false)=>menuItem(a,t,i,v,kbd,off)
 const sub=n?(designCaption(m)?item('editDesign',designCaption(m),'pencil-ruler'):'')+item('renameModel',lx('Umbenennen'),'pencil',m.id,'F2')+item('duplicate',lx('Duplizieren'),'copy-plus','',lx('Strg+D'))+item('pattern',lx('Mehrfach anordnen'),'grid-2x2')+item('movePlate',lx('Auf Platte verschieben'),'panels-top-left')+'<hr>'+
 item('ground',lx('Aufsetzen'),'arrow-down-to-line')+item('orient',lx('Ausrichtung optimieren'),'scan-line')+item('tool',lx('Schneiden'),'scissors','cut','C',n!==1)+item('joints',lx('Schnitt und Verbinder'),'blocks','','',n!==1)+item('ledges',lx('Selbsttragende Schrägen'),'triangle-right','','',n!==1)+item('bores',lx('Bohrungen ohne Stützen'),'drill','','',n!==1)+item('ears',lx('Haftohren setzen'),'circle-plus')+item('lattice',lx('Leichtbau'),'hexagon','','',n!==1)+item('braces',lx('Abreißstützen setzen'),'git-fork')+item('precision',lx('Messen und ausrichten'),'ruler')+item('tool',lx('Oberfläche beschriften'),'type','stamp','T')+
 item('roleMenu',lx('Teilart und Modifikatoren'),'blocks')+item('boolean',lx('Körper kombinieren'),'combine','','',n<2)+item('inspectMesh',lx('Netz prüfen und reparieren'),'scan')+
 item('objectSettings',lx('Objekteinstellungen'),'sliders-horizontal')+item('tool',lx('Variable Schichten'),'chart-spline','layers','V')+'<hr>'+
 (n>1?item('group',lx('Gruppieren'),'group','',lx('Strg+G')):'')+(groupedSelection()?item('ungroup',lx('Gruppe auflösen'),'ungroup'):'')+
 item('toggleLock',m.locked?lx('Entsperren'):lx('Sperren'),m.locked?'lock-open':'lock')+item('delete',lx('Entfernen'),'trash-2','',lx('Entf')):
 item('open',lx('Öffnen'),'folder-open','',lx('Strg+O'))+item('addMenu',lx('Form hinzufügen'),'plus')+item('paste',lx('Einfügen'),'clipboard','',lx('Strg+V'),!clipboard.length)+item('selectAll',lx('Alle auswählen'),'box-select','',lx('Strg+A'))+item('arrange',lx('Anordnen'),'layout-grid','','A')+item('viewMenu',lx('Darstellung'),'eye')
 menu(b,sub,264)
}
function newPattern(){
 immutableCheck()
 const source=copyModels(S.chosen),b=combined(source)
 const body='<div class="grid2">'+field(lx('Spalten'),numberInput('cols',3,1,25,1,'','required'))+field(lx('Zeilen'),numberInput('rows',2,1,25,1,'','required'))+field(lx('Abstand X'),numberInput('dx',5,0,500,.1,'mm','required'))+field(lx('Abstand Y'),numberInput('dy',5,0,500,.1,'mm','required'))+('</div><p class="mt small">'+lx('Das erste Exemplar zählt mit. Die Anordnung wird auf der Platte zentriert.')+'</p>')
 modal({title:lx('Mehrfach anordnen'),body,icon:'grid-2x2',width:460,foot:confirmFoot(lx('Anordnen')),submit:f=>{
  let rows=+f.get('rows'),cols=+f.get('cols')
  const dx=b.w+ +f.get('dx'),dy=b.d+ +f.get('dy')
  const e=bed()
  if(rows*cols*source.length>300||rows*cols*source.reduce((n,x)=>n+x.points.length,0)>19800000)throw Error(lx('Anzahl der Kopien für diese Plattengröße verringern.'))
  if((cols-1)*dx+b.w>e.W+.01||(rows-1)*dy+b.d>e.D+.01)throw Error(lx('Das Raster ist größer als die Druckplatte.'))
  edit(lx('Kopien anordnen'),()=>{
   let fresh=[]
   S.plate.models=S.models.filter(m=>!S.selection.has(m.id))
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const items=copyModels(source,true)
    shift(items,dx*(i-(cols-1)/2)+e.cx-b.x,dy*(j-(rows-1)/2)+e.cy-b.y,0)
    fresh.push(...items)
   }
   S.models.push(...fresh);select(fresh,false);S.showcase=false
  })
 }})
}
function movePlate(){
 immutableCheck()
 const d=modal({title:lx('Auf Platte verschieben'),width:410,body:field(lx('Ziel'),'<select name="to">'+S.plates.map((p,i)=>i===S.current?'':opt(i,p.name,-1)).join('')+opt(-1,lx('Neue Platte'),-1)+'</select>'),foot:confirmFoot(lx('Verschieben')),submit:f=>{
  edit(lx('Verschieben'),()=>{
   const models=S.chosen
   S.plate.models=S.models.filter(m=>!models.includes(m))
   if(+f.get('to')===-1)S.plates.push(newPlate((lx('Druckplatte')+' ')+(S.plates.length+1)))
   S.current=+f.get('to')===-1?S.plates.length-1:+f.get('to')
   S.models.push(...models);S.showcase=false
   if(arrange(S.plate,{only:models}).length)toast(lx('Die verschobenen Objekte passen nicht vollständig. Bitte prüfen.'),'warn')
   select(models,false)
  },'all')
 }})
}
function paste(items){
 if(!items?.length)return
 let copies=copyModels(items,true)
 edit(lx('Objekte kopieren'),()=>{
  S.models.push(...copies);S.showcase=false
  shift(copies,8,8,0)
  if(arrange(S.plate,{only:copies}).length)toast(lx('Kopien verschieben oder auf weitere Platten verteilen.'),'warn')
  select(copies,false)
 })
}
function assignGroup(){
 modify(lx('Gruppieren'),models=>{
  if(models.length<2)throw Error(lx('Mehrere Bauteile auswählen.'))
  const id=uid()
  for(let m of models)m.group=id
  ground(models)
 })
}
function roleMenu(v,b){
 let el=b?.getBoundingClientRect&&b.isConnected?b:$('.inspector')||{x:innerWidth-300,y:150}
 const m=S.picked
 let options=Object.entries(roles).map(([v,label])=>menuItem('role',lx(label),m.role===v?'check':'box',v)).join('')
 menu(el,options+'<hr>'+menuItem('shape',lx('Aussparung als Quader'),'box','cube/negative')+menuItem('shape',lx('Zylindrische Bohrung'),'cylinder','cylinder/negative')+menuItem('shape',lx('Modifikator hinzufügen'),'sliders-horizontal','cube/modifier')+menuItem('shape',lx('Stützen blockieren'),'ban','cube/block')+menuItem('shape',lx('Stützen erzwingen'),'git-fork','cube/enforce'),248)
}
function role(value){
 const m=S.picked
 if(!m||!Object.hasOwn(roles,value))return
 edit(lx('Teilart ändern'),()=>{
  if(value!=='part'&&!groupOf(m).some(x=>x!==m&&x.role==='part')){
   const target=S.chosen.find(x=>x!==m&&x.role==='part')||S.models.find(x=>x!==m&&x.role==='part')
   if(!target)throw Error(lx('Ein normales Bauteil als Bezug anlegen.'))
   if(S.models.filter(x=>x!==m&&x.role==='part').length>1&&S.chosen.length<2)throw Error(lx('Zuerst das Bauteil und danach den Modifikator mit Umschalt auswählen.'))
   target.group??=uid();m.group=target.group
  }
  m.role=value
  if(value==='modifier'&&!Object.keys(m.volumeSettings).length)m.volumeSettings={sparse_infill_density:'65%'}
  if(value!=='modifier')m.volumeSettings={}
  select([m],false)
 })
}
async function solid(action,opts={}){
 immutableCheck()
 const input=S.chosen,primary=input[0]
 if(!input.length)return
 if(input.some(x=>x.group&&groupOf(x).some(y=>!input.includes(y))))throw Error(lx('Zuerst die Baugruppe auflösen oder alle ihre Teile auswählen.'))
 if(input.some(m=>Object.keys(m.paint.color).length||Object.keys(m.paint.support).length||Object.keys(m.paint.seam).length||m.heights?.length||m.ranges?.length)){
  if(!await ask(lx('Neues Dreiecksnetz'),lx('Bemalung und lokale Höhenverläufe der Auswahl gehen bei der Netzoperation verloren. Über Rückgängig bleibt die Ausgangsform erreichbar.')))return false
 }
 const result=await working(lx('Volumen berechnen'),()=>task('boolean',{op:action,points:input.map(world),opts}))
 let meshes=result
 if(action==='cut'&&cutMode.keep!=='both')meshes=[result[cutMode.keep==='low'?0:1]]
 const items=meshes.map((points,i)=>makeModel(points,action==='cut'&&i===2?lx('Passstift'):primary.name+(meshes.length>1?' · '+(i+1):''),{
  placed:true,slot:primary.slot,smooth:primary.smooth,settings:clone(primary.settings)
 }))
 edit(lx('Geometrie bearbeiten'),()=>{
  S.plate.models=S.models.filter(x=>!input.includes(x))
  for(let x of items)ground([x])
  S.models.push(...items);S.showcase=false
  if(items.length>1&&arrange(S.plate,{only:items}).length)toast(lx('Teile auf weitere Platten verteilen.'),'warn')
  select(items,false);S.tool='select';S.renderer.cutPlane(null)
 })
 toast(meshes.length>1?meshes.length+(' '+lx('Körper erzeugt.')):lx('Dreiecksnetz aktualisiert.'))
 return true
}
function booleanDialog(){
 if(S.chosen.length<2)throw Error(lx('Mindestens zwei Objekte auswählen.'))
 const a=S.chosen[0]
 modal({title:lx('Körper kombinieren'),subtitle:(lx('Basis ·')+' ')+a.name,icon:'combine',width:470,
 body:field(lx('Operation'),'<select name="op">'+opt('add',lx('Vereinigen'))+opt('subtract',lx('Weitere Körper von der Basis abziehen'))+opt('intersect',lx('Gemeinsame Schnittmenge'))+'</select>')+('<p class="copy mt">'+lx('Die Reihenfolge der Objektliste bestimmt den Basiskörper. Es entstehen neue, geschlossene Netze.')+'</p>'),
 foot:confirmFoot(lx('Berechnen')),submit:f=>solid(f.get('op'))})
}
async function inspectMesh(){
 const m=S.picked
 if(!m)throw Error(lx('Zuerst ein Objekt auswählen.'))
 const r=await working(lx('Netz untersuchen'),()=>task('inspect',{points:world(m),angle:S.config.overhangAngle}))
 const area=(v,u)=>fmt(v,2)+' '+u
 const items=[[lx('Dreiecke'),fmt(r.triangles,0)],[lx('Volumen'),area(r.volume/1000,'cm³')],[lx('Oberfläche'),area(r.surface/100,'cm²')],[lx('Bodenkontakt'),area(r.contact,'mm²')],[lx('Kritische Flächen'),area(r.critical,'mm²')],[lx('Entartete Flächen'),fmt(r.broken,0)],[lx('Offene Kanten'),r.open!=null?fmt(r.open,0):'–'],[lx('Mehrfachkanten'),r.nonmanifold!=null?fmt(r.nonmanifold,0):'–'],[lx('Falsche Richtung'),r.inverted?lx('Ja'):r.reverse!=null?fmt(r.reverse,0):'–']]
 const ok=!r.open&&!r.nonmanifold&&!r.inverted&&!r.reverse&&!r.broken
 const d=modal({title:lx('Netzprüfung'),subtitle:m.name,icon:'scan',width:598,body:
  hint(r.open==null?lx('Bei mehr als 600.000 Dreiecken entfällt die detaillierte Kantenprüfung.'):ok?lx('Geschlossenes Netz ohne erkannte Kantenfehler.'):lx('Offene oder inkonsistente Flächen gefunden. Reparatur anschließend prüfen.'),ok?'circle-check':'triangle-alert',ok?'good':'warn')+
  '<div class="grid3 mt20">'+items.map(([label,val])=>'<div class="metric"><small>'+label+'</small><b>'+val+'</b></div>').join('')+'</div><hr>'+
  '<div class="grid2">'+field(lx('Reparatur · Löcher schließen bis'),numberInput('holes',8,0,80,.1,'mm'),lx('Schließt kleine, ebene, konvexe Lücken.'))+field(lx('Vereinfachen · Toleranz'),numberInput('tolerance',.05,.001,5,.001,'mm'),lx('Größere Werte entfernen mehr Details.'))+'</div>'+
  '<div class="row wrap mt20">'+btn('meshOp',lx('Reparieren'),'wrench','primary','repair')+btn('meshOp',lx('Vereinfachen'),'triangle','', 'simplify')+btn('meshOp',lx('In Körper zerlegen'),'split','', 'separate')+btn('meshOp',lx('Konvexe Hülle'),'hexagon','', 'hull')+'</div>',foot:btn('dismiss',lx('Fertig'),'','primary')})
}
function meshOp(action,b){
 const d=b.closest('dialog')
 if(!S.picked)return
 const holes=+$('[name=holes]',d).value,tolerance=+$('[name=tolerance]',d).value
 if(!d.querySelector('form').reportValidity())return
 d.close();select([S.picked])
 return solid(action,{holes,tolerance:action==='repair'?.0001:tolerance})
}
function applyCut(){
 const opts={axis:cutMode.axis,value:cutMode.value}
 const b=combined(S.chosen)
 if(cutMode.pin&&cutMode.keep==='both'){
  const read=k=>+$('#inspection [name="'+k+'"]').value
  const center=axes.map((name,i)=>i===opts.axis?opts.value:read('pin'+name))
  opts.pin={center,diameter:read('diameter'),depth:read('depth'),fit:read('fit')}
 }
 return solid('cut',opts)
}
function updateCut(value,el){
 if(!value||!Number.isFinite(+value))return
 const b=combined(S.chosen),i=axes[cutMode.axis]
 cutMode.value=clamp(+value,b['min'+i]+.001,b['max'+i]-.001)
 S.renderer.cutPlane(cutMode.axis,cutMode.value)
 if(el.dataset.f==='cutRange')$('#inspection [data-f=cutNumber]').value=real(cutMode.value)
 else $('#inspection [data-f=cutRange]').value=cutMode.value
}
function measureAt(hit,e){
 let p=hit?.point?.clone()||S.renderer.planePoint(e)
 if(!p)return
 if(hit&&e.shiftKey){
  const tri=world(hit.m),k=hit.faceIndex*9
  p=[0,3,6].map(i=>new T.Vector3().fromArray(tri,k+i)).sort((a,b)=>a.distanceToSquared(p)-b.distanceToSquared(p))[0]
 }
 if(ruler.length===2)ruler=[]
 ruler.push(p);S.renderer.measure(ruler);inspector()
}

function objectSettings(){
 const m=S.picked
 if(!m||!['part','modifier'].includes(m.role))throw Error(lx('Ein Bauteil oder einen Modifikator auswählen.'))
 const main=groupOf(m).find(x=>x.role==='part'&&x.printable)||groupOf(m).find(x=>x.role==='part')
 if(!main)throw Error(lx('Modifikator zuerst mit dem Bauteil gruppieren.'))
 const max=Math.min(+combined(groupOf(m),true).h.toFixed(3),bed().H)
 const data={object:clone(main.settings||{}),part:clone(m.volumeSettings||{}),ranges:clone(main.ranges||[])}
 let section=m.role==='modifier'?'part':'object',index=0
 const q=process(),{all:general,objectOnly,byKey}=options(S.meta.engine),all=[...general,...objectOnly].map(localSetting)
 const d=modal({title:lx('Lokale Einstellungen'),subtitle:m.name,icon:'sliders-horizontal',width:620,
  body:'<div class="override-box"></div>',foot:confirmFoot(lx('Speichern')),submit:()=>{
   read()
   let last=-1
   const items=data.ranges.filter(r=>Object.keys(r.settings).length>0).sort((a,b)=>a.from-b.from)
   for(let r of items){
    if(!(r.from>=0&&r.to<=max&&r.to>r.from&&r.from>=last))throw Error(lx('Die Bereiche müssen innerhalb des Modells liegen und dürfen sich nicht überschneiden.'))
    last=r.to
    if(main.heights?.length&&r.settings.layer_height)throw Error(lx('Zuerst den variablen Höhenverlauf entfernen oder die Schichthöhe aus dem Bereich löschen.'))
   }
   edit(lx('Lokale Einstellungen'),()=>{main.settings=data.object;main.ranges=items;m.volumeSettings=data.part})
  }})
 const box=$('.override-box',d)
 const active=()=>section==='range'?data.ranges[index]?.settings:data[section]
 function read(){
  const local=active()
  if(!local)return
  if(section==='range'){
   data.ranges[index].from=+$('[name=lo]',box).value
   data.ranges[index].to=+$('[name=hi]',box).value
  }
  for(let el of $$('[data-f=override]',box)){
   const key=el.dataset.v
   const v=el.type==='checkbox'?el.checked:el.value+(el.dataset.percent==='1'?'%':'')
   local[key]=check(key,v,bed(),S.tools.length,section)
  }
 }
 function render(){
  const local=active()
  const tabs=[['object',main.group?lx('Baugruppe'):lx('Objekt')],['part',lx('Dieses Teil')],['range',lx('Höhenbereiche')]]
  const before=section==='object'?q:{...q,...data.object}
  box.innerHTML='<div class="segment">'+tabs.map(([v,t])=>'<button type="button" class="'+(v===section?'active':'')+'" data-tab="'+v+'">'+t+' · '+(v==='range'?data.ranges.length:Object.keys(data[v]).length)+'</button>').join('')+'</div><p class="copy mt">'+h(section==='object'?lx('Für „')+main.name+lx('“ und alle zugehörigen Teile.'):section==='part'?lx('Nur für das ausgewählte Volumen.'):lx('Höhe relativ zur Unterseite der Baugruppe. Leere Bereiche werden ignoriert.'))+'</p>'+
   (section==='range'?'<div class="row wrap mt">'+data.ranges.map((r,i)=>'<button type="button" class="btn small '+(i===index?'primary':'')+'" data-range="'+i+'">'+fmt(r.from,2)+' – '+fmt(r.to,2)+' mm</button>').join('')+'<button type="button" class="btn small" data-do="range">'+ic('plus',15)+(lx('Bereich')+'</button></div>')+
    (local?'<div class="row mt">'+field(lx('Von'),numberInput('lo',data.ranges[index].from,0,max,'any','mm','required'))+field(lx('Bis'),numberInput('hi',data.ranges[index].to,.001,max,'any','mm','required'))+'<button type="button" class="ib red" data-do="delete">'+ic('trash-2')+'</button></div>':''):'')+
   (local?'<hr><div class="row"><select class="grow" name="newOption">'+all.filter(o=>supportsScope(o.key,section)&&!Object.hasOwn(local,o.key)).sort((a,b)=>a.label.localeCompare(b.label,numberLocale())).map(o=>opt(o.key,o.label)).join('')+'</select><button type="button" class="btn" data-do="add">'+ic('plus',16)+(lx('Hinzufügen')+'</button></div><div class="local-list">')+
    (Object.keys(local).filter(k=>byKey[k]).map(k=>'<div class="row">'+control(byKey[k],local[k],{...before,...local},'override')+'<button type="button" class="ib tiny" data-remove="'+h(k)+('" aria-label="'+lx('Entfernen')+'">')+ic('x',15)+'</button></div>').join('')||('<p class="copy mt20">'+lx('Verwendet alle Werte aus dem übergeordneten Profil.')+'</p>'))+'</div>':'')
 }
 box.onclick=e=>{
  const b=e.target.closest('button')
  if(!b||b.dataset.a)return
  try{
   if(b.dataset.remove) b.parentElement.remove()
   if(b.dataset.do!=='delete')read()
   if(b.dataset.tab){section=b.dataset.tab;index=0}
   if(b.dataset.range!=null)index=+b.dataset.range
   if(b.dataset.remove)delete active()[b.dataset.remove]
   if(b.dataset.do==='range'){
    let last=Math.max(0,...data.ranges.map(v=>v.to))
    if(last>=max)last=0
    index=data.ranges.push({from:last,to:Math.min(max,+(last+Math.max(1,max*.2)).toFixed(2)),settings:{}})-1
   }
   if(b.dataset.do==='delete'){data.ranges.splice(index,1);index=0}
   if(b.dataset.do==='add'){
    const k=$('[name=newOption]',box).value
    if(k)active()[k]=data.object[k]??q[k]??byKey[k].base
   }
   render()
  }catch(e){toast(e.message,'error')}
 }
 render()
}
function samples(){
 const where=S.chosen.length?S.chosen:S.models.filter(m=>m.printable&&!m.hidden)
 return [...new Set(where.flatMap(m=>groupOf(m)))].filter(m=>m.printable)
}
function changeShape(items,fn){
 for(let m of items)if(m.heights?.length)m.heights=[]
 fn(items)
}
async function orient(prefer){
 const models=samples()
 if(!models.length||models.some(x=>x.locked))throw Error(lx('Ein bewegliches Objekt auswählen.'))
 const parts=models.filter(m=>m.role==='part')
 if(!parts.length)throw Error(lx('Bauteil auswählen.'))
 if(grouped(parts).length!==1){select(groupOf(parts[0]));return orient(prefer)}
 let k=['balanced','support','stable','flat'].includes(prefer)?prefer:'balanced'
 const r=await working(lx('Ausrichtungen vergleichen'),()=>task('orient',{points:allPoints(parts),opts:{...bed(),angle:S.config.overhangAngle,prefer:k,exhaustive:true}}))
 const opts=[r.original,...r.ranked.filter(x=>!x.original).slice(0,7)]
 const best=opts.indexOf(r.best)
 const row=(x,i)=>'<label class="basis-option"><span><input type="radio" name="sel" value="'+i+'" '+(i===best?'checked ':'')+(x.fits?'':'disabled')+'>'+(i?(lx('Variante')+' ')+i:lx('Bisher'))+(i===best&&x.fits?tag(lx('Tipp'),'good'):'')+'</span><span>'+fmt(x.critical,1)+'</span><span>'+fmt(x.base,1)+'</span><span>'+(x.fits?fmt(x.height,1):lx('Zu groß'))+'</span></label>'
 const d=modal({title:lx('Ausrichtung optimieren'),subtitle:r.count+(' '+lx('Lagen berechnet ·')+' ')+parts[0].name,icon:'scan-line',width:680,
  body:'<div class="segment">'+[['balanced',lx('Ausgewogen')],['support',lx('Wenig Überhang')],['stable',lx('Haftung')],['flat',lx('Geringe Höhe')]].map(([a,l])=>'<button type="button" data-pref="'+a+'" class="'+(a===k?'active':'')+'">'+l+'</button>').join('')+('</div><div class="basis-option caption"><span>'+lx('Lage')+'</span><span>'+lx('Kritisch · mm²')+'</span><span>'+lx('Bett · mm²')+'</span><span>'+lx('Höhe · mm')+'</span></div>')+opts.map(row).join('')+
   '<div class="mt20">'+hint((lx('Schätzung anhand der Außenflächen ab')+' ')+fmt(S.config.overhangAngle)+lx('°. Brücken, Innenräume und die tatsächliche Stabilität mit Material und Kühlung in der Schichtvorschau prüfen. Neue Lagen setzen variable Höhenprofile zurück.'))+'</div>',
  foot:confirmFoot(lx('Ausrichten')),submit:f=>{
   const n=f.get('sel')
   if(n==null)throw Error(lx('Keine Lage im Bauraum.'))
   if(+n!==0)edit(lx('Ausrichten'),()=>{
    changeShape(models,items=>orientBy(items,opts[+n].frame))
    const b=combined(models)
    if(b.minX<bed().minX||b.minY<bed().minY||b.maxX>bed().maxX||b.maxY>bed().maxY)center(models)
    select(models,false)
   })
   S.renderer.view('focus')
  }})
 for(let b of $$('[data-pref]',d))b.onclick=()=>{d.close();run('orient',b.dataset.pref)}
}
async function guideOverhang(){
 const models=samples().filter(m=>m.role==='part')
 if(!models.length)throw Error(lx('Zuerst ein Bauteil einfügen.'))
 if(S.tool!=='select')setTool('select')
 S.analysis=true;S.renderer.refreshColors();dock()
 const points=allPoints(models)
 let r=await working(lx('Überhänge untersuchen'),()=>task('inspect',{points,angle:S.config.overhangAngle}))
 const canAdjust=!!options(S.meta.engine).byKey.make_overhang_printable
 const actions=[['free',lx('Ohne Stützen'),'bridge',lx('Schaltet automatische Stützen aus. Langsame Überhänge, zusätzliche Konturen und reduzierte Brückengeschwindigkeit.')],['light',lx('Gezielt stützen'),'git-fork',lx('Baumstützen für kritische Stellen, möglichst ab der Druckplatte.')],...(canAdjust?[['change',lx('Druckform anpassen'),'triangle-alert',lx('Baut kritische Neigungen in der Druckgeometrie um. Maßabweichungen möglich. Für Passungen ungeeignet.')]]:[])]
 const body='<div class="row">'+field(lx('Grenzwinkel ab der Senkrechten'),numberInput('angle',S.config.overhangAngle,5,85,1,'°','required'))+'<span class="grow"></span>'+btn('scanAgain',lx('Neu prüfen'),'refresh-cw')+'</div>'+
 '<div class="grid3 mt20">'+[[lx('Kritisch'),r.critical],[lx('Bodenkontakt'),r.contact],[lx('Oberfläche'),r.surface]].map(([l,n])=>'<div class="metric"><small>'+l+'</small><b>'+fmt(n/100,2)+' cm²</b></div>').join('')+'</div>'+
 ('<div class="line mt"><h3>'+lx('Freie Überhänge')+'</h3>')+btn('openLedges',lx('Schrägen ergänzen'),'triangle-right','small','','',models.length!==1)+('</div><div class="line mt"><h3>'+lx('Runde Öffnungen')+'</h3>')+btn('openBores',lx('Bohrungen anpassen'),'drill','small','', '',models.length!==1)+'</div><div class="mt">'+hint(lx('Rot zeigt riskante Überhänge. Freie Inseln brauchen eine Auflage. Eine durchgängige Brücke kann auch ohne Stützen gelingen.'),'info')+('</div><div class="line mt20"><h3>'+lx('Strategie für den aktuellen Prozess')+'</h3></div><div class="choose-strategy">')+actions.map(([key,l,icon,desc],i)=>'<label><input type="radio" name="strategy" value="'+key+'" '+(!i?'checked':'')+'><span><b>'+l+'</b><p>'+desc+'</p></span></label>').join('')+'</div>'
 const d=modal({title:lx('Überhänge prüfen'),icon:'triangle-right',width:705,body,foot:btn('orientHere',lx('Lage optimieren'),'scan-line','ghost')+btn('studyOverhang',lx('Varianten testen'),'columns-2')+'<span class="grow"></span>'+confirmFoot(lx('Anwenden')),
  submit:async f=>{
   let v=f.get('strategy')
   if(v==='change'&&!await ask(lx('Form des Druckteils ändern?'),lx('Die erzeugte Kontur weicht von der Konstruktion ab. Das Modell im Projekt bleibt unverändert.'),lx('Kontur anpassen')))return false
   let base=process()
   let suggested={detect_overhang_wall:'1',enable_overhang_speed:'1',extra_perimeters_on_overhangs:'1',overhang_reverse:'1',bridge_no_support:'1',enable_support:v==='light'?'1':'0',make_overhang_printable:v==='change'?'1':'0'}
   if(v==='light')Object.assign(suggested,{support_type:'tree(auto)',support_style:'default',support_critical_regions_only:'1',support_on_build_plate_only:'1'})
   for(const [k,max] of [['overhang_3_4_speed',25],['overhang_4_4_speed',15],['bridge_speed',35]])suggested[k]=String(Math.min(max,parseFloat(base[k])||max))
   const map={}
   for(let [k,u] of Object.entries(suggested))if(options(S.meta.engine).byKey[k])map[k]=check(k,u,bed(),S.tools.length)
   edit(lx('Überhangstrategie'),()=>{Object.assign(activeProcess().settings,map);S.config.overhangAngle=+f.get('angle');activeProcess().intent='custom'},'settings')
   toast(lx('Strategie übernommen. Objektwerte und Werkzeugwege vor dem Druck prüfen.'),'info')
  }})
}

function toggleOne(id,k){
 const m=where(id)
 if(!m)return
 edit(lx('Objekt ändern'),()=>{m[k]=!m[k];if(k==='hidden'&&m.hidden)select(S.chosen.filter(x=>x!==m),false)})
}
function remove(){
 immutableCheck()
 edit(lx('Auswahl entfernen'),()=>{
  const models=S.models.filter(m=>!S.selection.has(m.id))
  S.plate.models=models.filter(m=>m.role==='part'||groupOf(m,models).some(x=>x.role==='part'))
  select([],false);S.tool='select';S.showcase=false
  S.renderer.cutPlane(null);S.renderer.measure([])
 })
}
export function registerEditor(){
 registerJoints()
 use({editDesign,jointSetup:()=>call('joints',{axis:cutMode.axis,value:cutMode.value}),
  inspector,tree,tool:setTool,leaveTool,context,contextActive:(v,b)=>context(b),
  layFace:hit=>{
   let items=groupOf(hit.m)
   if(items.some(m=>m.locked))throw Error(lx('Das Objekt ist gesperrt.'))
   edit(lx('Auf Fläche legen'),()=>{changeShape(items,items=>layFlat(items,hit.normal));select(items,false);S.tool='select'})
   S.renderer.hover(null)
  },
  measureAt,precisionFromRuler:()=>call('precision',{mode:'measure',points:ruler.map(p=>p.toArray())}),measureReset:()=>{ruler=[];S.renderer.measure([]);inspector()},
  hoverHit:(hit,e)=>{
   let el=$('#hover-data')
   if(!el)return
   if(S.tool==='lay'){
    el.textContent=hit?(lx('Neigung zum Bett ·')+' ')+fmt(Math.acos(clamp(Math.abs(hit.normal.z),0,1))*180/Math.PI,1)+'°':''
    return
   }
   const p=hit?.point||S.renderer.planePoint(e)
   el.textContent=p?['X','Y','Z'].map((a,i)=>a+' '+fmt(p.getComponent(i),2)).join('  ·  ')+' mm':''
  },
  toCenter:()=>modify(lx('Zentrieren'),items=>center(items)),
  ground:()=>modify(lx('Aufsetzen'),items=>ground(items)),
  turn:v=>{const [key,x]=v.split('|');modify(lx('Drehen'),models=>changeShape(models,items=>rotate(items,+key,+x)),true)},
  resetRotation:()=>modify(lx('Drehung zurücksetzen'),models=>changeShape(models,items=>items.forEach(m=>m.rotation=[0,0,0])),true),
  resetScale:()=>modify(lx('Skalierung zurücksetzen'),models=>changeShape(models,items=>items.forEach(m=>m.scale=[1,1,1])),true),
  mirror:v=>modify(lx('Spiegeln'),models=>flipAxis(models,+v),true),
  fit:()=>modify(lx('Auf Platte einpassen'),models=>changeShape(models,items=>fit(items,bed(),6,true)),true),
  sizeUnit:v=>{units=v;inspector()},
  objectList:()=>{S.tree=!S.tree;tree();dock()},
  selectAll:()=>select(S.models.filter(m=>!m.hidden)),
  pickOne:(id,b,e)=>pick(where(id),{single:true,add:!!(e?.shiftKey||e?.ctrlKey||e?.metaKey)}),
  selectGroup:id=>pick(where(id)),
  modelMenu:(id,b)=>{let r=b.getBoundingClientRect();if(!S.selection.has(id))select([where(id)]);context({x:r.x,y:r.y})},
  renameModel:async id=>{
   const m=where(id)||S.picked
   if(m){let n=await textPrompt(lx('Umbenennen'),lx('Objektname'),m.name);if(n)edit(lx('Umbenennen'),()=>m.name=n)}
  },
  visible:id=>toggleOne(id,'hidden'),printable:id=>toggleOne(id,'printable'),unlockOne:id=>toggleOne(id,'locked'),
  toggleLock:()=>{if(S.picked)edit(lx('Sperre ändern'),()=>{const v=!S.chosen.some(m=>m.locked);for(let m of S.chosen)m.locked=v})},
  setSlot:v=>{
   if(!S.tools[+v-1])return
   edit(lx('Filament zuweisen'),()=>{for(let m of S.chosen)if(m.role==='part')m.slot=+v;S.slot=+v})
  },
  copy:()=>{if(S.chosen.length){clipboard=copyModels(S.chosen);toast(lx('Auswahl kopiert.'),'info',1200)}},
  paste:()=>paste(clipboard),duplicate:()=>paste(S.chosen),delete:remove,
  roleMenu,role,group:assignGroup,ungroup:()=>modify(lx('Gruppierung auflösen'),items=>{
   const group=[...new Set(items.flatMap(m=>groupOf(m)))]
   if(group.some(m=>m.role!=='part'))throw Error(lx('Zuerst Modifikatoren entfernen oder zu Bauteilen machen.'))
   group.forEach(m=>m.group=null)
  }),
  boolean:booleanDialog,pattern:newPattern,movePlate,
  inspectMesh,meshOp,cutAxis:v=>{cutMode.axis=+v;cutMode.value=null;inspector()},applyCut,
  objectSettings,orient,guideOverhang,
  scanAgain:(v,b)=>{
   const d=b.closest('dialog')
   if(!$('form',d).reportValidity())return
   S.config.overhangAngle=+$('[name=angle]',d).value;saveSoon();d.close();return guideOverhang()
  },
  orientHere:(v,b)=>{b.closest('dialog').close();return orient('support')}
 },{
  position:(v,el,i)=>transformField('position',v,i),
  rotation:(v,el,i)=>transformField('rotation',v,i),
  size:(v,el,i)=>transformField('size',v,i),
  uniform:v=>uniform=v,cutNumber:updateCut,cutKeep:v=>{cutMode.keep=v;inspector()},
  pin:v=>{cutMode.pin=v;inspector()}
 },{cutRange:updateCut})
 on('transform',liveTransform)
}
