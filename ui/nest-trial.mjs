// Optional, read-only local slices. Each plate is assembled on demand and
// discarded immediately. No queue entry, preview token or device is touched.
import {S,api,$,h,fmt,time,grams,ic,err,run} from './base.mjs'
import {job} from './document.mjs'
import {working,progress} from './tasks.mjs'
import {prepareNest} from './nest-scene.mjs'

export const trialControls='<div id="nest-trial-controls" hidden>'+
 '<select aria-label="Umfang des Probeschnitts"><option value="one">Diese Platte</option><option value="all">Alle Platten</option></select>'+
 '<button class="btn outline" type="button" id="nest-trial-start" title="Lokal slicen, ohne etwas zu übernehmen oder zu drucken"></button></div>'

function summary(rows,all){
 const sum=k=>rows.reduce((n,r)=>n+(r.stats[k]||0),0)
 const warnings=[...new Set(rows.flatMap(r=>r.warnings||[]))]
 const detail=rows.length===1?fmt(sum('layerCount'),0)+' Schichten':rows.length+' von '+all+' Platten'
 const changes=sum('changes')
 return '<div class="nest-trial-ok">'+ic('layers-3',16)+'<b>Probeschnitt</b> · '+detail+' · '+time(sum('seconds'))+' · '+grams(sum('total'))+
  (changes?' · '+fmt(changes,0)+' Filamentwechsel':'')+'</div>'+
  (warnings.length?'<div class="nest-trial-note">'+warnings.map(w=>'<p>'+h(w)+'</p>').join('')+'</div>':'')
}
export function trialPanel(d){
 const controls=$('#nest-trial-controls',d),range=$('select',controls),start=$('button',controls)
 const settings=$('.nest-settings',d),refresh=$('#nest-refresh',d),apply=$('[type=submit]',d)
 let state=null,active=null
 function stop(){
  if(!active||active.canceled)return
  active.canceled=true
  start.disabled=true
  start.textContent='Wird abgebrochen …'
  if(S.working)run('abortWork')
 }
 function mode(running){
  settings.inert=running
  for(const picker of d.querySelectorAll('.nest-chart select'))picker.disabled=running
  refresh.disabled=range.disabled=running
  apply.disabled=running||!state||state.errors.size>0
  start.disabled=false
  start.innerHTML=running?ic('x',15)+'Abbrechen':ic('layers-3',15)+'Probeschnitt'
 }
 function sync(){
  if(!state||active)return
  const {picker,output,rows,results,errors}=state
  const index=+picker.value
  range.options[0].textContent='Platte '+(index+1)
  range.options[1].textContent='Alle '+rows.length+' Platten'
  const all=range.value==='all'
  const report=all?[...results.values()]:results.has(index)?[results.get(index)]:[]
  const issues=[...errors.values()]
  output.innerHTML=(report.length?summary(report,rows.length):'')+issues.map(w=>'<p class="nest-trial-note">'+h(w)+'</p>').join('')+
   (issues.length?'<p>Bitte die Einstellungen anpassen und die betroffene Platte erneut prüfen.</p>':'')
  output.hidden=!report.length&&!issues.length
 }
 async function calculate(){
  if(active){stop();return}
  if(!state||S.working)return
  const current=state
  const {output,picker,ready,results,errors,rows}=current
  const indices=range.value==='all'?rows.map((_,i)=>i):[+picker.value]
  const token=active={canceled:false}
  mode(true)
  output.hidden=false
  let index=indices[0]
  try{
   await working('Probeschnitt',async check=>{
    const build=prepareNest(ready.source,ready.plan)
    for(const i of indices){
     check()
     index=i
     if(indices.length>1&&results.has(i))continue
     const caption='Probeschnitt · Platte '+(i+1)+' von '+rows.length
     output.textContent=caption+' · Lokal berechnen …'
     progress(caption)
     results.delete(i)
     const {next}=build(rows[i])
     const result=await api.estimate(job(next))
     check()
     if(!result.stats?.layerCount)throw Error('Keine druckbaren Schichten.')
     results.set(i,result);errors.delete(i)
    }
   })
  }catch(e){
   if(!token.canceled)errors.set(index,'Probeschnitt fehlgeschlagen · Platte '+(index+1)+' · '+rows[index].name+' · '+err(e))
  }finally{
   active=null
   if(state===current&&d.open){
    mode(false);sync()
    if(token.canceled&&!errors.size){output.hidden=false;output.textContent='Probeschnitt abgebrochen. Die Anordnung ist unverändert.'}
    output.scrollIntoView({block:'nearest'})
   }
  }
 }
 range.onchange=sync
 start.onclick=calculate
 return {
  get busy(){return !!active},
  get blocked(){return !!state?.errors.size},
  close(){stop();state=null},
  set(ready){
   state=null
   controls.hidden=!ready
   if(!ready)return
   const picker=$('[data-chart=after] select',d),output=$('#nest-trial-result',d)
   const rows=ready.plan.after.pages
   state={ready,picker,output,rows,results:new Map(),errors:new Map()}
   range.hidden=rows.length===1
   range.value='one'
   picker.addEventListener('change',sync)
   mode(false);sync()
  }
 }
}
