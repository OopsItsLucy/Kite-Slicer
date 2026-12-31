import {S,api,$,$$,uid,h,ic,ib,btn,act,opt,field,hint,tag,numberInput,toggle,modal,confirmFoot,menu,menuItem,ask,clamp,fmt,time,date,use,emit,on,call,toast,saveSoon,err,empty} from './base.mjs'
import {makeMovie} from './encode.mjs'
const mb=b=>fmt(b/1048576,1)+' MB'
const frames=n=>fmt(n,0)+(n===1?' Bild':' Bilder')
const reason=r=>({manual:'Beendet',finished:'Druck beendet',switched:'Auftrag gewechselt',limit:'Limit erreicht',offline:'Verbindung verloren',closed:'App geschlossen',error:'Fehler',interrupted:'Unterbrochen'}[r.reason]||(r.ended?'Beendet':'Aufnahme läuft'))
const url=data=>URL.createObjectURL(new Blob([data],{type:'image/jpeg'}))
const free=src=>{if(src?.startsWith('blob:'))URL.revokeObjectURL(src)}
const info=r=>date(r.started,true)+' · '+r.name
const duration=r=>Math.max(0,((r.ended||r.last)-r.started)/1000)
async function remove(r){
 if(!r?.ended||!await ask('Aufnahme löschen?','Alle '+frames(r.count)+' von „'+r.title+'“ werden dauerhaft aus dem Album gelöscht. Exportierte Dateien bleiben erhalten.','Aufnahme löschen',true))return false
 await api.reelDelete(r.id)
 toast('Aufnahme entfernt.')
 return true
}
async function reels(){
 const active=$('dialog.reel-book[open]')
 if(active){await active.refresh();return}
 let urls=[],scan,token=0
 const d=modal({title:'Kameraaufnahmen',icon:'film',subtitle:'Zeitraffer auf diesem Computer',width:884,cls:'reel-book',body:'<div class="film-overview"></div><div class="film-shelf"></div>',foot:'<span class="grow small muted">Aufnahmen werden separat von Projekten und Sicherungen aufbewahrt.</span>'+btn('dismiss','Fertig','','primary'),onClose:()=>release()})
 function release(){
  token++;scan?.disconnect()
  urls.forEach(free);urls=[]
 }
 d.refresh=async()=>{
  release()
  const t=token
  const {reels,used,limits}=await api.reelList()
  if(!d.open||t!==token)return
  const percent=clamp(used/limits.total*100,0,100)
  $('.film-overview',d).innerHTML='<div class="line"><b>'+fmt(reels.length,0)+(reels.length===1?' Aufnahme':' Aufnahmen')+'</b><small>'+mb(used)+' von '+mb(limits.total)+'</small></div><div class="meter"><i style="width:'+percent+'%"></i></div>'
  const row=r=>'<article><button type="button" class="film-cover" data-open="'+h(r.id)+'"><img alt="" data-cover="'+h(r.id)+'" data-index="'+(r.count-1)+'"><span>'+ic('play',18)+'</span><b>'+frames(r.count)+'</b></button><div class="line"><div class="grow"><button type="button" data-open="'+h(r.id)+'" class="clip" data-tip="'+h(r.title)+'">'+h(r.title)+'</button><small class="clip">'+h(info(r))+'</small></div>'+(r.ended?'<button type="button" class="ib tiny red" data-delete="'+h(r.id)+'" data-tip="Aufnahme löschen" aria-label="Aufnahme löschen">'+ic('trash-2',15)+'</button>':'')+'</div><div class="line"><small>'+mb(r.bytes)+'</small>'+tag(reason(r),!r.ended?'warn':'')+'</div></article>'
  const list=$('.film-shelf',d)
  list.innerHTML=reels.length?reels.map(row).join(''):empty('film','Noch keine Aufnahme','Öffne „Drucker“ und starte unter dem Kamerabild einen Zeitraffer. Bilder werden erst nach deiner Bestätigung gespeichert.')
  scan=new IntersectionObserver(entries=>{
   for(const e of entries){
    if(!e.isIntersecting)continue
    const el=e.target
    scan?.unobserve(el)
    api.reelFrame({id:el.dataset.cover,index:+el.dataset.index}).then(frame=>{
     if(token!==t||!el.isConnected)return
     const src=url(frame.data);urls.push(src);el.src=src
    }).catch(()=>{el.alt='Bild nicht verfügbar'})
   }
  },{root:$('.dialog-body',d),rootMargin:'160px'})
  $$('[data-cover]',d).forEach(item=>scan.observe(item))
  list.onclick=async e=>{
   try{
    const open=e.target.closest('[data-open]'),del=e.target.closest('[data-delete]')
    if(open)return await albumReview(open.dataset.open)
    if(del&&await remove(reels.find(x=>x.id===del.dataset.delete)))await d.refresh()
   }catch(error){toast(err(error),'error')}
  }
 }
 await d.refresh()
}
async function albumReview(id){
 const r=(await api.reelList()).reels.find(x=>x.id===id)
 if(!r)throw Error('Aufnahme nicht mehr vorhanden.')
 if(!r.ended)return call('recordStatus')
 let from=0,to=r.count-1,index=0,fps=12,playing=false,seek=0,timer,src,exporting=false,cancel=false,released=false
 const rangeButton=(key,icon,desc)=>'<button type="button" class="ib tiny" data-op="'+key+'" data-tip="'+desc+'" aria-label="'+desc+'">'+ic(icon,17)+'</button>'
 const trim=(start,label,n)=>field(label,numberInput(start,n,1,r.count,1,'','required'))
 const body='<div class="reel-stage"><div class="film-screen"><img alt="Ausgewähltes Bild"><span class="film-location"></span></div><aside class="film-crop">'+
  '<div class="line"><h3>Ausschnitt</h3>'+rangeButton('reset','rotate-ccw','Gesamte Aufnahme wählen')+'</div>'+
  '<div class="grid2">'+trim('start','Erstes Bild',1)+trim('end','Letztes Bild',r.count)+'</div><div class="grid2"><button type="button" data-op="from" class="btn small ghost">'+ic('step-back',14)+'Ab hier</button><button type="button" data-op="to" class="btn small ghost">Bis hier'+ic('step-forward',14)+'</button></div>'+
  field('Bilder pro Sekunde','<select name="fps">'+[4,6,8,10,12,15,20,24,25,30].map(n=>opt(n,n,12)).join('')+'</select>')+
  '<div class="film-length"></div><div class="film-meta"><small>'+r.width+' × '+r.height+' px</small><small>'+h(reason(r))+' · '+(duration(r)?time(duration(r)):'kurz')+'</small><small>'+frames(r.count)+' · '+mb(r.bytes)+'</small></div></aside></div>'+
  '<div class="film-strip"><div class="row gap4">'+rangeButton('prev','step-back','Ein Bild zurück')+rangeButton('play','play','Wiedergabe starten oder pausieren')+rangeButton('next','step-forward','Ein Bild weiter')+'</div><div class="film-track"><div class="film-selection"></div><input type="range" min="0" max="'+Math.max(1,r.count-1)+'" step="1" value="0" aria-label="Bildnummer" '+(r.count===1?'disabled':'')+'></div><span class="film-current"></span></div>'+
  '<div class="film-saving" hidden><div class="line"><b></b><button type="button" class="btn small" data-op="cancel">Abbrechen</button></div><div class="meter"><i></i></div></div>'
 const action=(key,label,icon,cls='')=>'<button type="button" class="btn '+cls+'" data-op="'+key+'">'+ic(icon,16)+label+'</button>'
 const foot=action('delete','Löschen','trash-2','ghost red')+'<span class="grow"></span>'+action('jpg','Einzelbild','image-down')+action('zip','Bildfolge · ZIP','folder-open')+action('webm','Video · WebM','film','primary')
 const d=modal({title:r.title,subtitle:info(r),icon:'film',width:958,cls:'reel-view',body,foot,onClose:()=>{
  released=cancel=true;clearTimeout(timer);free(src)
  $('dialog.reel-book[open]')?.refresh?.().catch(e=>toast(err(e),'error'))
 }})
 const find=key=>$(key,d)
 const picture=find('.film-screen img'),scrub=find('.film-track input'),first=find('[name=start]'),last=find('[name=end]'),run=find('[data-op=play]')
 const load=index=>api.reelFrame({id:r.id,index})
 function update(){
  scrub.value=index
  first.value=from+1;last.value=to+1
  const n=to-from+1
  find('.film-current').textContent=fmt(index+1,0)+' / '+fmt(r.count,0)
  find('.film-length').innerHTML='<b>'+fmt(n/fps,2)+' s</b><small>'+frames(n)+' im Film</small>'
  const selector=find('.film-selection')
  selector.style.left=(100*from/r.count)+'%';selector.style.width=(100*n/r.count)+'%'
  run.disabled=from===to
 }
 function pause(){
  clearTimeout(timer);playing=false
  run.innerHTML=ic('play',17)
 }
 async function show(n){
  const turn=++seek,start=performance.now()
  index=clamp(n,0,r.count-1)
  update()
  try{
   const frame=await load(index)
   if(turn!==seek||released)return
   const before=src
   src=url(frame.data);picture.src=src;free(before)
   const seconds=(frame.at-r.started)/1000
   find('.film-location').textContent=(seconds>0?'+'+time(seconds,true):'Beginn')+(frame.layer?' · Schicht '+fmt(frame.layer,0):'')+(frame.percent!=null?' · '+fmt(frame.percent,1)+' %':'')
   if(playing){
    if(index>=to)pause()
    else timer=setTimeout(()=>show(index+1),Math.max(0,1000/fps-(performance.now()-start)))
   }
  }catch(e){if(turn===seek&&!released){pause();toast(err(e),'error')}}
 }
 function move(step){pause();show(index+step)}
 function play(){
  if(playing)return pause()
  if(to<=from)return
  playing=true;run.innerHTML=ic('pause',17)
  show(index<from||index>=to?from:index)
 }
 function trimAt(start,v){
  pause()
  if(start){from=clamp(v,0,r.count-1);to=Math.max(from,to)}
  else{to=clamp(v,0,r.count-1);from=Math.min(from,to)}
  show(start?from:to)
 }
 scrub.oninput=()=>{pause();show(+scrub.value)}
 first.onchange=()=>trimAt(true,Math.round(+first.value)-1)
 last.onchange=()=>trimAt(false,Math.round(+last.value)-1)
 find('[name=fps]').onchange=e=>{pause();fps=+e.target.value;update()}
 d.onkeydown=e=>{
  if(exporting||e.target.matches('input,select,button'))return
  if(e.code==='Space'){e.preventDefault();play()}
  else if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();move(e.key==='ArrowRight'?1:-1)}
 }
 const saveProgress=(label,count,total)=>{
  find('.film-saving b').textContent=label+(count?' · '+count+' / '+total:'')
  find('.film-saving .meter i').style.width=(count?100*count/total:100)+'%'
 }
 const lock=(on,type)=>{
  exporting=on
  for(const el of $$('button,input,select',d))if(el.dataset.op!=='cancel')el.disabled=on
  find('[data-op=cancel]').hidden=type!=='webm'
  find('.film-saving').hidden=!on
  if(!on){scrub.disabled=r.count===1;update()}
 }
 async function save(type){
  pause();cancel=false;lock(true,type)
  const name=r.title+' · '+(from+1)+'-'+(to+1)
  try{
   let result
   if(type==='webm'){
    saveProgress('Video wird berechnet',0,to-from+1)
    const data=await makeMovie({...r,from,to,fps},load,(i,n)=>saveProgress('Video wird berechnet',i,n),()=>cancel)
    if(cancel)return
    find('[data-op=cancel]').hidden=true
    result=await api.saveFile({name,format:'webm',data})
   }else if(type==='zip'){
    saveProgress('Bildfolge wird gespeichert')
    result=await api.reelZip({id:r.id,name,from,to})
   }else{
    saveProgress('Bild wird gespeichert')
    const {data}=await load(index)
    result=await api.saveFile({format:'jpg',name:r.title+' · Bild '+(index+1),data})
   }
   if(result)toast(type==='webm'?'Zeitraffer gespeichert.':type==='zip'?'Bildfolge gespeichert.':'Bild gespeichert.')
  }finally{lock(false)}
 }
 d.addEventListener('cancel',e=>{if(exporting){e.preventDefault();cancel=true}})
 d.addEventListener('click',async e=>{
  const op=e.target.closest('[data-op]')?.dataset.op
  if(!op)return
  if(op==='cancel'){cancel=true;return}
  if(exporting)return
  try{
   switch(op){
    case 'play':play();break
    case 'prev':move(-1);break
    case 'next':move(1);break
    case 'from':trimAt(true,index);break
    case 'to':trimAt(false,index);break
    case 'reset':pause();from=0;to=r.count-1;update();break
    case 'delete':pause();if(await remove(r))d.close();break
    case 'webm':case 'zip':case 'jpg':await save(op);break
   }
  }catch(e){if(e.name!=='AbortError')toast(err(e),'error')}
 })
 await show(0)
}
export function registerAlbum(){use({reels,albumReview})}
