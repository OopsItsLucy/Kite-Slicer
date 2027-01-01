// Compare the engineered copy with its original, using the same single model,
// printer, material, fixed height and no extra supports in both temporary jobs.
import {api,fmt,grams,time,ic,h,hint,err} from './base.mjs'
import {makeModel,copyProcess,newPlate,job,checkPlate,arrange} from './document.mjs'
import {copyPlateSupply} from './document.mjs'
export function borePlate(points,name,slot,settings){
 const plate=newPlate(name)
 const model=makeModel(points,name,{slot})
 plate.models=[model]
 copyPlateSupply(plate)
 plate.processProfile=copyProcess()
 const change=plate.processProfile.settings
 Object.assign(change,{layer_height:String(settings.layer),initial_layer_print_height:String(settings.first),raft_layers:'0',
  enable_support:'0',make_overhang_printable:'0',spiral_mode:'0',print_sequence:'by layer'})
 if(checkPlate(plate).some(x=>x.level==='block'))arrange(plate,{only:[model],rotate:false,gap:3})
 const blocked=checkPlate(plate).find(x=>x.level==='block')
 if(blocked)throw Error(blocked.text)
 return plate
}
function variants(input,types){
 const variants=[]
 const add=patch=>{
  const settings={...input,...patch}
  if(![input,...variants].some(p=>['angle','turn','bridge'].every(k=>p[k]===settings[k])))variants.push(settings)
 }
 if(types.has('roof')){
  add({bridge:0})
  add({bridge:Math.round(Math.max(.4,2*input.line)*10)/10})
  add({angle:Math.min(70,input.angle+5),bridge:0})
  add({angle:Math.max(33,input.angle-4),bridge:Math.round(Math.max(.3,1.5*input.line)*10)/10})
 }
 if(types.has('step'))for(let turn of [0,45,90])add({turn})
 return variants
}
const compact=n=>fmt(n,2)+' mm'
const label=(v,types)=>[types.has('roof')?fmt(v.angle)+'° · '+(v.bridge?compact(v.bridge):'Spitze'):'',types.has('step')?'Stufe '+fmt(v.turn)+'°':''].filter(Boolean).join(' · ')
const describe=(rows,current,done)=>{
 const completed=rows.filter(x=>x.summary)
 const ranked=completed.slice().sort((a,b)=>{
  const f=d=>Math.round(d*100)
  return f(a.summary.longestLoose)-f(b.summary.longestLoose)||f(a.summary.unanchored)-f(b.summary.unanchored)||
    f(a.summary.longest)-f(b.summary.longest)||a.seconds-b.seconds||a.grams-b.grams
 })
 const ceiling=Math.max(.15,...completed.map(r=>r.summary.longestLoose))
 let body='<div class="line"><h3>Druckbahnen ohne Stützen</h3>'+ic('layers',17)+'</div><p>Alle Versuche nutzen das gleiche Teil mit fester Schichthöhe und ohne Stützmaterial. Die Werte beziehen sich auf das ganze Bauteil.</p>'
 body+='<div class="bore-score head"><span>Variante</span><span>Einseitig frei</span><span>Brücke</span><span>Dauer</span><span>Masse</span></div>'
 body+=rows.map((r,j)=>{
  const b=r.summary
  if(!b)return '<div class="bore-trouble"><b>'+h(r.name)+'</b><small>'+h(r.error||'Berechnung läuft …')+'</small></div>'
  const best=ranked[0]===r&&ranked.length>1&&done
  const tag=j>=2&&done?'button':'div'
  return '<'+tag+' class="bore-score'+(best?' best':'')+'"'+(tag==='button'?' data-variant="'+j+'" type="button" aria-label="Variante ansehen · '+h(r.name)+'"':'')+'><span>'+h(r.name)+
   (j>=2&&done?ic('arrow-up-right',14):'')+'</span><span>'+compact(b.longestLoose)+'<i style="width:'+Math.max(1,100*b.longestLoose/ceiling).toFixed(2)+'%"></i></span>'+
   '<span>'+compact(b.longest)+'</span><span>'+time(r.seconds)+'</span><span>'+grams(r.grams)+'</span></'+tag+'>'
 }).join('')
 if(!done)return body+'<p class="row gap6">'+ic('loader-circle',15,'spin')+h(current)+'</p>'
 const best=ranked[0]
 if(!best)return body+hint('Für diese Modelle ließ sich keine Variante auswerten.','triangle-alert','warn')
 const unclear=best.summary.longestLoose>.02
 const note=(ranked.length>1?'Günstigste Auflage im Vergleich bei „'+best.name+'“. ':'')+
 (unclear?'Auch hier gibt es einseitig freie Bahnen. Prüfe ihre Auflage in der Vorschau.':'Hier wurde kein einseitig freier Abschnitt über 0,02 mm gefunden. Prüfe die Brücken und Passflächen.')
 body+='<div class="mt">'+hint(note,unclear?'triangle-alert':'scan-line',unclear?'warn':'good')+'</div>'
 body+='<p>Die Spalten zeigen die längsten erkannten Abschnitte mit einseitig fehlender Auflage und mit Auflage an beiden Enden. Bei gleichem Wert zählt die gesamte freie Länge, dann die Brückenlänge. Die Messung schätzt weder Durchhang noch Festigkeit.</p>'
 if(rows.length>2)body+='<p>Eine weitere Variante anklicken, um sie in der 3D-Ansicht zu prüfen. Das Original bleibt erhalten.</p>'
 const notes=[...new Set(rows.flatMap(r=>r.warnings||[]))]
 if(notes.length)body+='<details><summary>Weitere Hinweise</summary>'+notes.map(t=>'<p>'+h(t)+'</p>').join('')+'</details>'
 return body
}
export function runBoreStudy({points,result,settings,info,slot,name,more,paint,finish}){
 let cancelled=false,worker,inEngine=false,resolveWorker
 const ids=result.results.filter(r=>r.ok).map(r=>r.id)
 const types=new Set(info.items.filter(c=>ids.includes(c.id)).map(c=>c.kind))
 const settingsList=[null,settings,...(more?variants(settings,types):[])]
 const rows=[]
 function stop(){
  if(cancelled)return
  cancelled=true
  worker?.terminate()
  resolveWorker?.(null)
  if(inEngine)api.cancel().catch(()=>{})
 }
 function shape(params,index){
  if(!worker)worker=new Worker('/ui/bore-worker.mjs',{type:'module'})
  return new Promise((resolve,reject)=>{
   resolveWorker=resolve
   worker.onerror=e=>reject(Error(e.message||'Die Variante konnte nicht berechnet werden.'))
   worker.onmessage=({data})=>{
    if(data.error)reject(Error(data.error))
    else if(data.result)resolve(data.result)
   }
   worker.postMessage({id:index,study:true,points:index===2?points:null,settings:params,selection:ids})
  })
 }
 async function start(){
  try{
   for(let j=0;j<settingsList.length;j++){
    if(cancelled)return
    const params=settingsList[j]
    const row={name:j===0?'Original':j===1?'Auswahl':label(params,types),params}
    rows.push(row)
    paint(describe(rows,'Prüfe '+(j+1)+' von '+settingsList.length,false))
    try{
     const geometry=j===0?{points}:j===1?result:await shape(params,j)
     if(cancelled)return
     if(!geometry.points||j>1&&geometry.done!==ids.length)throw Error('Restwand oder Geometrie verhindert diese Variante.')
     const plate=borePlate(geometry.points,name,slot,settings)
     inEngine=true
     const {stats,summary,warnings}=await api.study({...job(plate),maxSpan:20})
     if(cancelled)return
     if(!summary.scanned)throw Error('Zu wenige Druckbahnen zum Vergleichen.')
     Object.assign(row,{seconds:stats.seconds,grams:stats.total,summary,warnings})
    }catch(error){if(!cancelled)row.error=err(error)}
    finally{inEngine=false}
   }
   if(!cancelled)paint(describe(rows,'',true))
  }catch(error){if(!cancelled)paint(hint(err(error),'triangle-alert','warn'))}
  finally{
   worker?.terminate()
   if(!cancelled)finish(rows)
  }
 }
 queueMicrotask(start)
 return stop
}
