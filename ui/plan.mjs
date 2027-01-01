import {S,api,$,$$,h,ic,btn,field,hint,chip,opt,time,fmt,money,grams,numberInput,shortProcess,shortMat,call,modal,toast,err,saveSoon} from './base.mjs'
import {working,progress} from './tasks.mjs'
import {fitsDevice} from '../core/machine.mjs'
import {schedule,localStamp,windowMinute,orderEntries} from '../core/schedule.mjs'
import {csv} from '../core/table.mjs'
const stamp=ms=>new Date(ms).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})
const title=row=>String(row.index).padStart(2,'0')+' · '+row.name
function available(){
 return S.plates.map((p,i)=>{
  const raw=S.previews.get(p.id)
  return {id:p.id,name:p.name,index:i+1,note:p.note,raw,stats:raw?.stats,token:raw?.token,
   count:p.models.filter(m=>m.role==='part'&&m.printable).length}
 }).filter(r=>r.count)
}
function columns(plan){
 const slots=Array.from({length:Math.max(0,...plan.rows.map(r=>r.tools.length))})
 return [
  ['Platte','Name','Prozess','Beginn (lokal, geplant)','Ende (lokal, geplant)','Wartezeit [s]','Druckdauer [s]','Material [g]','Wechsel','Kosten','Notiz',...slots.flatMap((v,i)=>['Platz '+(i+1)+' [g]','Filament '+(i+1),'Farbe '+(i+1),'Spule '+(i+1)])],
  ...plan.rows.map(r=>[r.index,r.name,r.raw.process,localStamp(r.at),localStamp(r.end),Math.round(r.pause),r.stats.seconds,r.stats.total,r.stats.changes,+r.cost.toFixed(3),r.note,...slots.flatMap((_,i)=>[r.stats.grams[i]||0,r.tools[i]?.material||'',r.tools[i]?.color||'',S.inventory.spools.find(s=>s.id===r.tools[i]?.spool)?.name||''])])
 ]
}
async function queue(plan,d){
 const list=S.devices.filter(v=>plan.rows.every(r=>fitsDevice(v,r.raw.id,r.raw.hardware)))
 const body='<p class="copy">Die Reihenfolge aus dem Plan bleibt erhalten. Die Zeiten sind Schätzungen. Du startest jeden Druck selbst am Gerät. Es wird kein Material abgebucht.</p><div class="mt">'+field('Drucker','<select name="target">'+opt('','Noch offen')+list.map(v=>opt(v.id,v.name,S.currentDevice?.id)).join('')+'</select>')+'</div>'
 const pick=modal({title:'Aufträge vormerken',subtitle:plan.rows.length+' Druckdateien · '+time(plan.seconds),icon:'list-plus',body,width:480,
  foot:btn('dismiss','Zurück')+'<button type="submit" class="btn primary">'+ic('list-plus',17)+'Vormerken</button>',submit:async f=>{
   pick.close();d.close()
   const device=f.get('target'),items=[]
   try{
    await working('Druckdateien vormerken',async check=>{
     for(const [i,row] of plan.rows.entries()){
      check();progress((i+1)+' / '+plan.rows.length+' · '+row.name)
      const id=await api.enqueue(row.token)
      const {grams,seconds,total,layerCount,changes,diameter,lengths,density}=row.stats
      items.push({id,name:row.raw.name,profile:row.raw.id,hardware:row.raw.hardware,printer:row.raw.profile,device,when:Date.now(),process:row.raw.process,tools:row.raw.tools,
       stats:{grams,seconds,total,layerCount,changes,diameter,lengths,density},cost:row.cost,planned:row.at,note:row.note})
     }
     check()
    })
    S.queue.push(...items)
    await saveSoon(true)
    toast(items.length+' Aufträge unter „Drucker“ vorgemerkt.')
    if(S.view==='devices')call('devices')
   }catch(error){
    for(const item of items){const i=S.queue.indexOf(item);if(i>=0)S.queue.splice(i,1)}
    await Promise.allSettled(items.map(v=>api.dequeue(v.id)))
    throw error
   }
  }})
}
function configure(start,opts){
 return '<div class="plan-controls">'+
 field('Geplanter Beginn','<input type="datetime-local" name="start" min="2000-01-01T00:00" max="2099-12-31T23:59" value="'+h(start)+'" required>')+
 field('Bettwechsel',numberInput('gap',opts.gap??5,0,1440,1,'min','required'))+
 field('Reihenfolge','<select name="order">'+[['plate','Plattennummer'],['short','Kurze zuerst'],['long','Lange zuerst'],['slots','Nach Filamentplätzen']].map(([k,l])=>opt(k,l,opts.order)).join('')+'</select>')+
 '<div class="plan-window"><label class="row"><input type="checkbox" name="window" '+(opts.window?'checked':'')+'>Start nur im Zeitfenster</label><div class="row"><input type="time" aria-label="Frühester Start" name="from" value="'+h(opts.from||'08:00')+'"><span>–</span><input type="time" aria-label="Spätester Start" name="to" value="'+h(opts.to||'21:00')+'"></div></div></div>'
}
function rows(entry,selected,plan,max){
 const stats=entry.stats,r=plan?.rows.find(r=>r.id===entry.id)
 const label=title(entry)
 let slots=stats?.grams?.map((v,i)=>v>0?chip(entry.raw.tools[i]?.color,i+1,'tiny'):'').filter(Boolean)||[]
 const detail=entry.raw?shortProcess(entry.raw.process):entry.count+' '+(entry.count===1?'Bauteil':'Bauteile')
 return '<div class="plan-item '+(selected?'current':'')+'">'+
 '<label class="row gap12"><input type="checkbox" data-mark="'+entry.id+'" '+(selected?'checked':'')+'><span class="grow"><b class="clip">'+h(label)+'</b><small class="clip">'+h(detail)+'</small></span></label>'+
 '<span class="row gap4">'+slots.slice(0,4).join('')+(slots.length>4?'<small>+'+(slots.length-4)+'</small>':'')+'</span>'+
 (stats?'<span class="plan-length"><b>'+time(stats.seconds)+'</b><i style="width:'+100*stats.seconds/max+'%"></i></span><span>'+grams(stats.total)+'</span>':'<span class="warn plan-missing">Noch zu slicen</span>')+
 '<span>'+(r?money(r.cost):'–')+'</span><span class="plan-start">'+(r?'<b>'+h(stamp(r.at))+'</b><small>bis '+h(stamp(r.end))+'</small>':'–')+'</span>'+
 '<button type="button" class="ib" data-go="'+entry.id+'" data-tip="'+(entry.raw?'Vorschau':'Zur Platte')+'">'+ic(entry.raw?'eye':'chevron-right')+'</button></div>'
}
function summary(plan){
 if(!plan?.rows.length)return '<p class="small muted">Wähle mindestens eine berechnete Platte aus.</p>'
 const header=[['Geschätztes Ende',stamp(plan.end)],['Reine Druckzeit',time(plan.seconds)],['Material',grams(plan.total)],['Kosten',money(plan.cost)]]
 const main='<div class="flow-metrics">'+header.map(([k,v])=>'<div><small>'+h(k)+'</small><b>'+h(v)+'</b></div>').join('')+'</div>'
 const timeline='<div class="plan-line">'+plan.rows.map((r,i)=>{
  const left=100*(r.at-plan.start)/1000/plan.elapsed,w=100*r.stats.seconds/plan.elapsed
  return '<span data-tip="'+h(title(r))+' · '+time(r.stats.seconds)+'" style="left:'+left+'%;width:'+w+'%;background:var(--'+['accent','sky','purple','warm'][i%4]+')"></span>'
 }).join('')+'</div>'
 const usage=plan.usage.map(({grams:amount,i,tool})=>'<span class="row" data-tip="'+h(shortMat(tool.material))+'">'+chip(tool.color,i+1,'tiny')+h(tool.type||shortMat(tool.material))+' <b>'+grams(amount)+'</b></span>').join('')
 const shortages=plan.needs.filter(v=>v.short>.005).map(v=>hint(v.name+' · '+grams(v.short)+' fehlen einschließlich Reserve.','triangle-alert','warn')).join('')
 return main+timeline+'<div class="line"><small>'+plan.rows.length+(plan.rows.length===1?' Druck':' Drucke')+' · '+(plan.waiting?time(plan.waiting)+' für Bettwechsel und Wartezeiten':'ohne Wartezeit')+'</small><div class="plan-usage">'+usage+'</div></div>'+shortages
}
export function printPlan(state={}){
 const entries=available()
 if(!entries.length)throw Error('Zuerst ein druckbares Modell hinzufügen.')
 call('stopPreview')
 const selected=new Set(state.selected||entries.map(t=>t.id))
 const start=state.start||localStamp(Math.ceil(Date.now()/60000)*60000,true)
 const opts=state.options||S.config.plan||{}
 const body=configure(start,opts)+'<div class="mt" id="plan-top"></div><div class="plan-list mt">'+
  '<div class="plan-item plan-head"><label class="row gap12"><input type="checkbox" id="plan-all">Druckplatte</label><span>Filament</span><span>Dauer</span><span>Menge</span><span>Kosten</span><span>Zeitplan</span><span></span></div><div id="plan-rows"></div></div>'+
  '<div class="line mt"><small id="plan-note"></small><span class="grow"></span><select name="kind" aria-label="Inhalt des ZIP-Archivs"></select></div>'
 const action=(id,label,icon,cls='')=>'<button type="button" class="btn '+cls+'" id="plan-'+id+'">'+ic(icon,16)+h(label)+'</button>'
 const foot=action('csv','CSV','download','ghost')+action('queue','Vormerken','list-plus','ghost')+action('media','Datenträger','usb','ghost')+'<span class="grow"></span>'+btn('dismiss','Fertig')+action('zip','ZIP speichern','archive','primary')+action('calc','Fehlende slicen','layers-3','primary')
 const d=modal({title:'Druckplan',subtitle:S.name+' · '+entries.length+' belegte '+(entries.length===1?'Platte':'Platten')+' · Schätzung für einen Drucker',icon:'list-checks',width:952,cls:'plan-dialog',body,foot})
 const el=k=>$('#plan-'+k,d),form=$('form',d),field=k=>form.elements.namedItem(k)
 const max=Math.max(1,...entries.map(r=>r.stats?.seconds||0))
 let plan,missing,options
 const tools=S.tools.map(t=>({...t,price:S.meta.materials.find(m=>m.name===t.material)?.price}))
 function update(){
  const checked=entries.filter(row=>selected.has(row.id))
  missing=checked.filter(r=>!r.raw)
  const ready=checked.filter(r=>r.raw)
  const from=field('from'),to=field('to')
  from.disabled=to.disabled=!field('window').checked
  const gap=field('gap').valueAsNumber
  options={gap,order:field('order').value,window:field('window').checked,from:from.value,to:to.value}
  plan=null
  try{
   if(!form.checkValidity())throw Error('Datum, Uhrzeiten und Dauer des Bettwechsels prüfen.')
   plan=schedule(ready,{...options,window:options.window?[windowMinute(from.value),windowMinute(to.value)]:null,start:new Date(field('start').value).getTime(),tools,rates:S.config.rates,spools:S.inventory.spools})
   el('top').innerHTML=summary(plan)
  }catch(e){el('top').innerHTML=hint(err(e),'triangle-alert','warn')}
  const sorted=orderEntries(entries,options.order)
  const list=el('rows')
  if(list.dataset.order!==options.order){
   list.innerHTML=sorted.map(e=>rows(e,selected.has(e.id),plan,max)).join('')
   list.dataset.order=options.order
  }else{
   const times=new Map(plan?.rows.map(r=>[r.id,r])||[])
   for(const input of $$('[data-mark]',list)){
    const r=times.get(input.dataset.mark),row=input.closest('.plan-item')
    input.checked=selected.has(input.dataset.mark)
    row.classList.toggle('current',input.checked)
    const detail=$('.plan-start',row)
    detail.previousElementSibling.textContent=r?money(r.cost):'–'
    detail.innerHTML=r?'<b>'+h(stamp(r.at))+'</b><small>bis '+h(stamp(r.end))+'</small>':'–'
   }
  }
  el('all').checked=entries.length===selected.size
  el('all').indeterminate=selected.size>0&&selected.size<entries.length
  const incomplete=!plan||!!missing.length||!ready.length
  el('csv').disabled=el('queue').disabled=el('media').disabled=el('zip').disabled=incomplete
  el('calc').hidden=!missing.length;el('zip').hidden=!!missing.length
  el('note').textContent=missing.length?ready.length+' von '+checked.length+' berechnet. Die Summe enthält nur berechnete Platten.':'Alle Startzeiten sind Richtwerte. Jeder Druck wird manuell gestartet.'
  let kind=field('kind'),value=kind.value
  const n=ready.filter(t=>t.raw.hasPacket).length
  kind.innerHTML=opt('code','G-Code und Druckplan',value)+(n?opt('both','G-Code, '+n+' Druckpaket'+(n>1?'e':'')+' und Plan',value):'')+(n&&n===ready.length?opt('packet','Nur Druckpakete und Plan',value):'')
  kind.hidden=incomplete||!n
 }
 function remember(){if(plan){S.config.plan=options;saveSoon()}}
 const invoke=async fn=>{try{await fn()}catch(e){if(!/Abgebrochen|Cancelled/.test(err(e)))toast(err(e),'error')}}
 el('all').onchange=e=>{selected.clear();if(e.target.checked)for(const r of entries)selected.add(r.id);update()}
 el('rows').onchange=e=>{
  const id=e.target.dataset.mark
  if(!id)return
  if(e.target.checked)selected.add(id);else selected.delete(id)
  update()
 }
 el('rows').onclick=e=>{
  let id=e.target.closest('[data-go]')?.dataset.go
  if(!id)return
  const row=entries.find(x=>x.id===id)
  d.close();remember()
  invoke(async()=>{
   if(row.raw)await call('showSlice',row.raw,row.index-1)
   else {await call('navigate','prepare');call('switchPlate',row.index-1)}
  })
 }
 $('.plan-controls',d).onchange=update
 el('calc').onclick=()=>invoke(async()=>{
  const back={selected:[...selected],options,start:field('start').value}
  remember();d.close()
  await call('slice',missing.map(r=>r.id),{keep:true})
  if(missing.every(t=>S.previews.has(t.id)))printPlan(back)
 })
 el('queue').onclick=()=>invoke(()=>{remember();return queue(plan,d)})
 el('media').onclick=()=>invoke(()=>{remember();return call('printMedia',plan.rows)})
 el('csv').onclick=()=>invoke(async()=>{
  remember()
  if(await api.saveFile({name:S.name+' – Druckplan',format:'csv',data:csv(columns(plan))}))toast('Druckplan gespeichert.')
 })
 el('zip').onclick=()=>invoke(async()=>{
  const items=plan.rows.map(r=>({index:r.index,name:r.name,token:r.token,start:localStamp(r.at),end:localStamp(r.end),cost:r.cost,note:r.note}))
  const kind=field('kind').value
  const previous={selected:[...selected],options,start:field('start').value}
  remember();d.close()
  const result=await working('Druckdateien zusammenstellen',()=>api.archivePlates({name:S.name+' – '+items.length+' Druckplatten',items,kind}))
  if(result)toast(items.length+' Platten und Druckplan gespeichert · '+fmt(result.size/1024**2,2)+' MB')
  else printPlan(previous)
 })
 update()
}
