import {S,api,$,ic,btn,modal,clone} from './base.mjs'
import {job,copyProcess,checkPlate} from './document.mjs'
import {progress,working} from './tasks.mjs'
import {diagnosisPlan,diagnosisDirections} from '../core/diagnosis-plan.mjs'
import {compareDiagnosis} from '../core/diagnosis-compare.mjs'
import {diagnosisSource} from '../core/diagnosis-report.mjs'

const aborted=()=>Error('Abgebrochen')
function scan(code,input,check,label,signal){
 check()
 if(signal.aborted)throw aborted()
 return new Promise((resolve,reject)=>{
  const w=new Worker('/ui/diagnosis-worker.mjs',{type:'module'})
  function close(){
   signal.removeEventListener('abort',cancel)
   w.terminate()
  }
  function cancel(){close();reject(aborted())}
  signal.addEventListener('abort',cancel,{once:true})
  w.onerror=e=>{close();reject(Error(e.message||'Die Bahnprüfung konnte nicht geladen werden.'))}
  w.onmessage=({data})=>{
   try{check()}catch{return cancel()}
   if(data.percent!=null){progress(label+' · '+data.percent+' %');return}
   close()
   if(data.error)reject(Error(data.error))
   else resolve(data.result)
  }
  try{w.postMessage({input,code})}catch(e){close();reject(e)}
 })
}
export function candidateProcess(source,plan){
 return {...copyProcess(source),settings:clone(plan.settings),intent:'custom',processUid:null}
}
function warn(list,warnings){
 for(const w of list||[])if(typeof w==='string'&&w.trim())warnings.add(w.slice(0,600))
}
async function calculate(source,input,check,label,warnings,signal){
 check()
 const issues=checkPlate(source)
 const block=issues.find(x=>x.level==='block')
 if(block)throw Error(block.text)
 warn(issues.map(x=>x.text),warnings)
 progress(label+' · Platte schneiden')
 const raw=await api.slice({...job(source),compact:false})
 try{
  check()
  warn(raw.warnings,warnings)
  progress(label+' · Bahnen prüfen')
  return await scan(raw.code||await api.plateCode(raw.token),input,check,label,signal)
 }finally{
  if(raw.token)await api.releasePlates([raw.token]).catch(()=>{})
 }
}
async function readFile(file,input,check,warnings,signal){
 warn(file.warnings,warnings)
 const code=file.code||file.token&&await api.plateCode(file.token)
 return scan(code,input,check,'Druckdatei auswerten',signal)
}
export async function inspectDiagnosis(ctx,st,compare){
 if(S.working)throw Error('Vor dem Vergleich die laufende Berechnung abschließen.')
 const input={kind:st.kind,answer:st.key,slot:st.slot,axis:st.values.axis}
 const plan=compare?diagnosisPlan(ctx,st.kind,st.key,st.values):null
 if(!ctx.external&&!S.boot.ready[S.meta.engine]&&(plan||!ctx.cached))throw Error('Das Rechenmodul für dieses Profil fehlt im Paket.')
 const title=plan?'Zwei Platten vergleichen':'Werkzeugwege prüfen'
 const busy=modal({title,icon:'scan-search',cls:'dx-busy',width:505,closable:false,
  body:'<div class="row">'+ic('loader-circle',20,'spin')+'<span id="task-info" role="status">Berechnung wird vorbereitet …</span></div>',
  foot:btn('abortWork','Abbrechen','x')})
 const cancel=$('button[data-a=abortWork]',busy)
 const controller=new AbortController()
 cancel.addEventListener('click',()=>{
  controller.abort()
  setTimeout(()=>{if(busy.open)cancel.disabled=true},0)
 },{once:true})
 const signal=controller.signal
 const serial=S.serial,plate=S.plate
 const warnings=new Set()
 try{
  const result=await working(title,async check=>{
   const cached=!plan&&ctx.cached
   const before=cached?await readFile(cached,input,check,warnings,signal):
    await calculate(plate,input,check,plan?'1 / 2 · Ausgangslage':'Ausgangslage',warnings,signal)
   if(before.changes)before.changes=diagnosisDirections(ctx,before.changes)
   check()
   const candidate=plan?{...plate,processProfile:candidateProcess(plate,plan)}:null
   const after=candidate?await calculate(candidate,input,check,'2 / 2 · Variante',warnings,signal):null
   check()
   const proof=after?compareDiagnosis(plan,before,after):null
   return {when:Date.now(),source:diagnosisSource(ctx),input,plan,before,after,proof,warnings:[...warnings]}
  })
  if(signal.aborted)throw aborted()
  if(serial!==S.serial||plate!==S.plate||ctx.external&&S.preview!==ctx.cached)throw Error('Platte wurde während der Prüfung gewechselt. Erneut prüfen.')
  return result
 }finally{busy.close()}
}
