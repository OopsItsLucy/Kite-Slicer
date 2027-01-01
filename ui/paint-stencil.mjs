import {lx} from './language.mjs'
import {$,ic,field,clamp} from './base.mjs'
import {imageEditor} from './paint-image.mjs'
import {localArtwork} from './paint-local.mjs'
import {codeEditor} from './paint-code.mjs'
import {button,selectField,numeric,round,picker,resolutionChoice} from './paint-form.mjs'
import {fonts,typeface} from './fonts.mjs'
import {planarBounds,textArtwork} from '../core/artwork.mjs'
import {stencilFrame,stencilLoops} from '../core/paint-stencil.mjs'

const sides=[['front','Vorne'],['back','Hinten'],['left','Links'],['right','Rechts'],['top','Oben'],['bottom','Unten']]
const shapes=[['star','Stern'],['heart','Herz'],['ellipse','Ellipse'],['rect','Rechteck'],['text','Schriftzug'],['lasso','Lasso'],['image','Bild oder Logo'],['svg','SVG-Grafik']]
const faces=[['visible','Nur sichtbare Flächen'],['front','Auch verdeckte Vorderseiten'],['through','Durch das gesamte Modell']]
const span=(axis,b)=>Math.abs(axis[0])*b.w+Math.abs(axis[1])*b.d+Math.abs(axis[2])*b.h
const center=(axis,b)=>axis[0]*b.x+axis[1]*b.y+axis[2]*b.z
const tidy=t=>+t.toFixed(2)
export function stencilEditor(ctx){
 const {fields,kind,stage,view,queue,box,selected,reframe,toolbar,caption,models}=ctx
 const initial=box.h<=Math.min(box.w,box.d)?'top':box.w>=box.d?'front':'right'
 const motifs=kind==='color'?[...shapes,['qr',lx('QR-Code')]]:shapes
 fields.innerHTML='<div class="grid2">'+selectField('shape',lx('Motiv'),motifs,'star')+field(kind==='color'?lx('Filament'):lx('Markierung'),picker(kind,'mark',selected))+'</div>'+
 '<div class="paint-picture" hidden></div>'+
 '<div class="paint-code" hidden></div>'+
 '<button type="button" class="paint-file paint-vector" data-open-art="vector" hidden>'+ic('shapes',21)+('<span><b>'+lx('SVG-Datei öffnen')+'</b><small>'+lx('Grafik mit gefüllten Konturen')+'</small></span></button>')+
 '<div class="paint-letter" hidden>'+field(lx('Schriftzug'),'<textarea name="lettering" rows="2" maxlength="180" required>ABC</textarea>')+
 '<div class="line">'+selectField('font',lx('Schrift'),Object.entries(fonts),'inter_extrabold')+
 ('<button type="button" class="ib outline" data-open-art="font" aria-label="'+lx('Eigene Schrift öffnen')+'" data-tip="'+lx('Eigene TTF- oder OTF-Datei öffnen')+'">')+ic('folder-open',16)+'</button></div></div>'+
 '<div class="paint-freehand" hidden>'+button('redraw','lasso',lx('Neue Kontur zeichnen'),'outline small')+'</div>'+
 '<div class="paint-bounds">'+numeric('width',lx('Breite'),16,.1,5000)+numeric('height',lx('Höhe'),16,.1,5000)+button('ratio','link','','outline active',lx('Seitenverhältnis beibehalten'))+'</div>'+
 '<div class="paint-bounds">'+numeric('offsetX',lx('Versatz X'),0,-5000,5000)+numeric('offsetY',lx('Versatz Y'),0,-5000,5000)+button('center','scan','','outline',lx('Motiv zentrieren'))+'</div>'+
 '<div class="grid2">'+numeric('rotation',lx('Drehung'),0,-360,360,'°')+selectField('side',lx('Blickrichtung'),sides,initial)+'</div>'+
 ('<div class="paint-turn"><span>−180°</span><input type="range" min="-180" max="180" step="1" value="0" name="turn" aria-label="'+lx('Motiv drehen')+'"><span>180°</span></div>')+
 selectField('exposure',lx('Projektion'),faces,'visible')+resolutionChoice()+
 ('<p class="paint-note">'+lx('Der Versatz bezieht sich auf die Mitte der Auswahl in der gewählten Ansicht. Die Sichtprüfung berücksichtigt alle ausgewählten Bauteile.')+'</p>')
 const by=name=>$('[name="'+name+'"]',fields)
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.classList.add('paint-sketch')
 svg.setAttribute('aria-label',lx('Motiv im Modell platzieren'))
 stage.append(svg)
 toolbar.insertAdjacentHTML('beforeend',button('orbit','rotate-3d',lx('3D prüfen'),'outline small'))
 const orbit=$('[data-paint-cmd=orbit]',toolbar)
 const ratioButton=$('[data-paint-cmd=ratio]',fields)
 let locked=true,placing=true,freehand=false,drag=null,lasso=null,letters=null,generation=0,textError=''
 let graphic,customFace,prior
 const local=localArtwork(fields,{
  font(face,name){
   customFace=face
   const select=by('font')
   $('[value=local]',select)?.remove()
   select.add(new Option(name,'local',false,true))
   loadLetters()
  },
  vector(art,name){
   graphic=art
   $('.paint-vector b',fields).textContent=name
   $('.paint-vector small',fields).textContent=art.loops.length+(' '+lx('Konturen · Grafik ändern'))
   fit();update()
  }
 })
 const code=kind==='color'?codeEditor($('.paint-code',fields),{
  base:models[0].slot,mark:by('mark'),
  scene(){
   placing=true
   $('[data-paint-cmd=after]',toolbar).click()
   setView(true);view.draw()
   const [x,y]=toScreen(position())
   return {canvas:view.renderer.domElement,x,y,size:+by('width').value*scale(),angle:+by('rotation').value}
  }
 }):null
 const picture=imageEditor($('.paint-picture',fields),{kind,selected,change:reset=>{if(reset)fit();update()}})
 function frame(){return stencilFrame(by('side').value)}
 function baseline(){
  const {u,v}=frame()
  return [center(u,box),center(v,box)]
 }
 function position(){
  return [+by('offsetX').value,+by('offsetY').value]
 }
 function setPosition(x,y){
  by('offsetX').value=round(x);by('offsetY').value=round(y)
 }
 function setSize(w,h){
  by('width').value=round(clamp(w,.1,5000))
  by('height').value=round(clamp(h,.1,5000))
 }
 function shape(){return by('shape').value}
 let ratio=1
 function updateRatio(){ratio=+by('width').value/+by('height').value||1}
 function fit(){
  const {u,v}=frame()
  const percent=shape()==='qr'?.78:.56
  const w=Math.max(.4,span(u,box)*percent),h=Math.max(.4,span(v,box)*percent)
  const art=shape()==='text'?letters:shape()==='svg'?graphic:null
  const aspect=shape()==='image'?picture.ratio():art?art.box.w/art.box.h:shape()==='lasso'&&lasso?lasso.w/lasso.h:shape()==='rect'?1.5:1
  const size=Math.min(w,aspect*h)
  setSize(size,size/aspect);setPosition(0,0);updateRatio()
 }
 function options(local=false){
  const [x,y]=position(),[a,b]=local?[0,0]:baseline()
  if(shape()==='text'&&!letters)throw Error(textError||lx('Schrift wird geladen …'))
  if(shape()==='svg'&&!graphic)throw Error(lx('Eine SVG-Datei mit gefüllten Konturen wählen.'))
  if(shape()==='lasso'&&(!lasso||freehand))throw Error(lx('Mit gedrückter Maustaste eine Kontur zeichnen.'))
  return {shape:shape(),side:by('side').value,exposure:by('exposure').value,x:x+a,y:y+b,
   width:+by('width').value,height:+by('height').value,rotation:+by('rotation').value,
   resolution:+by('resolution').value,value:+by('mark').value,
   loops:shape()==='text'?letters.loops:shape()==='svg'?graphic.loops:shape()==='lasso'?[lasso.points]:undefined,
   ...(shape()==='image'?picture.options():shape()==='qr'?code.options(+by('width').value):{})}
 }
 const scale=()=>stage.clientHeight*view.camera.zoom/((view.scale||1)*2)
 function toScreen(p){
  const s=scale()
  return [tidy(stage.clientWidth*.5+p[0]*s),tidy(stage.clientHeight*.5-p[1]*s)]
 }
 function toWorld(e){
  const rect=svg.getBoundingClientRect(),s=scale()
  return [(e.clientX-rect.left-rect.width*.5)/s,(rect.top+rect.height*.5-e.clientY)/s]
 }
 const path=ring=>'M'+ring.map(p=>toScreen(p).join(',')).join('L')+'Z'
 function draw(){
  if(!placing||!view.n)return
  svg.setAttribute('viewBox','0 0 '+stage.clientWidth+' '+stage.clientHeight)
  if(freehand){
   svg.innerHTML=drag?.points?'<path class="paint-lasso" d="'+path(drag.points)+'"/>':''
   return
  }
  let o,outline
  try{o=options(true);outline=stencilLoops(o)}catch{svg.replaceChildren();return}
  const s=scale(),w=o.width*s,h=o.height*s
  const [x,y]=toScreen([o.x,o.y])
  const poses=[[-1,-1],[1,-1],[1,1],[-1,1]]
  const box='<g transform="translate('+x+' '+y+') rotate('+(-o.rotation)+')">'+
   '<rect class="paint-boundary" data-drag="move" x="'+(-w/2)+'" y="'+(-h/2)+'" width="'+w+'" height="'+h+'"/>'+
   '<path class="paint-guide" d="M0 '+(-h/2)+'v-23"/>'+
   '<circle data-drag="rotate" class="paint-knob" cx="0" cy="'+(-h/2-23)+'" r="6"/>'+
   poses.map(([a,b])=>'<circle data-drag="scale" class="paint-knob" cx="'+a*w/2+'" cy="'+b*h/2+'" r="5"/>').join('')+
   '<path class="paint-cross" d="M-5 0h10 M0 -5v10"/></g>'
  svg.innerHTML='<path class="paint-outline '+(['text','svg'].includes(o.shape)?'letters':'')+'" d="'+outline.map(path).join('')+'"/>'+box
 }
 function mode(){
  view.controls.enabled=!placing
  svg.hidden=!placing
  svg.style.display=placing?'':'none'
  svg.classList.toggle('freehand',freehand)
  orbit.innerHTML=ic(placing?'rotate-3d':'move',16)+(placing?lx('3D prüfen'):lx('Platzieren'))
  orbit.setAttribute('aria-label',placing?lx('3D prüfen'):lx('Platzieren'))
  caption.textContent=!placing?lx('Drehen und zoomen · Zum Verschieben auf „Platzieren“ klicken'):freehand?
   lx('Kontur mit der Maus zeichnen · Loslassen zum Schließen'):lx('Ziehen zum Verschieben · Ecken skalieren · Oberer Punkt dreht')
  draw()
 }
 function setView(reset=false){
  if(placing&&reset&&view.n)view.reset(true)
  mode()
 }
 function update(){code?.reset();draw();queue()}
 async function loadLetters(reset=false){
  const ticket=++generation
  textError='';letters=null
  update()
  try{
   const face=by('font').value==='local'?customFace:await typeface(by('font').value)
   if(ticket!==generation||!fields.isConnected)return
   letters=textArtwork(face,by('lettering').value)
   if(reset)fit()
   else if(locked){setSize(+by('width').value,+by('width').value*letters.box.h/letters.box.w);updateRatio()}
  }catch(error){textError=error.message}
  if(ticket===generation&&fields.isConnected)update()
 }
 function selectShape(){
  local()
  const isText=shape()==='text',isCode=shape()==='qr'
  if(prior){
   by('mark').value=prior.mark;locked=prior.locked
   prior=null
  }
  if(isCode){
   prior={locked,mark:by('mark').value}
   locked=true;code.prepare()
  }
  ratioButton.disabled=isCode
  ratioButton.classList.toggle('active',locked)
  ratioButton.setAttribute('aria-pressed',String(locked))
  $('.paint-code',fields).hidden=!isCode
  $('.paint-vector',fields).hidden=shape()!=='svg'
  $('.paint-picture',fields).hidden=shape()!=='image'
  by('mark').closest('label').hidden=shape()==='image'
  by('shape').closest('label').classList.toggle('paint-full',shape()==='image')
  $('.paint-letter',fields).hidden=!isText
  by('lettering').disabled=!isText
  $('.paint-freehand',fields).hidden=shape()!=='lasso'
  freehand=shape()==='lasso'&&!lasso
  placing=true
  by('rotation').value=by('turn').value=0
  setView(true)
  if(isText)loadLetters(true)
  else{generation++;fit();update()}
 }
 fields.addEventListener('input',e=>{
  const key=e.target.name
  if(key==='shape'){selectShape();return}
  if(key==='lettering'||key==='font'){loadLetters();return}
  if(key==='turn')by('rotation').value=by('turn').value
  if(key==='rotation')by('turn').value=by('rotation').value
  if(key==='width'&&locked&&+by('width').value>0)by('height').value=round(Math.max(.1,+by('width').value/ratio))
  if(key==='height'&&locked&&+by('height').value>0)by('width').value=round(Math.max(.1,+by('height').value*ratio))
  if(key==='side'){
   placing=true;fit();reframe()
  }
  update()
 })
 fields.addEventListener('click',e=>{
  const command=e.target.closest('[data-paint-cmd]')?.dataset.paintCmd
  if(command==='center'){setPosition(0,0);update()}
  if(command==='ratio'){
   locked=!locked;ratioButton.classList.toggle('active',locked)
   ratioButton.setAttribute('aria-pressed',String(locked));updateRatio()
  }
  if(command==='redraw'){
   freehand=true;placing=true;setView(true);update()
  }
 })
 orbit.addEventListener('click',()=>{
  placing=!placing
  if(!placing)view.reset(false)
  setView(placing)
 })
 svg.addEventListener('pointerdown',e=>{
  if(e.button!==0||!view.n||!placing)return
  const p=toWorld(e)
  svg.setPointerCapture(e.pointerId);e.preventDefault()
  if(freehand){drag={id:e.pointerId,points:[p]};draw();return}
  const action=e.target.dataset.drag||'move'
  if(!e.target.dataset.drag)setPosition(...p)
  drag={id:e.pointerId,p,action,position:position(),angle:+by('rotation').value*Math.PI/180,
   w:+by('width').value,h:+by('height').value}
  update()
 })
 svg.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return
  const p=toWorld(e)
  if(drag.points){
   const last=drag.points.at(-1)
   if(Math.hypot(last[0]-p[0],last[1]-p[1])*scale()>1.4&&drag.points.length<5000)drag.points.push(p)
   draw();return
  }
  const [x,y]=drag.position,dx=p[0]-x,dy=p[1]-y
  if(drag.action==='rotate'){
   let angle=Math.atan2(-dx,dy)*180/Math.PI
   if(e.shiftKey)angle=Math.round(angle/15)*15
   by('turn').value=by('rotation').value=tidy(angle)
  }else if(drag.action==='scale'){
   const c=Math.cos(drag.angle),s=Math.sin(drag.angle)
   const w=Math.abs(c*dx+s*dy)*2,h=Math.abs(c*dy-s*dx)*2
   if(locked||e.shiftKey){
    const t=Math.max(w/drag.w,h/drag.h)
    setSize(drag.w*t,drag.h*t)
   }else setSize(w,h)
  }else setPosition(x+p[0]-drag.p[0],y+p[1]-drag.p[1])
  update()
 })
 function finish(e){
  if(!drag||drag.id!==e.pointerId)return
  if(drag.points&&e.type==='pointerup'){
   try{
    const b=planarBounds([drag.points])
    if(b.w>.1&&b.h>.1){
     lasso={...b,points:drag.points}
     setPosition(b.x,b.y);setSize(b.w,b.h);updateRatio()
     by('turn').value=by('rotation').value=0
     freehand=false
    }
   }catch{}
  }
  drag=null;mode();update()
 }
 svg.addEventListener('pointerup',finish)
 svg.addEventListener('pointercancel',finish)
 const resize=new ResizeObserver(draw)
 resize.observe(stage)
 fit();mode()
 return {options:()=>options(),frame,setView,
  show(){if(shape()==='qr')code.ready(+by('width').value)},
  dispose(){picture.dispose();local();code?.reset();resize.disconnect();generation++}}
}
