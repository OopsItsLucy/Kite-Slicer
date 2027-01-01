import {S,h,ic,api,use,call,clone,modal,toast,ask,textPrompt,err,fmt,clamp} from './base.mjs'
import {lx,message} from './language.mjs'
import {newCad,newStep,featureFields,bases,features,planeNames,cadDocument,cadFile,readCadFile} from '../core/cad-design.mjs'
import {cadButton,galleryMarkup,mainMarkup,treeMarkup,properties,outputOptions,names,derived,options} from './cad-view.mjs'
import {CadScene} from './cad-scene.mjs'
import {Sketch} from './cad-sketch.mjs'
import {miniature} from './miniature.mjs'
import {edit,select,appendModels,makeModel,newPlate,copyPlateSupply,center,checkPlate} from './document.mjs'
import {consent,replaceDesign} from './recipes.mjs'
import {stl} from './import.mjs'

const worker=()=>new Worker(new URL('./cad-worker.mjs',import.meta.url),{type:'module'})
const previewCache=new Map()
function gallery(onPick){
 const pick=onPick||((doc)=>editor(doc))
 const d=modal({title:lx('Kite CAD'),subtitle:lx('Beginne mit einer Skizze oder passe eine Vorlage an. Alle Maße in Millimetern.'),icon:'drafting-compass',
  cls:'cad-gallery',width:980,body:galleryMarkup(),foot:cadButton('open','Entwurf öffnen','folder-open','outline')+'<span class="grow"></span>'+cadButton('cancel','Zurück'),
  onClose:()=>render?.terminate()})
 let render=null
 const tiles=[...d.querySelectorAll('[data-template]')]
 let q=0
 function next(){
  if(!d.open)return
  const tile=tiles[++q]
  if(!tile){render?.terminate();render=null;return}
  const key=tile.dataset.template
  if(previewCache.has(key))return show(tile,previewCache.get(key))
  if(!render){
   render=worker()
   render.onmessage=({data})=>{
    if(!d.open)return
    const node=tiles[data.seq],name=node.dataset.template
    if(!data.result)return next()
    const items=data.result.items
    try{
     const objects=items.map((item,k)=>{
      const p=item.points
      if(k){
       const gap=name==='pair'?45:items[0].b.maxX-item.b.minX+5
       for(let i=0;i<p.length;i+=3)p[i]+=gap
      }
      return {points:p,color:k?'#f0b467':'#62d2bd'}
     })
     const png=miniature(objects,{width:380,height:186,margin:1.22,layer:0,shadow:false,direction:[.68,-1.7,name==='pair'||name==='gear'?1.9:1.18]})
     previewCache.set(name,png);show(node,png)
    }catch{next()}
   }
  }
  render.postMessage({seq:q,doc:newCad(key)})
 }
 function show(tile,url){
  const img=new Image()
  img.alt='';img.src=url
  tile.querySelector('.cad-tile-art').replaceChildren(img)
  next()
 }
 d.addEventListener('click',async e=>{
  const tile=e.target.closest('[data-template]')
  try{
   if(tile){d.close();pick(newCad(tile.dataset.template))}
   const cmd=e.target.closest('[data-cad]')?.dataset.cad
   if(cmd==='cancel')d.close()
   if(cmd==='open'){
    const selected=await api.chooseFiles('cad')
    const result=selected?.files||selected
    if(result?.length){
     const doc=decode(result[0]);d.close();pick(doc)
    }
   }
  }catch(error){toast(err(error),'error')}
 })
 next()
 return d
}
function decode(file){
 if(!file?.data||file.data.length>2e6)throw Error(lx('CAD-Datei zu groß.'))
 return readCadFile(new TextDecoder().decode(file.data))
}
function newItem(doc,item){
 const model=makeModel(item.points,lx(item.name),{smooth:false})
 model.recipe={v:1,name:'cad',part:item.part,doc:cadDocument(doc)}
 return model
}
function putDesign(doc,items,choice,revision){
 const list=revision?[items[revision.base.recipe.part]]:choice.startsWith('only')?[items[Number(choice.slice(4))]]:items
 const models=list.map(item=>newItem(doc,item))
 edit(lx(revision?'CAD bearbeiten':'CAD auf Platte legen'),()=>{
  if(revision){replaceDesign(revision,models);return}
  if(choice==='new'){
   const page=copyPlateSupply(newPlate(models[0].name))
   S.plates.push(page);S.current=S.plates.length-1
  }
  if(choice==='separate'){
   const first=S.plate
   if(S.models.length&&!S.showcase){
    S.plates.push(copyPlateSupply(newPlate(models[0].name),first))
    S.current=S.plates.length-1
   }
   appendModels([models[0]])
   const page=copyPlateSupply(newPlate(models[1].name),first)
   center([models[1]])
   page.models=[models[1]]
   S.plates.push(page)
   select([models[0]],false)
  }else appendModels(models)
  S.tool='select';S.showcase=false
  const warning=checkPlate().find(issue=>issue.level==='block')
  if(warning)toast(warning.text,'warn')
 },'model')
}
function editor(input,revision=null){
 let doc=cadDocument(input),part=revision?.base.recipe.part??0,index=-1,plane='top',mode=doc.kind==='blank'?'sketch':'solid'
 let overview=!revision&&!!bases[doc.kind].parts,output='',seq=0,current=null,busy=false,buildTimer,timeout,instance
 let lastSaved=JSON.stringify(doc),pending=false,fitNext=true,animation=0,lastKey='',lastTime=0
 const history=[],future=[]
 const d=modal({cls:'cad-dialog',title:'Kite CAD',body:mainMarkup(),width:1680,closable:false,
  submit:()=>false,onClose:()=>{
   clearTimeout(buildTimer);clearTimeout(timeout);instance?.terminate();stop()
   scene.dispose();sketch.dispose()
  }})
 d.querySelector('form').noValidate=true
 const get=q=>d.querySelector(q),all=q=>[...d.querySelectorAll(q)],btn=cmd=>get('[data-cad="'+cmd+'"]')
 const scene=new CadScene(get('.cad-solid'))
 const sketch=new Sketch(get('.cad-sketch'),{
  select:i=>selectStep(i,false),add:(kind,values,points)=>addStep(kind,values,points,true),
  preview:(i,s)=>{
   const preview=clone(doc);preview.steps[i]=s;sketch.doc=preview
  },
  commit:(i,s)=>change(()=>{doc.steps[i]=s},true),
  drawing:n=>{
   get('.cad-draw-actions').hidden=n===0
   btn('finish').disabled=n<3
  }
 })
 const plateId=S.plate.id
 const isPair=()=>doc.kind==='pair'&&overview
 const caption=()=>lx(bases[doc.kind].label)
 const active=()=>doc.steps[index]
 const snapshot=()=>({doc:clone(doc),index,part,plane,overview})
 function changed(){return lastSaved!==JSON.stringify(doc)}
 function announce(text='',error=false){
  const node=get('.cad-warning')
  node.hidden=!text;node.textContent=text
  node.classList.toggle('is-error',error)
 }
 function usable(){
  return !pending&&!busy&&current?.items.length&&current.items.every(a=>a.points)
 }
 function buttons(){
  btn('undo').disabled=!history.length
  btn('redo').disabled=!future.length
  btn('apply').disabled=!usable()
  btn('stl').disabled=!usable()
  btn('save').disabled=pending||busy
  btn('apply').textContent=lx(revision?'Änderungen übernehmen':'Auf Druckplatte')
  btn('apply').insertAdjacentHTML('afterbegin',ic(revision?'check':'layers-3',16))
  get('.cad-file-title').textContent=caption()+(changed()?' •':'')
  get('.cad-spinner').hidden=!pending
  get('.cad-playback').hidden=mode!=='solid'||!isPair()||!usable()
 }
 function fieldVisibility(){
  const s=active(),v=s?.values||doc.values
  const defs=s?featureFields(s.kind):bases[doc.kind].fields
  for(const node of all('.cad-input')){
   const f=defs[node.dataset.key]
   node.hidden=!!f.when&&!f.when(v)
  }
  get('.cad-derived').innerHTML=derived(doc)
 }
 function sidebar(keepScroll=false){
  const pos=keepScroll?get('.cad-values')?.scrollTop||0:0
  get('.cad-props').innerHTML=properties(doc,index,part,revision)
  get('.cad-values').scrollTop=pos
  const treeScroll=get('.cad-tree-body')?.scrollTop||0
  get('.cad-tree').innerHTML=treeMarkup(doc,index,part,overview,revision)
  get('.cad-tree-body').scrollTop=treeScroll
  const indices=doc.steps.map((s,i)=>s.part===part?i:-1).filter(i=>i>=0)
  for(const cmd of ['remove','clone','earlier','later','rename'])btn(cmd).disabled=index<0||(cmd==='earlier'&&index===indices[0])||(cmd==='later'&&index===indices.at(-1))
  get('#cad-plane').innerHTML=options(planeNames,plane)
  get('#cad-output').innerHTML=outputOptions(doc,revision,output)
  get('#cad-output').hidden=!!revision
  buttons()
 }
 function help(){
  const t=sketch.tool
  const hint=mode==='solid'?'Ziehen zum Drehen, Mausrad zum Zoomen. Doppelklick passt die Ansicht ein.':
   t==='move'?'Kontur oder Punkte ziehen. Doppelklick auf eine Kante fügt einen Punkt ein. Alt deaktiviert das Raster.':
   t==='pan'?'Zeichenfläche ziehen. Mit dem Mausrad zoomen.':
   t==='measure'?'Zwei Punkte für den Abstand wählen. Alt für freie Positionierung.':
   t==='turn'?'Querschnitt rechts von X = 0 zeichnen. Doppelklick schließt das Drehprofil.':
   t==='sketch'?'Punkte setzen. Auf den ersten Punkt oder doppelt klicken, um die Kontur zu schließen.':
   ['slot','rect'].includes(t)?'Zwischen zwei Ecken ziehen. Ein Klick setzt die voreingestellte Größe.':
   'Mittelpunkt anklicken oder den Radius aufziehen. Maße rechts einstellen.'
  get('.cad-guidance').textContent=lx(hint)
  for(const button of all('[data-cad="tool"]'))button.classList.toggle('selected',mode==='sketch'&&button.dataset.value===t)
 }
 function showMode(key){
  mode=key;stop()
  for(const el of all('[data-cad="mode"]'))el.classList.toggle('active',el.dataset.value===key)
  get('.cad-solid').hidden=get('.cad-solid-options').hidden=mode!=='solid'
  get('.cad-sketch').hidden=get('.cad-sketch-options').hidden=mode!=='sketch'
  get('.cad-draw-actions').hidden=mode!=='sketch'||!sketch.line.length
  if(mode==='solid'){
   scene.view.resize()
   if(current)scene.set(doc,current.items,part,overview,true)
  }else{
   sketch.resize()
   refreshSketch(true)
  }
  buttons();help()
 }
 function refreshSketch(fit=false){
  sketch.set({doc,part,index,plane,item:current?.items[part]},fit)
 }
 function resultReady(result){
  current=result
  const selected=result.items[part],b=selected.b
  const size=b?[b.w,b.d,b.h].map(v=>fmt(v,2)).join(' × ')+' mm':''
  get('.cad-size').innerHTML=b?'<strong>'+h(size)+'</strong><span>'+h(fmt(selected.volume/1000,2))+' cm³</span>':''
  if(mode==='solid')scene.set(doc,result.items,part,overview,fitNext)
  refreshSketch(fitNext);fitNext=false
  announce(result.notes.map(message).join(' · '))
 }
 function build(delay=0){
  stop();pending=true;seq++
  clearTimeout(buildTimer);clearTimeout(timeout)
  buttons()
  if(mode==='sketch')refreshSketch()
  const key=seq
  const fail=text=>{
   if(key!==seq||!d.open)return
   clearTimeout(timeout);pending=false;current=null;buttons()
   announce(message(text),true)
   get('.cad-size').textContent=lx('Entwurf prüfen')
   get('.cad-solid').classList.add('cad-stale')
  }
  buildTimer=setTimeout(()=>{
   if(key!==seq||!d.open)return
   try{
    if(instance?.working){instance.terminate();instance=null}
    if(!instance)instance=worker()
    instance.working=true
    instance.onmessage=({data})=>{
     if(key!==data.seq||key!==seq||!d.open)return
     clearTimeout(timeout);instance.working=false;pending=false
     if(data.error)return fail(data.error)
     try{resultReady(data.result);get('.cad-solid').classList.remove('cad-stale');buttons()}
     catch(error){fail(err(error))}
    }
    instance.onerror=()=>{instance?.terminate();instance=null;fail(lx('Konstruktion konnte nicht berechnet werden.'))}
    timeout=setTimeout(()=>{instance?.terminate();instance=null;fail(lx('Berechnung dauert zu lange. Bitte den Entwurf vereinfachen.'))},20000)
    instance.postMessage({seq:key,doc:cadDocument(doc),plane:mode==='sketch'?plane:false})
   }catch(error){fail(err(error))}
  },delay)
 }

 function change(fn,refresh=true,key=''){
  const now=Date.now(),before=snapshot()
  try{fn()}catch(e){announce(err(e),true);return}
  if(!key||key!==lastKey||now-lastTime>850){
   history.push(before)
   if(history.length>80)history.shift()
  }
  future.length=0;lastTime=now;lastKey=key
  if(refresh)sidebar(true)
  else fieldVisibility()
  build(key?150:0)
 }
 function undo(forward){
  const from=forward?future:history,to=forward?history:future
  if(!from.length)return
  to.push(snapshot())
  ;({doc,index,part,plane,overview}=from.pop())
  lastKey='';sketch.select('move');sketch.vertex=null;get('.cad-draw-actions').hidden=true
  sidebar();help();fitNext=true;build()
 }
 function selectStep(i,refresh=true){
  index=i;lastKey=''
  if(active()){
   part=active().part
   if(plane!==active().values.plane){
    plane=active().values.plane
    fitNext=true;build()
   }
  }
  sidebar()
  if(refresh){sketch.select('move');sketch.vertex=null;refreshSketch();help()}
 }
 function addStep(kind,values={},points,fromSketch=false){
  if(doc.steps.length>=100){announce(lx('Kite-CAD-Entwurf prüfen. Maximal 100 Schritte.'),true);return}
  const hadBase=doc.kind!=='blank'||doc.steps.some(s=>s.part===part&&!s.hidden)
  const def={plane,...values}
  if(!hadBase&&kind!=='hole')def.op='add'
  const box=current?.items[part]?.b
  if(box&&!['top','bottom'].includes(plane)&&def.y==null)def.y=Number(box.z.toFixed(3))
  if(kind==='ball')def.offset=hadBase?-8:0
  if(kind==='text'&&!hadBase)def.height=2
  if(kind==='hole'&&!hadBase){announce(lx('Zuerst einen Körper aufbauen.'),true);return}
  let s
  try{s=newStep(kind,part,def,points)}catch(error){announce(err(error),true);return}
  sketch.select('move');sketch.vertex=null;get('.cad-draw-actions').hidden=true
  fitNext=!hadBase||!fromSketch
  change(()=>{doc.steps.push(s);index=doc.steps.length-1})
  get('.cad-values').scrollTop=0;get('.cad-tree-body').scrollTop=get('.cad-tree-body').scrollHeight
  help()
 }
 function tool(name){
  if(['text','cone','ball'].includes(name)){addStep(name);return}
  if(mode==='solid'){showMode('sketch');build()}
  sketch.select(name);help()
  get('.cad-draw-actions').hidden=true
 }
 function stop(){
  cancelAnimationFrame(animation);animation=0
  btn('play').innerHTML=ic('play',16)
 }
 function play(){
  if(animation||!isPair()||!usable()){stop();return}
  const start=performance.now(),from=scene.turn
  const tick=now=>{
   if(!d.open||mode!=='solid'||!isPair())return stop()
   const t=(now-start)/3000+from
   scene.spin(t);get('#cad-roll').value=String(t%1)
   animation=requestAnimationFrame(tick)
  }
  btn('play').innerHTML=ic('pause',16)
  animation=requestAnimationFrame(tick)
 }
 function moveStep(dir){
  if(index<0)return
  let other=index+dir
  while(doc.steps[other]&&doc.steps[other].part!==part)other+=dir
  if(!doc.steps[other])return
  change(()=>{[doc.steps[index],doc.steps[other]]=[doc.steps[other],doc.steps[index]];index=other})
 }
 async function discard(){
  if(changed()||sketch.line.length)return ask(lx('Entwurf schließen?'),lx('Änderungen wurden noch nicht gespeichert oder auf die Druckplatte übernommen.'),lx('Verwerfen'),true)
  return true
 }
 async function command(cmd,value){
  if(busy)return
  switch(cmd){
   case 'close':if(await discard())d.close();break
   case 'templates':{
    if(!await discard())break
    gallery(next=>{d.close();editor(next)})
    break
   }
   case 'save':{
    const data=cadFile(doc)
    const result=await api.saveFile({name:caption(),format:'kitecad',data})
    if(result){lastSaved=JSON.stringify(doc);buttons();toast(lx('CAD-Entwurf gespeichert.'))}
    break
   }
   case 'stl':{
    if(!usable())break
    const model=newItem(doc,current.items[part])
    if(await api.saveFile({name:model.name,format:'stl',data:stl([model])}))toast(lx('STL gespeichert.'))
    break
   }
   case 'apply':{
    if(!usable())break
    busy=true;buttons()
    try{
     if(revision&&!await consent(revision))break
     if(S.plates.length>=200&&['new','separate'].includes(get('#cad-output').value)||S.plates.length===199&&S.models.length&&get('#cad-output').value==='separate')throw Error(lx('Maximal 200 Druckplatten pro Projekt.'))
     if(S.plate.id!==plateId||S.working)throw Error(lx('Auswahl wurde geändert. Werkzeug erneut aufrufen.'))
     putDesign(doc,current.items,get('#cad-output').value,revision)
     d.close('ok');await call('navigate','prepare');call('camera','home')
    }finally{busy=false;if(d.open)buttons()}
    break
   }
   case 'select':selectStep(+value);break
   case 'part':
    if(revision&&+value!==part)return
    part=+value;sketch.select('move');selectStep(-1);fitNext=true;build();break
   case 'tool':tool(value);break
   case 'mode':showMode(value);build();break
   case 'undo':undo(false);break
   case 'redo':undo(true);break
   case 'earlier':moveStep(-1);break
   case 'later':moveStep(1);break
   case 'hide':change(()=>{const s=doc.steps[+value];s.hidden=!s.hidden});break
   case 'remove':if(index>=0)change(()=>{doc.steps.splice(index,1);index=-1});break
   case 'deletePoint':if(active()?.points?.length>3)change(()=>active().points.splice(+value,1));break
   case 'clone':if(active()&&doc.steps.length<100)change(()=>{
    const next=clone(active())
    next.values.x+=5
    doc.steps.splice(index+1,0,next);index++
   });break
   case 'rename':{
    if(!active())break
    const text=await textPrompt(lx('Schritt umbenennen'),lx('Name'),active().label||lx(features[active().kind].label))
    if(text)change(()=>{active().label=text.slice(0,60)})
    break
   }
   case 'fit':if(mode==='sketch')sketch.fit();else scene.orient(get('#cad-camera').value);break
   case 'finish':sketch.finish();break
   case 'back':sketch.back();break
   case 'play':play();break
   case 'fastener':{
    const sizes={2:[2.2,4.2,2.1],2.5:[2.7,4.8,2.6],3:[3.4,6.4,3.2],4:[4.5,8,4.2],5:[5.5,9.5,5.2],6:[6.6,10.8,6.2],8:[9,13.8,8.2]}
    const [diameter,head,seat]=sizes[value]
    change(()=>Object.assign(active().values,{diameter,head,seat}))
    break
   }
  }
 }
 d.addEventListener('click',e=>{
  const button=e.target.closest('[data-cad]')
  if(button&&!button.disabled)command(button.dataset.cad,button.dataset.value).catch(error=>announce(err(error),true))
 })
 d.addEventListener('input',e=>{
  const el=e.target,key=el.dataset.dim
  if(el.id==='cad-roll'){stop();scene.spin(+el.value);return}
  if(el.dataset.pt){
   const [i,j]=el.dataset.pt.split(',').map(Number)
   change(()=>{active().points[i][j]=el.valueAsNumber},false,'pt'+el.dataset.pt);return
  }
  if(!key)return
  const s=active(),v=s?.values||doc.values
  const value=el.type==='checkbox'?el.checked:el.type==='number'?el.valueAsNumber:el.value
  const redraw=key==='plane'||key==='op'
  change(()=>{
   v[key]=value
   if(key==='plane'){plane=value;fitNext=true}
  },redraw,index+'-'+key)
 })
 d.addEventListener('change',e=>{
  const el=e.target
  if(el.id==='cad-output')output=el.value
  if(el.id==='cad-plane'){
   plane=el.value;fitNext=true
   if(active())change(()=>{active().values.plane=plane})
   else build()
  }
  if(el.id==='cad-overview'){overview=el.checked;fitNext=true;build()}
  if(el.id==='cad-camera')scene.orient(el.value)
  if(el.id==='cad-snap'){sketch.snap=+el.value;sketch.draw()}
 })
 d.addEventListener('keydown',e=>{
  if(e.target.matches('input:not([type=checkbox]),select')&&e.key!=='Escape'&&!((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s')){
   if(e.key==='Enter'){e.preventDefault();e.target.blur()}
   return
  }
  const key=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey
  if(ctrl&&key==='s')command('save').catch(error=>announce(err(error),true))
  else if(ctrl&&(key==='z'||key==='y'))undo(key==='y'||e.shiftKey)
  else if(key==='escape'){
   if(sketch.line.length||sketch.tool!=='move')tool('move')
   else command('close')
  }else if(key==='enter'&&sketch.line.length)sketch.finish()
  else if((key==='delete'||key==='backspace')&&(sketch.line.length||index>=0)){
   if(mode!=='sketch'||!sketch.back())command('remove')
  }else if(key==='f')command('fit')
  else if(key==='r')tool('rect')
  else if(key==='c')tool('circle')
  else if(key==='m')tool('measure')
  else return
  e.preventDefault();e.stopPropagation()
 })
 sidebar();showMode(mode);build()
 if(doc.kind==='blank'&&!doc.steps.length)tool('rect')
 return d
}
export function registerCad(){
 use({cad:key=>key&&Object.hasOwn(bases,key)?editor(newCad(key)):gallery(),
  reviseCad:r=>editor(r.base.recipe.doc,r),openCad:f=>editor(decode(f))})
}
