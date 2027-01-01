import {S,api,$,$$,uid,h,ic,ib,btn,opt,field,hint,numberInput,modal,confirmFoot,ask,clone,fmt,grams,time,money,chip,shortMat,run,use,call,toast,err} from './base.mjs'
import {job,copyProcess,newPlate,copyModels,select,edit,checkPlate,shownSlots,grouped,arrange,process,activeProcess,bed} from './document.mjs'
import {working,progress} from './tasks.mjs'
import {navigate} from './shell.mjs'
import {csv} from '../core/table.mjs'
import {remapPlate} from '../core/palette.mjs'
import {splitBatches,nearestPair,totalFor,breakdown,transitions,stages} from '../core/production.mjs'

const usedTools=()=>[...shownSlots(S.plate.models)].sort((a,b)=>a-b)
const bySlot=(n,tools=S.tools)=>chip(tools[n-1]?.color,n)
const currentToolData=()=>S.tools.map(t=>({...t,price:S.meta.materials.find(m=>m.name===t.material)?.price}))
const block=v=>v.level==='block'
const saveTable=async(name,rows)=>{
 const result=await api.saveFile({name,format:'csv',data:csv(rows)})
 if(result)toast('Tabelle gespeichert.')
}
const pairText=(p,a,b)=>bySlot(a+1,p.tools)+ic('arrow-right',14,'dim')+bySlot(b+1,p.tools)
function diagram(data){
 const visible=stages.filter(([key])=>data[key]>.001)
 const max=visible.reduce((sum,[key])=>sum+data[key],0)||1
 const bar=visible.map(([key,label])=>'<span class="material-'+key+'" data-tip="'+h(label)+' · '+grams(data[key])+'" style="width:'+(100*data[key]/max)+'%"></span>').join('')
 const labels=visible.map(([key,label])=>'<span class="row"><i class="material-'+key+'"></i>'+h(label)+'<b>'+grams(data[key])+'</b></span>').join('')
 return '<div class="material-bar">'+bar+'</div><div class="material-key">'+labels+'</div>'
}
function materialFlow(){
 const p=S.preview
 if(!p)throw Error('Zuerst die Druckvorschau öffnen.')
 call('stopPreview')
 const s=p.stats,m=breakdown(s),map=transitions(s)
 const materialRows=m.rows.filter(r=>r.total>0||r.model>0).map(r=>'<div class="line"><span class="row">'+bySlot(r.tool+1,p.tools)+h(shortMat(p.tools[r.tool]?.material))+'</span>'+stages.map(([k])=>'<span>'+(r[k]>.001?grams(r[k]):'–')+'</span>').join('')+'<b>'+grams(r.total)+'</b></div>').join('')
 const summaries='<div class="flow-metrics">'+[['Material gesamt',grams(s.total)],['Filamentwechsel',fmt(s.changes,0)],['Schichten mit Wechsel',fmt(map.layers,0)],['Häufigste Richtung',map.pairs[0]?pairText(p,map.pairs[0].from,map.pairs[0].to):'–']].map(([name,value])=>'<div><small>'+name+'</small><b class="row">'+value+'</b></div>').join('')+'</div>'
 const table='<div class="role-costs"><div class="line"><span>Filament</span><span>Bauteil</span><span>Hilfsbahnen</span><span>Spülturm</span><span>Übrig</span><span>Gesamt</span></div>'+materialRows+'</div>'
 const pairs=map.pairs.map((r,i)=>{
  const n=r.events.length,max=map.pairs[0].events.length
  return '<button type="button" class="switch-pair" data-flow="'+i+'"><span class="row">'+pairText(p,r.from,r.to)+'</span><span class="pair-track"><i style="width:'+100*n/max+'%"></i></span><b>'+fmt(n,0)+' ×</b><span>Ab Schicht '+r.first.layer+'</span>'+ic('chevron-right',16)+'</button>'
 }).join('')
 const note='Die Aufteilung beruht auf den Extrusionswegen. Die Differenz zur Gesamtsumme umfasst unter anderem Startmaterial und Spülvorgänge. Die Firmware kann davon abweichen.'
 const body=summaries+diagram(m)+table+'<p class="small mt">'+h(note)+'</p>'+(m.uncertain?'<div class="mt">'+hint('Einzelne Materialwerte lassen sich mit dieser Datei nur näherungsweise zuordnen.','triangle-alert','warn')+'</div>':'')+
 (pairs?'<div class="line mt20"><h3>Wechsel nach Richtung</h3><span class="small muted">Für die erste Stelle auswählen</span></div><div class="switch-pairs">'+pairs+'</div>':'')
 const d=modal({title:'Material und Farbwechsel',subtitle:p.name,body,icon:'repeat-2',width:810,
 foot:'<button type="button" class="btn ghost" id="flow-save">'+ic('download',16)+'Wechsel als CSV</button><span class="grow"></span>'+btn('dismiss','Fertig')+(!p.external&&S.tools.length>1?btn('optimizeMaterial','Varianten vergleichen','columns-2','primary'):'')})
 for(let el of $$('[data-flow]',d))el.onclick=()=>{
  const ev=map.pairs[+el.dataset.flow].first
  d.close();call('jumpChange',ev)
 }
 $('#flow-save',d).onclick=()=>saveTable(p.name+'-Farbwechsel',[
  ['Schicht','Z [mm]','Von Platz','Nach Platz','Farbe vorher','Farbe nachher','Zeile'],
  ...s.events.filter(e=>e.type==='tool').map(e=>[e.layer,e.z,e.from+1,e.tool+1,p.tools[e.from]?.color,p.tools[e.tool]?.color,e.line])
 ]).catch(e=>toast(err(e),'error'))
}
function available(){
 const slots=usedTools(),q=process()
 const mixed=new Set(S.tools.map(t=>t.material)).size>1
 const movable=!S.models.some(m=>m.locked)
 const commands=S.plate.events.length>0
 const sets=grouped(S.models)
 const candidates=sets.filter(group=>group.length===1&&group[0].printable&&group[0].role==='part'&&!group[0].locked&&
    !Object.keys(group[0].paint?.color||{}).length&&!Object.keys(group[0].paint?.detail?.color||{}).length&&group[0].settings?.flush_into_objects!=='1').map(g=>g[0])
 const split=splitBatches(sets,shownSlots)
 const purge=S.models.some(m=>m.settings?.flush_into_objects==='1')
 const splitReason=commands?'Schichtaktionen lassen sich hier keiner einzelnen Platte zuordnen.':purge?'Vorhandene Spülobjekte würden ihre Zuordnung verlieren.':split.length<2?'Alle Baugruppen nutzen dieselben Farben.':split.length+S.plates.length-1>200?'Zu viele Druckplatten im Projekt.':''
 const copyReason=!movable?'Zum Anordnen alle Teile entsperren.':q.print_sequence==='by object'?'Für diesen Vergleich schichtweisen Druck verwenden.':S.models.some(m=>!m.printable)?'Deaktivierte Objekte vor dem Vervielfältigen auf eine andere Platte legen.':''
 const same=mixed?'Dazu müssen alle Filamentplätze dasselbe Materialprofil verwenden.':''
 const hiddenReason=same||(q.flush_into_infill==='1'&&q.flush_into_support==='1'&&q.enable_prime_tower==='1'?'Bereits aktiviert.':'')
 const spareReason=same||(slots.length<2?'Mindestens zwei Objektfarben erforderlich.':!candidates.length||sets.length<2?'Dafür ist ein separates, einfarbiges Teil ohne Bemalung nötig.':'')
 const nearest=nearestPair(slots,S.tools)
 const mergeReason=commands?'Mit Schichtaktionen nur manuell über „Farben zuordnen“ möglich.':purge?'Erst die Spülobjekte zurücksetzen.':!nearest?'Zwei Farben mit gleichem Materialprofil auswählen.':''
 return {slots,nearest,candidates,split,disabled:{split:splitReason,copies:copyReason,hidden:hiddenReason,spare:spareReason,merge:mergeReason}}
}
const variants=[
 ['split','Nach Farben trennen','layers','Gleichfarbige Baugruppen auf eigenen Platten drucken. Positionen bleiben erhalten.'],
 ['copies','Gemeinsam vervielfältigen','copy-plus','Mehrere identische Sätze teilen sich die Farbwechsel auf einer Platte.'],
 ['hidden','In Füllung und Stützen spülen','box','Nutzt verdeckte Bahnen. Bei hellen oder durchscheinenden Wänden können Farben sichtbar werden.'],
 ['spare','Spülobjekt auswählen','paint-bucket','Dieses Teil darf auch außen Mischfarben und ungleichmäßige Übergänge zeigen.'],
 ['merge','Zwei Farben zusammenlegen','blend','Ersetzt eine Farbe in allen Bauteilen dieser Platte. Die ursprüngliche Farbabstufung geht verloren.']
]
function controls(id,info){
 const nearest=info.nearest
 if(id==='copies')return field('Sätze insgesamt',numberInput('copies',2,2,12,1,'','required'))
 if(id==='spare')return field('Teile für Mischfarbe','<select name="target">'+info.candidates.map(m=>opt(m.id,m.name)).join('')+'</select>')
 if(id==='merge'){
  const pick=(key,slot)=>'<select aria-label="'+key+'" name="'+key+'">'+info.slots.map(n=>opt(n,n+' · '+S.tools[n-1].color,slot)).join('')+'</select>'
  return '<div class="row">'+pick('source',nearest.from)+ic('arrow-right',16)+pick('replacement',nearest.to)+'</div>'
 }
 return ''
}
function optimizeMaterial(v,b){
 if(S.working)return
 if(S.preview?.external)throw Error('Für den Vergleich ein bearbeitbares Projekt laden.')
 if(!S.models.some(m=>m.printable&&m.role==='part'))throw Error('Zuerst ein zu druckendes Modell auf die Platte legen.')
 const problem=checkPlate().find(block)
 if(problem)throw Error(problem.text)
 if(process().spiral_mode==='1')throw Error('Für einen Variantenvergleich den Vasenmodus ausschalten.')
 b?.closest('dialog')?.close()
 call('stopPreview')
 const info=available()
 const rows=variants.map(([id,label,icon,copy])=>{
  const why=info.disabled[id]||(id==='hidden'&&S.tools.length<2?'Mindestens zwei Filamentplätze einrichten.':'')
  return '<div class="scenario '+(why?'unavailable':'')+'"><label><input type="checkbox" name="variant" value="'+id+'" '+(why?'disabled':['spare','merge'].includes(id)?'':'checked')+'>'+ic(icon,20)+'<span><b>'+h(label)+'</b><small>'+h(why||copy)+'</small></span></label>'+(why?'':'<div>'+controls(id,info)+'</div>')+'</div>'
 }).join('')
 const body='<p class="copy">Wir slicen deine Platte mit jeder gewählten Variante. Du siehst Material, Druckzeit und Kosten pro Satz. Spülmengen und Temperaturprofile bleiben unverändert.</p><div class="scenarios mt">'+rows+'</div>'
 const d=modal({title:'Material sparen',icon:'columns-2',subtitle:S.plate.name+' · '+S.models.filter(m=>m.printable&&m.role==='part').length+' druckbare Teile',width:814,body,foot:(S.models.length>=3?btn('colorSteps','Farbwechsel sparen','layers-3','ghost small','','Für flache Schilder mit mehreren gleich hohen Aufsätzen')+'<span class="grow"></span>':'')+confirmFoot('Varianten berechnen','layers-3'),submit:async f=>{
  const ids=f.getAll('variant')
  if(!ids.length)throw Error('Wähle mindestens eine Variante aus.')
  const cfg={ids,info,copies:+f.get('copies'),target:f.get('target'),source:+f.get('source'),replacement:+f.get('replacement'),plate:S.plate.id,serial:S.serial}
  if(ids.includes('merge')){
   if(cfg.source===cfg.replacement)throw Error('Zwei unterschiedliche Plätze wählen.')
   if(S.tools[cfg.source-1].material!==S.tools[cfg.replacement-1].material)throw Error('Nur zwei Farben desselben Materialprofils zusammenlegen.')
  }
  d.close()
  const rows=await compute(cfg)
  if(cfg.serial!==S.serial||S.plate.id!==cfg.plate)throw Error('Die Platte hat sich geändert. Vergleich bitte neu berechnen.')
  review(rows,cfg)
 }})
 for(let el of $$('.scenario input[name=variant]',d)){
  const section=el.closest('.scenario')
  const sync=()=>{for(const t of $$('select,input[type=number]',section))t.disabled=!el.checked}
  el.onchange=sync;sync()
 }
}
function variant(id,cfg){
 const base=S.plate
 const next=()=>({...base,models:copyModels(base.models),events:clone(base.events),tower:clone(base.tower),materialProfile:clone(base.materialProfile),processProfile:copyProcess(base)})
 const p=next()
 if(id==='split'){
  return cfg.info.split.map((g,i)=>({
   ...newPlate(base.name+' · '+(g.slots.length===1?'Platz ':'Plätze ')+g.slots.join(' + ')),note:base.note,
   id:i?uid():base.id,tower:clone(base.tower),materialProfile:clone(base.materialProfile),processProfile:copyProcess(base),models:copyModels(g.items)
  }))
 }
 if(id==='copies'){
  if(base.models.length*cfg.copies>2000||base.models.reduce((total,m)=>total+m.points.length/9,0)*cfg.copies>2200000)throw Error('So viele Kopien überschreiten die Netzgröße für eine Platte.')
  for(let i=1;i<cfg.copies;i++)p.models.push(...copyModels(base.models,true))
  const left=arrange(p,{gap:S.config.spacing??6,rotate:S.config.allowTurn!==false})
  if(left.length)throw Error('Für '+cfg.copies+' Sätze reicht die Fläche mit dem eingestellten Abstand nicht.')
 }
 if(id==='hidden'||id==='spare'){
  const obj=p.processProfile
  obj.intent=null;obj.processUid=null
  obj.settings.enable_prime_tower='1'
  if(id==='hidden')Object.assign(obj.settings,{flush_into_infill:'1',flush_into_support:'1'})
  if(id==='spare')p.models.find(m=>m.id===cfg.target).settings.flush_into_objects='1'
 }
 if(id==='merge'){
  if(p.models.some(m=>m.locked&&shownSlots([m]).has(cfg.source)))throw Error('Gesperrte Teile mit der gewählten Farbe zuerst entsperren.')
  remapPlate(p,n=>n===cfg.source?cfg.replacement:n)
 }
 return [p]
}
function describe(id,cfg){
 switch(id){
  case 'current':return 'Die aktuelle Druckplatte als Vergleich.'
  case 'split':return cfg.info.split.length+' getrennte Drucke. Bettwechsel und manuelle Arbeit zwischen den Drucken kommen hinzu.'
  case 'copies':return cfg.copies+' Sätze gemeinsam. Nur sinnvoll, wenn du mehrere Sätze brauchst.'
  case 'spare':return 'Mischfarben an „'+cfg.info.candidates.find(m=>m.id===cfg.target)?.name+'“ zulassen.'
  case 'merge':return 'Platz '+cfg.source+' durch Platz '+cfg.replacement+' ersetzen. Das verändert die Farben.'
  case 'hidden':return 'Farbwechsel in Füllung und Stützen können durchscheinen. Prüfe die Vorschau.'
 }
}
async function compute(cfg){
 const list=['current',...cfg.ids],tools=currentToolData()
 const baseline=S.preview||S.previews.get(S.plate.id)
 return working('Materialverbrauch vergleichen',async check=>{
  const data=[]
  for(let [index,id] of list.entries()){
   check()
   const row={id,title:id==='current'?'Aktuelle Platte':variants.find(v=>v[0]===id)[1],description:describe(id,cfg)}
   try{
    const plates=variant(id,cfg),runs=[],warnings=new Set()
    for(let [i,p] of plates.entries()){
     progress((index+1)+' / '+list.length+' · '+row.title+(plates.length>1?' · '+(i+1)+' / '+plates.length:''))
     check()
     const problem=checkPlate(p).find(block)
     if(problem)throw Error(problem.text)
     const result=id==='current'&&baseline&&!baseline.external?baseline:await api.estimate(job(p))
     check()
     runs.push(result.stats)
     for(let note of result.warnings||[])warnings.add(note)
    }
    const n=id==='copies'?cfg.copies:1
    row.result=totalFor(runs,n,tools,S.config.rates,S.inventory.spools)
    row.warnings=[...warnings]
    row.plates=plates
   }catch(error){check();row.error=err(error)}
   data.push(row)
  }
  return data
 })
}
const delta=(before,after,format)=>{
 const d=before-after
 return Math.abs(d)<.005?'<span class="muted">gleich</span>':'<span class="'+(d>0?'accent':'warn')+'">'+(d>0?'−':'+')+h(format(Math.abs(d)))+'</span>'
}
function review(data,cfg){
 const base=data[0].result
 if(!base)throw Error(data[0].error)
 const viable=data.filter(a=>a.result)
 const best=viable.reduce((a,b)=>a.result.unit.total<=b.result.unit.total+.005?a:b)
 const lines=data.map((row,i)=>{
  const r=row.result
  if(!r)return '<div class="production-row failed"><span><b>'+h(row.title)+'</b></span><span class="warn">'+h(row.error)+'</span></div>'
  return '<label class="production-row '+(i===0?'base':'')+'"><span class="row"><input type="radio" name="use" value="'+row.id+'" '+(!i?'checked':'')+'><span><b>'+h(row.title)+'</b><small>'+r.plates+(r.plates===1?' Platte':' Platten')+' · '+r.copies+(r.copies===1?' Satz':' Sätze')+'</small></span></span>'+
   '<span><b>'+grams(r.unit.total)+'</b><small>'+(i?delta(base.total,r.unit.total,grams):'Referenz')+'</small></span>'+
   '<span><b>'+time(r.unit.seconds)+'</b><small>'+(i?delta(base.seconds,r.unit.seconds,time):'Referenz')+'</small></span>'+
   '<span><b>'+money(r.unit.cost)+'</b><small>'+(i?delta(base.cost,r.unit.cost,money):'Referenz')+'</small></span><span>'+fmt(r.unit.changes)+'</span></label>'
 }).join('')
 const body='<div class="line"><h3>Je Satz</h3><span class="small muted">Ein Satz umfasst alle Teile der Ausgangsplatte.</span></div><div class="production-table"><div class="production-head"><b>Variante</b><span>Material</span><span>Druckzeit</span><span>Kosten</span><span>Wechsel</span></div>'+lines+'</div><div id="production-info"></div>'+
 '<div class="mt">'+hint(best.id==='current'?'Die Ausgangsplatte hat hier den geringsten berechneten Materialbedarf pro Satz.':'Die Variante „'+best.title+'“ braucht rechnerisch '+grams(base.total-best.result.unit.total)+' weniger je Satz. Prüfe vor dem Übernehmen die Zahl der Drucke und die Farbwirkung.','scale')+'</div>'
 const d=modal({title:'Material im Vergleich',subtitle:S.plate.name+' · '+viable.length+' Varianten berechnet',icon:'chart-column',width:866,body,
  foot:'<button type="button" class="btn ghost" id="production-save">'+ic('download',16)+'CSV</button><span class="grow"></span>'+confirmFoot('Übernehmen und slicen','layers-3'),
  submit:async f=>{
   const row=data.find(t=>t.id===f.get('use')&&t.result)
   if(!row||row.id==='current')return
   if(['merge','spare'].includes(row.id)&&!await ask('Farbwirkung ändern?',row.description,'Übernehmen'))return false
   if(cfg.plate!==S.plate.id||cfg.serial!==S.serial)throw Error('Die Platte hat sich geändert. Neu berechnen.')
   d.close()
   await navigate('prepare')
   edit(row.title,()=>{
    S.plates.splice(S.current,1,...row.plates)
    S.showcase=false;S.tool='select';select([],false)
   },'all')
   S.renderer.view('home',true)
   toast('Variante übernommen. Mit Rückgängig kehrst du zur Ausgangsplatte zurück.')
   await call('slice',row.plates.map(p=>p.id))
  }})
 function choose(id){
  const row=data.find(t=>t.id===id),r=row.result
  const warnings=[...row.warnings,...r.needs.filter(n=>n.short>.005).map(n=>n.name+' · '+grams(n.short)+' fehlen einschließlich Reserve.')]
  $('#production-info',d).innerHTML='<div class="line"><b>Gesamt für diese Variante</b><b>'+grams(r.total)+' · '+time(r.seconds)+' · '+money(r.cost)+' · '+fmt(r.changes,0)+' Wechsel</b></div><p>'+h(row.description)+'</p>'+warnings.map(w=>'<p class="warn">'+h(w)+'</p>').join('')
  $('[type=submit]',d).disabled=id==='current'
 }
 for(let el of $$('input[name=use]',d))el.onchange=()=>choose(el.value)
 choose('current')
 $('#production-save',d).onclick=()=>saveTable(S.name+'-Varianten',[
  ['Variante','Platten','Sätze','Gramm gesamt','Sekunden gesamt','Kosten gesamt','Wechsel gesamt','Gramm je Satz','Sekunden je Satz','Kosten je Satz','Wechsel je Satz','Hinweis'],
  ...viable.map(row=>{let r=row.result;return [row.title,r.plates,r.copies,r.total,r.seconds,r.cost,r.changes,r.unit.total,r.unit.seconds,r.unit.cost,r.unit.changes,row.description]})
 ]).catch(e=>toast(err(e),'error'))
}
export function registerProduction(){use({materialFlow,optimizeMaterial})}
