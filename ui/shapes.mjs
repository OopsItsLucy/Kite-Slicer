import * as T from 'three'
import {lx} from './language.mjs'
import {colorSteps} from './color-steps.mjs'
import {printBadge} from '../core/kite-sample.mjs'
import {typeface,fonts} from './fonts.mjs'
import {backend,asPoints} from '../core/solid.mjs'
import {area,textArtwork} from '../core/artwork.mjs'
import {recipe} from '../core/recipe.mjs'
import {consent,replaceDesign} from './recipes.mjs'
import {S,api,$,$$,use,run,call,emit,toast,err,modal,field,numberInput,opt,confirmFoot,menu,menuItem,btn,ic,act,hint,uid,fmt,h} from './base.mjs'
import {hasTower,makeModel,edit,appendModels,ground,center,arrange,combined,groupOf,roles,bed,select} from './document.mjs'
import {ripple,tray,gear,examples} from '../core/shapes.mjs'
import {geometryPoints} from './import.mjs'
const size=(name,value=30)=>[name,value,1,1600,'mm']
const form={
 cube:['Quader','box',{w:size('Breite'),d:size('Tiefe'),h:size('Höhe')}],
 cylinder:['Zylinder','cylinder',{diam:size('Durchmesser'),h:size('Höhe'),sides:['Seiten',72,3,480,'']}],
 sphere:['Kugel','circle',{diam:size('Durchmesser'),sides:['Segmente',64,8,360,'']}],
 cone:['Kegel','triangle',{bottom:size('Durchmesser unten'),top:['Durchmesser oben',0,0,800,'mm'],h:size('Höhe'),sides:['Seiten',72,3,480,'']}],
 torus:['Ring','circle-dot',{diam:size('Mittlerer Durchmesser',36),tube:size('Rohrdurchmesser',8)}],
 prism:['Prisma','hexagon',{diam:size('Umkreis'),h:size('Höhe'),sides:['Seiten',6,3,32,'']}],
 text:['3D-Text','type',{size:size('Schriftgröße',14),h:size('Dicke',3),space:['Zeilenabstand',1.45,.3,4,'×']}],
 ripple:['Spiralbecher','cylinder',{diameter:size('Durchmesser',86),height:size('Höhe',96),ribs:['Rippen',18,3,52,''],twist:['Drehung',92,-300,300,'°'],wall:size('Wand',2.4),base:size('Boden',2.4),depth:size('Rillentiefe',3.6)}],
 tray:['Ablageschale','square',{width:size('Breite',80),depth:size('Tiefe',64),height:size('Höhe',28),radius:size('Eckradius',9),wall:size('Wand',2),base:size('Boden',2)}],
 gear:['Zahnradmodell','cog',{diameter:size('Durchmesser',52),height:size('Höhe',8),teeth:['Zähne',24,6,150,''],bore:size('Bohrung',8),rotation:['Drehung',0,-45,45,'°']}]
}
function shape(kind,v){
 let g
 switch(kind){
  case 'cube':g=new T.BoxGeometry(v.w,v.d,v.h);break
  case 'prism':
  case 'cylinder':g=new T.CylinderGeometry(v.diam/2,v.diam/2,v.h,v.sides).rotateX(Math.PI/2);break
  case 'sphere':g=new T.SphereGeometry(v.diam/2,v.sides,Math.round(v.sides/2)).rotateX(Math.PI/2);break
  case 'cone':g=new T.CylinderGeometry(v.top/2,v.bottom/2,v.h,v.sides).rotateX(Math.PI/2);break
  case 'torus':
   if(v.tube>=v.diam)throw Error('Rohrdurchmesser verkleinern.')
   g=new T.TorusGeometry(v.diam/2,v.tube/2,36,96);break
  case 'ripple':return ripple(v)
  case 'tray':return tray(v)
  case 'gear':return gear(v)
  default:throw Error('Unbekannte Form.')
 }
 let p=geometryPoints(g);g.dispose();return p
}
export async function makeText(message,fontName='inter_semibold',size=14,depth=3,space=1.45,bevel=false){
 const font=await typeface(fontName)
 const art=textArtwork(font,message,{spacing:space,align:'left'})
 const m=await backend(),all=[]
 const keep=solid=>{all.push(solid);return solid}
 try{
  const path=keep(new m.CrossSection(art.loops.map(loop=>loop.map(([x,y])=>[x*size,y*size]))))
  const section=keep(path.simplify(.0015))
  if(section.isEmpty())throw Error('Keine Konturen in der Schrift.')
  if(!bevel)return asPoints(keep(section.extrude(depth)))
  const radius=Math.min(.18,size*.013,depth/4)
  const shapes=[]
  for(const piece of section.decompose().map(keep)){
   const polygons=piece.toPolygons()
   const vectors=loop=>loop.map(([x,y])=>new T.Vector2(x,y))
   const outer=polygons.find(loop=>area(loop)>0)
   if(!outer)continue
   const shape=new T.Shape(vectors(outer))
   shape.holes=polygons.filter(p=>p!==outer).map(p=>new T.Path(vectors(p)))
   shapes.push(shape)
  }
  if(!shapes.length)throw Error('Keine Konturen in der Schrift.')
  const geo=new T.ExtrudeGeometry(shapes,{depth:depth-2*radius,bevelEnabled:true,bevelThickness:radius,bevelSize:radius,bevelSegments:3})
  try{return geometryPoints(geo)}finally{geo.dispose()}
 }finally{for(const item of all)item.delete()}
}
export function attach(m,role,top=false){
 const master=S.picked
 if(!master)throw Error('Zuerst ein Bauteil auswählen.')
 const set=groupOf(master)
 const b=combined(set,true),g=master.group||uid()
 m.group=g;master.group=g
 m.role=role
 m.position=[b.x,b.y,top?b.maxZ+combined([m]).h/2-.15:b.z]
 if(role==='modifier')m.volumeSettings={sparse_infill_density:'60%',wall_loops:'4'}
 S.models.push(m);S.showcase=false;select([m],false)
}
function shapeDialog(value,revision=null){
 const [kind,purpose]=String(value).split('/')
 if(!form[kind])return
 const [title,icon,params]=form[kind]
 let body=kind==='text'?field('Text','<textarea name="message" rows="2" maxlength="180" required autofocus>Kite</textarea>')+'<div class="grid2 mt mb">'+field('Schriftart','<select name="font">'+Object.entries(fonts).map(([id,label])=>opt(id,label)).join('')+'</select>')+'<label class="row"><input type="checkbox" name="bevel">Kanten abrunden</label></div>':''
 if(kind==='ripple')body+=field('Kontur','<select name="shape">'+[['wave','Leicht geöffnet'],['straight','Gerade'],['hourglass','Tailliert'],['facet','Gefaltet'],['diamond','Rauten']].map(([v,k])=>opt(v,k)).join('')+'</select>')
 body+='<div class="grid3 mt">'+Object.entries(params).map(([k,[label,init,min,max,unit]])=>field(label,numberInput(k,init,min,max,unit===''?1:'any',unit,'required'))).join('')+'</div>'
 const target=revision?null:S.picked
 if(target){
  const choices=[['new','Neues Objekt'],['part','Zur Baugruppe hinzufügen'],['top','Oberseite beschriften'],['negative','Als Aussparung'],['modifier','Als Modifikator'],['enforce','Als Stützbereich'],['block','Als Stützblocker']]
  body+='<div class="mt20">'+field('Einfügen als','<select name="purpose">'+choices.filter(x=>x[0]!=='top'||kind==='text').map(([v,k])=>opt(v,k,purpose)).join('')+'</select>','Bezug · '+target.name)+'</div>'
 }
 if(kind==='gear')body+='<div class="mt">'+hint('Anschauliches Zahnrad mit vereinfachter Zahnform. Für passgenaue Getriebe ein berechnetes Evolventenprofil verwenden.')+'</div>'
 if(kind==='ripple')body+='<p class="small mt">Der Durchmesser ist das Nennmaß. Aus der Form ergibt sich der tatsächliche Außenumfang.</p>'
 if(revision)body+='<div class="mt">'+hint('Die Maße gelten vor der Skalierung. Ausrichtung und Größe der Skalierung bleiben erhalten.')+'</div>'
 const d=modal({title:revision?title+' bearbeiten':title,icon,body,width:555,foot:revision?confirmFoot('Form aktualisieren'):confirmFoot('Einfügen','plus'),submit:async f=>{
  if(!await consent(revision))return false
  const v=Object.fromEntries(Object.keys(params).map(k=>[k,+f.get(k)]))
  v.shape=f.get('shape')||'wave'
  const points=kind==='text'?await makeText(String(f.get('message')),f.get('font'),v.size,v.h,v.space,f.has('bevel')):shape(kind,v)
  const model=makeModel(points,kind==='text'?String(f.get('message')).slice(0,40):title,{smooth:['cylinder','sphere','cone','torus','tray','ripple'].includes(kind)})
  model.recipe=recipe({v:1,name:kind,message:f.get('message'),values:{...v,font:f.get('font'),bevel:f.has('bevel')}})
  if(revision){
   edit('Form aktualisieren',()=>replaceDesign(revision,[model]))
   return
  }
  const role=f.get('purpose')||'new'
  edit('Form hinzufügen',()=>{
   if(role==='new')appendModels([model])
   else attach(model,role==='top'?'part':role,role==='top')
   S.tool='select'
  })
 }})
 if(revision){
  const {message,values}=revision.base.recipe
  for(const [key,value] of Object.entries({...values,message})){
   const el=$('form',d).elements.namedItem(key)
   if(!el||value==null)continue
   if(el.type==='checkbox')el.checked=value
   else el.value=value
  }
 }
 return d
}
function addMenu(v,b){
 let basic=['cube','cylinder','sphere','prism','cone','torus','text']
 if(v==='modifier')basic=['cube','cylinder','sphere','text']
 menu(b,(v?'':menuItem('cad','Kite CAD','drafting-compass')+menuItem('cad',lx('Zahnradpaar'),'cog','pair')+'<hr>')+basic.map(k=>menuItem('shape',form[k][0],form[k][1],k+(v?'/'+v:''))).join('')+'<hr>'+menuItem('shape','Spiralbecher','cylinder','ripple')+menuItem('shape','Ablageschale','square','tray')+menuItem('shape','Zahnradmodell','cog','gear')+'<hr>'+menuItem('plaque','Schild mit Text oder Grafik','tags')+menuItem('plaque','QR-Schild','qr-code','qr')+menuItem('bridges','Brücken testen …','move-diagonal-2','corner')+menuItem('ledges','Schrägen testen …','triangle-right','shelf')+menuItem('bores','Bohrungsprobe …','drill','mixed')+menuItem('colorSteps','Farbwechsel sparen …','layers-3')+menuItem('photoRelief','Farbrelief aus Bild …','image-plus')+menuItem('relief','Einfaches Höhenrelief …','image')+menuItem('examples','Beispiele','library'))
}
async function badgeExample(){
 await call('navigate','prepare')
 const e=bed(),group=uid()
 const parts=printBadge({x:e.cx,y:e.cy,slots:S.tools.length})
 const models=parts.map(m=>makeModel(m.points,m.name,{placed:true,slot:m.slot,group}))
 const first=!S.models.length||S.showcase&&S.plates.length===1
 edit('Kite-Anhänger einfügen',()=>{
  appendModels(models,{keep:first})
  if(first&&hasTower()&&arrange(S.plate,{only:models,rotate:false}).length)
   toast('Vor dem Slicen Platz für den Spülturm schaffen.','warn')
  S.tool='select'
 })
 S.renderer.view('home')
}
function examplesDialog(){
 const d=modal({title:lx('Beispiele'),subtitle:lx('Bearbeite die Form, weise Farben zu oder teste eine Druckeinstellung.'),icon:'library',body:'<div class="grid2">'+[...examples,{id:'badge',icon:'layers-3',name:'Kite-Anhänger',desc:'Eine Öse und drei erhabene Flächen. Nutzt bis zu vier eingerichtete Filamentplätze.'}].map((x,i)=>'<button type="button" class="example-card"'+act('sample',x.id)+'>'+ic(x.icon,25)+'<b>'+h(lx(x.name))+'</b><p>'+h(lx(x.desc))+'</p></button>').join('')+'</div>',foot:btn('dismiss',lx('Schließen'))})
}
export function registerShapes(){
 use({addMenu,badgeExample,colorSteps,shape:v=>shapeDialog(v),reviseShape:revision=>shapeDialog(revision.base.recipe.name,revision),examples:examplesDialog,
  sample:async(id,b)=>{
   if(id==='badge'){b?.closest('dialog')?.close();return badgeExample()}
   const sample=examples.find(x=>x.id===id)
   b?.closest('dialog')?.close()
   await call('navigate','prepare')
   const m=makeModel(sample.build(),lx(sample.name),{smooth:id!=='gear'})
   edit(lx('Beispiel einfügen'),()=>{appendModels([m]);S.tool='select'})
   S.renderer.view('home')
  },
  relief:async()=>{const f=await api.chooseFiles('image');if(f)await call('fromFiles',f)}
 })
}
