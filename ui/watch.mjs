import {lx,isEnglish,numberLocale} from './language.mjs'
// One connection per visible or explicitly recorded camera. A session pin
// persists across views, never across application launches. The stream and
// camera credentials stay behind the main process' device boundary.
import {S,api,$,$$,uid,h,ic,ib,btn,act,opt,field,hint,tag,numberInput,toggle,modal,confirmFoot,menu,menuItem,ask,clamp,fmt,time,date,use,emit,on,call,toast,saveSoon,err} from './base.mjs'
import {etaText} from './eta.mjs'
import {registerAlbum} from './album.mjs'
const stopped=new Set(),feeds=new Map()
const device=id=>S.devices.find(x=>x.id===id)
const selected=()=>S.view==='devices'?S.currentDevice:null
let pinned='',outside='',panel,parking,record=null,tickTimer,mirrorTimer,mirroring=false
const labelOf=d=>d?.type==='storage'?lx('Separate Kamera'):d?.status?.active?lx('Druck läuft'):d?.status?.online?lx('Verbunden'):lx('Offline')
const running=d=>d&&d.id===record?.device
const cameraReady=d=>d?.type==='storage'||d?.status?.online
const available=d=>d&&cameraReady(d)&&d.enabled&&d.cameraPath&&!stopped.has(d.id)
const roundSize=x=>Math.max(2,Math.floor(x/2)*2)
const metric=s=>({layer:s.layer||null,percent:s.percent??null})
const outputSize=(img,size=1280)=>{
 const ratio=Math.min(1,size/img.naturalWidth,size/img.naturalHeight,Math.sqrt((1920*1080)/(img.naturalWidth*img.naturalHeight)))
 return {width:roundSize(img.naturalWidth*ratio),height:roundSize(img.naturalHeight*ratio)}
}
function cameraPixels(d,type='image/jpeg',fixed){
 const img=feeds.get(d?.id)?.img
 if(!available(d)||!img?.naturalWidth||!img?.naturalHeight||img.hidden)throw Error(lx('Es liegt noch kein Kamerabild vor.'))
 const c=document.createElement('canvas'),png=type==='image/png'
 const size=fixed||outputSize(img)
 c.width=png?img.naturalWidth:size.width;c.height=png?img.naturalHeight:size.height
 if(c.width*c.height>24*1024*1024)throw Error(lx('Kamerabild ist zu groß.'))
 const cx=c.getContext('2d',{alpha:false})
 cx.imageSmoothingEnabled=true;cx.imageSmoothingQuality='high'
 if(flipped(d)){cx.translate(c.width,c.height);cx.rotate(Math.PI)}
 const scale=Math.min(c.width/img.naturalWidth,c.height/img.naturalHeight)
 const w=img.naturalWidth*scale,ht=img.naturalHeight*scale
 cx.drawImage(img,(c.width-w)/2,(c.height-ht)/2,w,ht)
 return c
}
async function capture(d,type='image/jpeg',fixed){
 const c=cameraPixels(d,type,fixed)
 const blob=await new Promise(r=>c.toBlob(r,type,.87))
 if(!blob)throw Error(lx('Kein Bild gespeichert.'))
 return new Uint8Array(await blob.arrayBuffer())
}
async function cameraShot(id){
 const data=await capture(device(id)||selected(),'image/png')
 if(await api.saveFile({name:'Kamera-'+Date.now(),data,format:'png'}))toast(lx('Kamerabild gespeichert.'))
}
const flipped=d=>S.config.cameraTurn?.[d.id]===180
let expanded=null
function zoomState(frame,on){
 const b=$('.cam-zoom',frame)
 if(!b)return
 const label=on?lx('Vollbild verlassen · Esc'):lx('Vollbild')
 b.setAttribute('aria-label',label)
 b.dataset.tip=label
 b.setAttribute('aria-pressed',String(on))
 b.innerHTML=ic(on?'minimize':'maximize',on?21:18)
}
function restoreCamera(nativeExit=false){
 if(!expanded)return
 const {frame,focus}=expanded
 expanded=null
 if(frame.matches(':popover-open'))frame.hidePopover()
 frame.removeAttribute('popover')
 frame.classList.remove('cam-expanded')
 zoomState(frame,false)
 if(!nativeExit)api.cameraDisplay(null).catch(()=>{})
 if(focus?.isConnected)focus.focus({preventScroll:true})
 positionPanel()
}
async function cameraFull(id){
 if(expanded){restoreCamera();return}
 const f=feeds.get(id||selected()?.id),frame=f?.frame
 if(!frame?.isConnected||!f.img||f.img.hidden||frame.parentElement===parking)return
 const view=expanded={frame,focus:document.activeElement}
 try{
  frame.setAttribute('popover','manual')
  frame.classList.add('cam-expanded')
  frame.showPopover()
  zoomState(frame,true)
  $('.cam-zoom',frame)?.focus({preventScroll:true})
 }catch(e){restoreCamera();throw e}
 try{await api.cameraDisplay(f.id)}
 catch{
  if(expanded===view)toast(lx('Die Kamera ist auf Fenstergröße vergrößert.'),'info')
 }
}
function cameraKeys(e){
 if(!expanded)return
 if(['Escape','F11'].includes(e.key)){
  e.preventDefault();e.stopImmediatePropagation();restoreCamera()
 }else if(e.key==='Tab'){
  e.preventDefault();e.stopImmediatePropagation()
  $('.cam-zoom',expanded.frame)?.focus({preventScroll:true})
 }else if(!e.altKey&&!e.metaKey&&!e.ctrlKey)e.stopPropagation()
}
function clearFeed(feed){
 const {img,frame}=feed
 clearTimeout(feed.retry);clearTimeout(feed.snapshot);clearTimeout(feed.loading)
 if(img){img.onload=null;img.onerror=null;img.removeAttribute('src');img.remove();feed.img=null}
 if(expanded?.frame===frame)restoreCamera()
 frame.remove()
 feeds.delete(feed.id)
}
function makeFeed(d,key,active){
 const id=d.id
 const feed={id,key,frame:document.createElement('div'),arrived:0,version:0}
 const frame=feed.frame
 frame.className='camera-frame'
 frame.addEventListener('dblclick',e=>{
  if(e.target.closest('button')||e.button!==0)return
  e.preventDefault();call('cameraFull',id)
 })
 frame.addEventListener('toggle',()=>{
  if(expanded?.frame===frame&&!frame.matches(':popover-open'))restoreCamera()
 })
 feeds.set(id,feed)
 const placeholder=stopped.has(id)?lx('Kamera angehalten'):!cameraReady(d)?lx('Drucker offline'):d.cameraPath?lx('Kamera deaktiviert'):lx('Keine Kamera eingerichtet')
 frame.innerHTML='<div class="cam-placeholder">'+ic(active?'loader-circle':'video-off',34,active?'spin':'')+'<span>'+h(active?lx('Kamera wird verbunden …'):placeholder)+'</span></div>'
 if(!active)return feed
 const img=feed.img=new Image()
 img.alt=(lx('Livebild von')+' ')+d.name;img.hidden=true;img.draggable=false
 frame.append(img)
 const load=()=>{
  if(feed.img!==img)return
  clearTimeout(feed.loading)
  feed.loading=setTimeout(()=>img.onerror?.(),15500)
  img.src='/video/'+encodeURIComponent(id)+'?v='+Date.now()
 }
 img.onload=()=>{
  if(feed.img!==img)return
  clearTimeout(feed.loading)
  feed.arrived=Date.now();feed.version++
  if(img.hidden){
   img.hidden=false
   $('.cam-placeholder',frame)?.remove()
   frame.insertAdjacentHTML('beforeend','<span class="live-label"><i></i>'+(d.cameraMode==='snap'?'BILD · '+d.cameraRate+' s':'LIVE')+'</span>'+ib('cameraFull','maximize',lx('Vollbild'),id,'cam-zoom'))
  }
  if(d.cameraMode==='snap'){
   clearTimeout(feed.snapshot)
   feed.snapshot=setTimeout(load,1000*d.cameraRate)
  }
 }
 img.onerror=()=>{
  if(feed.img!==img)return
  clearTimeout(feed.loading)
  clearTimeout(feed.snapshot)
  if(expanded?.frame===frame)restoreCamera()
  img.onerror=null;img.onload=null;img.removeAttribute('src');img.remove();feed.img=null
  frame.innerHTML='<div class="cam-placeholder">'+ic('video-off',30)+('<span>'+lx('Kein Kamerabild erreichbar')+'</span>')+btn('retryCamera',lx('Neu verbinden'),'refresh-cw','small',id)+'</div>'
  if((running(d)||id===pinned||id===outside)&&available(device(id)))feed.retry=setTimeout(()=>retry(id),15000)
 }
 load()
 return feed
}
function retry(id){
 const d=device(id)||selected()
 if(!d)return
 const f=feeds.get(d.id)
 if(f)clearFeed(f)
 stopped.delete(d.id)
 syncCameras();call('refreshDevice')
}
function positionPanel(){
 if(!panel||panel.hidden)return
 const pos=S.config.watchPosition||{}
 const width=clamp(+pos.width||Math.min(346,innerWidth*.245),244,Math.min(innerWidth*.52,624))
 panel.style.width=width+'px'
 const bounds=panel.getBoundingClientRect()
 const workspace=S.view==='prepare'||S.view==='preview'
 const base=workspace?($('#plates')?.getBoundingClientRect().top||innerHeight-100):innerHeight-34
 const right=workspace?(S.view==='preview'?96:78):24
 const low=Math.max(68,base-bounds.height-12)
 const left=Math.round(clamp(Number.isFinite(pos.x)?pos.x:innerWidth-width-right,10,Math.max(10,innerWidth-width-10)))
 const top=Math.round(clamp(Number.isFinite(pos.y)?pos.y:low-(S.view==='preview'?78:6),68,low))
 panel.style.left=left+'px';panel.style.top=top+'px'
}
function rememberPanel(){
 const {left,top,width}=panel.getBoundingClientRect()
 S.config.watchPosition={x:left,y:top,width}
 saveSoon()
}
function dragPanel(event){
 if(event.target.closest('button')||event.button!==0)return
 event.preventDefault()
 const handle=event.currentTarget,resize=handle.classList.contains('watch-corner')
 const {left,top,width}=panel.getBoundingClientRect()
 const move=e=>{
  const dx=e.clientX-event.clientX,dy=e.clientY-event.clientY
  S.config.watchPosition=resize?{x:left,y:top,width:width+dx}:{x:left+dx,y:top+dy,width}
  positionPanel()
 }
 handle.setPointerCapture(event.pointerId)
 handle.addEventListener('pointermove',move)
 handle.addEventListener('lostpointercapture',()=>{handle.removeEventListener('pointermove',move);rememberPanel()},{once:true})
}
function makePanel(){
 panel=document.createElement('aside')
 panel.className='watch-window';panel.hidden=true;panel.setAttribute('aria-label',lx('Angeheftete Kamera'))
 panel.innerHTML=('<div class="watch-grab" tabindex="0" data-tip="'+lx('Ziehen oder mit Pfeiltasten verschieben · + / − ändert die Größe')+'" aria-label="'+lx('Kamerafenster verschieben')+'">')+ic('grip',15)+'<b class="clip grow"></b>'+ib('watchOpen','printer',lx('Gerät anzeigen'),'','tiny')+ib('watchClose','x',lx('Kamera lösen'),'','tiny')+('</div><div class="watch-holder"></div><div class="watch-info"><span class="watch-stat grow clip"></span><span class="watch-actions row gap4"></span><span class="watch-corner" data-tip="'+lx('Größe verändern')+'"></span></div><i class="watch-progress"></i>')
 document.body.append(panel)
 for(const node of $$('.watch-grab,.watch-corner',panel))node.onpointerdown=dragPanel
 $('.watch-grab',panel).onkeydown=e=>{
  if(e.target!==e.currentTarget)return
  const delta={ArrowLeft:[-1,0,0],ArrowRight:[1,0,0],ArrowUp:[0,-1,0],ArrowDown:[0,1,0],'+':[0,0,1],'-':[0,0,-1]}[e.key]
  if(!delta)return
  e.stopPropagation();e.preventDefault()
  const b=panel.getBoundingClientRect(),step=e.shiftKey?32:10
  S.config.watchPosition={x:b.left+delta[0]*step,y:b.top+delta[1]*step,width:b.width+delta[2]*step}
  positionPanel();rememberPanel()
 }
}
function updatePanel(d){
 if(!d||!panel||panel.hidden)return
 const s=d.status||{}
 $('.watch-grab b',panel).textContent=d.name
 const stat=s.active&&s.online?fmt(s.percent||0,0)+' %'+(' · '+(etaText(s)?.title||time(s.elapsed))):labelOf(d)
 $('.watch-stat',panel).textContent=stat
 const buttons=(running(d)?btn('recordStatus',fmt(record.count,0),'circle-stop','ghost small is-rec'):ib('timeLapse','timer',lx('Zeitraffer aufnehmen'),d.id,'tiny',!available(d)||!!record))+ib('cameraShot','camera',lx('Bild speichern'),d.id,'tiny',!available(d))
 const node=$('.watch-actions',panel)
 if(node.stored!==buttons){node.innerHTML=buttons;node.stored=buttons}
 $('.watch-progress',panel).style.width=(s.active&&s.online?clamp(s.percent||0,0,100):0)+'%'
}
export function parkCameras(){
 const node=$('#video-frame')
 if(node&&parking){
  if(node===expanded?.frame)restoreCamera()
  parking.append(node)
 }
}
export function syncCameras(){
 if(!parking)return
 const current=selected()
 if(pinned&&!device(pinned)?.cameraPath)pinned=''
 const mini=device(pinned)
 if(mini&&!panel)makePanel()
 if(panel)panel.hidden=!mini||current===mini
 const ids=new Set([current?.id,pinned,outside,record?.device].filter(Boolean))
 for(const f of [...feeds.values()])if(!ids.has(f.id)||!device(f.id))clearFeed(f)
 for(const id of ids){
  const d=device(id)
  if(!d)continue
  const visible=d===current&&$('#cam-slot'),floating=d===mini&&panel&&!panel.hidden
  const dest=visible||floating&&$('.watch-holder',panel)||parking
  const active=!!available(d)
  const key=[d.name,d.ip,d.cameraIp,d.cameraPort,d.cameraPath,d.cameraMode,d.cameraRate,d.status?.online,stopped.has(id),active].join('|')
  let feed=feeds.get(id)
  if(feed?.key!==key){if(feed)clearFeed(feed);feed=makeFeed(d,key,active)}
  const frame=feed.frame
  frame.id=visible?'video-frame':''
  frame.classList.toggle('cam-turned',flipped(d))
  frame.classList.toggle('recording',running(d))
  if(feed.img)feed.img.id=visible?'camera-live':''
  if(frame.parentNode!==dest){
   if(frame===expanded?.frame)restoreCamera()
   dest.append(frame)
  }
 }
 if(panel&&!panel.hidden){positionPanel();updatePanel(mini)}
}
function pin(id){
 const d=device(id)||selected()||S.currentDevice
 if(!d?.cameraPath)throw Error(lx('Bitte eine Kamera einrichten.'))
 if(pinned===d.id)pinned=''
 else{
  pinned=d.id;stopped.delete(d.id)
  if(selected()===d)toast(lx('Kamera angeheftet. Beim Wechsel in einen anderen Bereich erscheint das kleine Fenster.'),'info',5300)
 }
 syncCameras()
 call('refreshDevice')
}
export function watchTools(d){
 const off=stopped.has(d.id),unavailable=!d.enabled||!d.cameraPath||!cameraReady(d)
 const light=d.type==='creality'?btn('deviceAction',d.status?.light?lx('Licht an'):lx('Licht aus'),d.status?.light?'lightbulb':'lightbulb-off','ghost small '+(d.status?.light?'lit':''),d.id+'|'+(d.status?.light?'lightOff':'lightOn'),lx('Beleuchtung umschalten'),!d.status?.online):''
 const local=running(d)
 const recording=local?btn('recordStatus',fmt(record.count,0)+(' '+lx('Bilder')),'circle-stop','ghost small is-rec',d.id):btn('timeLapse',lx('Zeitraffer'),'timer','ghost small',d.id,lx('Lokalen Zeitraffer starten'),unavailable||off||!!record)
 return '<div class="row gap4">'+ib('cameraStop',off?'video':'video-off',off?lx('Kamera starten'):lx('Kamera anhalten'),d.id,'tiny',unavailable)+ib('retryCamera','refresh-cw',lx('Kamera erneut laden'),d.id,'tiny',unavailable)+ib('cameraShot','camera',lx('Kamerabild speichern'),d.id,'tiny',off||unavailable)+ib('cameraTurn','rotate-ccw',lx('Bild um 180° drehen'),d.id,'tiny',off||unavailable||local)+ib('cameraPin',pinned===d.id?'pin-off':'pin',pinned===d.id?lx('Kamera lösen'):lx('Kamera anheften'),d.id,'tiny '+(pinned===d.id?'accent':''),!d.cameraPath)+'</div><div class="row gap4">'+recording+light+'</div>'
}
function repaintRecording(){
 syncCameras();call('refreshDevice');call('redrawFoot')
 const c=$('#live-film')
 if(c&&record){
  const n=record.count
  c.innerHTML='<div class="line"><strong>'+fmt(n,0)+(n===1?(' '+lx('Bild')):(' '+lx('Bilder')))+'</strong><span>'+fmt(record.bytes/1048576,1)+' MB</span></div><div class="meter"><i style="width:'+Math.min(100,n/18)+('%"></i></div><div class="line"><small>'+lx('Aufnahmedauer ·')+' ')+time((Date.now()-record.started)/1000,true)+'</small><small>'+fmt(n/12,1)+(' '+lx('s bei 12 Bildern/s')+'</small></div>')
 }
 if(!record&&c)c.closest('dialog')?.close()
}
async function stop(reason='manual',silent=false){
 const r=record
 if(!r)return
 if(r.stopping)return r.stopping
 clearInterval(tickTimer)
 r.stopping=(async()=>{
  if(r.inFlight)await r.inFlight.catch(()=>{})
  try{
   const result=await api.reelStop({id:r.id,reason})
   if(!silent&&result)toast((lx('Zeitraffer gespeichert ·')+' ')+fmt(result.count,0)+(' '+lx('Bilder im Album.')),'done')
  }catch(e){toast(err(e),'error')}
  finally{if(record===r)record=null;repaintRecording()}
 })()
 return r.stopping
}
function tick(){
 const r=record
 if(!r||r.stopping||r.inFlight)return
 const d=device(r.device),s=d?.status
 const now=Date.now(),f=feeds.get(r.device)
 if(!d||!d.enabled||!d.cameraPath||stopped.has(r.device))return void stop('switched')
 if(now>=r.ends||r.count>=1800)return void stop('limit')
 if(!cameraReady(d)||!f?.img?.naturalWidth||f.img.hidden){
  r.offline??=now
  if(now-r.offline>=30000)stop('offline')
  return
 }
 r.offline=null
 if(r.job){
  if(!s.active)return void stop(s.state==='finished'?'finished':'switched')
  if(String(s.jobId)!==r.job||s.start&&r.jobStart&&Math.abs(+s.start-r.jobStart)>10)return void stop('switched')
  if(s.state==='paused')return
 }
 const next=r.mode==='interval'?now-r.last>=1000*r.interval:s.layer&&s.layer>r.layer&&now-r.last>=1200
 if(!next)return
 if(d.cameraMode==='snap'&&r.frameVersion===f.version&&r.feed===f)return
 const layer=s.layer||0,version=f.version
 r.inFlight=(async()=>{
  const image=await capture(d,'image/jpeg',r)
  if(record!==r||r.stopping||!available(d)||device(r.device)!==d)return
  const info=await api.reelAdd({id:r.id,image,details:metric(s)})
  Object.assign(r,info,{layer,frameVersion:version,feed:f})
  repaintRecording()
 })()
 r.inFlight.then(()=>{r.inFlight=null},e=>{r.inFlight=null;toast(err(e),'warn',6000);stop('error')})
}
function timeLapse(id){
 if(record)return recordStatus()
 const d=device(id)||selected()||S.currentDevice
 if(!available(d))throw Error(lx('Bitte die Kamera am verbundenen Gerät öffnen.'))
 const f=feeds.get(d.id)
 if(!f?.img?.naturalWidth)throw Error(lx('Kamerabild noch nicht verfügbar.'))
 const s=d.status,linked=!!(s.active&&s.jobId),layered=linked&&!!s.layer&&!!s.layers
 const delay=d.cameraMode==='snap'?Math.max(5,d.cameraRate):5
 const title=(linked&&s.file?s.file.replace(/\.(?:gcode|3mf)$/i,''):d.name+' · '+date(Date.now(),true))
 const mode='<select name="mode">'+opt('interval',lx('Fester Zeitabstand'),layered?'':'interval')+(layered?opt('layer',lx('Bei neuer Schicht'),'layer'):'')+'</select>'
 const duration='<select name="duration">'+(linked?opt('job',lx('Bis zum Ende dieses Drucks'),'job'):'')+[10,30,60,120,240].map(n=>opt(n,n+(' '+lx('Minuten')),linked?'':30)).join('')+'</select>'
 const body='<div class="film-start"><div id="film-example"></div><div>'+field(lx('Name der Aufnahme'),'<input name="name" required maxlength="100" value="'+h(title.slice(0,100))+'">')+'<div class="mt">'+field(lx('Aufnahmedauer'),duration)+'</div></div></div>'+
  '<div class="grid2 mt20">'+field(lx('Auslöser'),mode)+field(lx('Intervall'),numberInput('interval',Math.max(delay,15),delay,600,1,'s','required'))+'</div>'+
  '<div class="grid2 mt">'+field(lx('Auflösung'),'<select name="size">'+[...new Set([720,1280,1920].map(n=>Math.min(n,Math.max(f.img.naturalWidth,f.img.naturalHeight))))].map(n=>{const size=outputSize(f.img,n);return opt(n,size.width+' × '+size.height+' px',Math.min(1280,Math.max(f.img.naturalWidth,f.img.naturalHeight)))}).join('')+'</select>')+
  '<div class="film-estimate"></div></div>'+
  '<div class="mt20">'+hint(lx('Speichert Bilder dieser Druckerkamera nur auf diesem Computer. Lass Kite Slicer geöffnet. Die Aufnahme endet spätestens nach 1.800 Bildern, 400 MB oder bei längerer Unterbrechung. Kein Ton.'),'shield-check')+'</div>'+
  '<div class="mt">'+toggle('pin',true,lx('Kamera in anderen Bereichen anheften'))+'</div>'
 const form=modal({title:lx('Zeitraffer aufnehmen'),subtitle:d.name+' · '+(d.cameraMode==='snap'?(lx('Kamerabild alle')+' ')+d.cameraRate+' s':lx('Live-Kamera')),icon:'timer',width:614,body,foot:confirmFoot(lx('Aufnahme starten'),'circle-dot'),submit:async values=>{
  if(record||device(d.id)!==d||!available(d)||feeds.get(d.id)!==f)throw Error(lx('Verbindung hat sich geändert. Kamera erneut öffnen.'))
  const current=d.status
  const byLayer=values.get('mode')==='layer'
  const byJob=byLayer||values.get('duration')==='job'
  const job=byJob&&linked?String(s.jobId):''
  if(byJob&&(!job||String(current.jobId)!==job||!current.active))throw Error(lx('Druckauftrag hat gewechselt oder ist bereits beendet.'))
  const size=outputSize(f.img,+values.get('size'))
  const image=await capture(d,'image/jpeg',size)
  if(!form.open)return false
  const first=await api.reelStart({device:d.id,title:values.get('name'),mode:byLayer?'layer':'interval',interval:byLayer?delay:+values.get('interval'),image,details:metric(current)})
  const minutes=values.get('duration')==='job'?2880:+values.get('duration')
  record={...first,ends:first.started+minutes*60000,job,jobStart:current.start,feed:f,frameVersion:f.version,layer:current.layer||0}
  if(values.has('pin'))pinned=d.id
  tickTimer=setInterval(tick,600)
  repaintRecording()
  toast(lx('Zeitraffer gestartet. Unten im Fenster kannst du die Aufnahme beenden.'),'info',4600)
 }})
 $('#film-example',form).append(cameraPixels(d))
 const freq=$('[name=interval]',form),trigger=$('[name=mode]',form),end=$('[name=duration]',form)
 const update=()=>{
  const byLayer=trigger.value==='layer'
  if(byLayer)end.value='job'
  freq.disabled=byLayer
  const seconds=end.value==='job'?(s.forecast?.high||s.left):+end.value*60
  const estimate=byLayer?Math.max(1,s.layers-s.layer+1):seconds&&Number(freq.value)>0?Math.ceil(seconds/Math.max(+freq.value,delay)):0
  const cap=estimate>1800
  $('.film-estimate',form).innerHTML='<b>'+(!estimate?lx('Dauer offen'):(cap?(lx('Bis zu')+' '):(lx('Ca.')+' '))+fmt(Math.min(1800,estimate),0)+(' '+lx('Bilder')))+'</b><small class="'+(cap?'warn':'')+'">'+(cap?lx('Grenze vor dem Ende erreicht'):byLayer?lx('Nur erkannte Schichtwechsel'):estimate?fmt(estimate/12,1)+(' '+lx('s Film bei 12 Bildern/s')):lx('Maximal 1.800 Bilder'))+'</small>'
 }
 freq.oninput=trigger.onchange=update
 end.onchange=()=>{if(end.value!=='job')trigger.value='interval';update()}
 update()
}
function recordStatus(){
 const r=record
 if(!r)return call('reels')
 const d=modal({title:lx('Aufnahme läuft'),subtitle:r.name,icon:'circle-dot',width:496,body:'<h3 class="clip">'+h(r.title)+'</h3><div id="live-film" class="mt20"></div><p class="copy">'+(r.mode==='layer'?lx('Bei neuer Schicht'):(isEnglish()?'Every ':'Alle ')+r.interval+(isEnglish()?' seconds':' Sekunden'))+' · '+r.width+' × '+r.height+' px</p><p class="small">'+(r.job?lx('Gebunden an diesen Druck. Pausen werden ausgelassen.'):(lx('Zeitgesteuerte Aufnahme bis ca.')+' ')+new Date(r.ends).toLocaleTimeString(numberLocale(),{hour:'2-digit',minute:'2-digit'})+(isEnglish()?'.':' Uhr.'))+(' '+lx('Der Drucker wird durch die Aufnahme nicht gesteuert.')+'</p>'),foot:btn('dismiss',lx('Weiter aufnehmen'))+btn('finishFilm',lx('Beenden und ansehen'),'square','primary')})
 repaintRecording()
 const timer=setInterval(()=>{if(!d.open)return clearInterval(timer);repaintRecording()},1200)
}
async function pushMirror(){
 const id=outside
 if(!id||mirroring)return
 mirroring=true
 try{
  const d=device(id),img=feeds.get(id)?.img
  const image=img?.naturalWidth&&available(d)&&!img.hidden?await capture(d,'image/jpeg',outputSize(img,768)):null
  if(id===outside)await api.deskFrame({id,image})
 }catch{}finally{mirroring=false}
}
function mirror(id){
 clearInterval(mirrorTimer)
 outside=device(id)?.cameraPath?id:''
 if(outside){
  stopped.delete(id)
  mirrorTimer=setInterval(pushMirror,1500)
 }
 syncCameras();call('refreshDevice')
 if(outside)pushMirror()
}
export function registerWatch(){
 parking=document.createElement('div')
 parking.hidden=true;parking.id='cam-storage'
 document.body.append(parking)
 api.onCameraExit(()=>restoreCamera(true))
 window.addEventListener('keydown',cameraKeys,true)
 on('cleanup',()=>restoreCamera())
 registerAlbum()
 api.onDesk(({op,id})=>{if(op==='camera')mirror(id)})
 use({
  cameraPin:pin,
  watchOpen:async()=>{if(pinned){call('chooseDevice',pinned);await call('navigate','devices')}},
  watchClose:()=>{pinned='';syncCameras();call('refreshDevice')},
  cameraStop:async id=>{
   if(record?.device===id){
    if(!await ask(lx('Aufnahme beenden?'),lx('Die bisherigen Bilder bleiben im lokalen Album.'),lx('Aufnahme beenden')))return
    await stop()
   }
   if(id===outside)await api.deskClose()
   if(stopped.has(id))stopped.delete(id)
   else{stopped.add(id);if(pinned===id)pinned=''}
   call('refreshDevice');syncCameras()
  },
  cameraTurn:id=>{
   if(record?.device===id)return
   S.config.cameraTurn??={}
   S.config.cameraTurn[id]=S.config.cameraTurn[id]===180?0:180
   saveSoon();syncCameras()
  },
  retryCamera:retry,cameraShot,
  cameraFull,
  timeLapse,recordStatus,finishFilm:async()=>{const id=record?.id;await stop('manual',true);if(id)await call('albumReview',id)},
  filmFooter:()=>record?'<button class="row gap4 is-rec film-foot"'+act('recordStatus','',lx('Laufenden Zeitraffer ansehen oder beenden'))+'>'+ic('circle-dot',14)+'<b>'+fmt(record.count,0)+'</b></button>':'',
  beforeShutdown:async()=>{
   if(!record)return true
   if(!await ask(lx('Zeitraffer beenden?'),lx('Beim Schließen endet die Aufnahme. Alle gespeicherten Bilder bleiben im Album.'),lx('Beenden und schließen')))return false
   await stop('closed',true)
   return true
  },
  cameraChanged:async id=>{
   if(id===outside)await api.deskClose()
   call('clearObserved',id)
   if(record?.device===id)await stop('switched')
   if(pinned===id)pinned=''
   const f=feeds.get(id)
   if(f)clearFeed(f)
  }
 })
 on('printer',({d,status,was})=>{
  if(d.id===pinned||d.id===outside||running(d)){
   if(status.online!==was?.online)syncCameras()
   if(d.id===pinned)updatePanel(d)
   if(running(d))tick()
  }
 })
 on('route',syncCameras)
 on('backup-restored',syncCameras)
 window.addEventListener('resize',positionPanel)
}
