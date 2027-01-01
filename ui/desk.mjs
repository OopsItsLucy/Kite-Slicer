import {$,h,fmt,clamp,ic,loadIcons,time,opt} from './base.mjs'
import {signals} from '../core/signals.mjs'
const desk=window.desk
const labels={idle:'Bereit',paused:'Pausiert',printing:'Druckt',failed:'Fehler',cancelled:'Abgebrochen',finished:'Fertig',busy:'Beschäftigt',attention:'Bitte prüfen'}
const button=(op,icon,label,cls='')=>'<button class="ib tiny '+cls+'" type="button" data-op="'+op+'" aria-label="'+label+'" title="'+label+'">'+ic(icon,17)+'</button>'
const close=()=>button('close','x','Schließen')
const open=()=>button('open','external-link','Gerät in Kite Slicer öffnen')
const refresh=(el,html)=>{if(el.cache!==html){el.innerHTML=html;el.cache=html}}
const temp=v=>v==null?'–':fmt(v,0)+' °C'
let selected='',ready=false,last,previous,photo,lastPhoto=0
function clear(){
 const img=$('#cam img')
 img.hidden=true;img.removeAttribute('src')
 if(photo)URL.revokeObjectURL(photo)
 photo=null;lastPhoto=0
}
function notice(n){
 const [title,icon,cls]=signals[n.kind]
 return '<div class="signal '+cls+'">'+ic(icon,22)+'</div><button type="button" class="message grow" data-op="open"><small class="clip">'+h(n.name)+'</small><b>'+h(title)+'</b></button>'
}
function draw(v){
 last=v
 if(!ready)return
 document.documentElement.dataset.theme=v.theme
 $('#compact').hidden=!v.mini;$('#monitor').hidden=v.mini
 if(v.mini){
  if(v.notice)refresh($('#compact'),notice(v.notice)+close())
  return
 }
 const d=v.devices.find(x=>x.id===v.id)
 if(!d)return
 const pick=$('#printer')
 refresh(pick,v.devices.map(d=>opt(d.id,d.name)).join(''))
 pick.disabled=v.devices.length<2;pick.value=v.id
 const state=$('#state')
 state.textContent=d.storage?'Datenträger':!d.online?'Offline':d.attention?'Bitte prüfen':d.phase||labels[d.state]||'Verbunden'
 state.className='clip '+(d.online?d.attention||['paused','failed','cancelled'].includes(d.state)?'warn':'accent':'muted')
 const percent=d.online&&(d.active||d.state==='finished')&&d.percent!=null?clamp(d.percent,0,100):null
 $('#progress strong').textContent=percent!=null?fmt(percent,1)+' %':'–'
 $('#progress span').textContent=d.active&&d.left>0?'Noch '+time(d.left):d.active&&d.layer>0?'Schicht '+fmt(d.layer,0):state.textContent
 $('.meter i').style.width=(percent||0)+'%'
 const field=(icon,value)=>'<span class="row gap6">'+ic(icon,15)+h(value)+'</span>'
 refresh($('#numbers'),field('thermometer',d.online?temp(d.nozzle):'–')+field('heater',d.online?temp(d.bed):'–')+
 (d.online&&d.layer>0?field('layers-3',fmt(d.layer,0)+(d.layers?' / '+fmt(d.layers,0):'')):'')+(d.online&&d.slot!=null?field('spool',d.slot?'T'+(d.slot-1):'Ext.'):''))
 refresh($('#monitor-tools'),(d.camera&&d.enabled?button('camera',v.camera?'video-off':'video',v.camera?'Kamera ausblenden':'Kamera einblenden',v.camera?'accent':''):'')+
  button('top',v.top?'pin-off':'pin',v.top?'Im Vordergrund lösen':'Im Vordergrund halten',v.top?'accent':'')+open()+close())
 if(selected!==v.camera||!d.online&&!d.storage)clear()
 selected=v.camera
 $('#cam').hidden=!v.camera
 $('#cam span').textContent=d.online||d.storage?'Warte auf Kamerabild …':'Drucker offline'
 $('#note').hidden=!v.notice
 if(v.notice)refresh($('#note'),notice(v.notice))
}
desk.listen(draw)
desk.photo(data=>{
 if(!data||data.id!==selected){clear();return}
 const img=$('#cam img')
 previous=photo
 photo=URL.createObjectURL(new Blob([data.image],{type:'image/jpeg'}))
 img.src=photo
 img.hidden=false
 if(previous)URL.revokeObjectURL(previous)
 lastPhoto=Date.now();$('#cam b').textContent='Bild · '+new Date().toLocaleTimeString('de-DE')
})
setInterval(()=>{if(lastPhoto&&Date.now()-lastPhoto>9000)clear()},2500)
document.addEventListener('click',e=>{
 const op=e.target.closest('button')?.dataset.op
 if(op)desk.command(op)
})
document.addEventListener('keydown',e=>{if(e.key==='Escape')desk.command('close')})
$('#printer').onchange=e=>desk.command('select',e.target.value)
await loadIcons()
ready=true
if(last)draw(last)
desk.command('ready')
